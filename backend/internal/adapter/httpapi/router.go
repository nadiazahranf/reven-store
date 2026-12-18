package httpapi

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"github.com/reven-store/backend/internal/usecase/catalog"
)

// Options adalah dependency dan pengaturan HTTP yang diberikan composition root.
type Options struct {
	Logger         *slog.Logger
	Version        string
	CORSOrigins    []string
	RateLimitRPS   int
	RequestTimeout time.Duration
	StorageName    string
	Ready          func(ctx context.Context) error
}

// New merakit router beserta middleware. Router hanya tahu usecase, tidak tahu storage.
func New(svc *catalog.Service, opts Options) http.Handler {
	log := opts.Logger
	if log == nil {
		log = slog.Default()
	}
	timeout := opts.RequestTimeout
	if timeout <= 0 {
		timeout = 10 * time.Second
	}

	products := &productHandler{svc: svc, log: log}
	categories := &categoryHandler{svc: svc, log: log}
	health := &healthHandler{
		version:   opts.Version,
		startedAt: time.Now(),
		storage:   opts.StorageName,
		ready:     opts.Ready,
		log:       log,
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/v1/healthz", health.live)
	mux.HandleFunc("GET /api/v1/readyz", health.readyHandler)
	mux.HandleFunc("GET /api/v1/categories", categories.list)
	mux.HandleFunc("GET /api/v1/products", products.list)
	mux.HandleFunc("GET /api/v1/products/{slug}", products.detail)

	return chain(mux,
		withRecover(log),
		withRequestID,
		withSecurityHeaders,
		withAccessLog(log),
		withCORS(opts.CORSOrigins),
		withRateLimit(opts.RateLimitRPS),
		withTimeout(timeout),
		withJSONNotFound,
	)
}
