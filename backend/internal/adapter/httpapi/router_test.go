package httpapi

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/reven-store/backend/internal/domain/product"
	"github.com/reven-store/backend/internal/usecase/catalog"
)

// fakeRepo adalah repository in-memory untuk test adapter HTTP.
type fakeRepo struct {
	products []product.Product
	cats     []product.Category
}

func (f *fakeRepo) List(ctx context.Context, filter product.Filter) ([]product.Product, int, error) {
	items := make([]product.Product, 0, len(f.products))
	for _, p := range f.products {
		if filter.Category != "" && p.Category.Slug != filter.Category {
			continue
		}
		if filter.Query != "" && !strings.Contains(strings.ToLower(p.Name), strings.ToLower(filter.Query)) {
			continue
		}
		items = append(items, p)
	}
	total := len(items)
	start := filter.Offset()
	if start > total {
		start = total
	}
	end := start + filter.PageSize
	if end > total {
		end = total
	}
	return items[start:end], total, nil
}

func (f *fakeRepo) GetBySlug(ctx context.Context, slug string) (product.Product, error) {
	for _, p := range f.products {
		if p.Slug == slug {
			return p, nil
		}
	}
	return product.Product{}, product.ErrNotFound
}

func (f *fakeRepo) Related(ctx context.Context, p product.Product, limit int) ([]product.Product, error) {
	out := []product.Product{}
	for _, other := range f.products {
		if other.Slug != p.Slug && other.Category.Slug == p.Category.Slug && len(out) < limit {
			out = append(out, other)
		}
	}
	return out, nil
}

func (f *fakeRepo) Categories(ctx context.Context) ([]product.Category, error) {
	return f.cats, nil
}

func (f *fakeRepo) All(ctx context.Context) ([]product.Product, error) {
	return f.products, nil
}

func newTestRouter(t *testing.T, rateLimit int) http.Handler {
	t.Helper()
	repo := &fakeRepo{
		products: []product.Product{
			{
				Slug: "xavier-wallet", Name: "XAVIER WALLET", SKU: "P-1",
				Category: product.CategoryRef{Slug: "dompet", Name: "Dompet"},
				Price:    154000, CompareAtPrice: 210000, Currency: "IDR",
				StockStatus: product.StockInStock, ImageURL: "https://img.example/1.jpg",
			},
			{
				Slug: "marque-slingbag", Name: "MARQUE SLINGBAG", SKU: "P-2",
				Category: product.CategoryRef{Slug: "tas-slingbag", Name: "Slingbag"},
				Price:    711000, Currency: "IDR",
				StockStatus: product.StockInStock, ImageURL: "https://img.example/2.jpg",
			},
		},
		cats: []product.Category{
			{Slug: "dompet", Name: "Dompet", ProductCount: 1},
			{Slug: "tas-slingbag", Name: "Slingbag", ProductCount: 1},
		},
	}
	return New(catalog.NewService(repo), Options{
		Logger:       slog.New(slog.NewTextHandler(io.Discard, nil)),
		Version:      "test",
		CORSOrigins:  []string{"http://localhost:5173"},
		RateLimitRPS: rateLimit,
		StorageName:  "fake",
	})
}

func do(t *testing.T, router http.Handler, method, target string, headers map[string]string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, target, nil)
	for key, value := range headers {
		req.Header.Set(key, value)
	}
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	return rec
}

func decode(t *testing.T, rec *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("response bukan JSON: %v (%s)", err, rec.Body.String())
	}
	return body
}

func TestHealthz(t *testing.T) {
	router := newTestRouter(t, 0)
	rec := do(t, router, http.MethodGet, "/api/v1/healthz", nil)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, ingin 200", rec.Code)
	}
	if got := rec.Header().Get("X-Request-Id"); got == "" {
		t.Fatal("X-Request-Id kosong")
	}
	body := decode(t, rec)
	data := body["data"].(map[string]any)
	if data["status"] != "ok" {
		t.Errorf("status = %v, ingin ok", data["status"])
	}
}

func TestListProductsPagination(t *testing.T) {
	router := newTestRouter(t, 0)
	rec := do(t, router, http.MethodGet, "/api/v1/products?page_size=1", nil)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, ingin 200: %s", rec.Code, rec.Body.String())
	}
	body := decode(t, rec)
	meta := body["meta"].(map[string]any)
	if meta["total"].(float64) != 2 {
		t.Errorf("total = %v, ingin 2", meta["total"])
	}
	if meta["total_pages"].(float64) != 2 {
		t.Errorf("total_pages = %v, ingin 2", meta["total_pages"])
	}
	if len(body["data"].([]any)) != 1 {
		t.Errorf("jumlah data = %d, ingin 1", len(body["data"].([]any)))
	}
}

func TestListProductsInvalidSort(t *testing.T) {
	router := newTestRouter(t, 0)
	rec := do(t, router, http.MethodGet, "/api/v1/products?sort=termurah", nil)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, ingin 400", rec.Code)
	}
	errBody := decode(t, rec)["error"].(map[string]any)
	if errBody["code"] != "invalid_request" {
		t.Errorf("code = %v, ingin invalid_request", errBody["code"])
	}
}

func TestListProductsUnknownCategory(t *testing.T) {
	router := newTestRouter(t, 0)
	rec := do(t, router, http.MethodGet, "/api/v1/products?category=sepatu", nil)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, ingin 400", rec.Code)
	}
	errBody := decode(t, rec)["error"].(map[string]any)
	if errBody["code"] != "unknown_category" {
		t.Errorf("code = %v, ingin unknown_category", errBody["code"])
	}
}

func TestProductDetail(t *testing.T) {
	router := newTestRouter(t, 0)
	rec := do(t, router, http.MethodGet, "/api/v1/products/xavier-wallet", nil)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, ingin 200: %s", rec.Code, rec.Body.String())
	}
	body := decode(t, rec)["data"].(map[string]any)
	if body["slug"] != "xavier-wallet" {
		t.Errorf("slug = %v", body["slug"])
	}
	if body["discount_percent"].(float64) != 26 {
		t.Errorf("discount_percent = %v, ingin 26", body["discount_percent"])
	}
	if _, ok := body["related"]; !ok {
		t.Error("field related tidak ada")
	}
}

func TestProductNotFound(t *testing.T) {
	router := newTestRouter(t, 0)
	rec := do(t, router, http.MethodGet, "/api/v1/products/tidak-ada", nil)

	if rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d, ingin 404", rec.Code)
	}
	if code := decode(t, rec)["error"].(map[string]any)["code"]; code != "not_found" {
		t.Errorf("code = %v, ingin not_found", code)
	}
}

func TestJSONForUnknownRoute(t *testing.T) {
	router := newTestRouter(t, 0)
	rec := do(t, router, http.MethodGet, "/api/v1/tidak-ada", nil)

	if rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d, ingin 404", rec.Code)
	}
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
		t.Errorf("Content-Type = %q, ingin JSON", ct)
	}
	if code := decode(t, rec)["error"].(map[string]any)["code"]; code != "route_not_found" {
		t.Errorf("code = %v, ingin route_not_found", code)
	}
}

func TestMethodNotAllowed(t *testing.T) {
	router := newTestRouter(t, 0)
	rec := do(t, router, http.MethodPost, "/api/v1/products", nil)

	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("status = %d, ingin 405", rec.Code)
	}
	if code := decode(t, rec)["error"].(map[string]any)["code"]; code != "method_not_allowed" {
		t.Errorf("code = %v, ingin method_not_allowed", code)
	}
}

func TestCORSAllowlist(t *testing.T) {
	router := newTestRouter(t, 0)

	allowed := do(t, router, http.MethodGet, "/api/v1/categories", map[string]string{"Origin": "http://localhost:5173"})
	if got := allowed.Header().Get("Access-Control-Allow-Origin"); got != "http://localhost:5173" {
		t.Errorf("origin diizinkan: header = %q", got)
	}

	blocked := do(t, router, http.MethodGet, "/api/v1/categories", map[string]string{"Origin": "https://jahat.example"})
	if got := blocked.Header().Get("Access-Control-Allow-Origin"); got != "" {
		t.Errorf("origin asing tidak boleh diizinkan, dapat %q", got)
	}
}

func TestRateLimit(t *testing.T) {
	router := newTestRouter(t, 1)

	first := do(t, router, http.MethodGet, "/api/v1/products", nil)
	if first.Code != http.StatusOK {
		t.Fatalf("request pertama = %d, ingin 200", first.Code)
	}

	second := do(t, router, http.MethodGet, "/api/v1/products", nil)
	if second.Code != http.StatusTooManyRequests {
		t.Fatalf("request kedua = %d, ingin 429", second.Code)
	}
	if code := decode(t, second)["error"].(map[string]any)["code"]; code != "rate_limited" {
		t.Errorf("code = %v, ingin rate_limited", code)
	}
}

func TestRequestIDPassthrough(t *testing.T) {
	router := newTestRouter(t, 0)

	valid := do(t, router, http.MethodGet, "/api/v1/healthz", map[string]string{"X-Request-Id": "abc-123"})
	if got := valid.Header().Get("X-Request-Id"); got != "abc-123" {
		t.Errorf("request id = %q, ingin abc-123", got)
	}

	invalid := do(t, router, http.MethodGet, "/api/v1/healthz", map[string]string{"X-Request-Id": "bad id!"})
	if got := invalid.Header().Get("X-Request-Id"); got == "bad id!" || got == "" {
		t.Errorf("request id tidak aman harus diganti, dapat %q", got)
	}
}
