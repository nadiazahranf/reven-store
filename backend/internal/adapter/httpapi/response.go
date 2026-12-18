package httpapi

import (
	"encoding/json"
	"log/slog"
	"net/http"
)

// ErrorPayload adalah bentuk error yang stabil untuk klien.
type ErrorPayload struct {
	Code    string         `json:"code"`
	Message string         `json:"message"`
	Details map[string]any `json:"details,omitempty"`
}

type errorEnvelope struct {
	Error     ErrorPayload `json:"error"`
	RequestID string       `json:"request_id,omitempty"`
}

// listMeta adalah metadata pagination pada response list.
type listMeta struct {
	Page       int    `json:"page"`
	PageSize   int    `json:"page_size"`
	Total      int    `json:"total"`
	TotalPages int    `json:"total_pages"`
	Sort       string `json:"sort,omitempty"`
	Category   string `json:"category,omitempty"`
	Query      string `json:"q,omitempty"`
}

type listEnvelope struct {
	Data any      `json:"data"`
	Meta listMeta `json:"meta"`
}

type dataEnvelope struct {
	Data any `json:"data"`
}

// writeJSON menulis response JSON dengan header yang konsisten.
func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if payload == nil {
		return
	}
	if err := json.NewEncoder(w).Encode(payload); err != nil {
		// Header sudah terkirim; tidak ada yang bisa dilakukan selain log.
		slog.Error("gagal encode response", "error", err)
	}
}

// writeError memetakan error domain ke response HTTP.
// Parameter log boleh nil (memakai slog.Default()).
func writeError(w http.ResponseWriter, r *http.Request, log *slog.Logger, err error) {
	code, status, msg, details := classifyError(err)
	if status >= http.StatusInternalServerError {
		loggerFor(log, r.Context()).Error("request gagal", "error", err,
			"method", r.Method, "path", r.URL.Path)
	}
	writeJSON(w, status, errorEnvelope{
		Error:     ErrorPayload{Code: code, Message: msg, Details: details},
		RequestID: requestIDFrom(r.Context()),
	})
}
