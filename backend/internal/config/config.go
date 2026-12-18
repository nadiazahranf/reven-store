// Package config membaca konfigurasi dari environment (12-factor).
// Tidak ada nilai rahasia sebagai default; semua divalidasi saat startup.
package config

import (
	"fmt"
	"log/slog"
	"os"
	"strconv"
	"strings"
	"time"
)

// Config adalah konfigurasi proses yang sudah divalidasi.
type Config struct {
	Env             string
	HTTPAddr        string
	ReadTimeout     time.Duration
	WriteTimeout    time.Duration
	ShutdownTimeout time.Duration
	CORSOrigins     []string
	StorageDriver   string
	CatalogPath     string
	DatabaseURL     string
	LogLevel        string
	RateLimitRPS    int
}

// Load membaca environment dan mengembalikan Config yang sudah divalidasi.
func Load() (Config, error) {
	cfg := Config{
		Env:             env("APP_ENV", "development"),
		HTTPAddr:        env("HTTP_ADDR", ":8080"),
		ReadTimeout:     duration("HTTP_READ_TIMEOUT", 10*time.Second),
		WriteTimeout:    duration("HTTP_WRITE_TIMEOUT", 20*time.Second),
		ShutdownTimeout: duration("HTTP_SHUTDOWN_TIMEOUT", 15*time.Second),
		CORSOrigins:     split(env("CORS_ALLOWED_ORIGINS", "http://localhost:5173")),
		StorageDriver:   env("STORAGE_DRIVER", "json"),
		CatalogPath:     env("CATALOG_PATH", defaultCatalogPath()),
		DatabaseURL:     os.Getenv("DATABASE_URL"),
		LogLevel:        env("LOG_LEVEL", "info"),
		RateLimitRPS:    integer("RATE_LIMIT_RPS", 20),
	}

	switch cfg.StorageDriver {
	case "json", "postgres":
	default:
		return Config{}, fmt.Errorf("STORAGE_DRIVER %q tidak dikenal (pakai json atau postgres)", cfg.StorageDriver)
	}
	if cfg.StorageDriver == "postgres" && cfg.DatabaseURL == "" {
		return Config{}, fmt.Errorf("DATABASE_URL wajib diisi bila STORAGE_DRIVER=postgres")
	}
	if cfg.StorageDriver == "json" {
		if _, err := os.Stat(cfg.CatalogPath); err != nil {
			return Config{}, fmt.Errorf("CATALOG_PATH %q tidak bisa dibaca: %w", cfg.CatalogPath, err)
		}
	}
	if cfg.RateLimitRPS < 0 {
		return Config{}, fmt.Errorf("RATE_LIMIT_RPS tidak boleh negatif")
	}
	return cfg, nil
}

// SlogLevel menerjemahkan LOG_LEVEL menjadi slog.Level.
func (c Config) SlogLevel() slog.Level {
	switch strings.ToLower(c.LogLevel) {
	case "debug":
		return slog.LevelDebug
	case "warn":
		return slog.LevelWarn
	case "error":
		return slog.LevelError
	default:
		return slog.LevelInfo
	}
}

// IsProduction melaporkan apakah proses berjalan di production.
func (c Config) IsProduction() bool { return c.Env == "production" }

func defaultCatalogPath() string {
	// Mendukung menjalankan binary dari root repo maupun dari backend/.
	if _, err := os.Stat("data/catalog.json"); err == nil {
		return "data/catalog.json"
	}
	return "../data/catalog.json"
}

func env(key, fallback string) string {
	if v, ok := os.LookupEnv(key); ok && strings.TrimSpace(v) != "" {
		return strings.TrimSpace(v)
	}
	return fallback
}

func duration(key string, fallback time.Duration) time.Duration {
	raw, ok := os.LookupEnv(key)
	if !ok || strings.TrimSpace(raw) == "" {
		return fallback
	}
	d, err := time.ParseDuration(strings.TrimSpace(raw))
	if err != nil || d <= 0 {
		return fallback
	}
	return d
}

func integer(key string, fallback int) int {
	raw, ok := os.LookupEnv(key)
	if !ok || strings.TrimSpace(raw) == "" {
		return fallback
	}
	n, err := strconv.Atoi(strings.TrimSpace(raw))
	if err != nil {
		return fallback
	}
	return n
}

func split(raw string) []string {
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return out
}
