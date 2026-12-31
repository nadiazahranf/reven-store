package httpapi

import (
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/reven-store/backend/internal/usecase/catalog"
)

func TestOriginMatcherExactAndWildcard(t *testing.T) {
	matcher := newOriginMatcher([]string{
		"https://reven.store",
		"https://*.reven-store.pages.dev",
		"http://localhost:5173",
	})

	allowed := []string{
		"https://reven.store",
		"https://abc123.reven-store.pages.dev",
		"https://branch.feature.reven-store.pages.dev",
		"http://localhost:5173",
	}
	for _, origin := range allowed {
		if !matcher.allows(origin) {
			t.Errorf("origin %q seharusnya diizinkan", origin)
		}
	}

	blocked := []string{
		"",
		"https://evil.example",
		"https://reven-store.pages.dev",
		"http://abc123.reven-store.pages.dev",
		"https://evil-reven-store.pages.dev",
		"https://reven-store.pages.dev.evil.example",
		"https://user@abc123.reven-store.pages.dev",
		"https://abc123.reven-store.pages.dev/path",
		"https://abc123.reven-store.pages.dev:8443",
		"https://*.reven-store.pages.dev",
	}
	for _, origin := range blocked {
		if matcher.allows(origin) {
			t.Errorf("origin %q seharusnya ditolak", origin)
		}
	}
}

func TestCORSWildcardPreviewOrigin(t *testing.T) {
	router := New(catalog.NewService(&fakeRepo{}), Options{
		Logger:      slog.New(slog.NewTextHandler(io.Discard, nil)),
		Version:     "test",
		CORSOrigins: []string{"https://*.reven-store.pages.dev"},
	})

	preview := "https://feature-123.reven-store.pages.dev"
	rec := do(t, router, http.MethodOptions, "/api/v1/categories", map[string]string{
		"Origin":                        preview,
		"Access-Control-Request-Method": http.MethodGet,
	})
	if rec.Code != http.StatusNoContent {
		t.Fatalf("preflight status = %d, ingin 204", rec.Code)
	}
	if got := rec.Header().Get("Access-Control-Allow-Origin"); got != preview {
		t.Errorf("Access-Control-Allow-Origin = %q, ingin %q", got, preview)
	}
	if got := rec.Header().Get("Access-Control-Allow-Credentials"); got != "true" {
		t.Errorf("Access-Control-Allow-Credentials = %q, ingin true", got)
	}
	if got := rec.Header().Get("Vary"); got != "Origin" {
		t.Errorf("Vary = %q, ingin Origin", got)
	}

	blocked := do(t, router, http.MethodGet, "/api/v1/categories", map[string]string{
		"Origin": "https://evil.example",
	})
	if got := blocked.Header().Get("Access-Control-Allow-Origin"); got != "" {
		t.Errorf("origin asing tidak boleh diizinkan, dapat %q", got)
	}
}

func TestAdminCheckOriginWildcardPreview(t *testing.T) {
	admin := newAdminAPI(&AdminOptions{
		Origins: []string{"https://*.reven-store.pages.dev"},
	}, slog.New(slog.NewTextHandler(io.Discard, nil)))

	req := httptest.NewRequest(http.MethodPost, "https://api.example.test/api/admin/products", nil)
	req.Header.Set("Origin", "https://preview-abc.reven-store.pages.dev")
	rec := httptest.NewRecorder()
	if !admin.checkOrigin(rec, req) {
		t.Fatalf("origin preview seharusnya diizinkan, status = %d", rec.Code)
	}

	req = httptest.NewRequest(http.MethodPost, "https://api.example.test/api/admin/products", nil)
	req.Header.Set("Origin", "https://evil.example")
	rec = httptest.NewRecorder()
	if admin.checkOrigin(rec, req) {
		t.Fatal("origin asing seharusnya ditolak")
	}
	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, ingin 403", rec.Code)
	}
}
