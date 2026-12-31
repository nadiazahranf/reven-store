package config

import (
	"os"
	"path/filepath"
	"testing"
)

func TestResolveHTTPAddr(t *testing.T) {
	cases := []struct {
		name     string
		httpAddr string
		port     string
		want     string
	}{
		{name: "default", want: ":8080"},
		{name: "PORT platform", port: "9090", want: ":9090"},
		{name: "HTTP_ADDR menang", httpAddr: ":7000", port: "9090", want: ":7000"},
		{name: "nilai kosong diabaikan", httpAddr: "  ", port: " 8081 ", want: ":8081"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Setenv("HTTP_ADDR", tc.httpAddr)
			t.Setenv("PORT", tc.port)
			got, err := resolveHTTPAddr()
			if err != nil {
				t.Fatalf("resolveHTTPAddr error: %v", err)
			}
			if got != tc.want {
				t.Fatalf("resolveHTTPAddr = %q, ingin %q", got, tc.want)
			}
		})
	}
}

func TestResolveHTTPAddrInvalidPort(t *testing.T) {
	for _, port := range []string{"abc", "0", "70000"} {
		t.Run(port, func(t *testing.T) {
			t.Setenv("HTTP_ADDR", "")
			t.Setenv("PORT", port)
			if _, err := resolveHTTPAddr(); err == nil {
				t.Fatalf("PORT %q seharusnya ditolak", port)
			}
		})
	}
}

func TestLoadReadsPORTFallback(t *testing.T) {
	dir := t.TempDir()
	catalogPath := filepath.Join(dir, "catalog.json")
	if err := os.WriteFile(catalogPath, []byte(`{"products":[],"categories":[]}`), 0o644); err != nil {
		t.Fatal(err)
	}
	t.Setenv("APP_ENV", "development")
	t.Setenv("HTTP_ADDR", "")
	t.Setenv("PORT", "9191")
	t.Setenv("CATALOG_PATH", catalogPath)
	t.Setenv("JSON_STORE_PATH", filepath.Join(dir, "catalog.local.json"))
	t.Setenv("STORAGE_DRIVER", "json")
	t.Setenv("ADMIN_EMAIL", "")
	t.Setenv("ADMIN_PASSWORD_HASH", "")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load error: %v", err)
	}
	if cfg.HTTPAddr != ":9191" {
		t.Fatalf("HTTPAddr = %q, ingin :9191", cfg.HTTPAddr)
	}
}
