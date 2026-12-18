// Command mcp menjalankan MCP server (stdio) untuk katalog produk.
//
// stdout khusus protokol JSON-RPC; semua log ke stderr.
package main

import (
	"context"
	"fmt"
	"os"
	"os/signal"
	"syscall"

	"github.com/reven-store/backend/internal/adapter/mcp"
	"github.com/reven-store/backend/internal/adapter/storage/jsonrepo"
	"github.com/reven-store/backend/internal/config"
	"github.com/reven-store/backend/internal/platform/logging"
	"github.com/reven-store/backend/internal/usecase/catalog"
)

var version = "dev"

func main() {
	if err := run(); err != nil && err != context.Canceled {
		fmt.Fprintf(os.Stderr, "mcp berhenti: %v\n", err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return fmt.Errorf("config: %w", err)
	}
	log := logging.New(os.Stderr, cfg.SlogLevel(), false)

	repo, err := jsonrepo.New(cfg.CatalogPath)
	if err != nil {
		return fmt.Errorf("katalog: %w", err)
	}
	log.Info("katalog dimuat", "path", cfg.CatalogPath, "products", repo.Len())

	svc := catalog.NewService(repo)
	server := mcp.New(svc, log, os.Stdin, os.Stdout, version)

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	log.Info("mcp server siap (stdio)")
	return server.Serve(ctx)
}
