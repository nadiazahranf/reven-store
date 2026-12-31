// Package config membaca konfigurasi dari environment (12-factor).
// Tidak ada nilai rahasia sebagai default; semua divalidasi saat startup.
package config

import (
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

// Config adalah konfigurasi proses yang sudah divalidasi.
type Config struct {
	Env               string
	HTTPAddr          string
	ReadTimeout       time.Duration
	WriteTimeout      time.Duration
	ShutdownTimeout   time.Duration
	CORSOrigins       []string
	StorageDriver     string
	CatalogPath       string
	JSONStorePath     string
	DatabaseURL       string
	LogLevel          string
	RateLimitRPS      int
	AdminEmail        string
	AdminPasswordHash string
	AdminSessionTTL   time.Duration
	UploadDir         string
	UploadPublicBase  string
}

// Load membaca environment dan mengembalikan Config yang sudah divalidasi.
func Load() (Config, error) {
	httpAddr, err := resolveHTTPAddr()
	if err != nil {
		return Config{}, err
	}
	catalogPath := env("CATALOG_PATH", defaultCatalogPath())
	cfg := Config{
		Env:               env("APP_ENV", "development"),
		HTTPAddr:          httpAddr,
		ReadTimeout:       duration("HTTP_READ_TIMEOUT", 10*time.Second),
		WriteTimeout:      duration("HTTP_WRITE_TIMEOUT", 20*time.Second),
		ShutdownTimeout:   duration("HTTP_SHUTDOWN_TIMEOUT", 15*time.Second),
		CORSOrigins:       split(env("CORS_ALLOWED_ORIGINS", "http://localhost:5173")),
		StorageDriver:     env("STORAGE_DRIVER", "json"),
		CatalogPath:       catalogPath,
		JSONStorePath:     env("JSON_STORE_PATH", defaultJSONStorePath(catalogPath)),
		DatabaseURL:       os.Getenv("DATABASE_URL"),
		LogLevel:          env("LOG_LEVEL", "info"),
		RateLimitRPS:      integer("RATE_LIMIT_RPS", 20),
		AdminEmail:        env("ADMIN_EMAIL", ""),
		AdminPasswordHash: env("ADMIN_PASSWORD_HASH", ""),
		AdminSessionTTL:   duration("ADMIN_SESSION_TTL", 12*time.Hour),
		UploadDir:         env("UPLOAD_DIR", filepath.Join(filepath.Dir(catalogPath), "uploads")),
		UploadPublicBase:  env("UPLOAD_PUBLIC_BASE_URL", "/uploads"),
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
		if err := validateJSONStorePath(cfg.CatalogPath, cfg.JSONStorePath); err != nil {
			return Config{}, err
		}
	}
	if cfg.RateLimitRPS < 0 {
		return Config{}, fmt.Errorf("RATE_LIMIT_RPS tidak boleh negatif")
	}
	if (cfg.AdminEmail == "") != (cfg.AdminPasswordHash == "") {
		return Config{}, fmt.Errorf("ADMIN_EMAIL dan ADMIN_PASSWORD_HASH harus diisi bersamaan")
	}
	if cfg.AdminEmail == "" && cfg.IsProduction() {
		return Config{}, fmt.Errorf("ADMIN_EMAIL dan ADMIN_PASSWORD_HASH wajib diisi di production")
	}
	return cfg, nil
}

// AdminEnabled melaporkan apakah kredensial admin dikonfigurasi.
func (c Config) AdminEnabled() bool { return c.AdminEmail != "" && c.AdminPasswordHash != "" }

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

// resolveHTTPAddr memilih alamat listen: HTTP_ADDR bila diisi, lalu PORT
// (umum di Railway/Render/Fly/Hugging Face Spaces), lalu default :8080.
func resolveHTTPAddr() (string, error) {
	if v := strings.TrimSpace(os.Getenv("HTTP_ADDR")); v != "" {
		return v, nil
	}
	if raw := strings.TrimSpace(os.Getenv("PORT")); raw != "" {
		port, err := strconv.Atoi(raw)
		if err != nil || port < 1 || port > 65535 {
			return "", fmt.Errorf("PORT %q tidak valid (harus angka 1-65535)", raw)
		}
		return ":" + raw, nil
	}
	return ":8080", nil
}

func defaultCatalogPath() string {
	// Mendukung menjalankan binary dari root repo maupun dari backend/.
	if _, err := os.Stat("data/catalog.json"); err == nil {
		return "data/catalog.json"
	}
	return "../data/catalog.json"
}

func defaultJSONStorePath(catalogPath string) string {
	return filepath.Join(filepath.Dir(catalogPath), "catalog.local.json")
}

func validateJSONStorePath(catalogPath, storePath string) error {
	if strings.TrimSpace(storePath) == "" {
		return fmt.Errorf("JSON_STORE_PATH tidak boleh kosong")
	}
	absCatalog, err := filepath.Abs(catalogPath)
	if err != nil {
		return fmt.Errorf("resolve CATALOG_PATH: %w", err)
	}
	absStore, err := filepath.Abs(storePath)
	if err != nil {
		return fmt.Errorf("resolve JSON_STORE_PATH: %w", err)
	}
	if absCatalog == absStore {
		return fmt.Errorf("JSON_STORE_PATH tidak boleh sama dengan CATALOG_PATH")
	}
	dir := filepath.Dir(storePath)
	if info, statErr := os.Stat(dir); statErr != nil || !info.IsDir() {
		if statErr != nil {
			return fmt.Errorf("folder JSON_STORE_PATH %q tidak bisa dibaca: %w", dir, statErr)
		}
		return fmt.Errorf("folder JSON_STORE_PATH %q bukan direktori", dir)
	}
	return nil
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
