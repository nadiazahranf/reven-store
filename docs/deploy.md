# Deploy Full-Stack (Cloudflare Workers/Pages + Container Backend)

Panduan singkat: Frontend Preact statis ke Cloudflare Workers Static Assets
(`https://reven-store.nadiazahranisa.workers.dev`, atau Cloudflare Pages),
Backend Go ke Railway / Render / Fly.io (atau VPS/container), dengan penyimpanan
JSON persisten atau PostgreSQL.

Tidak ada perubahan kontrak API, skema database, UI, alur auth, atau WhatsApp.
Semua kredensial diisi lewat environment masing-masing platform; jangan commit `.env`.

## 1. Ringkasan Audit

| Area | Kondisi saat ini |
|------|------------------|
| Build frontend | `cd frontend && npm ci && npm run build` (TypeScript + Vite), output `frontend/dist` |
| API base frontend | `VITE_API_BASE` (default `/api/v1`) dan `VITE_ADMIN_API_BASE` (default turunan `/api/admin`); tidak ada `localhost` hardcoded di kode aplikasi |
| Proxy dev | `vite.config.ts` mem-proxy `/api` dan `/uploads` ke `VITE_PROXY_TARGET` (default `http://localhost:8080`); hanya untuk dev/preview lokal |
| SPA fallback | Workers: `wrangler.jsonc` → `assets.not_found_handling = "single-page-application"`; Pages: `frontend/public/_redirects` berisi `/* /index.html 200` |
| Build Workers | Root `package.json` menjalankan `npm --prefix frontend ci && npm --prefix frontend run build`; aset statis diambil dari `./frontend/dist` |
| Port backend | `HTTP_ADDR` (opsional) > `PORT` (platform) > default `:8080`; container expose `8080` |
| CORS | `CORS_ALLOWED_ORIGINS` dipisah koma; mendukung entri persis dan wildcard subdomain `https://*.project.pages.dev` |
| Auth admin | Cookie `HttpOnly` `reven_admin_session` (`Path=/api/admin`, `SameSite=Lax`, `Secure` bila `APP_ENV=production`); sesi in-memory; request tulis memeriksa `Origin` dengan allowlist yang sama |
| Storage | `STORAGE_DRIVER=json` (seed `data/catalog.json` + store writable) atau `postgres` (wajib build tag `postgres`; Dockerfile sudah menyertakan); upload gambar admin disimpan di `UPLOAD_DIR` |

Catatan penting untuk admin di produksi: cookie `SameSite=Lax` hanya terkirim pada
request same-site. Gunakan domain yang masih satu registrable domain, misalnya
frontend `https://reven.store` dan API `https://api.reven.store`. Preview Pages
`https://*.reven-store.pages.dev` tetap bisa mengakses katalog publik, tetapi login
admin dari preview ke API beda domain (mis. `*.up.railway.app`) dapat tertahan oleh
aturan cookie browser. Untuk uji admin, pakai domain produksi atau domain staging
satu induk.

## 2. Environment Variable

### Frontend (Cloudflare Workers / Pages)

Set di **Settings → Build → Build variables and secrets** (Workers) atau
**Settings → Environment variables** (Pages) untuk Production dan Preview, lalu
redeploy karena nilai `VITE_*` di-inject saat build.

| Variabel | Wajib | Contoh |
|----------|-------|--------|
| `VITE_API_BASE` | Ya | `https://api.reven.store/api/v1` |
| `VITE_ADMIN_API_BASE` | Ya (disarankan) | `https://api.reven.store/api/admin` |
| `NODE_VERSION` | Opsional | `20` |

Jangan set `VITE_PROXY_TARGET` di Cloudflare. Jangan menaruh secret di `VITE_*`.

### Backend (Railway / Render / Fly.io / VPS)

| Variabel | Wajib | Keterangan |
|----------|-------|------------|
| `APP_ENV` | Ya | `production` (mengaktifkan log JSON dan cookie `Secure`) |
| `PORT` | Platform biasanya mengisi | Container otomatis listen di `:$PORT`; alternatif `HTTP_ADDR=:8080` |
| `CORS_ALLOWED_ORIGINS` | Ya | Mis. `https://reven.store,https://www.reven.store,https://reven-store.nadiazahranisa.workers.dev,https://reven-store.pages.dev,https://*.reven-store.pages.dev` |
| `STORAGE_DRIVER` | Ya | `postgres` (disarankan) atau `json` |
| `DATABASE_URL` | Wajib bila `postgres` | `postgres://user:password@host:5432/reven?sslmode=require` |
| `ADMIN_EMAIL` | Ya di production | Email login admin |
| `ADMIN_PASSWORD_HASH` | Ya di production | Hash bcrypt, mis. `htpasswd -bnBC 10 "" 'password-anda' \| tr -d ':\n'` |
| `JSON_STORE_PATH` | Disarankan untuk `json` | Default image: `/data/catalog.local.json` (mount volume `/data`) |
| `UPLOAD_DIR` | Disarankan | Default image: `/data/uploads` (mount volume `/data`) |
| `UPLOAD_PUBLIC_BASE_URL` | Disarankan | `https://api.reven.store/uploads` agar URL gambar upload absolut dari domain API |
| `CATALOG_PATH` | Tidak (default image) | `/app/data/catalog.json` (seed sudah ada di image) |
| `RATE_LIMIT_RPS` | Opsional | Default `20`; `0` menonaktifkan |
| `LOG_LEVEL` | Opsional | `info` / `debug` / `warn` / `error` |
| `ADMIN_SESSION_TTL` | Opsional | Default `12h` |

`CORS_ALLOWED_ORIGINS` menerima entri persis dan wildcard satu `*` di awal hostname,
contoh `https://*.reven-store.pages.dev`. Wildcard tidak mencocokkan domain induk
`https://reven-store.pages.dev`; daftarkan domain induk secara eksplisit bila perlu.
Jangan memakai wildcard terlalu lebar seperti `https://*`.

## 3. Deploy Frontend ke Cloudflare Workers (Static Assets)

Konfigurasi utama ada di `wrangler.jsonc` root repo:

- Worker name: `reven-store` → `https://reven-store.nadiazahranisa.workers.dev`
- `assets.directory`: `./frontend/dist` (bukan folder sumber `frontend/`)
- `assets.not_found_handling`: `single-page-application`, sehingga semua route SPA
  (`/produk`, `/cara-order`, `/blog`, `/admin`, dll.) jatuh ke `dist/index.html`
- Tidak memakai script Worker (`main`); Worker hanya menyajikan aset statis hasil build.

Di Cloudflare Dashboard → Worker `reven-store` → **Settings → Build**:

1. **Production branch**: `main`
2. **Root directory**: kosongkan atau `/` (root repo, tempat `wrangler.jsonc` berada)
3. **Build command**:
   ```bash
   npm --prefix frontend ci && npm --prefix frontend run build
   ```
   Jika memakai skrip root yang sudah disediakan, `npm run build` menjalankan perintah
   yang sama dan menghasilkan `frontend/dist`. Jangan arahkan aset langsung ke
   `frontend/`, karena itu menyajikan `index.html` sumber yang memuat `/src/main.tsx`
   mentah.
4. **Deploy command**: `npx wrangler deploy` (default Workers Builds)
5. **Build variables and secrets**: `VITE_API_BASE` dan `VITE_ADMIN_API_BASE`
   (nilai di-inject saat build; isi juga untuk Preview bila preview build diaktifkan).
6. Pastikan domain `https://reven-store.nadiazahranisa.workers.dev` masuk ke
   `CORS_ALLOWED_ORIGINS` backend.

Setelah push ke `main`, Workers Builds akan build ulang dan deploy otomatis. Verifikasi:

```bash
# Harus HTML hasil build yang merujuk /assets/...js, bukan /src/main.tsx
curl -s https://reven-store.nadiazahranisa.workers.dev/ | Select-String "assets/|main.tsx"

# Deep link SPA harus 200 dan mengembalikan index.html
curl -I https://reven-store.nadiazahranisa.workers.dev/produk

# Ikon tidak boleh 404 (memakai logo mark dari frontend/public)
curl -I https://reven-store.nadiazahranisa.workers.dev/reven-logo-mark.png
```

`frontend/index.html` sudah menautkan `rel="icon"` ke `/reven-logo-mark.png` agar
browser tidak meminta `/favicon.ico` dan memicu 404.

### Alternatif: Cloudflare Pages

1. Di Cloudflare Pages pilih **Connect to Git** dan repo ini.
2. Isi konfigurasi build:
   - **Root directory**: `frontend`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - **Node version**: `20` (via env `NODE_VERSION` bila perlu)
3. Isi `VITE_API_BASE` dan `VITE_ADMIN_API_BASE` untuk Production dan Preview.
4. Deploy. File `public/_redirects` akan menyalin aturan SPA ke `dist/_redirects`
   sehingga route SPA tetap mengembalikan `index.html` saat refresh langsung.
5. Uji: buka beranda, refresh `/produk`, cek produk termuat dari domain API, lalu
   cek `/admin` login dari domain produksi.

Jika root directory harus di repo root, gunakan build command
`npm --prefix frontend ci && npm --prefix frontend run build` dan output `frontend/dist`.

## 4. Deploy Backend ke Container

Dockerfile ada di root repo dan memakai build context root:

```bash
docker build -t reven-api .
```

Image multi-stage ini:

- build Go dengan `go build -tags postgres` (driver JSON dan PostgreSQL sama-sama aktif);
- menyalin `data/catalog.json` ke `/app/data/catalog.json`;
- berjalan sebagai user non-root `reven`;
- membaca `PORT` otomatis (fallback `:8080`);
- menyediakan healthcheck `GET /api/v1/healthz` dan direktori persisten `/data`.

Contoh menjalankan lokal dengan Postgres:

```bash
docker run --rm -p 8080:8080 \
  -e APP_ENV=production \
  -e PORT=8080 \
  -e STORAGE_DRIVER=postgres \
  -e DATABASE_URL="postgres://user:password@host:5432/reven?sslmode=require" \
  -e CORS_ALLOWED_ORIGINS="http://localhost:5173" \
  -e ADMIN_EMAIL="admin@reven.id" \
  -e ADMIN_PASSWORD_HASH='$2a$10$ganti-dengan-hash-bcrypt' \
  -e UPLOAD_PUBLIC_BASE_URL="http://localhost:8080/uploads" \
  -v reven_data:/data \
  reven-api
```

Tanpa Postgres (mode JSON) cukup set `STORAGE_DRIVER=json` dan mount volume `/data`
agar `catalog.local.json` serta upload tidak hilang saat container dibuat ulang:

```bash
docker run --rm -p 8080:8080 \
  -e APP_ENV=production \
  -e STORAGE_DRIVER=json \
  -e CORS_ALLOWED_ORIGINS="http://localhost:5173" \
  -e ADMIN_EMAIL="admin@reven.id" \
  -e ADMIN_PASSWORD_HASH='$2a$10$ganti-dengan-hash-bcrypt' \
  -v reven_data:/data \
  reven-api
```

### Railway / Render / Fly.io

- **Railway**: deploy dari repo dengan Dockerfile di root; isi environment variables,
  dan tambahkan volume yang di-mount ke `/data` bila memakai JSON/uploads lokal.
  Railway mengisi `PORT` otomatis.
- **Render**: buat Web Service tipe Docker, pilih Dockerfile root, health check path
  `/api/v1/healthz`; isi env vars; tambahkan disk `/data` untuk JSON/uploads.
- **Fly.io**: jalankan `fly launch` dari root (Dockerfile terdeteksi), pastikan
  `internal_port = 8080`, set secrets/env via `fly secrets set`/`fly.toml`, dan
  tambahkan volume di `/data` bila perlu.
- **VPS**: build image, jalankan dengan reverse proxy HTTPS (Caddy/Nginx) ke `:8080`,
  teruskan `SIGTERM` saat restart, dan mount `/data`.

### Database & upload

- Jika `STORAGE_DRIVER=postgres`: jalankan migrasi `0001`–`0004` dan seed sekali
  sebelum trafik produksi (lihat `docs/07-runbook.md` §6.1–6.2). Tidak ada auto-migrate.
- Adapter upload saat ini `localmedia` (disk). Di platform container tanpa volume
  persisten, file upload admin akan hilang saat redeploy; gunakan volume `/data`
  atau ganti adapter ke R2/S3 di kemudian hari.
- Sesi admin disimpan di memori proses; restart berarti login ulang. Jalankan satu
  instance backend (atau pertimbangkan session store bersama untuk multi-instance).
- Set `UPLOAD_PUBLIC_BASE_URL=https://api.domain-anda/uploads` agar gambar hasil upload
  admin tampil di frontend Cloudflare Pages.

## 5. Urutan Go-Live Singkat

1. Siapkan database (bila Postgres), jalankan migrasi + seed, siapkan volume `/data`.
2. Deploy backend, set semua env wajib, cek `https://api.domain-anda/api/v1/healthz`
   dan `/api/v1/readyz`, ikuti log startup sampai `storage siap` dan `fitur admin aktif`.
3. Deploy frontend Cloudflare Workers (atau Pages) dengan `VITE_API_BASE` dan
   `VITE_ADMIN_API_BASE` mengarah ke domain API HTTPS; pastikan `frontend/dist` sudah
   ter-build (bukan menyajikan `frontend/` sumber).
4. Pastikan domain frontend produksi (+ preview) ada di `CORS_ALLOWED_ORIGINS`,
   termasuk `https://reven-store.nadiazahranisa.workers.dev` bila memakai Workers.
5. Uji storefront, keranjang/WhatsApp, `/blog`, dan login admin dari domain produksi.
