# 03 — Kontrak API v1

Base URL: `http://localhost:8080/api/v1` (dev) · `https://api.reven.id/api/v1` (produksi)
Format: JSON UTF-8 · Versi: **v1**

Spesifikasi mesin: [`api/openapi.yaml`](api/openapi.yaml)

## Konvensi umum

| Hal | Aturan |
|-----|--------|
| Sukses objek | `{"data": {...}}` |
| Sukses list | `{"data": [...], "meta": {...}}` |
| Error | `{"error": {"code","message","details"}, "request_id": "..."}` |
| Uang | integer rupiah (`711000`) + `*_display` (`"Rp 711.000"`) |
| Waktu | RFC 3339 UTC (`2026-12-10T03:00:16Z`) |
| Pagination | `page` ≥ 1 (default 1), `page_size` 1–60 (default 12) |
| Cache | list 60s, detail 30s |
| Request ID | header `X-Request-Id` (dibuat server bila kosong) |

---

## 1. `GET /healthz`

Liveness. Selalu 200 bila proses hidup.

```json
{ "data": { "status": "ok", "service": "reven-api", "version": "dev", "uptime_s": 42 } }
```

## 2. `GET /readyz`

Kesiapan melayani (storage bisa dibaca). 200 atau 503.

```json
{ "data": { "status": "ready", "storage": "json" } }
```

## 3. `GET /categories`

Daftar kategori beserta jumlah produk.

```json
{
  "data": [
    { "slug": "dompet", "name": "Dompet", "product_count": 17 },
    { "slug": "handbag", "name": "Handbag", "product_count": 24 }
  ],
  "meta": { "total": 10 }
}
```

## 4. `GET /products`

Query:

| Param | Tipe | Default | Keterangan |
|-------|------|---------|------------|
| `category` | string | — | slug kategori; asing → 400 `unknown_category` |
| `q` | string | — | cari di `name` dan `description`, case-insensitive, min 2 char |
| `sort` | enum | `newest` | `newest` \| `price_asc` \| `price_desc` \| `name_asc` |
| `page` | int | 1 | |
| `page_size` | int | 12 | maks 60 |

Contoh: `GET /products?category=tas-slingbag&sort=price_asc&page=1&page_size=12`

```json
{
  "data": [
    {
      "slug": "marque-slingbag",
      "name": "MARQUE SLINGBAG",
      "sku": "P-ksQ9J",
      "description": "Singbag pria maskulin dengan bahan berkualitas premium",
      "category": { "slug": "tas-slingbag", "name": "Slingbag" },
      "price": 711000,
      "price_display": "Rp 711.000",
      "compare_at_price": 1030000,
      "compare_at_price_display": "Rp 1.030.000",
      "discount_percent": 30,
      "currency": "IDR",
      "stock_status": "in_stock",
      "image_url": "https://img.berdu.my.id/img/1200/uxm9lsluyiyk8jep/CcpUmOSQmBFzfd7Ccp9bjZg7JDv6KQRvySSaAbFg0B2A.jpg",
      "image_alt": "MARQUE SLINGBAG",
      "source_url": "https://reven.id/product/marque-slingbag",
      "updated_at": "2026-12-10T03:00:16Z"
    }
  ],
  "meta": {
    "page": 1,
    "page_size": 12,
    "total": 19,
    "total_pages": 2,
    "sort": "price_asc",
    "category": "tas-slingbag",
    "q": ""
  }
}
```

## 5. `GET /products/{slug}`

```json
{
  "data": {
    "slug": "nerow-backpack",
    "name": "NEROW BACKPACK",
    "sku": "P-…",
    "description": "…",
    "category": { "slug": "backpack", "name": "Backpack" },
    "price": 1790000,
    "price_display": "Rp 1.790.000",
    "compare_at_price": 2330000,
    "compare_at_price_display": "Rp 2.330.000",
    "discount_percent": 23,
    "currency": "IDR",
    "stock_status": "in_stock",
    "image_url": "…",
    "image_alt": "NEROW BACKPACK",
    "source_url": "https://reven.id/product/nerow-backpack",
    "updated_at": "2026-12-07T03:08:03Z",
    "related": [
      {
        "slug": "harier-backpack",
        "name": "HARIER BACKPACK",
        "price": 2200000,
        "price_display": "Rp 2.200.000",
        "discount_percent": 23,
        "image_url": "…"
      }
    ]
  }
}
```

`related`: maks 4 produk, prioritas kategori sama, urut `updated_at` desc.

## 6. Error

```json
{
  "error": {
    "code": "not_found",
    "message": "produk tidak ditemukan",
    "details": { "slug": "tidak-ada" }
  },
  "request_id": "9f1c2b7e-…"
}
```

| HTTP | code | Penyebab |
|------|------|----------|
| 400 | `invalid_request` | `page=abc`, `page_size=999`, `sort=foo` |
| 400 | `unknown_category` | `category=sepatu` |
| 404 | `not_found` | slug tidak ada |
| 404 | `route_not_found` | path tidak dikenal |
| 405 | `method_not_allowed` | method salah |
| 429 | `rate_limited` | melewati `RATE_LIMIT_RPS` |
| 500 | `internal_error` | bug; detail hanya di log |
| 503 | `unavailable` | storage/DB tidak bisa diakses |

## 7. Contoh pemakaian (frontend)

```ts
const res = await fetch(`${API_BASE}/products?category=${encodeURIComponent(cat)}`);
const body = await res.json();
if (!res.ok) throw new ApiError(body.error.code, body.error.message, res.status);
```

## 8. Perubahan yang diizinkan di v1

Boleh (non-breaking): menambah field response, menambah query param opsional,
menambah endpoint baru, menambah nilai enum baru yang diabaikan klien.

Tidak boleh (harus `/api/v2`): menghapus/rename field, mengubah tipe field,
mengubah arti `code` error, mengubah format `meta`.
