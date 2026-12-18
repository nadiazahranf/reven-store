package mcp

import (
	"context"
	"encoding/json"
	"strings"
	"time"

	"github.com/reven-store/backend/internal/domain/product"
)

const (
	uriSummary  = "reven://catalog/summary"
	uriProducts = "reven://catalog/products"
	uriProduct  = "reven://catalog/product/"
)

// resourceList mengembalikan resource statis yang selalu tersedia.
func (s *Server) resourceList() []map[string]any {
	return []map[string]any{
		{
			"uri":         uriSummary,
			"name":        "Ringkasan katalog",
			"description": "Statistik katalog dan kategori beserta rentang harga.",
			"mimeType":    "application/json",
		},
		{
			"uri":         uriProducts,
			"name":        "Seluruh produk",
			"description": "Semua produk katalog (83 produk) dalam bentuk JSON.",
			"mimeType":    "application/json",
		},
	}
}

// resourceTemplates mengembalikan template resource per produk.
func (s *Server) resourceTemplates() []map[string]any {
	return []map[string]any{
		{
			"uriTemplate": uriProduct + "{slug}",
			"name":        "Detail produk",
			"description": "Detail satu produk berdasarkan slug.",
			"mimeType":    "application/json",
		},
	}
}

// readResource menangani resources/read.
func (s *Server) readResource(ctx context.Context, raw json.RawMessage) (any, *rpcError) {
	var params struct {
		URI string `json:"uri"`
	}
	if err := json.Unmarshal(raw, &params); err != nil || params.URI == "" {
		return nil, &rpcError{Code: -32602, Message: "params resources/read tidak valid"}
	}

	switch {
	case params.URI == uriSummary:
		payload, err := s.summaryPayload(ctx)
		if err != nil {
			return nil, &rpcError{Code: -32603, Message: friendlyError(err)}
		}
		return contents(params.URI, payload), nil

	case params.URI == uriProducts:
		items, err := s.svc.AllProducts(ctx)
		if err != nil {
			return nil, &rpcError{Code: -32603, Message: friendlyError(err)}
		}
		return contents(params.URI, map[string]any{
			"count":    len(items),
			"products": toViews(items),
		}), nil

	case strings.HasPrefix(params.URI, uriProduct):
		slug := strings.TrimPrefix(params.URI, uriProduct)
		p, related, err := s.svc.GetProduct(ctx, slug)
		if err != nil {
			return nil, &rpcError{Code: -32602, Message: friendlyError(err)}
		}
		return contents(params.URI, map[string]any{
			"product": toView(p),
			"related": toViews(related),
		}), nil

	default:
		return nil, &rpcError{Code: -32602, Message: "resource tidak dikenal: " + params.URI}
	}
}

// summaryPayload menyusun ringkasan katalog untuk resource summary.
func (s *Server) summaryPayload(ctx context.Context) (map[string]any, error) {
	cats, err := s.svc.Categories(ctx)
	if err != nil {
		return nil, err
	}
	st, err := s.svc.Stats(ctx)
	if err != nil {
		return nil, err
	}
	views := make([]categoryView, 0, len(cats))
	for _, c := range cats {
		v := categoryView{Slug: c.Slug, Name: c.Name, ProductCount: c.ProductCount}
		if r, ok := st.RangeByCategory[c.Slug]; ok {
			v.PriceMin, v.PriceMax = r.Min, r.Max
			v.PriceMinText = product.FormatRupiah(r.Min)
			v.PriceMaxText = product.FormatRupiah(r.Max)
		}
		views = append(views, v)
	}
	return map[string]any{
		"generated_at":        time.Now().UTC().Format(time.RFC3339),
		"total_products":      st.Total,
		"discounted_products": st.Discounted,
		"out_of_stock":        st.OutOfStock,
		"missing_image":       st.MissingImage,
		"price_min_display":   product.FormatRupiah(st.PriceMin),
		"price_max_display":   product.FormatRupiah(st.PriceMax),
		"price_avg_display":   product.FormatRupiah(st.PriceAvg),
		"categories":          views,
	}, nil
}

// contents membungkus payload JSON menjadi bentuk contents MCP.
func contents(uri string, payload any) map[string]any {
	b, err := json.Marshal(payload)
	if err != nil {
		b = []byte(`{"error":"gagal encode resource"}`)
	}
	return map[string]any{
		"contents": []map[string]any{{
			"uri":      uri,
			"mimeType": "application/json",
			"text":     string(b),
		}},
	}
}
