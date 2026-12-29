// Command api menjalankan REST API katalog.
package main

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"github.com/reven-store/backend/internal/adapter/httpapi"
	"github.com/reven-store/backend/internal/adapter/storage/jsonrepo"
	"github.com/reven-store/backend/internal/adapter/storage/localmedia"
	"github.com/reven-store/backend/internal/adapter/storage/memory"
	"github.com/reven-store/backend/internal/config"
	"github.com/reven-store/backend/internal/platform/httpserver"
	"github.com/reven-store/backend/internal/platform/logging"
	adminuc "github.com/reven-store/backend/internal/usecase/admin"
	"github.com/reven-store/backend/internal/usecase/auth"
	"github.com/reven-store/backend/internal/usecase/catalog"
)

// version diisi saat build: -ldflags "-X main.version=$(git describe --tags)".
var version = "dev"

// closeableRepo adalah repository yang perlu ditutup saat proses berhenti.
// Satu adapter storage mengimplementasikan port publik dan port admin.
type closeableRepo interface {
	catalog.ProductRepository
	adminuc.ProductRepository
	Close() error
}

func main() {
	if err := run(); err != nil {
		slog.Error("api berhenti", "error", err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return fmt.Errorf("config: %w", err)
	}
	log := logging.New(os.Stdout, cfg.SlogLevel(), cfg.IsProduction())
	slog.SetDefault(log)

	repo, closeRepo, err := buildRepository(cfg, log)
	if err != nil {
		return err
	}
	defer closeRepo()

	svc := catalog.NewService(repo)

	mediaStore, err := localmedia.New(cfg.UploadDir, cfg.UploadPublicBase)
	if err != nil {
		return fmt.Errorf("media lokal: %w", err)
	}
	log.Info("media upload siap", "dir", mediaStore.Dir(), "public_base", cfg.UploadPublicBase)

	var adminOpts *httpapi.AdminOptions
	if cfg.AdminEnabled() {
		authSvc, err := auth.NewService(cfg.AdminEmail, cfg.AdminPasswordHash, memory.NewSessionRepository(), cfg.AdminSessionTTL)
		if err != nil {
			return fmt.Errorf("auth admin: %w", err)
		}
		adminOpts = &httpapi.AdminOptions{
			Auth:          authSvc,
			Products:      adminuc.NewProductService(repo),
			Media:         adminuc.NewMediaService(mediaStore),
			Origins:       cfg.CORSOrigins,
			SessionTTL:    cfg.AdminSessionTTL,
			SecureCookies: cfg.IsProduction(),
		}
		log.Info("fitur admin aktif")
	} else {
		log.Warn("fitur admin nonaktif: ADMIN_EMAIL dan ADMIN_PASSWORD_HASH belum diisi")
	}

	handler := httpapi.New(svc, httpapi.Options{
		Logger:         log,
		Version:        version,
		CORSOrigins:    cfg.CORSOrigins,
		RateLimitRPS:   cfg.RateLimitRPS,
		RequestTimeout: cfg.ReadTimeout,
		StorageName:    cfg.StorageDriver,
		Ready: func(ctx context.Context) error {
			_, err := svc.Categories(ctx)
			return err
		},
		Admin:   adminOpts,
		Uploads: mediaStore.FileHandler(),
	})

	server := httpserver.New(handler, httpserver.Options{
		Addr:            cfg.HTTPAddr,
		ReadTimeout:     cfg.ReadTimeout,
		WriteTimeout:    cfg.WriteTimeout,
		ShutdownTimeout: cfg.ShutdownTimeout,
		Logger:          log,
	})

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	return server.Run(ctx)
}

// buildRepository memilih adapter storage sesuai konfigurasi.
// Adapter postgres hanya ikut dikompilasi dengan build tag `postgres`
// (lihat cmd/api/postgres_enabled.go dan docs/07-runbook.md).
func buildRepository(cfg config.Config, log *slog.Logger) (closeableRepo, func(), error) {
	switch cfg.StorageDriver {
	case "json":
		repo, err := jsonrepo.Open(cfg.CatalogPath, cfg.JSONStorePath)
		if err != nil {
			return nil, func() {}, fmt.Errorf("storage json: %w", err)
		}
		log.Info("storage siap", "driver", "json", "seed", cfg.CatalogPath,
			"store", cfg.JSONStorePath, "products", repo.Len())
		return repo, func() {}, nil
	case "postgres":
		repo, err := newPostgresRepository(cfg.DatabaseURL)
		if err != nil {
			return nil, func() {}, fmt.Errorf("storage postgres: %w", err)
		}
		log.Info("storage siap", "driver", "postgres")
		return repo, func() { _ = repo.Close() }, nil
	default:
		return nil, func() {}, fmt.Errorf("driver storage %q tidak dikenal", cfg.StorageDriver)
	}
}
