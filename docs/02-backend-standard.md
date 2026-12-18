# 02 — Standar Backend (Go)

Melengkapi `01-architecture-standard.md`. Semua contoh di sini adalah bentuk yang
dipakai di `backend/` — bukan ilustrasi fiktif.

## 1. Versi & dependency

- Go **1.22+** (butuh `ServeMux` pattern `GET /path/{param}`).
- Kebijakan dependency: **nol dependency eksternal** untuk core.
  `pgx/v5` hanya dipakai adapter `internal/adapter/storage/postgres` dan hanya
  dikompilasi dengan build tag `postgres`; default build tetap stdlib saja.
- Dilarang: framework web, ORM, library validasi, DI container, `logrus`, `viper`.
  Stdlib sudah cukup dan lebih mudah dirawat.

## 2. Konvensi penamaan

| Hal | Aturan | Contoh |
|-----|--------|--------|
| Package | huruf kecil, satu kata, tanpa underscore | `product`, `catalog`, `httpapi` |
| File | `snake_case.go` | `product_handler.go` |
| Interface | nama benda/perilaku, **tanpa** prefix `I` | `ProductRepository` |
| Implementasi | kata benda konkret di package adapter | `jsonrepo.Repository`, `postgres.Repository` |
| Constructor | `New` di package adapter; `NewService` di usecase | `jsonrepo.New(path)`, `catalog.NewService(repo)` |
| Error sentinel | `ErrXxx` | `ErrNotFound` |
| DTO | suffix `Request`/`Response` | `ProductResponse` |
| Test | `TestXxx_Method_Case` | `TestService_GetProduct_NotFound` |
| Konstanta | `CamelCase` atau `UPPER` untuk enum string | `SortNewest = "newest"` |

## 3. Gaya kode

- `gofmt` wajib, `goimports` untuk urutan import (grup: stdlib, kosong, eksternal).
- Baris ≤ 120 karakter; fungsi ≤ 50 baris; file ≤ 300 baris (kecuali generated/DTO).
- **Return early**, hindari `else` setelah `return`.
- Terima interface, kembalikan struct konkret.
- Pointer hanya bila perlu mutasi atau struct besar; `Product` dikembalikan by value.
- `context.Context` parameter **pertama**, jangan disimpan di struct.
- Tidak ada `init()`, tidak ada variabel global mutable, tidak ada `panic` untuk error
  yang bisa dipulihkan.

## 4. Constructor & wiring

```go
// internal/usecase/catalog/service.go
type Service struct {
    repo  ProductRepository
    clock func() time.Time
}

func NewService(repo ProductRepository) *Service {
    return &Service{repo: repo, clock: time.Now}
}
```

Wiring hanya di `cmd/*/main.go`:

```go
repo, err := jsonrepo.New(cfg.CatalogPath)
svc := catalog.NewService(repo)
handler := httpapi.New(svc, httpapi.Options{...})
```

Tidak ada singleton, tidak ada import antar-adapter. Adapter boleh bergantung pada
`platform/*` (logger, server), tidak sebaliknya.

## 5. Error

```go
// domain/product/errors.go
var (
    ErrNotFound        = errors.New("produk tidak ditemukan")
    ErrInvalidInput    = errors.New("input tidak valid")
    ErrUnknownCategory = errors.New("kategori tidak dikenal")
)
```

- Bungkus dengan konteks: `fmt.Errorf("list products: %w", err)`.
- Cek dengan `errors.Is` / `errors.As`. **Dilarang** membandingkan `err.Error()`.
- Klasifikasi ke HTTP **hanya** di `adapter/httpapi/errors.go`.
- Jangan membuat error sentinel baru di adapter untuk hal yang sudah ada di domain.

## 6. Logging

```go
logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: lvl}))
logger.With("request_id", id).Info("request", "method", m, "path", p, "status", s, "duration_ms", d)
```

- Log = kejadian, bukan jejak debug. Tidak ada `fmt.Println`.
- Level: `Debug` (detail dev), `Info` (lifecycle/request), `Warn` (pulih), `Error` (butuh aksi).
- Jangan log isi body request, token, atau data pribadi.
- Field konsisten: `request_id`, `method`, `path`, `status`, `duration_ms`, `error`.

## 7. Repository port

```go
// internal/usecase/catalog/port.go
type ProductRepository interface {
    List(ctx context.Context, f product.Filter) ([]product.Product, int, error)
    GetBySlug(ctx context.Context, slug string) (product.Product, error)
    Related(ctx context.Context, p product.Product, limit int) ([]product.Product, error)
    Categories(ctx context.Context) ([]product.Category, error)
}
```

Aturan:

- Tidak ada method "generic" (`Find`, `Query`, `Exec`).
- Kembalikan entity domain, bukan row/DTO.
- `List` mengembalikan `total` (bukan menghitung di usecase) agar bisa satu query `COUNT`.
- Adapter menyaring input tidak valid? **Tidak.** Normalisasi ada di usecase; adapter
  menganggap input sudah valid dan tetap memakai parameterized query.

## 8. DTO & JSON

- Struct response terpisah dari entity (tidak ada tag `json` di domain).
- Tag: `json:"snake_case"`, `omitempty` hanya untuk field opsional yang benar-benar
  boleh hilang. Jangan pakai `omitempty` untuk angka 0 yang bermakna.
- Decode body: `json.NewDecoder(r.Body).Decode(&req)` + `DisallowUnknownFields()` untuk
  endpoint tulis (fase 2).
- Encode: helper tunggal di `httpapi/response.go` yang set header + status.

## 9. HTTP handler

```go
func (h *ProductHandler) List(w http.ResponseWriter, r *http.Request) {
    f, err := parseProductFilter(r)
    if err != nil {
        writeError(w, r, err)
        return
    }
    items, total, err := h.svc.ListProducts(r.Context(), f)
    if err != nil {
        writeError(w, r, err)
        return
    }
    writeJSON(w, http.StatusOK, listResponse(toProductResponses(items), meta...))
}
```

- Satu handler = satu usecase call.
- Validasi **bentuk** (tipe, rentang, whitelist) di handler; validasi **aturan bisnis**
  di usecase.
- Setiap handler punya test `httptest` minimal happy path + satu error.

## 10. Testing

```go
func TestService_ListProducts_UnknownCategory(t *testing.T) {
    svc := NewService(&fakeRepo{})
    _, _, err := svc.ListProducts(context.Background(), product.Filter{Category: "nope"})
    if !errors.Is(err, product.ErrUnknownCategory) { t.Fatalf("got %v", err) }
}
```

- Table-driven, subtest `t.Run`, `t.Parallel()` bila aman.
- Fake repo di `_test.go`, bukan di kode produksi.
- Tidak ada test yang memanggil jaringan.
- `go test ./... -race` wajib hijau di CI. `-race` membutuhkan cgo
  (`CGO_ENABLED=1`); bila toolchain lokal tidak mendukung, jalankan tanpa `-race`
  dan andalkan CI Linux.

## 11. Database (produksi)

- Nama tabel plural snake_case (`products`, `categories`, `product_images`).
- PK `bigint generated always as identity`; produk hasil migrasi menyimpan
  `legacy_slug` unik untuk redirect.
- Kategori many-to-many lewat `product_categories` (`is_primary` menandai kategori
  utama); tidak ada kolom `category_id` di `products`.
- Semua tabel: `created_at`, `updated_at timestamptz not null default now()`.
- Uang: `integer`/`bigint` rupiah. **Bukan** `numeric` berdesimal, **bukan** float.
- Foreign key wajib. Index sesuai query nyata: `products(status, updated_at desc)`,
  `products(price)`, `product_categories(category_id)`, serta partial unique index
  `product_categories(product_id) where is_primary`.
- Trigger `set_updated_at()` menjaga `updated_at` (didefinisikan di migrasi 0001).
- Query ditulis di adapter; tidak ada string SQL di usecase/handler.
- Migrasi: `migrations/000N_nama.up.sql` + `.down.sql`; tidak mengubah migrasi yang
  sudah dirilis.

## 12. Performa

- Timeout request 10s (middleware), timeout query 5s (`context.WithTimeout` di usecase
  untuk operasi berat).
- Cache header untuk katalog publik: `Cache-Control: public, max-age=60,
  stale-while-revalidate=300`. Data detail produk: `max-age=30`.
- Response list maks 60 item. Tidak ada endpoint "ambil semua produk sekaligus".

## 13. Keamanan

- CORS eksplisit via `CORS_ALLOWED_ORIGINS`; tidak pernah `*` di produksi.
- Rate limit per IP (token bucket sederhana, `RATE_LIMIT_RPS`).
- Batas ukuran body 1 MB (`http.MaxBytesReader`) untuk endpoint tulis.
- Header keamanan: `X-Content-Type-Options: nosniff`, `Referrer-Policy`,
  `X-Frame-Options: DENY`.
- Tidak ada secret di repo; `.env.example` hanya placeholder.

## 14. Checklist review backend

- [ ] Layer & impor sesuai matriks 01 §3.1
- [ ] Tidak ada `panic`, `log.Fatal`, `fmt.Println` di luar `main`
- [ ] Error dibungkus `%w`, dicek `errors.Is`
- [ ] Query parameterized, kolom eksplisit
- [ ] Ada test untuk jalur error
- [ ] Response tidak membocorkan detail internal
- [ ] Endpoint baru tercatat di OpenAPI + docs/03
