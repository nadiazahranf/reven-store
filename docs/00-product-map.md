# 00 — Pemetaan Produk & Situs reven.id

Dokumen ini adalah **hasil pemetaan** situs lama (`https://reven.id`) yang menjadi
acuan data untuk storefront baru. Semua angka diambil dari crawl terakhir
(lihat `data/scrape-report.json`, `scraped_at` = 2026-12-16T05:01:07Z).

## 1. Ringkasan temuan

| Metrik | Nilai |
|--------|-------|
| URL di sitemap | 425 |
| Halaman produk (`/product/{slug}`) | 83 |
| Kategori | 10 |
| Artikel blog | 6 |
| Produk dengan harga diskon | 82 dari 83 |
| Produk tanpa gambar | 0 |
| Rentang harga | Rp 30.100 – Rp 2.200.000 |
| Halaman kategori berhasil di-crawl | 10/10 |
| Halaman produk berhasil di-crawl | 83/83 |

**Kesimpulan:** katalog bersih dan konsisten. Yang perlu diperbaiki di sistem baru
adalah *stock* (tidak tersedia di HTML publik), *deskripsi* (terpotong ±300 karakter
di JSON-LD), dan *varian* (warna/ukuran tidak terekspos ke publik).

## 2. Struktur informasi situs lama

```
/                                  Home (hero, Top Picks, New Arrivals, per-kategori)
/product/category/                 Semua produk (+ filter urutan)
/product/category/{slug}           Daftar produk per kategori
/product/{slug}                    Detail produk (React SPA, data via JSON-LD)
/blog, /blog/{slug}                Blog
/testimoni                         Testimoni
/tentang-kami                      Tentang
/cara-order                        Cara order (manual + WhatsApp)
/payment/confirm                   Konfirmasi pembayaran
/cart, /login                      Cart & akun
```

Pola URL kategori (10): `dompet`, `ikat-pinggang`, `tas-slingbag`, `waistbag`,
`handbag`, `aksesories`, `backpack`, `grafir-nama`, `totebag`, `sleeve`.

## 3. Sebaran kategori & harga

| Kategori | Slug | Jumlah | Harga min | Harga max | Harga rata-rata |
|----------|------|--------|-----------|-----------|-----------------|
| Handbag | `handbag` | 24 | Rp 326.000 | Rp 690.000 | Rp 478.763 |
| Slingbag | `tas-slingbag` | 19 | Rp 432.000 | Rp 1.280.000 | Rp 695.000 |
| Dompet | `dompet` | 17 | Rp 154.000 | Rp 320.000 | Rp 223.882 |
| Ikat Pinggang | `ikat-pinggang` | 5 | Rp 260.000 | Rp 300.000 | Rp 278.200 |
| Aksesoris | `aksesories` | 5 | Rp 115.000 | Rp 190.100 | Rp 148.420 |
| Backpack | `backpack` | 4 | Rp 1.230.000 | Rp 2.200.000 | Rp 1.627.500 |
| Waistbag | `waistbag` | 4 | Rp 410.000 | Rp 550.000 | Rp 478.500 |
| Sleeve | `sleeve` | 3 | Rp 504.000 | Rp 690.000 | Rp 584.667 |
| Totebag | `totebag` | 1 | Rp 900.000 | — | — |
| Grafir Nama | `grafir-nama` | 1 | Rp 30.100 | — | — |

Segmentasi harga: **entri** < Rp 350rb (dompet, aksesoris, grafir),
**core** Rp 400–800rb (handbag, slingbag, waistbag), **premium** > Rp 1,2 jt (backpack, tote, sleeve besar).

## 4. Diskon

Diskon tampil sebagai harga coret + badge persen, contoh:

| Produk | Harga normal | Harga jual | Diskon |
|--------|-------------|------------|--------|
| KHALID CLUCTH | Rp 829.000 | Rp 400.100 | 51% |
| KHALID POUCH | Rp 829.000 | Rp 400.100 | 51% |
| PENTADOR PHONE BAG | — | — | 51% |
| ASLAN WALLET | — | — | 49% |
| MARQUE SLINGBAG | Rp 1.030.000 | Rp 711.000 | 30% |

Implikasi model data: `price` (harga jual) **wajib** dipisah dari
`compare_at_price` (harga coret). Diskon dihitung, tidak disimpan sebagai angka mati,
supaya tidak drift saat harga diubah. Lihat `05-data-model.md`.

## 5. Temuan kualitas data (penting untuk migrasi)

1. **Stok tidak tersedia di HTML publik.** Semua produk tampil `InStock` di JSON-LD,
   padahal beberapa (mis. NEROW TOTEBAG, MAGNUS MULTIBAG) tampil "Out of Stock" di
   home. Artinya status stok hanya ada di admin/POS. → Di sistem baru, stok adalah
   data internal; publik hanya menerima `in_stock | out_of_stock | preorder` yang
   di-set manual.
2. **Deskripsi terpotong.** JSON-LD memotong deskripsi ±300 karakter
   (contoh: "…Dibuat dari"). → Saat migrasi, deskripsi harus diambil ulang dari admin
   atau ditulis ulang oleh tim konten; jangan pakai potongan ini sebagai final.
3. **Varian tidak terekspos.** Tidak ada ukuran/warna di data publik, padahal
   beberapa produk (Sleeve S/M/L, belt) jelas bervarian. → Model `product_variant`
   disiapkan, diisi manual.
4. **Kategori = keanggotaan halaman.** Satu produk muncul di tepat satu halaman
   kategori (total 83 = jumlah seluruh kategori), tetapi penamaannya tidak selalu
   cocok dengan nama produk: `NEROW TOTEBAG` terdaftar di kategori **Slingbag**,
   `ARCEN MULTI POCKET TOTEBAG` di **Totebag**. → Sistem baru memakai kategori
   eksplisit di DB, tidak menebak dari nama.
5. **Slug tidak konsisten.** Ada `khalid-clucth` (typo "clutch"), `brandon-wallet-77549`
   (ada angka), `reven-hazar-waistbag` (prefix brand). → Slug lama **disimpan**
   sebagai `legacy_slug` dan dipakai untuk 301 redirect agar SEO tidak hilang.
6. **Harga ganjil**: `Rp 400.100`, `Rp 190.100` — kemungkinan hasil pembulatan promo.
   Tidak diubah, tapi validasi harga baru minimal kelipatan Rp 1.000 disarankan.
7. **`grafir-nama` (Rp 30.100)** adalah *add-on*, bukan produk berdiri sendiri.
   Di sistem baru dimodelkan sebagai `product.type = addon` dan tidak muncul di grid
   utama.
8. **Kategori "aksesories"** (ejaan situs) dipertahankan sebagai slug; label UI
   ditulis "Aksesoris". Jangan rename slug tanpa redirect.

## 6. Inventaris produk

Tabel lengkap 83 produk (nama, slug, SKU, kategori, harga, diskon, stok, gambar,
URL sumber) ada di **[product-inventory.md](product-inventory.md)** — file generated
dari `data/catalog.json` lewat `node tools/gen-docs.mjs`. Jangan diedit manual.

## 7. Bagaimana data diambil

Pipeline: `tools/scrape.mjs` (read-only, tanpa login, hanya halaman publik).

```
sitemap.xml ──► daftar produk + lastmod
     │
     ├─► /product/category/{10 slug} ──► kartu produk (SSR):
     │        nama, harga jual, harga coret, badge diskon, gambar, slug
     │
     └─► /product/{slug} ──► JSON-LD Product:
              sku, deskripsi, harga, availability, gambar 1200px
                     │
                     ▼
              data/catalog.json  (merge + normalisasi)
```

Catatan teknis:

- Halaman detail adalah SPA; **satu-satunya data server-side** adalah
  `<script type="application/ld+json">` + meta OG. Karena itu JSON-LD jadi sumber
  detail, sedangkan harga coret hanya ada di kartu halaman kategori.
- Nama kelas CSS situs lama bersifat generated (`responsiveGroupOf-140-3-10`), jadi
  parser **tidak** bergantung pada class tersebut. Anchor yang dipakai:
  - kartu: `href="/product/{slug}"><span style="height:2.8em…">NAMA</span>`
  - harga: `span` berisi `Rp x.xxx` dengan penanda `line-through` untuk harga coret
  - badge: `>NN%</span>`
- Idempoten: jalankan ulang kapan pun; hasil ditulis ulang ke `data/`. Tidak ada
  request ke endpoint terlarang (`/_/`, `/cart`, `/search`, `/admin`).
- Rate limit: 6 worker paralel, retry 3× dengan backoff. Crawl penuh ±50 detik.

## 8. Pemetaan ke storefront baru

| Kebutuhan UI baru | Sumber data | Catatan |
|-------------------|-------------|---------|
| Grid katalog + filter kategori | `products` + `categories` | filter & sort dikerjakan backend |
| Detail produk | `products` + `product_images` + `product_variants` | varian diisi manual |
| Badge diskon | `compare_at_price > price` | dihitung, bukan field |
| "New Arrivals" | `products.updated_at` desc | dari `lastmod` sitemap |
| "Top Picks" | `products.is_featured` | kurasi manual (tidak ada di situs lama) |
| Testimoni | tabel `testimonials` | belum di-crawl (halaman dinamis) |
| Blog | `posts` (seed dari `data/blog.json`) | 6 artikel |
| Cara order / CS | config statis (`site_settings`) | WA +62 858-5228-9466 |
| Konfirmasi pembayaran | form + upload bukti (roadmap) | fase 2 |

## 9. Yang sengaja TIDAK dimigrasikan

- ±240 landing page kampanye lama (`/thanks-*`, `/bima-nu`, `/raps-ku*`, dst).
  Ini artefak iklan masa lalu; kalau masih ada trafik, tangani dengan satu route
  `/*` → 301 ke katalog (lihat `07-runbook.md` §redirect).
- Halaman `/rhsx`, `/apb`, `/rrs-` dll. — halaman uji tanpa konten produk.
