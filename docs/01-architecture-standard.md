# 01 — Standar Arsitektur (WAJIB)

Status: **berlaku** · Versi: 1.0 · Terakhir diubah: 2026-12-16

Dokumen ini menetapkan bagaimana storefront Reven dibangun **sebelum** baris kode pertama
ditulis. Setiap PR yang melanggar aturan di sini harus mengubah dokumen ini lebih dulu
(disertai alasan), atau ditolak.

---

## 1. Tujuan & batasan

| Aspek | Keputusan |
|-------|-----------|
| Bentuk sistem | **Modular monolith** — satu repo, satu deployable backend, satu SPA |
| Gaya backend | **Hexagonal / ports & adapters** di atas Go stdlib |
| Gaya frontend | **Islands ringan**: Preact + `@preact/signals`, CSR murni, tanpa SSR |
| Sumber data awal | Hasil crawl `data/catalog.json` (lihat `00-product-map.md`) |
| Database target | PostgreSQL 16 |
| Database untuk dev | File JSON (adapter yang sama) → `go run` langsung jalan tanpa DB |
| Target tim | 1–3 developer, tanpa dedicated DevOps |
| Non-goal (fase 1) | Multi-tenant, microservice, GraphQL, SSR/SSG, mobile app |

Alasan memilih monolith: katalog 83 produk, trafik kampanye, tim kecil. Microservice
akan menambah biaya operasional tanpa manfaat. Batas modul tetap tegas supaya bisa
dipecah nanti bila perlu.

---

## 2. Prinsip (berlaku sebagai aturan, bukan slogan)

1. **Dependency rule.** Ketergantungan hanya boleh mengarah ke dalam:
   `adapter → usecase → domain`. Domain tidak mengimpor apa pun dari proyek ini.
2. **Port dimiliki oleh consumer.** Interface dideklarasikan di layer yang memakainya
   (usecase), bukan di adapter.
3. **Satu alasan untuk berubah.** Handler HTTP tidak tahu SQL; repository tidak tahu HTTP.
4. **Kontrak eksplisit.** API didokumentasikan di `03-api-contract.md` + OpenAPI.
   Tipe frontend dibuat dari kontrak, bukan ditebak.
5. **Explicit over implicit.** Tidak ada global mutable state, tidak ada `init()` yang
   melakukan I/O, tidak ada `panic` untuk error yang bisa ditangani.
6. **Fail fast saat startup, degrade gracefully saat runtime.** Config salah → proses
   berhenti dengan pesan jelas. DB down → 503 dengan pesan aman, bukan 500 stack trace.
7. **Observability by default.** Setiap request punya `request_id`, log terstruktur,
   durasi, dan status.
8. **Data lama tidak boleh hilang.** Slug lama disimpan (`legacy_slug`) dan di-redirect
   301. Lihat §12.
9. **Uang adalah integer.** Semua nominal dalam rupiah utuh (`int64`), tidak pernah float.
10. **Kecil itu fitur.** Kalau sebuah abstraksi belum dibutuhkan dua tempat, jangan dibuat.

---

## 3. Layer & tanggung jawab

```
┌──────────────────────────────────────────────────────────────┐
│ cmd/                       composition root (wiring only)    │
│  api/main.go · mcp/main.go                                   │
└───────────────┬──────────────────────────────┬───────────────┘
                │                              │
┌───────────────▼──────────────┐  ┌────────────▼───────────────┐
│ adapter/httpapi              │  │ adapter/mcp                │
│ routing, decode, encode,     │  │ JSON-RPC stdio, tools,     │
│ validasi bentuk, mapping err │  │ resources                  │
└───────────────┬──────────────┘  └────────────┬───────────────┘
                │                              │
┌───────────────▼──────────────────────────────▼───────────────┐
│ usecase/                    aturan bisnis + port             │
│  catalog.Service: ListProducts, GetProduct, Categories, Stats  │
└───────────────┬──────────────────────────────────────────────┘
                │  port.ProductRepository (interface)
┌───────────────▼──────────────────────────────────────────────┐
│ adapter/storage/{jsonrepo,postgres}                          │
│  implementasi port, SQL/IO, mapping row → domain             │
└───────────────┬──────────────────────────────────────────────┘
                │
┌───────────────▼──────────────────────────────────────────────┐
│ domain/product               entity + invariant + error      │
│  Product, Category, Money, Filter, Pagination                │
└──────────────────────────────────────────────────────────────┘
```

| Layer | Boleh tahu | Tidak boleh tahu | Isi |
|-------|-----------|------------------|-----|
| `domain` | stdlib saja | http, sql, json tag presentasi | entity, value object, aturan invariant, sentinel error |
| `usecase` | domain | http.Request, *sql.DB | orkestrasi, port interface, validasi bisnis |
| `adapter/httpapi` | usecase, domain | SQL, file | handler, router, middleware, DTO |
| `adapter/storage` | domain, driver DB | usecase, http | query, mapping |
| `adapter/mcp` | usecase | http, sql | tool & resource MCP |
| `platform/*` | stdlib | domain | server lifecycle, logger, clock |
| `cmd/*` | semua | — | baca config, susun dependency, jalankan |

### 3.1 Matriks impor (ditegakkan lewat review + `go vet`/linter)

| Dari ↓ / Ke → | domain | usecase | httpapi | storage | mcp | platform | cmd |
|---|---|---|---|---|---|---|---|
| domain | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| usecase | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| httpapi | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ | ❌ |
| storage | ✅ | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ |
| mcp | ✅ | ✅ | ❌ | ❌ | ✅ | ✅ | ❌ |
| cmd | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

---

## 4. Struktur folder standar

```
backend/
├── go.mod                      # module github.com/reven-store/backend (go 1.22)
├── Makefile                    # target: run, build, test, vet, seed, smoke, migrate
├── cmd/                        # composition root, wiring saja
│   ├── api/
│   │   ├── main.go             # HTTP API
│   │   ├── postgres_enabled.go # build tag `postgres`
│   │   └── postgres_stub.go    # build default: error jelas bila driver postgres
│   ├── mcp/main.go             # MCP server (stdio)
│   └── seed/main.go            # generator SQL seed dari data/crawl
├── internal/                   # tidak bisa diimpor proyek lain (disengaja)
│   ├── config/config.go        # baca env, validasi, default
│   ├── domain/product/
│   │   ├── product.go          # entity, StockStatus, CategoryRef, sentinel error
│   │   ├── money.go            # diskon & format rupiah
│   │   └── filter.go           # Filter, Sort, Page
│   ├── usecase/catalog/
│   │   ├── service.go          # implementasi
│   │   ├── port.go             # interface ProductRepository
│   │   └── service_test.go     # table-driven, pakai fake repo
│   ├── adapter/
│   │   ├── httpapi/
│   │   │   ├── router.go
│   │   │   ├── product_handler.go
│   │   │   ├── category_handler.go
│   │   │   ├── health_handler.go
│   │   │   ├── dto.go          # request/response struct + mapping
│   │   │   ├── response.go     # envelope data/meta & error
│   │   │   ├── context.go      # request id di context
│   │   │   ├── middleware.go   # request id, recover, log, cors, timeout, rate limit
│   │   │   ├── errors.go       # domain error → HTTP problem
│   │   │   └── router_test.go  # kontrak HTTP lewat httptest
│   │   ├── storage/
│   │   │   ├── jsonrepo/products.go
│   │   │   └── postgres/products.go  # build tag `postgres`
│   │   └── mcp/
│   │       ├── server.go       # loop JSON-RPC, initialize, error
│   │       ├── tools.go        # tools/list, tools/call
│   │       ├── resources.go    # resources/list, resources/read
│   │       └── view.go         # bentuk JSON untuk agent
│   └── platform/
│       ├── httpserver/server.go
│       └── logging/logging.go
└── migrations/
    ├── 0001_init.up.sql / .down.sql
    └── 0002_content.up.sql / .down.sql
```

Aturan folder:

- **`internal/` wajib** untuk semua kode aplikasi. `pkg/` hanya jika benar-benar dipakai
  ulang di luar repo (belum ada kasusnya).
- **Tidak ada `utils/`, `helpers/`, `common/`.** Fungsi bantu diletakkan di package yang
  memakainya, atau di `domain` bila murni bisnis.
- **Satu package = satu alasan berubah.** Jangan gabung `product` dan `category` di satu
  file besar; pakai satu folder domain `product` karena keduanya satu aggregate.
- **File `main.go` maksimal ±80 baris**: baca config → susun dependency → jalankan →
  tunggu sinyal. Tidak ada logika bisnis.

---

## 5. Alur satu request (kontrak internal)

```
GET /api/v1/products?category=dompet&page=2
  │
  ├─ middleware: request_id → access log → CORS → recover → timeout 10s
  ├─ router: net/http ServeMux ("GET /api/v1/products")
  ├─ handler: decode query → validasi bentuk → panggil usecase
  ├─ usecase: normalisasi filter → repository.List(ctx, filter) → hitung total
  ├─ storage: SQL/JSON → []domain.Product
  └─ handler: domain → DTO → envelope JSON
```

Aturan yang mengikat:

1. `context.Context` adalah parameter pertama di setiap fungsi I/O.
2. Handler **tidak** memanggil repository langsung.
3. Usecase **tidak** menulis HTTP status; ia mengembalikan error domain.
4. Mapping error domain → status hanya ada di `httpapi/errors.go` (satu tempat).
5. Response tidak pernah membocorkan error internal (SQL/IO) ke klien.

---

## 6. Kontrak API (ringkas — detail di 03)

- Base path: **`/api/v1`**. Breaking change → `/api/v2`.
- Selalu JSON, `Content-Type: application/json; charset=utf-8`.
- Sukses tunggal: `{"data": {...}}`; sukses list: `{"data": [...], "meta": {...}}`.
- Error: `{"error": {"code": "...", "message": "...", "details": {...}}, "request_id": "..."}`.
- `code` bersifat stabil & machine-readable (`product_not_found`, `invalid_query`).
  `message` untuk manusia dan boleh diubah.
- Pagination: `page` (default 1), `page_size` (default 12, maks 60). Meta berisi
  `page`, `page_size`, `total`, `total_pages`.
- Sorting: whitelist `sort=newest|price_asc|price_desc|name_asc`. Nilai lain → 400.
- Filter kategori memakai slug; kategori tak dikenal → 400 (`unknown_category`),
  bukan list kosong (lebih jujur ke klien).
- Uang dikirim sebagai integer rupiah + string terformat:
  `{"price": 711000, "price_display": "Rp 711.000"}`. Frontend memformat sendiri dari
  integer; `*_display` hanya kemudahan.

---

## 7. Taksonomi error

| Domain error | HTTP | code | Kapan |
|--------------|------|------|-------|
| `ErrNotFound` | 404 | `not_found` | slug tidak ada |
| `ErrInvalidInput` | 400 | `invalid_request` | query/body tidak valid |
| `ErrUnknownCategory` | 400 | `unknown_category` | filter kategori asing |
| `ErrConflict` | 409 | `conflict` | duplikat slug/SKU |
| `ErrUnavailable` | 503 | `unavailable` | DB/dependency down |
| (panic tertangkap) | 500 | `internal_error` | bug — log stack, balas generik |

Aturan: error dibungkus (`fmt.Errorf("…: %w", err)`), dicek dengan `errors.Is/As`,
**tidak** dibandingkan dengan string. Tidak ada `log.Fatal` di luar `main`.

---

## 8. Konfigurasi

12-factor: semua lewat environment, divalidasi saat startup, tidak ada default rahasia.

| Env | Default | Wajib | Keterangan |
|-----|---------|-------|------------|
| `APP_ENV` | `development` | — | `development\|staging\|production` |
| `HTTP_ADDR` | `:8080` | — | alamat listen |
| `HTTP_READ_TIMEOUT` | `10s` | — | |
| `HTTP_WRITE_TIMEOUT` | `20s` | — | |
| `HTTP_SHUTDOWN_TIMEOUT` | `15s` | — | graceful shutdown |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | — | dipisah koma |
| `STORAGE_DRIVER` | `json` | — | `json\|postgres` |
| `CATALOG_PATH` | `../data/catalog.json` | jika json | path seed |
| `DATABASE_URL` | — | jika postgres | DSN |
| `LOG_LEVEL` | `info` | — | `debug\|info\|warn\|error` |
| `RATE_LIMIT_RPS` | `20` | — | per IP, 0 = mati |

Aturan: nama env `SCREAMING_SNAKE_CASE`; kode membaca lewat `config.Config` struct,
bukan `os.Getenv` tersebar. `.env` hanya untuk lokal dan tidak di-commit.

---

## 9. Observability

- Log: `log/slog` handler JSON di production, text di development.
- Field wajib per request: `request_id`, `method`, `path`, `status`, `duration_ms`,
  `bytes`, `remote_ip`, `user_agent`.
- `X-Request-Id` dari klien dipakai bila ada (validasi format), jika tidak dibuat UUID.
- Endpoint: `/api/v1/healthz` (liveness, selalu 200) dan `/api/v1/readyz`
  (cek dependency; 503 bila belum siap).
- Metrik Prometheus: **fase 2** (belum ada dependency tambahan sekarang).

---

## 10. Persistensi & transaksi

- Port `ProductRepository` berisi operasi yang dibutuhkan usecase saja
  (`List`, `GetBySlug`, `Related`, `Categories`, `All`). Tidak ada `Save` sebelum
  ada fitur admin.
- Adapter JSON dipakai untuk dev/test/demo; adapter Postgres untuk produksi dan
  hanya ikut dikompilasi dengan build tag `postgres` (`go build -tags postgres`).
  Keduanya harus lulus **contract test yang sama** (`usecase` test suite dijalankan
  terhadap keduanya bila `DATABASE_URL` tersedia).
- Batas transaksi ada di **usecase**, bukan handler/repository. Repository menerima
  `context.Context` dan tidak membuka transaksi sendiri untuk operasi baca.
- Tidak ada ORM. SQL eksplisit, parameterized (`$1`), kolom disebut namanya
  (bukan `SELECT *`).
- Migrasi bernomor, maju saja di produksi, disimpan di repo, down-migration untuk dev.

---

## 11. Standar frontend (ringkas — detail di 04)

- **Preact 10 + TypeScript + Vite**. Tanpa framework CSS besar; CSS custom property +
  CSS Modules.
- State: `@preact/signals` untuk cart; filter katalog hidup di URL, **tidak ada**
  Redux/MobX.
- Routing: `preact-router` (history API), route di `src/routes/`, satu file per halaman.
- Data: satu modul `src/lib/api.ts` — semua `fetch` lewat sana, validasi bentuk response,
  error jadi `ApiError`. Tidak ada `fetch` di komponen.
- Komponen: `src/components/` presentational, `src/routes/` container.
- Styling: token warna/spacing/typography di `styles/tokens.css`; komponen memakai token,
  **tidak** hardcode hex.
- Semua gambar `loading="lazy"` + `decoding="async"` + `width/height` eksplisit.
- Aksesibilitas: target WCAG 2.1 AA; kontras teks ≥ 4.5:1; semua kontrol bisa keyboard;
  `alt` deskriptif untuk gambar produk.
- Budget performa: JS awal ≤ 60 KB gzip, LCP ≤ 2.5 s di 3G cepat, CLS ≤ 0.1.

---

## 12. Strategi migrasi data & SEO

1. Seed produksi = `data/catalog.json` (83 produk) melalui
   `go run ./cmd/seed > seed.sql && psql "$DATABASE_URL" -f seed.sql`.
2. `legacy_slug` menyimpan slug lama; route `GET /p/:slug` (atau rewrite di reverse
   proxy) → 301 ke `/product/{slug}` baru bila berbeda.
3. Semua URL lama `/{random-slug}` yang tidak dikenal → 301 ke `/produk` (bukan 404),
   supaya trafik kampanye lama tidak hilang.
4. `sitemap.xml` baru digenerate dari DB (bukan statis), mencantumkan `/produk`,
   `/produk/{slug}`, `/kategori/{slug}`.
5. Redirect map disimpan sebagai data (`migrations/seed_redirects.sql`) agar bisa diaudit.

---

## 13. Testing & quality gate

| Level | Cakupan | Aturan |
|-------|---------|--------|
| Unit (domain) | invariant harga, diskon, slug | wajib untuk logika uang |
| Unit (usecase) | orkestrasi + error path | pakai fake repo, tanpa I/O |
| Contract (repository) | JSON & Postgres perilaku sama | dijalankan di CI dengan DB |
| Handler | status + bentuk JSON | `httptest`, golden file bila perlu |
| E2E | alur katalog → detail → WA order | manual dulu, Playwright fase 2 |

Gate PR: `go vet ./...`, `go test ./... -race`, `npm run typecheck`, `npm run build`,
`gofmt -l` kosong. Tidak ada test yang bergantung jaringan.

---

## 14. Definition of Done

- [ ] Perubahan sesuai layer & matriks impor (§3.1)
- [ ] Error domain dipetakan di `httpapi/errors.go`, bukan di handler
- [ ] Ada test untuk logika baru (minimal happy path + 1 error path)
- [ ] Dokumentasi/kontrak diperbarui bila perilaku berubah
- [ ] `go vet`, `go test -race`, `npm run build` hijau
- [ ] Tidak ada secret, URL lokal, atau `TODO` tanpa isu
- [ ] Endpoint baru muncul di OpenAPI + `03-api-contract.md`

---

## 15. Keputusan arsitektur (ADR ringkas)

| # | Keputusan | Alternatif ditolak | Alasan |
|---|-----------|--------------------|--------|
| ADR-01 | Modular monolith | microservice | tim kecil, domain sempit, biaya ops |
| ADR-02 | Hexagonal + port interface di usecase | service layer + ORM aktif | test tanpa DB, mudah tukar storage |
| ADR-03 | Go stdlib `net/http` (ServeMux 1.22) | chi/gin/echo | 5 route, routing pattern sudah cukup; nol dependency |
| ADR-04 | Preact + signals | React + Query | bundel kecil, API mirip, cukup untuk katalog |
| ADR-05 | CSR, tanpa SSR | Next/Astro | konten katalog kecil, tidak butuh SEO dinamis di fase 1; SEO ditangani sitemap + meta statis per produk via backend |
| ADR-06 | JSON repository sebagai driver default | SQLite | file hasil crawl langsung dipakai; nol setup untuk developer baru |
| ADR-07 | Postgres untuk produksi | MySQL | JSONB untuk atribut, ekosistem migrasi matang |
| ADR-08 | Uang integer rupiah | float/decimal | tidak ada pembulatan aneh, domain sederhana (IDR tanpa sen) |
| ADR-09 | MCP server stdio tanpa SDK | SDK resmi | nol dependency, kontrol penuh, cukup 4 tool |
| ADR-10 | Cart di client + handoff WhatsApp | checkout penuh fase 1 | sesuai alur bisnis berjalan (CS menerima order via WA) |

---

## 16. Roadmap fase berikutnya (tidak dikerjakan sekarang)

1. Admin panel (CRUD produk, stok, varian) + auth.
2. Checkout: alamat, ongkir (RajaOngkir), pembayaran (Midtrans/Xendit), webhook.
3. Testimoni & blog dari DB dengan editor.
4. Metrik Prometheus + tracing.
5. Playwright E2E di CI.
6. Image optimization service (AVIF/WebP, responsive `srcset`) menggantikan CDN lama.
