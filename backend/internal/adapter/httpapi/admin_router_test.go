package httpapi

import (
	"bytes"
	"encoding/json"
	"io"
	"log/slog"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	"golang.org/x/crypto/bcrypt"

	"github.com/reven-store/backend/internal/adapter/storage/jsonrepo"
	"github.com/reven-store/backend/internal/adapter/storage/localmedia"
	"github.com/reven-store/backend/internal/adapter/storage/memory"
	adminuc "github.com/reven-store/backend/internal/usecase/admin"
	"github.com/reven-store/backend/internal/usecase/auth"
	"github.com/reven-store/backend/internal/usecase/catalog"
)

const adminTestSeed = `{
  "source": "https://example.test",
  "categories": [
    {"slug": "dompet", "name": "Dompet"},
    {"slug": "tas", "name": "Tas"}
  ],
  "products": [
    {
      "slug": "wallet-a", "sku": "SKU-A", "name": "Wallet A",
      "description": "dompet", "category": "dompet", "categories": ["dompet"],
      "price": 100000, "compare_at_price": 120000, "currency": "IDR",
      "stock_status": "in_stock", "image_url": "https://img.example/a.jpg",
      "source_url": "https://example.test/a", "updated_at": "2026-01-01T00:00:00Z"
    },
    {
      "slug": "bag-b", "sku": "SKU-B", "name": "Bag B",
      "description": "tas", "category": "tas", "categories": ["tas"],
      "price": 200000, "compare_at_price": 0, "currency": "IDR",
      "stock_status": "in_stock", "image_url": "https://img.example/b.jpg",
      "source_url": "https://example.test/b", "updated_at": "2026-01-02T00:00:00Z"
    }
  ]
}`

const adminTestPassword = "rahasia-admin"

func newAdminTestRouter(t *testing.T, disableAdmin bool) (h http.Handler, storePath string, hash string) {
	t.Helper()
	dir := t.TempDir()
	seedPath := filepath.Join(dir, "catalog.json")
	storePath = filepath.Join(dir, "catalog.local.json")
	if err := os.WriteFile(seedPath, []byte(adminTestSeed), 0o644); err != nil {
		t.Fatal(err)
	}
	repo, err := jsonrepo.Open(seedPath, storePath)
	if err != nil {
		t.Fatalf("jsonrepo.Open: %v", err)
	}
	pwHash, err := bcrypt.GenerateFromPassword([]byte(adminTestPassword), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	hash = string(pwHash)
	mediaStore, err := localmedia.New(filepath.Join(dir, "uploads"), "")
	if err != nil {
		t.Fatalf("localmedia.New: %v", err)
	}

	var adminOpts *AdminOptions
	if !disableAdmin {
		authSvc, err := auth.NewService("admin@example.com", hash, memory.NewSessionRepository(), time.Hour)
		if err != nil {
			t.Fatalf("auth.NewService: %v", err)
		}
		adminOpts = &AdminOptions{
			Auth:       authSvc,
			Products:   adminuc.NewProductService(repo),
			Media:      adminuc.NewMediaService(mediaStore),
			Origins:    []string{"http://localhost:5173"},
			SessionTTL: time.Hour,
		}
	}
	h = New(catalog.NewService(repo), Options{
		Logger:      slog.New(slog.NewTextHandler(io.Discard, nil)),
		Version:     "test",
		CORSOrigins: []string{"http://localhost:5173"},
		StorageName: "json",
		Admin:       adminOpts,
		Uploads:     mediaStore.FileHandler(),
	})
	return h, storePath, hash
}

func adminReq(t *testing.T, h http.Handler, method, target, body string, headers map[string]string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, target, strings.NewReader(body))
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func loginCookie(t *testing.T, h http.Handler) string {
	t.Helper()
	rec := adminReq(t, h, http.MethodPost, "/api/admin/login",
		`{"email":"admin@example.com","password":"`+adminTestPassword+`"}`, nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("login status = %d: %s", rec.Code, rec.Body.String())
	}
	for _, c := range rec.Result().Cookies() {
		if c.Name == adminCookieName {
			return c.Name + "=" + c.Value
		}
	}
	t.Fatal("cookie sesi tidak ditemukan")
	return ""
}

func productBody(overrides map[string]any) string {
	body := map[string]any{
		"slug":             "produk-baru",
		"sku":              "SKU-NEW",
		"name":             "Produk Baru",
		"description":      "deskripsi produk",
		"category_slug":    "dompet",
		"price":            75000,
		"compare_at_price": 0,
		"currency":         "IDR",
		"stock_status":     "in_stock",
		"status":           "draft",
		"is_featured":      false,
		"image_url":        "https://img.example/new.jpg",
		"source_url":       "",
	}
	for k, v := range overrides {
		if v == nil {
			delete(body, k)
			continue
		}
		body[k] = v
	}
	raw, _ := json.Marshal(body)
	return string(raw)
}

func TestAdminDisabledReturns503(t *testing.T) {
	h, _, _ := newAdminTestRouter(t, true)
	rec := adminReq(t, h, http.MethodPost, "/api/admin/login",
		`{"email":"admin@example.com","password":"x"}`, nil)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, ingin 503", rec.Code)
	}
	body := decode(t, rec)
	if body["error"].(map[string]any)["code"] != "admin_disabled" {
		t.Errorf("code = %v", body["error"])
	}
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Errorf("Cache-Control = %q", rec.Header().Get("Cache-Control"))
	}
}

func TestAdminAuthFlow(t *testing.T) {
	h, _, _ := newAdminTestRouter(t, false)

	rec := adminReq(t, h, http.MethodGet, "/api/admin/me", "", nil)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("me tanpa cookie status = %d, ingin 401", rec.Code)
	}
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Errorf("Cache-Control = %q, ingin no-store", rec.Header().Get("Cache-Control"))
	}

	rec = adminReq(t, h, http.MethodPost, "/api/admin/login",
		`{"email":"admin@example.com","password":"salah"}`, nil)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("login salah status = %d, ingin 401", rec.Code)
	}
	if got := decode(t, rec)["error"].(map[string]any)["code"]; got != "invalid_credentials" {
		t.Errorf("code = %v, ingin invalid_credentials", got)
	}

	rec = adminReq(t, h, http.MethodPost, "/api/admin/login",
		`{"email":"ADMIN@example.com","password":"`+adminTestPassword+`"}`, nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("login status = %d: %s", rec.Code, rec.Body.String())
	}
	var cookie *http.Cookie
	for _, c := range rec.Result().Cookies() {
		if c.Name == adminCookieName {
			cookie = c
		}
	}
	if cookie == nil {
		t.Fatal("cookie sesi tidak diset")
	}
	if !cookie.HttpOnly || cookie.Path != "/api/admin" || cookie.SameSite != http.SameSiteLaxMode {
		t.Errorf("atribut cookie salah: %+v", cookie)
	}
	if cookie.Secure {
		t.Error("cookie Secure seharusnya false di luar production")
	}
	cookieHeader := cookie.Name + "=" + cookie.Value

	rec = adminReq(t, h, http.MethodGet, "/api/admin/me", "", map[string]string{"Cookie": cookieHeader})
	if rec.Code != http.StatusOK {
		t.Fatalf("me status = %d: %s", rec.Code, rec.Body.String())
	}
	if got := decode(t, rec)["data"].(map[string]any)["email"]; got != "admin@example.com" {
		t.Errorf("email = %v", got)
	}

	rec = adminReq(t, h, http.MethodPost, "/api/admin/logout", "", map[string]string{"Cookie": cookieHeader})
	if rec.Code != http.StatusNoContent {
		t.Fatalf("logout status = %d: %s", rec.Code, rec.Body.String())
	}
	rec = adminReq(t, h, http.MethodGet, "/api/admin/me", "", map[string]string{"Cookie": cookieHeader})
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("me setelah logout status = %d, ingin 401", rec.Code)
	}
}

func TestAdminProductCRUDAndPublicVisibility(t *testing.T) {
	h, _, _ := newAdminTestRouter(t, false)
	cookie := loginCookie(t, h)
	authHeaders := map[string]string{"Cookie": cookie}

	// Seed: 2 produk published.
	rec := adminReq(t, h, http.MethodGet, "/api/admin/products", "", authHeaders)
	if rec.Code != http.StatusOK {
		t.Fatalf("list admin status = %d: %s", rec.Code, rec.Body.String())
	}
	body := decode(t, rec)
	if body["meta"].(map[string]any)["total"].(float64) != 2 {
		t.Fatalf("total awal = %v", body["meta"])
	}
	seedItems := body["data"].([]any)
	var walletID float64
	for _, it := range seedItems {
		m := it.(map[string]any)
		if m["slug"] == "wallet-a" {
			walletID = m["id"].(float64)
		}
	}
	if walletID == 0 {
		t.Fatal("ID wallet-a tidak ditemukan")
	}

	// Create draft.
	rec = adminReq(t, h, http.MethodPost, "/api/admin/products", productBody(nil), authHeaders)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create status = %d: %s", rec.Code, rec.Body.String())
	}
	created := decode(t, rec)["data"].(map[string]any)
	newID := int(created["id"].(float64))
	if created["status"] != "draft" || created["id"].(float64) <= 2 {
		t.Errorf("produk baru = %v", created)
	}

	// Produk draft tidak boleh tampil di endpoint publik.
	rec = adminReq(t, h, http.MethodGet, "/api/v1/products", "", nil)
	pub := decode(t, rec)
	if pub["meta"].(map[string]any)["total"].(float64) != 2 {
		t.Errorf("total publik = %v, ingin 2", pub["meta"])
	}
	rec = adminReq(t, h, http.MethodGet, "/api/v1/products/produk-baru", "", nil)
	if rec.Code != http.StatusNotFound {
		t.Errorf("detail publik draft status = %d, ingin 404", rec.Code)
	}
	rec = adminReq(t, h, http.MethodGet, "/api/admin/products?status=draft", "", authHeaders)
	if got := decode(t, rec)["meta"].(map[string]any)["total"].(float64); got != 1 {
		t.Errorf("total draft = %v, ingin 1", got)
	}

	// Validasi: slug duplikat -> 409.
	rec = adminReq(t, h, http.MethodPost, "/api/admin/products", productBody(map[string]any{"slug": "wallet-a", "sku": "SKU-LAIN"}), authHeaders)
	if rec.Code != http.StatusConflict {
		t.Errorf("slug duplikat status = %d, ingin 409: %s", rec.Code, rec.Body.String())
	}
	if code := decode(t, rec)["error"].(map[string]any)["code"]; code != "conflict" {
		t.Errorf("code = %v, ingin conflict", code)
	}

	// Validasi field: harga negatif, status asing, field tak dikenal.
	rec = adminReq(t, h, http.MethodPost, "/api/admin/products", productBody(map[string]any{"slug": "negatif", "price": -1}), authHeaders)
	if rec.Code != http.StatusBadRequest {
		t.Errorf("harga negatif status = %d, ingin 400", rec.Code)
	}
	fields := decode(t, rec)["error"].(map[string]any)["details"].(map[string]any)["fields"].(map[string]any)
	if fields["price"] == nil {
		t.Errorf("details fields tidak menyebut price: %v", fields)
	}
	rec = adminReq(t, h, http.MethodPost, "/api/admin/products", productBody(map[string]any{"slug": "status-asing", "status": "active"}), authHeaders)
	if rec.Code != http.StatusBadRequest {
		t.Errorf("status asing status = %d, ingin 400", rec.Code)
	}
	rec = adminReq(t, h, http.MethodPost, "/api/admin/products", productBody(map[string]any{"slug": "field-asing", "harga_rahasia": 1}), authHeaders)
	if rec.Code != http.StatusBadRequest {
		t.Errorf("field asing status = %d, ingin 400", rec.Code)
	}

	// Slug produk published terkunci; field lain tetap bisa diubah.
	updateBase := map[string]any{
		"slug": "wallet-a", "sku": "SKU-A", "name": "Wallet A", "description": "dompet",
		"category_slug": "dompet", "price": 110000, "compare_at_price": 120000,
		"currency": "IDR", "stock_status": "in_stock", "status": "published",
		"is_featured": true, "image_url": "https://img.example/a.jpg", "source_url": "https://example.test/a",
	}
	updateBase["slug"] = "wallet-baru"
	raw, _ := json.Marshal(updateBase)
	rec = adminReq(t, h, http.MethodPut, "/api/admin/products/"+strconvID(int(walletID)), string(raw), authHeaders)
	if rec.Code != http.StatusBadRequest {
		t.Errorf("ubah slug published status = %d, ingin 400: %s", rec.Code, rec.Body.String())
	}
	updateBase["slug"] = "wallet-a"
	raw, _ = json.Marshal(updateBase)
	rec = adminReq(t, h, http.MethodPut, "/api/admin/products/"+strconvID(int(walletID)), string(raw), authHeaders)
	if rec.Code != http.StatusOK {
		t.Fatalf("update status = %d: %s", rec.Code, rec.Body.String())
	}
	if got := decode(t, rec)["data"].(map[string]any); got["price"].(float64) != 110000 || got["status"] != "published" {
		t.Errorf("hasil update = %v", got)
	}

	// Origin asing pada request tulis ditolak.
	rec = adminReq(t, h, http.MethodPost, "/api/admin/products", productBody(map[string]any{"slug": "origin-asing"}), map[string]string{
		"Cookie": cookie, "Origin": "https://evil.example",
	})
	if rec.Code != http.StatusForbidden {
		t.Errorf("origin asing status = %d, ingin 403: %s", rec.Code, rec.Body.String())
	}
	rec = adminReq(t, h, http.MethodPost, "/api/admin/products", productBody(map[string]any{"slug": "origin-ok", "sku": "SKU-OK"}), map[string]string{
		"Cookie": cookie, "Origin": "http://localhost:5173",
	})
	if rec.Code != http.StatusCreated {
		t.Errorf("origin allowlist status = %d, ingin 201: %s", rec.Code, rec.Body.String())
	}

	// Delete = soft delete (archived), idempoten.
	rec = adminReq(t, h, http.MethodDelete, "/api/admin/products/"+strconvID(newID), "", authHeaders)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("delete status = %d: %s", rec.Code, rec.Body.String())
	}
	rec = adminReq(t, h, http.MethodGet, "/api/admin/products/"+strconvID(newID), "", authHeaders)
	if rec.Code != http.StatusOK || decode(t, rec)["data"].(map[string]any)["status"] != "archived" {
		t.Errorf("produk setelah delete = %d %s", rec.Code, rec.Body.String())
	}
	rec = adminReq(t, h, http.MethodDelete, "/api/admin/products/"+strconvID(newID), "", authHeaders)
	if rec.Code != http.StatusNoContent {
		t.Errorf("delete kedua status = %d, ingin 204", rec.Code)
	}
	rec = adminReq(t, h, http.MethodDelete, "/api/admin/products/999999", "", authHeaders)
	if rec.Code != http.StatusNotFound {
		t.Errorf("delete id tidak ada status = %d, ingin 404", rec.Code)
	}

	// Hapus permanen hanya untuk produk archived dan memakai query permanent=true.
	rec = adminReq(t, h, http.MethodDelete, "/api/admin/products/"+strconvID(int(walletID))+"?permanent=true", "", authHeaders)
	if rec.Code != http.StatusBadRequest {
		t.Errorf("hapus permanen non-archived status = %d, ingin 400: %s", rec.Code, rec.Body.String())
	}
	rec = adminReq(t, h, http.MethodDelete, "/api/admin/products/"+strconvID(newID)+"?permanent=true", "", authHeaders)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("hapus permanen status = %d: %s", rec.Code, rec.Body.String())
	}
	rec = adminReq(t, h, http.MethodGet, "/api/admin/products/"+strconvID(newID), "", authHeaders)
	if rec.Code != http.StatusNotFound {
		t.Errorf("produk setelah hapus permanen status = %d, ingin 404", rec.Code)
	}
	rec = adminReq(t, h, http.MethodDelete, "/api/admin/products/"+strconvID(newID)+"?permanent=true", "", authHeaders)
	if rec.Code != http.StatusNotFound {
		t.Errorf("hapus permanen id tidak ada status = %d, ingin 404", rec.Code)
	}
}

func TestAdminLoginRateLimit(t *testing.T) {
	h, _, _ := newAdminTestRouter(t, false)
	for i := 0; i < loginMaxFailures; i++ {
		rec := adminReq(t, h, http.MethodPost, "/api/admin/login",
			`{"email":"admin@example.com","password":"salah"}`, nil)
		if rec.Code != http.StatusUnauthorized {
			t.Fatalf("percobaan %d status = %d", i+1, rec.Code)
		}
	}
	rec := adminReq(t, h, http.MethodPost, "/api/admin/login",
		`{"email":"admin@example.com","password":"`+adminTestPassword+`"}`, nil)
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("setelah limit status = %d, ingin 429: %s", rec.Code, rec.Body.String())
	}
	if rec.Header().Get("Retry-After") == "" {
		t.Error("Retry-After kosong")
	}
}

func TestAdminImageUploadAndServe(t *testing.T) {
	h, _, _ := newAdminTestRouter(t, false)
	cookie := loginCookie(t, h)
	headers := func(contentType string) map[string]string {
		return map[string]string{
			"Cookie":       cookie,
			"Origin":       "http://localhost:5173",
			"Content-Type": contentType,
		}
	}
	pngData := []byte{0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 'p', 'n', 'g'}

	// Tanpa sesi ditolak.
	body, ct := multipartImageBody(t, "foto.png", pngData)
	rec := adminReq(t, h, http.MethodPost, "/api/admin/uploads/image", body, map[string]string{"Content-Type": ct})
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("upload tanpa cookie status = %d, ingin 401", rec.Code)
	}

	// Origin asing ditolak.
	rec = adminReq(t, h, http.MethodPost, "/api/admin/uploads/image", body, map[string]string{
		"Cookie": cookie, "Origin": "https://evil.example", "Content-Type": ct,
	})
	if rec.Code != http.StatusForbidden {
		t.Fatalf("upload origin asing status = %d, ingin 403", rec.Code)
	}

	// PNG valid tersimpan dan URL-nya dapat diakses publik.
	rec = adminReq(t, h, http.MethodPost, "/api/admin/uploads/image", body, headers(ct))
	if rec.Code != http.StatusCreated {
		t.Fatalf("upload png status = %d: %s", rec.Code, rec.Body.String())
	}
	data := decode(t, rec)["data"].(map[string]any)
	url, _ := data["url"].(string)
	if !strings.HasPrefix(url, "/uploads/") || !strings.HasSuffix(url, ".png") {
		t.Fatalf("url upload = %q", url)
	}
	if data["content_type"] != "image/png" || int(data["size"].(float64)) != len(pngData) {
		t.Errorf("metadata upload = %v", data)
	}
	rec = adminReq(t, h, http.MethodGet, url, "", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET upload status = %d: %s", rec.Code, rec.Body.String())
	}
	if got := rec.Header().Get("Content-Type"); got != "image/png" {
		t.Errorf("Content-Type upload = %q, ingin image/png", got)
	}
	if !strings.Contains(rec.Header().Get("Cache-Control"), "immutable") {
		t.Errorf("Cache-Control upload = %q", rec.Header().Get("Cache-Control"))
	}
	if !bytes.Equal(rec.Body.Bytes(), pngData) {
		t.Errorf("isi file upload berbeda")
	}

	// JPEG dan WebP juga diterima berdasarkan magic bytes.
	for _, tc := range []struct {
		name string
		data []byte
		ext  string
		ct   string
	}{
		{"foto.jpg", []byte{0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10}, ".jpg", "image/jpeg"},
		{"foto.webp", []byte("RIFF\x10\x00\x00\x00WEBPVP8 "), ".webp", "image/webp"},
	} {
		b, contentType := multipartImageBody(t, tc.name, tc.data)
		rec = adminReq(t, h, http.MethodPost, "/api/admin/uploads/image", b, headers(contentType))
		if rec.Code != http.StatusCreated {
			t.Errorf("upload %s status = %d: %s", tc.name, rec.Code, rec.Body.String())
			continue
		}
		got := decode(t, rec)["data"].(map[string]any)
		if !strings.HasSuffix(got["url"].(string), tc.ext) || got["content_type"] != tc.ct {
			t.Errorf("upload %s metadata = %v", tc.name, got)
		}
	}

	// File non-gambar ditolak meskipun bernama .png.
	badBody, badCT := multipartImageBody(t, "palsu.png", []byte("<html>bukan gambar</html>"))
	rec = adminReq(t, h, http.MethodPost, "/api/admin/uploads/image", badBody, headers(badCT))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("upload non-gambar status = %d, ingin 400", rec.Code)
	}
	fields := decode(t, rec)["error"].(map[string]any)["details"].(map[string]any)["fields"].(map[string]any)
	if fields["image"] == nil {
		t.Errorf("error non-gambar tidak menyebut field image: %v", fields)
	}

	// File > 5 MB ditolak.
	large := append([]byte{0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A}, bytes.Repeat([]byte{0}, adminuc.MaxImageUploadBytes)...)
	largeBody, largeCT := multipartImageBody(t, "besar.png", large)
	rec = adminReq(t, h, http.MethodPost, "/api/admin/uploads/image", largeBody, headers(largeCT))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("upload terlalu besar status = %d, ingin 400: %s", rec.Code, rec.Body.String())
	}
	fields = decode(t, rec)["error"].(map[string]any)["details"].(map[string]any)["fields"].(map[string]any)
	if fields["image"] == nil || !strings.Contains(fields["image"].(string), "5 MB") {
		t.Errorf("error ukuran tidak jelas: %v", fields)
	}

	// Nama file asing/traversal tidak dilayani.
	rec = adminReq(t, h, http.MethodGet, "/uploads/..%2Fsecret.png", "", nil)
	if rec.Code != http.StatusNotFound {
		t.Errorf("path traversal upload status = %d, ingin 404", rec.Code)
	}
}

func multipartImageBody(t *testing.T, filename string, data []byte) (string, string) {
	t.Helper()
	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	part, err := mw.CreateFormFile("image", filename)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := part.Write(data); err != nil {
		t.Fatal(err)
	}
	if err := mw.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.String(), mw.FormDataContentType()
}

func strconvID(id int) string { return strconv.Itoa(id) }
