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
	Admin          *AdminOptions
	Uploads        http.Handler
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
	if opts.Uploads != nil {
		mux.Handle("GET /uploads/{name}", opts.Uploads)
	}

	admin := newAdminAPI(opts.Admin, log)
	adminMux := http.NewServeMux()
	adminMux.HandleFunc("POST /api/admin/login", admin.login)
	adminMux.HandleFunc("POST /api/admin/logout", admin.logout)
	adminMux.Handle("GET /api/admin/me", admin.protect(admin.me))
	adminMux.Handle("GET /api/admin/products", admin.protect(admin.listProducts))
	adminMux.Handle("POST /api/admin/products", admin.protectWrite(admin.createProduct))
	adminMux.Handle("GET /api/admin/products/{id}", admin.protect(admin.getProduct))
	adminMux.Handle("PUT /api/admin/products/{id}", admin.protectWrite(admin.updateProduct))
	adminMux.Handle("DELETE /api/admin/products/{id}", admin.protectWrite(admin.archiveProduct))
	adminMux.Handle("POST /api/admin/uploads/image", admin.protectWrite(admin.uploadImage))
	mux.Handle("/api/admin/", admin.withNoStore(adminMux))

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
