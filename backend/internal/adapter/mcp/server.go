// Package mcp mengimplementasikan MCP server (JSON-RPC 2.0 over stdio) untuk
// membaca katalog produk. Implementasi memakai stdlib saja.
package mcp

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"strings"

	"github.com/reven-store/backend/internal/usecase/catalog"
)

// protocolVersion adalah versi MCP yang didukung.
const protocolVersion = "2024-11-05"

// Server membaca request JSON-RPC dari `in` dan menulis response ke `out`.
// Log diagnostik harus ditulis ke stderr agar tidak merusak protokol.
type Server struct {
	svc     *catalog.Service
	log     *slog.Logger
	in      io.Reader
	out     io.Writer
	version string
}

// New membuat MCP server.
func New(svc *catalog.Service, log *slog.Logger, in io.Reader, out io.Writer, version string) *Server {
	if log == nil {
		log = slog.Default()
	}
	return &Server{svc: svc, log: log, in: in, out: out, version: version}
}

type rpcRequest struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params,omitempty"`
}

type rpcError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
	Data    any    `json:"data,omitempty"`
}

type rpcResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Result  any             `json:"result,omitempty"`
	Error   *rpcError       `json:"error,omitempty"`
}

// Serve membaca pesan sampai EOF atau context dibatalkan.
func (s *Server) Serve(ctx context.Context) error {
	dec := json.NewDecoder(bufio.NewReader(s.in))
	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		default:
		}

		var req rpcRequest
		if err := dec.Decode(&req); err != nil {
			if err == io.EOF {
				return nil
			}
			// Kirim parse error lalu lanjut; satu pesan rusak tidak mematikan server.
			s.write(rpcResponse{JSONRPC: "2.0", Error: &rpcError{Code: -32700, Message: "parse error"}})
			continue
		}
		if isNotification(req.ID) {
			// notifications/initialized dan sejenisnya tidak perlu balasan.
			continue
		}
		result, rerr := s.dispatch(ctx, req)
		resp := rpcResponse{JSONRPC: "2.0", ID: req.ID}
		if rerr != nil {
			resp.Error = rerr
		} else {
			resp.Result = result
		}
		s.write(resp)
	}
}

func (s *Server) dispatch(ctx context.Context, req rpcRequest) (any, *rpcError) {
	switch req.Method {
	case "initialize":
		return s.initialize(), nil
	case "ping":
		return map[string]any{}, nil
	case "tools/list":
		return map[string]any{"tools": toolDefinitions()}, nil
	case "tools/call":
		return s.callTool(ctx, req.Params)
	case "resources/list":
		return map[string]any{"resources": s.resourceList()}, nil
	case "resources/templates/list":
		return map[string]any{"resourceTemplates": s.resourceTemplates()}, nil
	case "resources/read":
		return s.readResource(ctx, req.Params)
	default:
		return nil, &rpcError{Code: -32601, Message: "method tidak dikenal: " + req.Method}
	}
}

func (s *Server) initialize() map[string]any {
	return map[string]any{
		"protocolVersion": protocolVersion,
		"serverInfo": map[string]any{
			"name":    "reven-catalog",
			"version": s.version,
		},
		"capabilities": map[string]any{
			"tools":     map[string]any{"listChanged": false},
			"resources": map[string]any{"subscribe": false, "listChanged": false},
		},
		"instructions": "Katalog publik Reven Leather. Gunakan catalog_search untuk mencari produk, " +
			"product_get untuk detail, category_list untuk daftar kategori, dan catalog_stats untuk " +
			"validasi hasil pemetaan data (jumlah produk, harga, produk tanpa gambar). " +
			"Semua harga dalam rupiah utuh.",
	}
}

// callTool menjalankan tool dan membungkus hasil/kesalahan sebagai content MCP.
func (s *Server) callTool(ctx context.Context, raw json.RawMessage) (any, *rpcError) {
	var params struct {
		Name      string          `json:"name"`
		Arguments json.RawMessage `json:"arguments"`
	}
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &params); err != nil {
			return nil, &rpcError{Code: -32602, Message: "params tools/call tidak valid"}
		}
	}
	text, isErr := s.runTool(ctx, params.Name, params.Arguments)
	return map[string]any{
		"content": []map[string]any{{"type": "text", "text": text}},
		"isError": isErr,
	}, nil
}

// write mengirim satu response JSON diikuti newline.
func (s *Server) write(resp rpcResponse) {
	data, err := json.Marshal(resp)
	if err != nil {
		s.log.Error("gagal encode response MCP", "error", err)
		return
	}
	if _, err := fmt.Fprintf(s.out, "%s\n", data); err != nil {
		s.log.Error("gagal menulis response MCP", "error", err)
	}
}

func isNotification(id json.RawMessage) bool {
	trimmed := strings.TrimSpace(string(id))
	return trimmed == "" || trimmed == "null"
}
