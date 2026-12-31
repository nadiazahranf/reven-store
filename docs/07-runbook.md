# 07 — Runbook

Panduan operasional: menjalankan secara lokal, menguji, mengelola data, dan men-deploy.
Untuk aturan kode lihat `01-architecture-standard.md` dan `02-backend-standard.md`.

## 1. Prasyarat

| Kebutuhan | Versi | Catatan |
|-----------|-------|---------|
| Go | 1.22+ | `go version`; tidak ada dependency eksternal di build default |
| Node.js | 20+ | `node --version`; dipakai Vite & pipeline scrape |
| PostgreSQL | 16 | opsional, hanya untuk mode produksi |
| psql | 16 | untuk migrasi/seed manual |

Frontend dan backend berjalan sebagai dua proses terpisah. Tidak ada SSR; frontend
memanggil REST API di `/api/v1`.

> **Windows (workspace ini):** Go tidak ada di `PATH`. Tambahkan dulu:
> `$env:PATH = "C:\Users\Nadia Zahra\tools\go\bin;$env:PATH"`.
> Perintah `go` di dokumen lain mengasumsikan Go sudah ada di `PATH`.

## 2. Struktur perintah

```bash
# dari root repo
node tools/scrape.mjs              # refresh data/catalog.json + blog.json
node tools/gen-docs.mjs            # regenerate docs/product-inventory.md
node tools/gen-docs.mjs --check    # CI: gagal bila dokumen tidak sinkron
node tools/mcp-smoke.mjs           # smoke test MCP (butuh binary)
```

```bash
# dari backend/
go run ./cmd/api                   # REST API (default :8080)
go run ./cmd/mcp                   # MCP server stdio
go run ./cmd/seed > seed.sql       # cetak SQL seed dari hasil crawl
go test ./... -count=1             # unit test
go vet ./...                       # static check
```

```bash
# dari frontend/
npm install
npm run dev                        # dev server :5173, proxy /api → :8080
npm run typecheck
npm test
npm run build                      # output dist/
npm run preview                    # cek hasil build
```

## 3. Environment backend

Semua dibaca dari environment; tidak ada file `.env` otomatis (12-factor).
Contoh lengkap ada di `backend/.env.example`.

| Variabel | Default | Keterangan |
|----------|---------|------------|
| `APP_ENV` | `development` | `production` mengaktifkan log JSON |
| `HTTP_ADDR` | `:8080` | alamat listen; bila kosong, `PORT` (platform) dipakai |
| `HTTP_READ_TIMEOUT` | `10s` | batas baca request |
| `HTTP_WRITE_TIMEOUT` | `20s` | batas tulis response |
| `HTTP_SHUTDOWN_TIMEOUT` | `15s` | graceful shutdown |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | daftar origin dipisah koma; mendukung wildcard subdomain `https://*.project.pages.dev` |
| `STORAGE_DRIVER` | `json` | `json` atau `postgres` |
| `CATALOG_PATH` | `../data/catalog.json` | dicari otomatis dari root/backend; sumber seed |
| `JSON_STORE_PATH` | `catalog.local.json` di folder `CATALOG_PATH` | store JSON writable untuk admin (gitignored) |
| `DATABASE_URL` | — | wajib bila driver `postgres` |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error` |
| `RATE_LIMIT_RPS` | `20` | token bucket per IP; `0` = nonaktif |
| `ADMIN_EMAIL` | — | email admin tunggal; kosong = fitur admin nonaktif di dev |
| `ADMIN_PASSWORD_HASH` | — | hash bcrypt password admin; wajib berpasangan dengan `ADMIN_EMAIL` |
| `ADMIN_SESSION_TTL` | `12h` | masa berlaku sesi login admin |
| `UPLOAD_DIR` | `uploads` di folder `CATALOG_PATH` | direktori penyimpanan gambar upload admin (gitignored) |
| `UPLOAD_PUBLIC_BASE_URL` | `/uploads` | base URL publik gambar upload; ganti ke URL CDN/R2 bila memakai adapter eksternal |

Catatan: `CATALOG_PATH` divalidasi saat startup. Bila file tidak ada, proses berhenti
dengan pesan jelas — ini disengaja agar tidak menyajikan katalog kosong.

`ADMIN_PASSWORD_HASH` harus berupa hash bcrypt (mis. buat dengan
`htpasswd -bnBC 10 "" 'password-anda' | tr -d ':\n'` atau `bcrypt.GenerateFromPassword`).
Jangan pernah menaruh password plaintext di source/env commit. Di production, startup
gagal bila `ADMIN_EMAIL`/`ADMIN_PASSWORD_HASH` tidak diisi; di development endpoint
`/api/admin/*` mengembalikan `503 admin_disabled` tanpa mengganggu storefront.

Mode JSON: saat pertama dijalankan, `cmd/api` menyalin `CATALOG_PATH` ke
`JSON_STORE_PATH` (default `data/catalog.local.json`, gitignored) dan memberi ID
numerik stabil. Setelah itu semua editan admin dipersist ke store lokal secara atomik;
`data/catalog.json` tidak diubah dan tetap dipakai sebagai seed/MCP.

## 4. Menjalankan lokal

### 4.1 Backend (JSON)

```bash
cd backend
go run ./cmd/api
```

Verifikasi:

```bash
curl -s localhost:8080/api/v1/healthz
curl -s "localhost:8080/api/v1/categories"
curl -s "localhost:8080/api/v1/products?category=dompet&sort=price_asc&page_size=3"
curl -s localhost:8080/api/v1/products/marque-slingbag
```

Log satu baris per request (method, path, status, durasi, request id). Setiap response
punya header `X-Request-Id`; kirim header yang sama untuk menelusuri satu request.

### 4.2 Frontend

```bash
cd frontend
npm install
npm run dev
```

Buka `http://localhost:5173`. Vite mem-proxy `/api` ke `:8080`, jadi CORS tidak
diperlukan saat development. Bila backend memakai port lain:

```bash
VITE_PROXY_TARGET=http://localhost:8099 npm run dev
```

Untuk build statis yang memanggil API di origin berbeda, set `VITE_API_BASE` saat build:

```bash
VITE_API_BASE=https://api.contoh.com/api/v1 npm run build
```

### 4.3 MCP server

```bash
cd backend
go build -o bin/reven-mcp ./cmd/mcp
cd ..
node tools/mcp-smoke.mjs
```

Konfigurasi klien MCP ada di `06-mcp-server.md`. Ingat: **stdout hanya untuk protokol**;
jangan menambahkan `fmt.Println` diagnostik di `cmd/mcp`.

## 5. Data & dokumentasi

Alur refresh data:

1. `node tools/scrape.mjs` — mengambil sitemap, halaman kategori, dan JSON-LD.
   Hormati robots.txt; jangan menambahkan path terlarang.
2. Periksa `data/scrape-report.json` (jumlah produk, error per kategori).
3. `node tools/gen-docs.mjs` — perbarui inventaris.
4. Jalankan backend, lalu bandingkan dengan MCP `catalog_stats`:

```bash
curl -s localhost:8080/api/v1/products?page_size=1 | jq '.meta.total'
```

Angka harus sama dengan `total_products` dari `catalog_stats` dan jumlah baris di
`docs/product-inventory.md`.

## 6. PostgreSQL (produksi)

### 6.1 Migrasi

```bash
cd backend
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/0001_init.up.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/0002_content.up.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/0003_admin_products.up.sql
```

Rollback di dev:

```bash
psql "$DATABASE_URL" -f migrations/0003_admin_products.down.sql
psql "$DATABASE_URL" -f migrations/0002_content.down.sql
psql "$DATABASE_URL" -f migrations/0001_init.down.sql
```

Migrasi `0003` memetakan status lama `active` → `published`, mengubah default produk
baru menjadi `draft`, dan membatasi status ke `draft|published|archived`.

Tidak ada auto-migrate saat startup. Perubahan skema = file migrasi baru.

### 6.2 Seed

```bash
cd backend
go run ./cmd/seed > seed.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f seed.sql
```

Seed produk bersifat satu arah dan insert-only: produk/kategori baru disisipkan dengan
`ON CONFLICT DO NOTHING` (produk baru berstatus `published`), sedangkan produk yang sudah
ada tidak pernah ditimpa sehingga editan admin aman. Relasi kategori/gambar hanya dibuat
untuk produk yang benar-benar baru; `body` artikel yang sudah diedit tidak ditimpa.
SQL bisa direview sebelum dijalankan.

### 6.3 Menjalankan API dengan Postgres

Adapter Postgres memakai `pgx` (sudah tercatat di `go.mod`) dan hanya ikut
dikompilasi dengan build tag:

```bash
cd backend
go build -tags postgres -o bin/reven-api ./cmd/api

APP_ENV=production \
STORAGE_DRIVER=postgres \
DATABASE_URL="postgres://user:pass@host:5432/reven?sslmode=require" \
./bin/reven-api
```

Tanpa tag `postgres`, `STORAGE_DRIVER=postgres` akan gagal dengan pesan yang menjelaskan
cara build. Batasan adapter saat ini: hanya kategori utama yang dimuat per produk
(kolom `categories` berisi satu item); query agregat multi-kategori adalah pekerjaan
lanjutan.

### 6.4 Admin

Semua endpoint admin berada di bawah `/api/admin` dan memakai cookie `HttpOnly`
`reven_admin_session` (`Path=/api/admin`, `SameSite=Lax`, `Secure` di production).
Di production isi `ADMIN_EMAIL` dan `ADMIN_PASSWORD_HASH`; sesi disimpan di memori
sehingga restart proses berarti login ulang (target single instance). Login dibatasi
5 percobaan gagal per 15 menit per IP+email. Endpoint tulis memeriksa header `Origin`
terhadap `CORS_ALLOWED_ORIGINS` atau host yang sama; semua respons admin `no-store`.

Upload gambar produk memakai `POST /api/admin/uploads/image` (cookie + Origin, multipart
field `image`). Server memvalidasi ukuran maks 5 MB dan magic bytes JPG/PNG/WebP, lalu
menyimpan lewat port `admin.ImageStore`. Adapter lokal `localmedia` menulis ke `UPLOAD_DIR`
dan menyajikan file di `GET /uploads/{name}` (Vite dev sudah mem-proxy `/uploads`). Untuk
Cloudflare R2/S3, cukup buat implementasi `ImageStore` yang mengunggah ke bucket dan
mengembalikan URL CDN; kredensial tetap di server. Di production, teruskan `/uploads/*`
ke backend atau isi `UPLOAD_PUBLIC_BASE_URL` ke CDN.

Kontrak lengkap ada di `docs/03-api-contract.md` §9 dan `docs/api/admin-openapi.yaml`.

## 7. Testing

| Perintah | Cakupan |
|----------|---------|
| `cd backend && go test ./...` | domain, usecase, dan kontrak HTTP (`httptest`) |
| `cd backend && go vet ./...` | static check |
| `cd backend && go build -tags postgres ./cmd/api` | memastikan adapter Postgres tetap kompilasi |
| `cd frontend && npm run typecheck` | TypeScript strict |
| `cd frontend && npm test` | format, cart, api, product card, app routing |
| `cd frontend && npm run build` | build produksi + cek ukuran bundel |
| `node tools/mcp-smoke.mjs` | kontrak MCP: tools, resources, error |

Smoke MCP membutuhkan binary `backend/bin/reven-mcp` (`.exe` di Windows, lihat §4.3).
Script mengirim JSON-RPC lewat stdin, memeriksa hasil, dan keluar dengan kode non-zero
bila ada yang gagal. Argumen opsional: path binary (mis.
`node tools/mcp-smoke.mjs ./backend/bin/reven-mcp`).

## 8. Deploy

Untuk Frontend Cloudflare Pages + Backend container (Railway/Render/Fly/VPS), ikuti
panduan lengkap di [`docs/deploy.md`](deploy.md). Urutan umum yang direkomendasikan:

1. Build backend: `go build -trimpath -ldflags "-X main.version=$(git describe --tags)" -o reven-api ./cmd/api`.
2. Build frontend: `npm ci && npm run build`; unggah `frontend/dist/` ke static host.
3. Reverse proxy: sajikan `dist/` untuk `/`, teruskan `/api/*` dan `/uploads/*` ke
   backend (atau arahkan `UPLOAD_PUBLIC_BASE_URL` ke CDN/R2). SPA memerlukan fallback
   `index.html` untuk route yang tidak punya file fisik.
4. Set `APP_ENV=production`, `LOG_LEVEL=info`, `CORS_ALLOWED_ORIGINS=https://domain-anda`.
5. Aktifkan HTTPS; jangan biarkan API di HTTP publik.
6. Probe: `GET /api/v1/healthz` (liveness), `GET /api/v1/readyz` (readiness — membaca storage).
7. Kirim `SIGTERM` saat deploy; server menunggu request berjalan hingga
   `HTTP_SHUTDOWN_TIMEOUT`.

Header cache: katalog `public, max-age=60`, kategori `120`, detail produk `30`. Bila
data berubah, klien akan menyegarkan sendiri; tidak perlu purge.

## 9. Troubleshooting

| Gejala | Penyebab umum | Tindakan |
|--------|---------------|----------|
| `config: CATALOG_PATH ... tidak bisa dibaca` | dijalankan dari folder salah | jalankan dari `backend/` atau set path absolut |
| `address already in use` | port 8080 dipakai | `HTTP_ADDR=:8099 go run ./cmd/api` |
| Frontend blank, console `network_error` | backend mati / proxy salah | cek `curl localhost:8080/api/v1/healthz`, cek `VITE_PROXY_TARGET` |
| CORS error di browser | origin tidak terdaftar | tambahkan ke `CORS_ALLOWED_ORIGINS` |
| `429 rate_limited` | kuota per IP habis | tunggu 1 detik atau naikkan `RATE_LIMIT_RPS` |
| `unknown_category` | slug kategori salah | ambil daftar dari `/api/v1/categories` |
| MCP tidak merespons | ada output non-protokol di stdout | pastikan semua log ke stderr |
| `adapter postgres tidak aktif` | build tanpa tag | `go build -tags postgres` (pgx sudah di `go.mod`) |
| `admin_disabled` (503) | env admin kosong di dev | isi `ADMIN_EMAIL` dan `ADMIN_PASSWORD_HASH` lalu restart |
| `admin berhenti: auth admin: ... bcrypt` | hash password bukan bcrypt valid | buat ulang hash bcrypt untuk `ADMIN_PASSWORD_HASH` |
| `429` saat login admin | 5 percobaan gagal dalam 15 menit | tunggu jendela reset atau restart (sesi & limiter in-memory) |
| Editan admin tidak terlihat setelah restart | `JSON_STORE_PATH` tidak writable/berubah | pastikan path store konsisten dan folder bisa ditulis |
| Gambar tidak tampil | CDN sumber memblokir referer | cek URL di `data/catalog.json`, jangan ubah host |
| Upload gambar gagal disimpan | `UPLOAD_DIR` tidak writable / proxy `/uploads` belum diteruskan | pastikan folder bisa ditulis dan `/uploads/*` diarahkan ke backend atau CDN |

## 10. Backup & pemulihan

- Postgres: `pg_dump --format=custom` harian; simpan minimal 7 hari.
- Data crawl (`data/*.json`) ikut di-commit agar bisa direproduksi tanpa jaringan.
- Sebelum migrasi produksi: backup, jalankan migrasi di staging, lalu produksi.
- Rollback aplikasi = deploy binary versi sebelumnya. Rollback skema hanya bila
  migrasi `down` sudah diuji di salinan database.
