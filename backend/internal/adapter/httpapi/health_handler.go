package httpapi

import (
	"context"
	"log/slog"
	"net/http"
	"time"
)

// healthHandler melayani liveness dan readiness probe.
type healthHandler struct {
	version   string
	startedAt time.Time
	storage   string
	ready     func(ctx context.Context) error
	log       *slog.Logger
}

type healthPayload struct {
	Status   string `json:"status"`
	Service  string `json:"service"`
	Version  string `json:"version"`
	UptimeS  int64  `json:"uptime_s"`
	Storage  string `json:"storage,omitempty"`
	ErrorMsg string `json:"error,omitempty"`
}

// live menangani GET /api/v1/healthz — selalu 200 bila proses hidup.
func (h *healthHandler) live(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, dataEnvelope{Data: healthPayload{
		Status:  "ok",
		Service: "reven-api",
		Version: h.version,
		UptimeS: int64(time.Since(h.startedAt).Seconds()),
	}})
}

// ready menangani GET /api/v1/readyz — 503 bila storage belum bisa dibaca.
func (h *healthHandler) readyHandler(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()

	if h.ready != nil {
		if err := h.ready(ctx); err != nil {
			loggerFor(h.log, ctx).Warn("readiness gagal", "error", err)
			writeJSON(w, http.StatusServiceUnavailable, errorEnvelope{
				Error: ErrorPayload{
					Code:    "unavailable",
					Message: "storage belum siap",
					Details: map[string]any{"storage": h.storage},
				},
				RequestID: requestIDFrom(ctx),
			})
			return
		}
	}
	writeJSON(w, http.StatusOK, dataEnvelope{Data: healthPayload{
		Status:  "ready",
		Service: "reven-api",
		Version: h.version,
		UptimeS: int64(time.Since(h.startedAt).Seconds()),
		Storage: h.storage,
	}})
}
