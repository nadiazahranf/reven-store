# 05 — Model Data

Target: PostgreSQL 16. Dev/demo: adapter JSON dengan bentuk yang identik secara logis
(lihat `backend/internal/adapter/storage/jsonrepo`).

## 1. Prinsip

- Uang = `bigint` rupiah utuh. Diskon **tidak disimpan** (dihitung dari
  `compare_at_price` vs `price`).
- Kategori = relasi many-to-many (`product_categories`) karena satu produk bisa tampil
  di beberapa kategori; `is_primary` menandai kategori utama untuk breadcrumb.
- Slug unik; slug lama disimpan di `legacy_slug` untuk redirect 301.
- Semua tabel punya `created_at`, `updated_at`.
- `stock_status` adalah keputusan manual (sumber: admin/POS), bukan hasil hitung.
- Varian disiapkan sejak awal walau belum ada data publik (sleeve S/M/L, belt, warna).

## 2. ERD

```
categories ──< product_categories >── products ──< product_images
                                         │
                                         ├──< product_variants
                                         └──< order_items (fase 2)

posts          (blog)
testimonials   (testimoni)
redirects      (SEO mapping URL lama → baru)
site_settings  (key/value: WA, alamat, jam, ongkir)
```

## 3. Skema

### categories

| Kolom | Tipe | Catatan |
|-------|------|---------|
| id | bigint PK | identity |
| slug | text unique not null | `dompet`, `tas-slingbag`, … |
| name | text not null | label UI (`Dompet`, `Slingbag`) |
| description | text | untuk halaman kategori |
| sort_order | int not null default 0 | urutan menu |
| created_at / updated_at | timestamptz | |

### products

| Kolom | Tipe | Catatan |
|-------|------|---------|
| id | bigint PK | |
| slug | text unique not null | slug baru (boleh = slug lama) |
| legacy_slug | text unique | slug reven.id lama |
| sku | text unique | `P-ksQ9J` dari sumber; boleh null |
| name | text not null | |
| description | text not null default '' | diisi ulang oleh tim konten |
| price | bigint not null check (price >= 0) | harga jual |
| compare_at_price | bigint not null default 0 | 0 = tidak diskon |
| currency | text not null default 'IDR' | |
| stock_status | text not null default 'in_stock' | check in (`in_stock`,`out_of_stock`,`preorder`) |
| status | text not null default 'draft' | check in (`draft`,`published`,`archived`); publik hanya melihat `published` |
| type | text not null default 'simple' | check in (`simple`,`addon`) |
| is_featured | boolean not null default false | "Top Picks" |
| image_url | text | gambar utama (denormalisasi untuk list cepat) |
| source_url | text | jejak asal data |
| created_at / updated_at | timestamptz | |

Index: `products(slug)` unik, `products(legacy_slug)` unik, `products(status, updated_at desc)`,
`products(price)`, GIN `to_tsvector('simple', name || ' ' || description)` (fase 2).

### product_categories

| Kolom | Tipe |
|-------|------|
| product_id | bigint FK → products ON DELETE CASCADE |
| category_id | bigint FK → categories ON DELETE RESTRICT |
| is_primary | boolean not null default false |

PK `(product_id, category_id)`; index `category_id`; partial unique
`(product_id) WHERE is_primary` agar satu produk hanya punya satu kategori utama.

### product_images

| Kolom | Tipe |
|-------|------|
| id | bigint PK |
| product_id | bigint FK ON DELETE CASCADE |
| url | text not null |
| alt | text not null default '' |
| sort_order | int not null default 0 |

### product_variants

| Kolom | Tipe |
|-------|------|
| id | bigint PK |
| product_id | bigint FK ON DELETE CASCADE |
| name | text not null (`S`, `M`, `L`, `Hitam`) |
| sku | text |
| price_delta | bigint not null default 0 |
| stock_qty | int not null default 0 |
| is_active | boolean not null default true |

### posts / testimonials / redirects / site_settings

```sql
create table posts (
  id bigint generated always as identity primary key,
  slug text unique not null,
  title text not null,
  excerpt text not null default '',
  body text not null default '',
  image_url text,
  status text not null default 'published' check (status in ('draft','published')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table testimonials (
  id bigint generated always as identity primary key,
  customer_name text not null,
  city text,
  rating smallint check (rating between 1 and 5),
  body text not null,
  image_url text,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create table redirects (
  id bigint generated always as identity primary key,
  from_path text unique not null,
  to_path text not null,
  status_code smallint not null default 301,
  created_at timestamptz not null default now()
);

create table site_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
```

## 4. Pemetaan dari hasil crawl

| `data/catalog.json` | Tujuan |
|---------------------|--------|
| `products[].slug` | `products.legacy_slug` **dan** `products.slug` (selama belum diganti) |
| `products[].sku` | `products.sku` |
| `products[].name` | `products.name` |
| `products[].description` | `products.description` (decoded HTML entity) |
| `products[].price` | `products.price` |
| `products[].compare_at_price` | `products.compare_at_price` |
| `products[].stock_status` | `products.stock_status` |
| `products[].image_url` | `products.image_url` + satu baris `product_images` |
| `products[].categories[]` | baris `product_categories` (`is_primary` = kategori pertama) |
| `products[].updated_at` | `products.updated_at` |
| `products[].source_url` | `products.source_url` |
| `categories[]` | tabel `categories` |
| `data/blog.json` | tabel `posts` (6 baris, `status='published'`) |

Aturan seed:

- Satu arah dan insert-only: `INSERT … ON CONFLICT DO NOTHING` untuk produk dan
  kategori. Produk baru dari seed langsung `status='published'`; produk yang sudah
  ada tidak pernah ditimpa, sehingga editan admin aman saat seed dijalankan ulang.
- Relasi kategori/gambar hanya dibuat bila produk benar-benar baru (`returning id`).
- Harga tidak pernah diturunkan otomatis; seed hanya mengisi, update manual.
- Aman dijalankan berulang (`go run ./cmd/seed > seed.sql` lalu psql, atau `make seed`).
- Untuk lokal mode JSON, `cmd/api` menyalin `data/catalog.json` sekali ke store
  writable `data/catalog.local.json` (gitignored); setelah itu store lokal menjadi
  sumber data admin dan `data/catalog.json` tidak diubah.

## 5. Integritas & invariant

1. `compare_at_price = 0 OR compare_at_price > price` (harga coret harus lebih tinggi).
2. `discount_percent = round((compare_at - price) / compare_at * 100)` bila diskon;
   dihitung di aplikasi, tidak disimpan.
3. `slug` hanya `a-z0-9-`, tanpa spasi, tanpa `--`.
4. `type='addon'` (fase 2) tidak tampil di grid katalog default. Seed saat ini mengisi
   semua produk sebagai `simple` karena crawl belum menandai produk add-on.
5. Hanya `status='published'` yang dikembalikan API publik, kategori, pencarian,
   produk terkait, MCP, dan statistik; `draft` dan `archived` hanya terlihat di
   endpoint admin. `stock_status` menentukan tampilan badge ketersediaan.
6. Hapus kategori yang masih dipakai → ditolak (`ON DELETE RESTRICT`).

## 6. Migrasi

- File: `migrations/000N_nama.up.sql` + `.down.sql` (saat ini `0001_init`,
  `0002_content`, dan `0003_admin_products`).
- Dijalankan manual (`make migrate`) atau lewat job deploy; tidak ada auto-migrate di
  startup aplikasi produksi.
- Perubahan skema baru = file baru, tidak pernah mengedit migrasi lama.
- Setiap migrasi wajib punya `down` yang benar-benar bisa dijalankan di dev.

Daftar rencana migrasi:

| No | Isi |
|----|-----|
| 0001 | categories, products, product_categories, product_images, product_variants |
| 0002 | posts, testimonials, redirects, site_settings |
| 0003 | status produk `draft`/`published`/`archived` + default `draft` |
| 0004 | orders, order_items, payments (fase 2) |

Tidak ada tabel admin/session di Postgres: kredensial admin berasal dari environment
dan sesi login disimpan di memori proses (single instance).
