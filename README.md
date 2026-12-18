# Reven Store — Dokumentasi & Standar

Repositori ini adalah hasil **pemetaan produk reven.id** dan **blueprint** untuk membangun
kembali storefront-nya dengan **Preact** (frontend) dan **Go** (backend).

> **Urutan membaca wajib:** standar arsitektur dulu, baru implementasi.
> Dokumen ini adalah *kontrak kerja*. Kalau kode dan dokumen berbeda, dokumen diperbaiki
> lewat PR, bukan diabaikan.

## Peta dokumen

| No | Dokumen | Isi |
|----|---------|-----|
| 00 | [docs/00-product-map.md](docs/00-product-map.md) | Hasil pemetaan situs reven.id: struktur informasi, kategori, harga, temuan |
| — | [docs/product-inventory.md](docs/product-inventory.md) | Inventaris 83 produk (tabel lengkap, generated) |
| 01 | [docs/01-architecture-standard.md](docs/01-architecture-standard.md) | **Standar arsitektur** (layer, dependency rule, struktur folder, keputusan) |
| 02 | [docs/02-backend-standard.md](docs/02-backend-standard.md) | Standar Go: layout, penamaan, error, config, logging, testing |
| 03 | [docs/03-api-contract.md](docs/03-api-contract.md) | Kontrak REST `/api/v1` + [openapi.yaml](docs/api/openapi.yaml) |
| 04 | [docs/04-frontend-standard.md](docs/04-frontend-standard.md) | Standar Preact: routing, state, styling, aksesibilitas, performa |
| 05 | [docs/05-data-model.md](docs/05-data-model.md) | Model data, ERD, strategi migrasi, seed dari hasil crawl |
| 06 | [docs/06-mcp-server.md](docs/06-mcp-server.md) | MCP server untuk membaca/memetakan data produk |
| 07 | [docs/07-runbook.md](docs/07-runbook.md) | Cara menjalankan, build, deploy, troubleshooting |

## Struktur repositori

```
reven-store/
├── data/                 # hasil crawl (sumber kebenaran katalog awal)
│   ├── catalog.json      # 83 produk + 10 kategori
│   ├── blog.json         # 6 artikel
│   └── scrape-report.json
├── docs/                 # standar & kontrak (baca dulu)
├── tools/
│   ├── scrape.mjs        # pipeline pemetaan data reven.id
│   ├── gen-docs.mjs      # generator docs/product-inventory.md
│   └── mcp-smoke.mjs     # smoke test MCP (stdio)
├── backend/              # Go: REST API + MCP server
│   ├── cmd/api/          # entrypoint HTTP API
│   ├── cmd/mcp/          # entrypoint MCP (stdio)
│   ├── cmd/seed/         # generator SQL seed dari hasil crawl
│   ├── internal/         # semua kode privat (domain → usecase → adapter)
│   └── migrations/
└── frontend/             # Preact + Vite + TypeScript
    └── src/
```

## Quick start

```bash
# 1. ambil ulang data katalog (opsional, butuh jaringan)
node tools/scrape.mjs

# 2. backend (REST di :8080)
cd backend && go run ./cmd/api

# 3. frontend (dev server di :5173, proxy /api → :8080)
cd frontend && npm install && npm run dev

# 4. MCP server (stdio, untuk agent/IDE)
cd backend && go run ./cmd/mcp
```

Verifikasi cepat setelah setup:

```bash
cd backend && go vet ./... && go test ./... -count=1
cd frontend && npm run typecheck && npm test && npm run build
node tools/gen-docs.mjs --check
```

Panduan operasional lengkap (env, migrasi, seed, deploy, troubleshooting):
[docs/07-runbook.md](docs/07-runbook.md).

## Status implementasi

- [x] Pemetaan data reven.id (83 produk, 10 kategori, 6 artikel)
- [x] Standar arsitektur & kontrak API
- [x] Backend Go: `/api/v1/products`, `/categories`, `/products/{slug}`, health
- [x] Repository JSON (tanpa DB, langsung jalan)
- [x] Adapter Postgres opsional (build tag `postgres`, `pgx` sudah di `go.mod`)
- [x] MCP server stdio (tools + resources) untuk data produk
- [x] Frontend Preact: home, katalog + filter, detail produk, cart, cara order
- [x] Migrasi SQL + generator seed dari hasil crawl
- [ ] Checkout & pembayaran online (lihat roadmap di 01 §12)

## Catatan legal

Data produk diambil dari halaman publik reven.id (sitemap, halaman kategori, JSON-LD).
Gunakan hanya untuk migrasi/uji internal pemilik brand. Hormati robots.txt
(`/_/`, `/cart`, `/search`, `/admin` tidak diakses). Aset gambar tetap milik
CV Reven Kreatif Industri.
