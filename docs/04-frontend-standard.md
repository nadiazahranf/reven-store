# 04 — Standar Frontend (Preact)

Status: **berlaku** · Versi: **3.1** · Terakhir diubah: 2026-12-20

Dokumen ini adalah kontrak tampilan storefront Reven. Versi 3.1 menetapkan arah visual
**Calm Minimalist Editorial**: tenang, low-contrast, netral, dengan garis rambut 1 px,
foto produk yang dominan, heading serif Newsreader, dan UI sans yang bersih. Referensi visual
kanonik ada di [`mockup-reference.html`](mockup-reference.html). Semua aturan di sini mengikat
dan tidak boleh dilanggar tanpa memperbarui dokumen ini lebih dulu.

> **Batas penting:** perombakan visual **tidak mengubah kontrak API backend**.
> Endpoint, query param, bentuk `data`/`meta`, kode error, dan tipe uang tetap mengikuti
> [`03-api-contract.md`](03-api-contract.md). Frontend hanya mengubah cara data disajikan.

---

## 0. Ringkasan perubahan v3.0 → v3.1

| Area | Keputusan |
|------|-----------|
| Palet | Soft Linen, Subtle Stone, Soft Charcoal, Muted Taupe, hairline `#E3DFD8` |
| Tipografi | **Newsreader** (heading) + **Plus Jakarta Sans** (body, UI, harga, nama produk kartu) |
| Layout | Container 1280 px, header satu baris 72 px, **tanpa announcement strip** |
| Foto | Kartu & kategori **4:5**; hero beranda full-bleed 86–90 vh foto editorial tunggal `/hero/workshop-hero.jpg` (1920×1080, cover `right center`, scrim asimetris kiri); detail 4:5; `object-fit: cover` |
| Radius | 4–8 px (`--radius-xs` s.d. `--radius-md`); tanpa badge mengambang |
| Komponen | Header pencarian inline melebar (transparan di puncak beranda, solid di halaman lain), hero editorial gelap, value strip, 5 kartu kategori, grid produk bersih, footer 4 kolom charcoal |
| Katalog | Strip tab kategori horizontal-scroll + baris pencarian/urutan 38 px |
| Interaksi | Hover halus (zoom gambar halus, underline), tanpa `translateY`/shadow mengambang |
| Batasan | Preact + TypeScript strict + CSS Modules, data API nyata, tanpa framework CSS baru |

> Perubahan dari v2.0: announcement bar dihapus, serif Playfair diganti Newsreader, palet
> krem/cognac diganti linen/taupe, radius diperkecil, dan CTA utama memakai Soft Charcoal.

---

## 1. Stack

| Kebutuhan | Pilihan | Alasan |
|-----------|---------|--------|
| UI | Preact 10 | 4 KB, API mirip React, cukup untuk katalog |
| Bahasa | TypeScript strict | kontrak API terasa saat coding |
| Build | Vite 5 | dev server cepat, output ES2020 |
| State | `@preact/signals` | reaktif tanpa boilerplate, tanpa provider |
| Routing | `preact-router` | 30 baris kode, history API |
| Styling | CSS custom properties + CSS Modules | scoped, nol dependency runtime |
| Test | Vitest + `@testing-library/preact` | ringan, jalan di CI |

Tidak dipakai: framework CSS (Tailwind/Bootstrap), state manager besar, GraphQL,
SSR/SSG, library i18n berat, library UI/ikon penuh.

**Aturan:** tidak menambah dependency runtime untuk kebutuhan visual. Semua efek, ikon,
dan layout dibuat dengan CSS/SVG inline.

---

## 2. Arah visual

Tiga kata yang menjadi patokan setiap keputusan desain: **tenang, netral, editorial**.

Ciri yang wajib terasa:

- **Whitespace lega.** Section dipisah jarak besar (`--section-y`), bukan tumpukan kartu rapat.
- **Foto sebagai fokus.** Gambar produk besar, konsisten, latar netral; teks tidak bersaing.
- **Low-contrast & netral.** Latar linen `#F7F6F3`, permukaan stone `#EFECE7`, teks charcoal
  `#2D2A26`, aksen taupe `#7D6B5D`. Tidak ada warna neon atau merah menyala.
- **Garis rambut & sudut halus.** Pemisah 1 px `#E3DFD8`, radius 4–8 px, bayangan sangat tipis.
  Tidak ada badge mengambang berbentuk pill atau kartu “melayang”.
- **Tipografi editorial.** Newsreader untuk heading; Plus Jakarta Sans untuk
  body, navigasi, tombol, dan harga. Tidak ada serif dekoratif lain.
- **Satu aksen kuat per layar.** CTA utama solid Soft Charcoal; aksi sekunder berupa tautan teks
  bergaris bawah rambut. Eyebrow memakai Muted Taupe.

Yang dihindari: gradien neon, sudut tajam, shadow hitam pekat, teks seluruhnya uppercase,
badge diskon merah menyala, animasi yang mengalihkan perhatian dari foto, dan announcement bar
di atas header.

---

## 3. Design tokens

`src/styles/tokens.css` adalah **satu-satunya sumber** warna, spacing, radius, shadow, dan
tipografi. Komponen **dilarang** menulis hex, `px` ajaib untuk spacing, atau nama font langsung.

### 3.1 Warna

```css
:root {
  /* Palet inti */
  --color-linen:        #f7f6f3; /* latar utama halaman */
  --color-stone:        #efece7; /* permukaan kartu, panel, media */
  --color-stone-hover:  #e7e3dc; /* hover permukaan / skeleton */
  --color-hairline:     #e3dfd8; /* garis 1 px, border */
  --color-charcoal:     #2d2a26; /* teks utama, CTA, footer */
  --color-warm-gray:    #6e6963; /* teks sekunder */
  --color-taupe:        #7d6b5d; /* aksen tenang: eyebrow, tautan, status aktif */
  --color-taupe-dark:   #66564a; /* hover CTA / aksen */
  --color-taupe-soft:   #f0ebe4; /* tint lembut untuk badge & notice */

  /* Netral & status */
  --color-white:        #ffffff;
  --color-on-dark:      #f7f6f3; /* teks di atas charcoal */
  --color-on-dark-muted:#c6bfb5; /* teks sekunder di atas charcoal */
  --color-on-dark-line: rgba(247, 246, 243, 0.12); /* garis di atas charcoal */
  --color-danger:       #8c4a42;
  --color-success:      #5c6f58;

  /* Alias kompatibilitas (nama lama tetap dipetakan ke palet v3) */
  --color-cream: var(--color-linen);   --color-sand: var(--color-stone);
  --color-espresso: var(--color-charcoal); --color-cognac: var(--color-taupe);
  --color-line: var(--color-hairline); --color-muted: var(--color-warm-gray);
}
```

Kontras yang sudah diverifikasi (WCAG 2.1 AA):

| Kombinasi | Rasio ± | Pemakaian |
|-----------|---------|-----------|
| Charcoal di Linen | 13.2:1 | teks utama, judul |
| Warm Gray di Linen | 5.0:1 | deskripsi sekunder |
| Taupe di Linen | 4.6:1 | eyebrow, aksen teks, tautan |
| Linen di Charcoal | 13.2:1 | tombol CTA utama, footer, band gelap |
| On-dark-muted di Charcoal | 7.9:1 | teks footer |
| Taupe-dark di Taupe-soft | 5.9:1 | badge diskon & notice |

Aturan pemakaian:

- `--color-linen` = latar `body` dan section terang.
- `--color-stone` = kartu, panel, ringkasan keranjang, tile kategori, permukaan gambar.
- `--color-charcoal` = teks utama, **satu-satunya CTA solid**, footer, band kontras.
- `--color-taupe` = eyebrow, status aktif, aksen teks, badge; bukan latar tombol utama.
- `--color-hairline` = semua garis 1 px pemisah dan border kartu/input.
- `--color-danger` hanya untuk aksi destruktif (“Hapus”, “Kosongkan”), bukan untuk harga coret.

### 3.2 Spacing

Skala 4 px dengan lompatan besar untuk section:

```css
--space-1: 4px;    --space-2: 8px;    --space-3: 12px;   --space-4: 16px;
--space-5: 24px;   --space-6: 32px;   --space-7: 40px;   --space-8: 48px;
--space-9: 64px;   --space-10: 80px;  --space-11: 96px;  --space-12: 128px;
--section-y: clamp(52px, 7vw, 84px);
```

- Jarak antar section memakai `--section-y`.
- Padding kartu: `--space-4` s.d. `--space-5`.
- Padding halaman horizontal memakai `--gutter`.

### 3.3 Radius & bayangan

```css
--radius-xs: 4px;
--radius-sm: 6px;
--radius-md: 8px;
--radius-field: 10px;
--radius-lg: 8px;
--radius-xl: 8px;
--radius-pill: 999px;

--shadow-xs: 0 1px 2px rgba(45, 42, 38, 0.04);
--shadow-sm: 0 2px 8px rgba(45, 42, 38, 0.05);
--shadow-md: 0 10px 28px rgba(45, 42, 38, 0.07);
--shadow-lg: 0 20px 48px rgba(45, 42, 38, 0.1);
```

- Radius utama 4–8 px: kartu, media, dan tombol memakai `--radius-sm`/`--radius-md`;
  kontrol field katalog (input pencarian, dropdown sort) memakai `--radius-field` 10 px.
  `--radius-pill` hanya untuk chip kategori dan kasus khusus, bukan untuk kartu atau CTA.
- Bayangan netral dan sangat tipis; kartu default **tanpa shadow** dan hanya mengandalkan
  border rambut + zoom gambar halus saat hover.
- Tidak ada `translateY` atau kartu melayang saat hover.

### 3.4 Layout & gerak

```css
--container: 1280px;
--gutter: clamp(16px, 4vw, 32px);
--header-height: 72px;
--announcement-height: 0px; /* announcement strip sudah tidak ada */
--transition: 180ms ease;
--transition-slow: 300ms ease;
```

- Breakpoint: **640 / 900 / 1200 px**, mobile-first (`min-width`).
- Animasi hanya `opacity` dan `transform`, durasi ≤ 320 ms, hormati
  `prefers-reduced-motion`.

---

## 4. Tipografi

```css
--font-display: "Newsreader", Georgia, "Times New Roman", serif;
--font-body: "Plus Jakarta Sans", "Inter", system-ui, -apple-system, "Segoe UI", sans-serif;
```

Dua family, tidak lebih. Dimuat dari Google Fonts dengan `display=swap`, `preconnect`,
dan subset latin. Newsreader dipakai untuk heading (`h1`–`h4`); seluruh UI,
body, navigasi, tombol, dan harga memakai Plus Jakarta Sans.

| Peran | Font | Ukuran | Aturan |
|-------|------|--------|--------|
| Hero H1 | Display | `clamp(28px, 3.6vw, 44px)` | weight 500, line-height 1.18, tracking `-0.02em` |
| Judul section H2 | Display | `clamp(24px, 2.8vw, 30px)` | weight 500, line-height 1.2 |
| Nama produk (kartu) | Body | 15 px | weight 600, line-height 1.4, tracking `-0.01em`, maksimal 2 baris |
| Judul halaman detail | Display | `clamp(28px, 3.6vw, 42px)` | weight 500 |
| Body / deskripsi | Body | 14–15 px | line-height 1.7–1.8, maksimal 68ch |
| Navigasi | Body | 13 px | sentence case, tracking normal, warna Warm Gray |
| Harga | Body | 13.5 px (kartu), 24–30 px (detail) | weight 600, `font-variant-numeric: tabular-nums` |
| Eyebrow / label | Body | 10–11 px | uppercase, tracking `0.13–0.2em`, warna Muted Taupe |

Aturan:

- Heading (`h1`–`h4`) memakai `--font-display`; body, navigasi, tombol, harga, dan nama produk
  kartu (weight 600, tracking `-0.01em`) memakai `--font-body`.
- Jangan memakai uppercase untuk paragraf, navigasi, tombol, atau nama produk.
- Maksimal dua weight berbeda dalam satu layar.
- Angka harga selalu memakai `tabular-nums` agar tidak “melompat” saat cart berubah.

---

## 5. Struktur folder

```
frontend/src/
├── main.tsx                 # mount <App /> ke #app
├── app.tsx                  # shell: header, outlet route, footer
├── routes/
│   ├── home.tsx             # hero editorial full-bleed, value strip, 5 kategori, produk pilihan, workshop, testimoni
│   ├── catalog.tsx          # /produk, /kategori/:slug
│   ├── product.tsx          # /produk/:slug
│   ├── cart.tsx             # /keranjang
│   ├── how-to-order.tsx     # /cara-order
│   └── not-found.tsx
├── components/
│   ├── header.tsx           # header satu baris + pencarian inline melebar + cart
│   ├── footer.tsx           # footer 4 kolom charcoal
│   ├── product-card.tsx     # kartu produk 4:5 + grid
│   ├── product-gallery.tsx  # galeri detail + thumbnail
│   ├── filter-bar.tsx       # chip kategori, pencarian, sort, reset
│   ├── price.tsx            # satu-satunya tempat format rupiah
│   ├── badge.tsx            # badge diskon & stok
│   ├── link.tsx             # <a href> bertipe wajib
│   ├── skeleton.tsx
│   └── empty-state.tsx
├── lib/
│   ├── api.ts               # semua fetch, typed
│   ├── format.ts            # formatRupiah, formatDate, imageUrl
│   ├── seo.ts               # document.title + meta description
│   ├── use-async.ts         # loading → ready | error + AbortController
│   └── whatsapp.ts          # handoff order
├── state/
│   └── cart.ts              # signal + persist localStorage
└── styles/
    ├── tokens.css
    ├── global.css
    ├── components.module.css
    └── routes.module.css
```

Aturan:

- **Route = container.** Boleh memanggil `api.*` dan menyimpan state halaman.
- **Component = presentational.** Menerima props, tidak fetch, tidak tahu URL.
- Tidak ada folder `utils/`. Helper kecil jadi fungsi di file yang memakainya.
- Satu file = satu komponen dengan **named export**.
- Tidak ada `fetch` di komponen/route; semua lewat `lib/api.ts`.

---

## 6. Data & state (ringkas)

- Kontrak API tidak berubah. Tipe di `lib/api.ts` tetap cermin `03-api-contract.md`.
- Uang disimpan sebagai integer rupiah; format hanya saat render lewat `<Price />`.
- Filter katalog hidup di URL: kategori sebagai segmen path (`/kategori/:slug`), pencarian
  `?q=`, urutan `?sort=`, dan halaman `?page=` — bukan signal global.
- Cart memakai `@preact/signals` dan dipersist ke `localStorage` (hanya cart).
- Loading: `idle → loading → ready | error`; skeleton saat loading, `empty-state` saat kosong.
- Semua request memakai `AbortController`; hasil basi diabaikan.

---

## 7. Komponen standar

### 7.1 Header satu baris (tanpa announcement strip)

- Announcement bar **dihapus**; header langsung berada di atas konten.
- Sticky di `top: 0`; default (semua halaman non-beranda dan beranda setelah scroll) memakai latar
  Soft Linen semi-transparan dengan `backdrop-filter: blur(10px)`, garis bawah 1 px
  `--color-hairline`, dan teks `#2D2A26`.
- Tinggi 72 px desktop, 72 px mobile. Satu baris: brand kiri, navigasi tengah, aksi kanan.
- **Header transparan khusus beranda:** saat `path === "/"`, `scrollY ≤ 8`, dan panel menu
  seluler tertutup, header memakai varian `.headerTransparent` — latar transparan tanpa border
  hairline/backdrop blur, scrim gradien gelap tipis setinggi 72 px di belakangnya, teks/ikon
  off-white `#F7F6F3`. Listener scroll pasif memperbarui state (`threshold 8 px`) dan disinkronkan
  ulang saat URL berubah; kelas kembali solid dengan transisi warna 180 ms ketika pengguna
  scroll, membuka panel menu seluler, atau berpindah ke halaman lain. Pencarian dan mega menu
  yang terbuka di puncak beranda tetap memakai header transparan (field pencarian putih dengan
  ikon gelap).
- Komponen `components/header.tsx`: logo gambar `/reven-logo.jpg` (40 × 40 px) di-mask dengan
  `/reven-logo-mark.png` (PNG alpha turunan logo asli; berkas JPG asli dipertahankan) agar latar
  putih JPEG transparan. Di header solid mark berwarna gelap; di header transparan diberi
  `filter: invert(1)` sehingga mark menjadi off-white tanpa kotak latar. Logo tetap menjadi
  tautan beranda.
- Navigasi utama (desktop ≥ 900 px): **Semua Produk** → `/produk`, **Kategori** (tombol mega
  menu), **Testimoni** → `/#testimoni`, **Blog** → `https://reven.id/blog` (tab baru). Item
  aktif memakai teks Soft Charcoal + garis bawah 1 px charcoal; non-aktif Warm Gray.
  - Mega menu Kategori terbuka lewat hover (dengan delay tutup) atau klik, menampilkan dua
    kelompok kategori asli dari API (“Tas & Perjalanan”, “Dompet & Detail”) dan tautan ke tiap
    `/kategori/:slug`. Label grup non-clickable: 11 px, weight 500, `#7A736B`, letter-spacing
    `0.06em`, garis bawah 1 px `--color-hairline`, tanpa hover/pointer; jarak ke item pertama
    6 px. Panel `min(400px, calc(100vw - 32px))`, padding `18px 24px`, column-gap 36 px,
    divider vertikal di tengah gap, jarak antar item 6 px (padding item `5px 8px`) seragam di
    kedua kolom. Kartu memakai bayangan halus dan backdrop `rgba(45, 42, 38, 0.14)`; Grafir
    Nama tampil polos tanpa badge. `Escape` dan klik di luar menutup panel lalu mengembalikan
    fokus ke tombol Kategori.
- Aksi kanan:
  - **Pencarian inline** — tombol ikon kaca pembesar; saat diklik, kolom input melebar ke kiri
    (transisi width/opacity ±260 ms) dengan border rambut, background putih, tombol tutup ×,
    dan fokus otomatis. Submit menuju `/produk?q=<kata>`; `Escape` menutup. Saat terbuka,
    navigasi diredupkan (`opacity: .35`) dan tautan sekunder disembunyikan.
  - **Keranjang** — tombol bordered `--radius-sm`, ikon + label “Keranjang” (≥ 640 px) +
    penghitung jumlah kotak kecil `--radius-xs` berlatar charcoal.
  - **Login** — tautan teks menuju `/login`.
  - **Menu mobile** (< 900 px) — tombol ikon yang membuka panel nav di bawah header.
- Pencarian tertutup memakai `tabindex="-1"` dan `aria-hidden="true"`; tombol ikon memakai
  `aria-label`.

### 7.2 Navbar

- Navbar menyatu dengan header satu baris (§7.1); tidak ada bar terpisah. Pencarian inline
  berada di grup utilitas kanan bersama keranjang dan Login.
- Mobile: nav berubah menjadi panel linen di bawah header dengan tautan Semua Produk,
  Kategori (akordeon sub-kategori), Testimoni, Blog, dan Login; pencarian tetap inline di
  header, bukan di dalam panel menu.
- Item aktif di mobile memakai warna Muted Taupe.
- Header tidak terpengaruh perubahan font heading: logo gambar dan seluruh navigasi tetap
  Plus Jakarta Sans.

### 7.3 Product card

- Gambar **rasio 4:5** (`aspect-ratio: 4 / 5`), `object-fit: cover`, latar Subtle Stone, border
  1 px `--color-hairline`, sudut `--radius-sm` (6 px). Rasio ini wajib sama di beranda, katalog,
  dan produk terkait.
- **Tanpa badge mengambang.** Diskon ditampilkan sebagai teks inline `-26%` (11 px, weight 600,
  Taupe-dark) di sebelah harga coret; produk stok habis memakai label netral kecil “Stok habis”
  di sudut kiri bawah gambar (latar linen, `--radius-xs`) plus `opacity: .55` pada gambar.
- Body kartu tanpa latar/padding kotak, `flex: 1` agar aksi selalu sejajar di dasar kartu:
  kategori (uppercase 10 px, tracking `0.13em`, Muted Taupe) → nama produk (**Plus Jakarta
  Sans** 15 px, weight 600, line-height 1.4, tracking `-0.01em`, Title Case via
  `formatProductName`, tinggi minimum 2.8em untuk 2 baris, maksimal 2 baris) → baris harga
  (`<Price />`, IDR, weight 600) + diskon inline (`-26%`). Padding atas caption 14 px, jarak
  antar elemen 3 px.
- Tinggi nama yang seragam membuat baris harga dan tautan aksi sejajar antar kartu dalam satu
  baris grid.
- Harga coret `12 px` weight 500 Warm Gray (`#6E6963`, kontras ±5,0:1 di linen) + `line-through`,
  **bukan** merah; label diskon `11 px` weight 600 Taupe-dark (`#66564A`, ±6,5:1) tetap lebih
  tenang dari harga utama charcoal weight 600 `13.5 px` (±13,2:1). Nama produk dari API
  (all-caps) dikonversi ke Title Case hanya saat render kartu; data sumber tidak berubah.
- Hover: zoom gambar halus `scale(1.02)` (300 ms) dan nama produk berubah ke Muted Taupe dark;
  tidak ada `translateY` atau shadow.
- Aksi cepat berupa **tautan teks bergaris rambut** “+ Keranjang” (11 px, weight 500) yang
  berubah menjadi “Ditambahkan” selama ±2,4 detik; disabled untuk stok habis. Umpan balik
  diumumkan lewat `role="status"` di halaman. Aksi cepat tersedia di beranda **dan** katalog.
  Jarak aksi ke harga minimal 12 px; aksi terdorong ke bawah kartu (`margin-top: auto`).
- Grid: 1 kolom (< 640 px), 2 kolom ≥ 640 px, 3 kolom ≥ 820 px, 4 kolom ≥ 1120 px; gap baris
  40–48 px, gap kolom 24–32 px. Empat kartu pertama `loading="eager"`, sisanya `lazy`.

### 7.4 Filter / sort bar

- Dua lapis: **strip kategori** (tab horizontal-scroll) di atas dan **baris toolbar**
  pencarian + urutan di bawahnya. Tanpa garis bawah section; jarak ke baris meta diatur margin.
- Strip kategori: `overflow-x: auto` tanpa scrollbar, `scroll-snap` per chip, kontainer
  `padding: 0`, garis bawah 1 px `--color-hairline`, tanpa overflow horizontal halaman.
  Semua 10 kategori asli dari API + “Semua”.
  - Chip: tab teks 13 px, tinggi 27 px (line-height 1.4 + padding bawah 8 px), radius 0,
    latar transparan, border-bottom 1 px transparan, gap 24 px antarchip; hover teks Soft
    Charcoal tanpa latar. Fokus keyboard memakai `outline-offset: -2px` agar ring tidak
    terpotong kontainer scroll.
  - Chip aktif (`aria-pressed="true"`): teks Soft Charcoal weight 500 dengan garis bawah
    1 px Soft Charcoal — **bukan** pill maupun latar penuh.
  - Jumlah produk: 10 px, Warm Gray, `tabular-nums`, opacity 0.72; chip aktif memakai Taupe
    dark opacity 0.85. “Semua” menampilkan total produk dari jumlah kategori.
- Toolbar longgar: flex `gap: 12px`, tinggi kontrol 38 px, tanpa kotak pembungkus dan tanpa
  divider vertikal. Search dan dropdown sort adalah dua kontrol terpisah dengan tinggi 38 px,
  radius `--radius-field` (10 px), border 1 px `--color-hairline` `#E3DFD8`, latar
  `--color-stone` `#EFECE7` tanpa bayangan default, serta `focus-within` border taupe + ring
  lembut. Isinya:
  - Input pencarian di kiri dengan `max-width: 340px` (desktop) agar tidak memanjang sampai
    kontrol urutan, ikon kaca pembesar kiri, dan tombol × untuk menghapus; submit lewat
    **Enter** (`enterkeyhint="search"`), tanpa tombol “Cari” terpisah.
  - Kontrol urutan di kanan (`margin-left: auto`, jarak label ke dropdown 8 px) berisi label
    “Urutkan” 11 px non-uppercase (`letter-spacing: 0.01em`, Warm Gray) yang menjadi sr-only
    di < 720 px dan `<select>` berchevron kustom; di < 600 px pencarian memakai satu baris
    penuh dan sort/Reset berada di baris kedua.
  - Tautan **Reset** uppercase 10.5 px bergaris rambut muncul di ujung kanan hanya saat filter
    aktif (kategori, kata kunci, atau urutan bukan “Terbaru”), mengembalikan ke `/produk`.
- Selama kategori dimuat, strip menampilkan skeleton 72 × 12 px; tidak ada chip kosong.
- Hasil pencarian diumumkan lewat `role="status"` (“1–12 dari 19 produk · halaman 1 dari 2”).
- Toolbar tidak sticky; berada tepat di bawah page head katalog.

### 7.5 Cart summary

- Panel Subtle Stone, border 1 px rambut, radius `--radius-md` (8 px), padding 24 px.
- Judul Display 22 px, lalu baris Subtotal, Ongkir (“Dihitung CS”), dan Total estimasi
  dengan angka besar (Body 24 px, weight 600, `tabular-nums`).
- CTA utama **full width** Soft Charcoal dengan teks Linen, radius `--radius-sm`:
  “Lanjut pesan via WhatsApp”. Di bawahnya catatan kecil tentang konfirmasi stok/ongkir dan
  alamat ambil di toko.
- Stepper qty tiap baris dibatasi 1–20; tombol − nonaktif pada qty 1 dan + nonaktif pada qty 20.
  Perubahan qty diumumkan lewat `aria-live="polite"`.
- Di desktop panel sticky di bawah header; di mobile tampil setelah daftar item.
- Total wajib memakai `<Price />` / `formatRupiah`; tidak ada perhitungan ongkir di client.

### 7.6 Footer 4 kolom

- Latar Soft Charcoal, teks `--color-on-dark` / `--color-on-dark-muted`, tanpa radius.
- Empat kolom di desktop (`4fr 2fr 2fr 4fr`, gap 48 px): **Brand**, **Katalog**, **Bantuan**,
  **Workshop & Kontak**. Di tablet 2 kolom, di mobile 1 kolom.
- Kolom brand: wordmark Display 18 px + sublabel `LEATHER GOODS`, paragraf singkat, tautan
  WhatsApp CS bergaris bawah rambut.
- Kolom katalog: Semua produk, Tas selempang, Dompet kulit, Ransel & kerja, Aksesoris.
- Kolom bantuan: Cara order, Keranjang belanja, Garansi & perawatan, Pengiriman.
- Kolom workshop & kontak: alamat toko, jam operasional (Senin–Sabtu, 09.00–17.00 WIB), email.
- Bar bawah: garis 1 px `--color-on-dark-line`, copyright kiri, “Transfer bank & e-wallet ·
  Dikirim ke seluruh Indonesia” kanan.

### 7.7 Tombol & badge

- Tinggi minimal 44 px, radius `--radius-sm` (6 px), padding 10 × 22 px, font Body 13 px
  weight 500, sentence case (tanpa uppercase/tracking lebar).
- Varian:
  - `btnPrimary` — latar Soft Charcoal, teks Linen → hover **Muted Taupe dark** `#66564a`.
  - `btnOutline` — border rambut, teks Soft Charcoal, transparan → hover latar Subtle Stone
    dengan border taupe.
  - `btnGhost` — latar Subtle Stone, teks Soft Charcoal → hover Stone Hover.
  - `btnLight` — latar Linen, teks Soft Charcoal (untuk band gelap) → hover putih.
- Fokus: `:focus-visible` outline 2 px Muted Taupe, offset 2 px; di atas charcoal memakai Linen.
- Badge diskon & stok tersedia: latar Taupe-soft, teks Taupe-dark, radius `--radius-xs`.
  Badge stok habis: Subtle Stone + Warm Gray. Tidak ada badge berbentuk pill mengambang.

### 7.8 Harga

- Hanya `<Price />` yang boleh menampilkan nominal. `formatRupiah` tetap satu-satunya
  implementasi format.
- `compare_at_price` ditampilkan coret hanya bila lebih besar dari harga.
- Harga besar (detail) memakai Body 24–30 px weight 600, `tabular-nums`, bukan serif.

---

## 8. Struktur section per halaman

### 8.1 Beranda (`/`)

1. **Header satu baris** (global, tanpa announcement strip).
2. **Hero foto editorial full-bleed** — section selebar viewport (`width: 100%`, `min-height`
   86 vh mobile / 90 vh ≥ 900 px, `overflow: hidden`, `position: relative`, latar
   `#241A13`) dengan `margin-top:
   calc((var(--header-height) + 1px) * -1)` agar hero berada tepat di bawah header
   transparan tanpa celah 1 px.
   - **Sisi kiri (~45–50%)** `.heroCopy` dibatasi `max-width:
     clamp(360px, 38vw, 580px)` sehingga teks/CTA tidak pernah tertimpa visual. Kicker
     “Atelier Kulit Asli · Malang” uppercase 12 px tracking `0.15em` warna `#D6CFC7`; H1
     “Tas dan dompet kulit sapi asli, dibuat tenang untuk pemakaian harian.” Newsreader
     32–48 px, line-height 1.25, warna `#FBF9F6`; subtext Plus Jakarta Sans `#D6CFC7`
     max-width 480 px; CTA “Lihat Koleksi” solid `#3A332B` border `#E3DFD8` teks `#FBF9F6`
     (hover `#4A4036`) + tautan “Cara Order & Konsultasi →” krem `#EFE9DF` bergaris bawah
     tipis dengan panah bergeser saat hover. Tidak ada indikator slide/dots di hero.
   - **Satu gambar hero penuh** — `/hero/workshop-hero.jpg` (1920×1080, turunan editorial
     dari `/hero/briefcase.jpg` dengan latar panel kayu & meja diperpanjang mulus tanpa
     sambungan) dirender sebagai satu `<img>` `.heroMedia` di dalam `.heroVisual` yang
     menutupi seluruh hero. `object-fit: cover`, `object-position: right center`, tanpa mask
     atau komposisi dua foto; briefcase berada utuh di kanan. Sedikit warm/contrast pada foto:
     `filter: saturate(1.05) contrast(1.04) brightness(1.01)` tanpa menggelapkan detail
     bayangan meja.
   - **Scrim asimetris** — `.heroOverlay` adalah `linear-gradient(90deg, rgba(36, 26, 19,
     0.86) 0%, rgba(36, 26, 19, 0.68) 24%, rgba(36, 26, 19, 0.48) 48%, rgba(36, 26, 19,
     0.28) 72%, rgba(36, 26, 19, 0.08) 100%)`: kiri gelap hangat agar teks tajam, kanan
     hampir transparan agar detail kulit dan produk tetap hidup.
   - **Mobile (< 900 px)** — hero menjadi kolom: teks di atas di atas latar `#241A13`,
     lalu `.heroVisual` di bawah memakai gambar tunggal yang sama (`object-fit: cover`,
     `object-position: right center`, `flex: 1 1 auto`, `min-height: clamp(270px, 38vh,
     380px)`); fade atas tipis `.heroVisual::after` (solid 0% → 0.72 @8% → 0.3 @22% →
     0.08 @48% → 0.04 @100%) hanya menyentuh latar kayu dan tidak memotong briefcase.
     `.heroOverlay` horizontal dimatikan di mobile. Data produk/kategori hero tetap dari API
     namun tidak dipakai sebagai visual hero.
3. **Value strip 4 kolom** — border atas hairline `#E3DFD8` (batas dark-to-light yang
   disengaja) dan border bawah hairline, latar linen, ikon stroke 18 px `#7A736B`
   (tag, shield, pin, box) di kiri judul tiap kolom;
   100% Kulit Sapi Asli, Garansi Jahitan, Buatan Malang, Pengiriman Seluruh Indonesia. Divider
   antar-kolom berupa hairline `#E3DFD8` inset vertikal (24 px atas/bawah di desktop, 20 px di
   2 kolom), divider baris mobile inset 16 px dari tepi luar; deskripsi memakai `text-wrap:
   pretty` agar tidak menyisakan satu kata menggantung. 2 kolom di mobile, 4 kolom ≥ 1000 px.
   Section “Lima siluet utama.” di bawahnya tidak berubah.
4. **Kategori** — lima kartu potret 4:5 (Tas Selempang, Dompet Kulit, Ransel & Kerja, Tote Bag,
   Aksesoris) dengan foto produk pertama dari API per kategori, label + jumlah produk di bawah
   gambar. Grid 2 kolom mobile → 3 → 5 kolom desktop. Wrapper foto `overflow: hidden`; saat
   hover/`:focus-visible` foto zoom halus `scale(1.03)` dengan
   `transform 350ms cubic-bezier(0.22, 1, 0.36, 1)` tanpa shadow/lift, nama kategori memakai
   underline 1 px (hairline saat diam → taupe saat hover) `text-underline-offset: 4px`, dan
   zoom dimatikan pada `prefers-reduced-motion: reduce`. Padding bawah section dirapatkan
   (`clamp(28px, 3.5vw, 44px)`) agar transisi ke section Produk pilihan tidak menyisakan ruang
   kosong berlebih.
5. **Produk pilihan** — tab garis bawah (Semua, Tas, Dompet, Ransel, Aksesoris) yang memfilter
   maksimal 8 kartu dari `fetchProducts({ sort: "newest", page_size: 24 })`. Khusus tab “Semua”,
   delapan kartu pertama disusun ulang secara deterministik (`spreadFeatured`) agar kategori
   tersebar merata di dua baris: bucket terbanyak diambil bergantian, tanpa tiga kategori sama
   berurutan, dan saat sisa seri diutamakan kategori berbeda dari sebelumnya. Tab lain tetap
   memakai urutan API. Setiap kartu memiliki aksi cepat “+ Keranjang”. Skeleton saat loading,
   `empty-state` saat kosong/error.
6. **Material & Workshop** — blok 2 kolom: foto produk (kiri) + narasi kulit full-grain,
   tiga poin bernomor `01`–`03` (pilih & konsultasi, pembayaran, pengiriman), tautan
   “Cara order & konsultasi”.
7. **Testimoni** — tiga kartu Subtle Stone berbingkai rambut, padding ringkas `18px 20px`,
   tanpa margin bawaan `<figure>`, kutipan rata kiri menyatu dengan blok identitas di bawahnya.
   Nama dan kota · produk dipisahkan hairline atas + padding 12 px; tanpa label “Terverifikasi”,
   avatar, atau badge ramai. Grid 1 kolom mobile → 3 kolom ≥ 820 px, kartu mengikuti panjang
   kutipan (`align-items: start`). Heading section: “Cerita pemakaian.”

Data produk dan kategori wajib berasal dari API; tidak ada produk dummy di route.

### 8.2 Katalog (`/produk` dan `/kategori/:slug`)

1. Page head: breadcrumb kecil (Beranda / Katalog / Kategori), H1 Display, lead satu kalimat.
   Untuk kategori, lead memakai deskripsi kategori dari API bila ada. Ritme vertikal khusus
   katalog bertahap: breadcrumb `margin-bottom: 8px`, heading `12px`, deskripsi `24px` sebelum
   strip chip.
2. Filter/sort bar: strip tab kategori dengan jumlah produk, baris toolbar berisi pencarian
   (Enter untuk submit), urutan, dan tautan Reset. Semua perubahan menulis ulang URL dan
   mereset halaman ke 1.
3. Baris meta hasil (`role="status"`, margin atas 24 px, margin bawah 32 px ke grid, 12 px):
   rentang produk, total, kata kunci, dan nomor halaman.
4. Grid produk 12 per halaman memakai komponen kartu yang sama dengan beranda.
5. Pagination (tombol Sebelumnya/Berikutnya + “Halaman x dari y”), hanya muncul bila > 1 halaman.
6. State: skeleton chip + skeleton grid saat memuat, `empty-state` untuk hasil kosong (CTA
   “Reset filter” bila filter aktif), error state dengan tombol coba lagi.
7. `/kategori/:slug` memakai layout yang sama; H1 = nama kategori dari API. Slug tak dikenal
   menampilkan lead “Kategori tidak ditemukan” dan tetap menyediakan filter kategori.

### 8.3 Detail produk (`/produk/:slug`)

1. Breadcrumb: Beranda / Katalog / Kategori / Nama produk.
2. Dua kolom di desktop:
   - **Kiri:** galeri foto 4:5 besar, latar Subtle Stone, radius `--radius-md`, `fetchpriority="high"`,
     dengan caption pandangan aktif dan tiga thumbnail (tampak penuh, detail kulit, detail
     jahitan). API saat ini hanya mengirim satu `image_url`, jadi ketiga tampilan memakai foto
     yang sama dengan crop/zoom berbeda; komponen siap menerima foto tambahan bila kontrak
     API berkembang.
   - **Kanan:** kategori (uppercase Muted Taupe) → H1 Display → harga + badge stok → catatan hemat →
     deskripsi → baris qty + “Tambah ke keranjang” (charcoal) + “Tanya via WhatsApp” (outline,
     full width) → panel **Material & perawatan** (material, konstruksi, karakter patina,
     perawatan) → meta list (SKU, kategori, diperbarui, pengiriman) → fine print.
3. Kolom kanan sticky hanya pada viewport tinggi (≥ 900 × 1000 px) agar CTA tidak terpotong
   di laptop pendek.
4. Notifikasi `aria-live` setelah menambah ke cart + tautan ke keranjang.
5. **Produk terkait** — maksimal 4 kartu, judul “Masih dari {kategori}”.

### 8.4 Keranjang (`/keranjang`)

1. Page head: breadcrumb “Beranda / Keranjang” (spasi 8 px, seluruhnya Warm Gray muted, termasuk
   item aktif), H1 Newsreader “Keranjang”, lead “Periksa pesanan Anda, lalu lanjutkan ke WhatsApp
   untuk konfirmasi stok dan ongkir.” Ritme atas dirapatkan lewat `.cartHead` (padding atas 24 px,
   jarak breadcrumb→judul dan judul→lead 8 px) plus padding atas `.cartLayout` 16 px — total
   konten naik ±32 px tanpa mepet header.
2. Asymmetric grid dalam `.container` (1280 px):
   - **Desktop ≥ 960 px:** kolom kiri ±65% (`1.65fr`) untuk daftar item, kolom kanan ±35%
     (`minmax(320px, 0.9fr)`) untuk panel Ringkasan dengan `position: sticky; top: calc(var(--header-height) + 24px)`.
   - **Mobile < 960 px:** satu kolom, urutan item lalu Ringkasan.
   - **Item card:** kartu Subtle Stone + border hairline, thumbnail 96 px mobile / 104 px ≥ 640 px
     (`object-fit: cover`, border 1 px `#E3DFD8`, radius 6 px), kolom tengah berisi nama produk
     Plus Jakarta Sans 14 px weight 600 Title Case (via `formatProductName`, data asli tidak
     diubah), harga satuan, dan stepper `− 1 +` (34 px, latar linen); sisi kanan (desktop) /
     baris aksi (mobile) berisi subtotal item `tabular-nums` dan tombol “Hapus” muted danger.
   - **Bar aksi bawah daftar:** hairline atas, “← Lanjut belanja” di kiri dan “Kosongkan keranjang”
     di kanan (konfirmasi inline tetap di tempat yang sama).
3. **Panel Ringkasan:** seksi `#EFECE7` dengan border hairline `#E3DFD8`, padding 24 px mobile /
   32 px ≥ 640 px, judul “Ringkasan” Newsreader `clamp(20px, 1.8vw, 22px)` line-height 1.25.
   Baris `flex space-between` + `tabular-nums`: “Subtotal (n item)”, “Ongkos kirim — Dihitung CS”,
   lalu “Total estimasi” dengan border-top hairline; nominal total Plus Jakarta Sans
   `clamp(18px, 1.6vw, 20px)` weight 600 `tabular-nums` agar seimbang dengan label 13 px. Tombol
   CTA charcoal blok penuh tinggi ≥ 48 px (`Lanjut pesan via WhatsApp`) menjadi elemen terakhir
   panel; catatan CS dan alamat toko tidak diulang di sini karena sudah tersedia di footer.
4. Empty state: breadcrumb + page head, lalu “Keranjang masih kosong” + CTA “Mulai belanja”.
5. Handoff WhatsApp berisi daftar produk, qty, dan total estimasi; format pesan tidak berubah.

### 8.5 Cara order (`/cara-order`)

1. Page head: breadcrumb, H1 Display + lead.
2. **Langkah** bernomor 01–04 dalam kartu Subtle Stone (2 kolom desktop, 1 kolom mobile):
   pilih produk, kirim pesanan, konfirmasi stok & ongkir, bayar & terima.
3. **Info grid** 3 kartu: Pembayaran, Pengiriman, Garansi & perawatan.
4. **Contact band** Soft Charcoal dengan daftar kontak dan CTA “Mulai belanja”.

### 8.6 404

- Eyebrow “404” dengan garis tipis kiri-kanan, H1 Display besar, satu paragraf, dua CTA
  (Buka katalog / Ke beranda). Tanpa breadcrumb dan tanpa band gelap.

---

## 9. Aturan styling

- **Token wajib.** Tidak ada hex, `rgba`, nama font, atau nilai spacing ajaib di file
  `*.module.css`. Pengecualian: overlay/palet hero lookbook (`#1A1613`, `#D6CFC7`, `#FBF9F6`,
  `#3A332B`, `#EFE9DF`, `#E6C79C`, `#E3DFD8`) dan `rgba` transparan pada header transparan/hero
  sesuai brief visual; nilai reuse lain memakai token.
- CSS Modules untuk komponen & route; `tokens.css` + `global.css` hanya untuk fondasi.
- Mobile-first, `min-width`. Tidak ada layout desktop yang “diturunkan” dengan `max-width`.
- Container: `max-width: var(--container)`, padding inline `var(--gutter)`.
- Garis pemisah 1 px `--color-hairline`; hindari border tebal.
- Permukaan bergantian: Soft Linen → Subtle Stone (kartu/panel) → Soft Charcoal (band kontras
  & footer). Maksimal satu band gelap per halaman di luar footer.
- Rasio foto: kartu, kategori, dan detail **4:5**; hero beranda full-bleed 86–90 vh (tanpa
  rasio tetap); gambar keranjang 1:1.
- `prefers-reduced-motion` mematikan transform/zoom, bukan hanya mempercepat.

---

## 10. Aksesibilitas

- Target WCAG 2.1 AA; kontras teks ≥ 4.5:1 (token sudah dipilih untuk itu).
- Struktur landmark: `<header>`, `<nav aria-label>`, `<main id="main">`, `<footer>`.
- Semua interaktif = `<button>`/`<a>`; tidak ada `<div onclick>`.
- `aria-label` untuk tombol ikon (cart, menu, pencarian, qty).
- Fokus terlihat: `:focus-visible { outline: 2px solid var(--color-taupe); outline-offset: 2px }`.
- Form: `<label>` eksplisit (boleh `sr-only`), error dekat field, `aria-live="polite"` untuk
  perubahan cart dan hasil filter.
- `lang="id"` di `<html>`; `alt` gambar = nama produk, bukan “gambar”.
- Target sentuh minimal 44 × 44 px; jarak antar kontrol ≥ 8 px.
- Tidak mengandalkan warna saja untuk status (selalu ada teks: “Stok habis”, “-26%”).

---

## 11. Performa

- Bundel awal ≤ 60 KB gzip; cek laporan `npm run build`.
- Route di-`lazy` bila > 20 KB (`import()` + `<Suspense>` skeleton).
- Gambar: `imageUrl(url, 600)` untuk kartu, `1200` untuk detail. Aset statis hero:
  `/hero/workshop-hero.jpg` (1920×1080, ±195 KB, satu-satunya foto hero yang dirender) —
  `width`/`height` eksplisit, `loading="eager"`, `decoding="async"`, `fetchpriority="high"`.
  `/hero/briefcase.jpg`, `/hero/slingbag.jpg` (800×1000), dan `/hero/wallet.png` (800×1000
  cutout transparan, ±622 KB) tetap tersedia sebagai aset sumber tetapi tidak dirender di
  hero. Logo memakai `/reven-logo.jpg` + mask `/reven-logo-mark.png` (10 KB).
- Font: maksimal 2 family, `display=swap`, subset latin, `preconnect`.
- SVG inline per ikon; tidak ada library ikon penuh.
- Jangan menambah gambar dekoratif besar selain satu foto hero yang dirender; ornamen lain
  dibuat dengan CSS.

---

## 12. Testing frontend

- Unit: `lib/format.ts` (rupiah, URL gambar), `state/cart.ts` (tambah, qty, total,
  persistensi), `api.ts` (mapping error & query string).
- Komponen: render `product-card` dengan fixture, cek nama/harga/alt/rasio.
- Integrasi: render `App` di jsdom, mock `fetch`, cek alur beranda → katalog → detail →
  keranjang → cara order.
- Vitest terpisah di `vitest.config.ts` (`jsdom`, `restoreMocks: true`).
- Tidak ada snapshot besar; assert perilaku, bukan markup.
- Gate PR: `npm run typecheck`, `npm run test`, `npm run build` hijau.

---

## 13. Checklist review frontend

- [ ] Semua warna/spacing/radius/shadow/font memakai token (§3–§4)
- [ ] Tanpa announcement bar; header satu baris dengan pencarian inline melebar (§7.1–§7.2)
- [ ] Kartu produk 4:5 tanpa badge mengambang, harga IDR lewat `<Price />` (§7.3)
- [ ] Filter/sort bar, cart summary, dan footer 4 kolom sesuai §7.4–§7.6
- [ ] Struktur section tiap halaman sesuai §8
- [ ] State loading, empty, dan error ada di setiap halaman data
- [ ] Alur beli bisa diselesaikan dengan keyboard saja
- [ ] Kontras AA, `prefers-reduced-motion` dihormati
- [ ] Tidak ada `fetch` di komponen/route, tidak ada perubahan kontrak API
- [ ] `npm run typecheck`, `npm run test`, `npm run build` hijau
- [ ] Bundel tidak naik > 10% tanpa alasan

---

## 14. Catatan sinkronisasi implementasi

**2026-12-21 — hero Beranda jadi satu foto editorial full-bleed + scrim asimetris**

- `public/hero/workshop-hero.jpg` (1920×1080, ±195 KB) ditambahkan: komposisi editorial
  tunggal dari `/hero/briefcase.jpg` dengan panel kayu dan meja diperpanjang mulus ke kiri,
  briefcase utuh di kanan, tanpa watermark atau sambungan latar.
- `routes/home.tsx`: `.heroVisual` kini berisi satu `<img>` `.heroMedia`
  (`/hero/workshop-hero.jpg`, 1920×1080, eager, `fetchpriority="high"`); dua foto terpisah
  (slingbag + briefcase) dihapus dari hero.
- `styles/routes.module.css`: `.hero` berlatar `#241a13`; `.heroVisual` full-bleed dengan
  `.heroMedia { object-fit: cover; object-position: right center; filter: saturate(1.05)
  contrast(1.04) brightness(1.01); }` tanpa mask/sambungan. `.heroOverlay` diganti gradien
  asimetris `linear-gradient(90deg, rgba(36, 26, 19, 0.86) 0%, rgba(36, 26, 19, 0.68) 24%,
  rgba(36, 26, 19, 0.48) 48%, rgba(36, 26, 19, 0.28) 72%, rgba(36, 26, 19, 0.08) 100%)`.
  Aturan lama `.heroShot*`, `.heroVisual::after` desktop, dan `.hero::after` dihapus.
  Mobile (< 900 px): teks di atas latar `#241a13`, lalu `.heroVisual` di bawah dengan gambar
  yang sama (`object-fit: cover; object-position: right center`, `min-height: clamp(270px,
  38vh, 380px)`) plus fade atas tipis `.heroVisual::after` (solid → 0.72 @8% → 0.3 @22% →
  0.08 @48% → 0.04 @100%) yang hanya menyentuh latar kayu.
- Dipertahankan: teks hero, CTA `#3A332B`/`#E3DFD8`, header transparan, value strip 4 kolom
  ≥ 1000 px, tinggi hero, routing, Cart/Catalog, state cart, dan integrasi WhatsApp.
- Verifikasi CDP 1440x900, 1366x768, 1280x720, 1024x768, 900x700, 899x700, 768x1024,
  640x800, 414x896, 390x844, 360x800, 320x568: 1 gambar hero (`cover`, `right center`),
  briefcase utuh di semua viewport, teks/CTA tajam, tanpa overflow horizontal. `npm run
  typecheck`, `npm run test`, `npm run build` lulus.

**2026-12-21 — fokus komposisi hero pada dua tas utama + scrim transisi latar**

- `routes/home.tsx`: foto dompet `/hero/wallet.png` dihapus dari `.heroVisual`; hero kini
  hanya memuat sling bag dan briefcase sebagai dua tas utama.
- `styles/routes.module.css`: `.heroShotBrief` diperbesar ke tinggi 76%, `.heroShotSling`
  ke 58% (`left: 4%`) agar keduanya mengisi bidang kanan; `.heroVisual::after` diisi scrim dua
  lapis agar transisi latar menyatu ke `#1C1815`: gradien vertikal (0.98 @0% → 0.88 @10% →
  0.64 @20% → 0.36 @31% → 0.15 @41% → transparan @52%) + radial lembut di celah tas
  (`ellipse 20% 64% at 47% 60%`, 0.9 → 0.72 @24% → 0.46 @46% → 0.22 @66% → 0.06 @84% →
  transparan @100%) untuk menyamarkan sambungan panel kayu tanpa memotong bodi tas.
  Mobile (< 900 px): `.heroVisual` menjadi flex terpusat (`flex: 1 1 auto`), briefcase/sling
  memakai tinggi 86%/66% (96%/76% di 600–899 px, briefcase di-mask fade kanan 93%→100%)
  dengan overlap `margin-left` negatif dan `translateY` agar tepi meja tetap terpotong rapi;
  scrim desktop dimatikan.
- Dipertahankan: teks hero, CTA `#3A332B`/`#E3DFD8`, overlay kiri, value strip 4 kolom
  ≥ 1000 px, tinggi hero, dan integrasi API.
- Verifikasi CDP 1440x900, 1280x720, 1024x768, 901x700, 900x700, 899x700, 768x1024, 640x800,
  600x900, 414x896, 390x844, 375x667, 360x800, 320x568: dua tas terlihat utuh dan
  proporsional tanpa dompet di tengah, transisi latar mulus ke warna dasar, teks/CTA tidak
  tertimpa, value strip 4 kolom di 1440/1280/1024, tanpa overflow horizontal dan tidak ada
  kotak/tepi tas yang terpotong viewport. `npm run typecheck`, `npm run test`, `npm run build`
  lulus.

**2026-12-21 — persempit overlay hero Beranda agar foto kanan tidak ikut gelap**

- `styles/routes.module.css`: gradien `.heroOverlay` dipersempit dari fade panjang hingga
  100% menjadi `#1C1815` solid 0–34%, 0.96 @40%, 0.86 @43%, 0.55 @46%, 0.2 @48.5%,
  transparan @51%, sehingga teks kiri/CTA tetap di atas area gelap tetapi sling bag, dompet,
  dan briefcase di kanan tampil jernih. `.hero::after` diberi `mask-image` horizontal
  (solid 0–36%, transparan @51%) agar scrim bawah hanya menyentuh kaki kiri; `transparent`
  dimulai dari 68%. Mobile: overlay vertikal solid 0–30% lalu transparan @54% dan scrim
  bawah mulai 72% tanpa mask horizontal.
- Dipertahankan: kontras `#FBF9F6`/`#D6CFC7` di `#1C1815`, CTA `#3A332B` border `#E3DFD8`,
  value strip 4 kolom ≥ 1000 px (grid `repeat(4, minmax(0, 1fr))`), tinggi hero, dan posisi
  foto hero.
- Verifikasi CDP 1440x900, 1366x768, 1280x720, 1024x768, 900x700, 768x1024, 390x844:
  foto kanan jauh lebih terang, teks & CTA tidak tertimpa, value strip 4 kolom pada 1440
  dan 1024, tanpa overflow horizontal. `npm run typecheck`, `npm run test`, `npm run build`
  lulus.

**2026-12-20 — audit alignment ProductCard & scoping selector halaman**

- `components/product-card.tsx`: saat kategori tidak tersedia, kartu tetap merender slot
  `.cardCategory` kosong (`aria-hidden`) agar tinggi baris kicker sama dengan kartu lain.
- `styles/components.module.css`: `.cardCategory` diberi `display: block` + `min-height: 1.65em`
  (line-height sama 1.65); `.cardName` tetap Plus Jakarta Sans 15 px/600 dengan slot dua baris
  `min-height`/`max-height: 2.8em` dan `flex: 0 0 auto`; `.cardDiscount` mendapat `line-height:
  1.5`, `tabular-nums`, `white-space: nowrap`; `.priceCompare` mendapat `white-space: nowrap`
  sehingga harga coret/diskon tidak terpecah internal dan baris harga/aksi tetap sejajar di grid
  Beranda maupun Katalog (termasuk `Price size="large"` di detail).
- `styles/routes.module.css`: modifier halaman kini terikat ke base-nya —
  `.pageHead.catalogHead` (padding `40px 0`, eyebrow 8 px, title 12 px, lead `margin: 0 0 24px`)
  dan `.pageHead.cartHead` (padding `24px 16px`, eyebrow 8 px, title 0, lead `margin: 8px 0 0`);
  kelas generik Beranda diganti `.homeSection*`; tautan kembali Keranjang menjadi
  `.cartBackLink` (gaya sama); `.catalogResultCount` (24 px atas / 32 px bawah, 12 px) &
  `.catalogPagination` khusus Katalog. Padding/margin antarhalaman tidak lagi berbagi selector
  yang sama; token `--color-hairline`/`--space-*` tidak berubah.
- `styles/components.module.css`: strip kategori menjadi tab 13 px bergaris bawah hairline
  (aktif: teks charcoal + underline 1 px charcoal, focus ring inset), jarak antarchip 24 px,
  toolbar gap 12 px, search `max-width: 340px`, label urutan 8 px dari dropdown; input/select
  tetap 38 px radius 10 px latar stone. Skeleton chip 72 × 12 px.
- `routes/catalog.tsx`, `routes/cart.tsx`: breadcrumb memakai spasi literal di sekitar
  pemisah sehingga teks DOM terbaca `Beranda / Katalog` / `Beranda / Keranjang` tanpa
  mengubah gap visual 8 px.
- Verifikasi: CDP 1440/1280/1120/1024/900/820/768/640/390 px di `/produk` dan `/` — semua kartu
  dalam satu baris sejajar (media, kategori, nama 42 px, harga, aksi bawah), tanpa wrap diskon,
  tanpa overflow horizontal; Katalog 4 kolom di ≥ 1120 px; Keranjang 2 kolom asimetris di
  ≥ 960 px dengan tepi atas kartu/Ringkasan sejajar, nilai `tabular-nums`, dan jarak
  header→breadcrumb 24 px; `npm run typecheck`, `npm run test` (47 test), `npm run build` lulus.

**2026-12-20 — hapus catatan CS & alamat di panel Ringkasan Keranjang**

- `routes/cart.tsx`: blok `.summaryNotes` (CS Reven + alamat ambil di toko) di bawah tombol
  WhatsApp dihapus; import `STORE_ADDRESS`/`WA_NUMBER` yang tidak terpakai dibersihkan.
  Informasi tersebut tetap tersedia di footer.
- `styles/routes.module.css`: aturan `.summaryNotes`, `.summaryHint`, `.summaryNoteLabel`
  dihapus. Layout 2 kolom, alignment harga, CTA WhatsApp, dan state cart tidak berubah.

**2026-12-20 — skala tipografi panel Ringkasan Keranjang**

- `styles/routes.module.css`: heading “Ringkasan” `clamp(22px, 2vw, 26px)` → `clamp(20px, 1.8vw, 22px)`
  (line-height 1.25); nominal “Total estimasi” `clamp(22px, 2.4vw, 26px)` →
  `clamp(18px, 1.6vw, 20px)` dengan `tabular-nums` tetap; teks catatan CS dan alamat
  `11.5px` → `12.5px` (line-height 1.65, Warm Gray) dan label catatan memakai Taupe-dark agar
  lebih terbaca dengan nuansa muted. Layout 2 kolom, state cart, dan integrasi WhatsApp tidak
  berubah.

**2026-12-20 — ritme atas halaman Keranjang lebih ringkas**

- `routes/cart.tsx` & `styles/routes.module.css`: header keranjang (termasuk empty state) memakai
  `.cartHead` — padding atas 40→24 px, margin bawah breadcrumb 12→8 px, margin atas lead 12→8 px;
  `.cartLayout` padding atas 24→16 px. Total konten (breadcrumb → kartu pertama/Ringkasan) naik
  32 px; tepi atas kartu item pertama dan panel Ringkasan tetap sejajar; state cart, routing,
  dan WhatsApp tidak berubah.

**2026-12-20 — redesign halaman Keranjang (grid asimetris + ringkasan sticky)**

- `routes/cart.tsx`: header keranjang memakai breadcrumb muted; item card direstrukturisasi
  menjadi media + info (nama Title Case via `formatProductName`, harga satuan, stepper) + sisi
  subtotal/Hapus; tombol kosongkan memakai `.clearLink`; panel Ringkasan memiliki kelas nilai
  `summaryValue`/`summaryValueMuted` dan catatan CS/alamat dalam `.summaryNotes`. State cart,
  `cartWhatsAppUrl`, dan routing tidak diubah.
- `styles/routes.module.css`: `.cartLayout` 1 kolom < 960 px dan `minmax(0, 1.65fr)
  minmax(320px, 0.9fr)` ≥ 960 px dengan Ringkasan sticky di bawah header; thumbnail 96/104 px
  berborder hairline; stepper 34 px latar linen; subtotal & baris ringkasan `tabular-nums`;
  CTA ≥ 48 px; hairline pemisah footer daftar item dan catatan ringkasan.
- Verifikasi: `npm run typecheck`, `npm run test` (47 test, termasuk test item keranjang
  Title Case + total + link WhatsApp), `npm run build`; QA CDP 1440, 1024, 900, 390 px — grid
  2 kolom ≥ 960 px (`755.75px / 412.25px` di 1440), Ringkasan sticky tepat di `top: 96px` saat
  scroll dengan 8 item, stack 1 kolom di 900/390 dengan Ringkasan setelah daftar item,
  thumbnail 104/96 px border hairline, stepper 34 px, CTA 48 px, tanpa overflow horizontal.

**2026-12-20 — font nama kartu produk ke Plus Jakarta Sans**

- `styles/components.module.css`: `.cardName` beralih dari `--font-display` ke `--font-body`
  (Plus Jakarta Sans) 15 px weight 600, line-height 1.4, tracking `-0.01em`, `min-height:
  2.8em`; nama tetap Title Case dan kicker kategori tetap uppercase 10 px. Heading “Produk
  pilihan.” dan heading lain tetap memakai Newsreader.

**2026-12-20 — tipografi & kontras kartu produk, urutan tab “Semua”**

- `lib/format.ts`: `formatProductName()` mengubah nama API all-caps menjadi Title Case
  (`VIRELLO WALLET` → `Virello Wallet`) tanpa mengubah data sumber; dipakai di kartu produk
  untuk nama tampil, `alt`, dan `aria-label` (halaman detail tetap memakai nama API).
- `components/product-card.tsx`: nama kartu memakai `formatProductName`.
- `styles/components.module.css`: `.cardName` tracking `0.01em`; `.priceCompare` 12 px weight
  500 Warm Gray; `.cardDiscount` 11 px weight 600 Taupe-dark. Kontras di linen: harga utama
  13,2:1, harga coret 5,0:1, label diskon 6,5:1. Kicker kategori tetap uppercase 10 px tracking
  `0.13em`.
- `routes/home.tsx`: `spreadFeatured()` hanya untuk tab “Semua” pada 8 produk teratas (set
  produk tetap sama); urutan hasil: Virello Wallet, Rogue Wallet, Broto Waistbag, Asoka Wallet |
  Athena Wallet, Harier Backpack, Bilfold Wallet, Sayekti Belt — baris 2 selang-seling tanpa
  dompet berdampingan, tidak ada tiga dompet beruntun di baris 1. Filter Dompet/Tas/Ransel/
  Aksesoris tidak berubah urutannya.
- Verifikasi: `npm run typecheck`, `npm run test` (46 test), `npm run build`; CDP 1440×900 dan
  390×844 tanpa overflow horizontal, screenshot kartu produk diperiksa.

**2026-12-20 — micro-interaction kartu kategori & ritme bawah section**

- `routes/home.tsx`: section “Lima siluet utama.” mendapat kelas `categorySection`.
- `styles/routes.module.css`: `.categorySection { padding-bottom: clamp(28px, 3.5vw, 44px) }`;
  `.categoryImg` transition `transform 350ms cubic-bezier(0.22, 1, 0.36, 1)`, zoom
  `scale(1.03)` pada `.categoryCard:hover` / `:focus-visible` (tanpa shadow/lift);
  `.categoryName` underline 1 px `text-underline-offset: 4px` (hairline `#E3DFD8` → taupe saat
  hover/focus); media query `prefers-reduced-motion: reduce` mematikan transisi dan transform
  zoom. Jumlah kartu, foto, dan routing tidak berubah.
- Verifikasi: `npm run typecheck`, `npm run test` (44 test), `npm run build`; CDP 1440 px —
  `overflow: hidden`, transisi `0.35s cubic-bezier(0.22, 1, 0.36, 1)`, hover transform
  `matrix(1.03…)`, tanpa box-shadow, jarak kartu→border section berikutnya 44 px, reduced-motion
  transform `none`.

**2026-12-20 — penghapusan indikator dots hero**

- `routes/home.tsx` dan `styles/routes.module.css`: markup `.heroDots`/`.heroDot*` serta seluruh
  aturan CSS dan override responsifnya dihapus; tata letak hero dan transisi ke value strip tidak
  berubah.

**2026-12-20 — penghalusan transisi hero → value strip**

- `styles/routes.module.css`:
  - `.hero::after` diganti dari fade linen menjadi bottom scrim gelap
    `linear-gradient(to bottom, transparent 65%, rgba(28, 24, 21, 0.35) 100%)` (z-index 2,
    di atas foto/overlay tetapi di bawah `.heroInner` z3) sehingga tepi meja kayu melebur ke
    `#1C1815` dan sisi kiri bawah tetap gelap merata.
  - `.trustStrip` kembali memakai `border-top: 1px solid var(--color-hairline)` (#E3DFD8).
  - Tinggi hero: mobile `min-height: 82vh`; desktop `min-height: clamp(560px, calc(100vh -
    144px), 86vh)` dengan `max-height: 90vh` pada viewport ≥ 760px; `padding-block`
    `.heroInner` dirapatkan (`calc(var(--header-height) + clamp(24px, 4vh, 48px))` /
    `clamp(64px, 9vh, 96px)`) agar baris kedua deskripsi value strip tetap terlihat di
    desktop umum.
- Verifikasi CDP: 1440×900 (hero 756 px, strip 111 px, bottom 867 px), 1366×768 (hero 624,
  strip bottom 735), 1280×720 (hero 608, strip bottom 718), 1024×768 (hero 624, strip bottom
  735) — value strip terlihat penuh; border atas `1px solid rgb(227,223,216)`; scrim sesuai
  brief; sisi kiri bawah `#1C1815`; tanpa overflow horizontal. Header transparan di puncak `/`,
  solid saat scroll dan di halaman lain; tata letak kiri-kanan produk tidak berubah.

**2026-12-20 — hero split editorial dengan fokus produk di kanan**

- `frontend/public/hero/`: `briefcase.jpg` (tas messenger, 800×1000), `slingbag.jpg` (sling
  bag full-grain, 800×1000), dan `wallet.png` (dompet lipat cutout transparan, 800×1000)
  diambil dari foto produk Reven (API) lalu di-crop 4:5; semua berada di meja kayu workshop.
  `hero-atelier.jpg` dihapus.
- `routes/home.tsx`: hero memakai `.heroVisual` berisi tiga `<img>` dekoratif (`alt=""`,
  `aria-hidden` pada wrapper) menggantikan gambar latar tunggal; salinan dan CTA tidak berubah.
- `styles/routes.module.css`: `.hero` latar `#1C1815` + radial glow; `.heroVisual` kanan
  `min(58%, 860px)`; `.heroShotBrief` (kanan, 72% tinggi, z1), `.heroShotSling` (kiri, 54%,
  z2), `.heroShotWallet` (tengah depan, 38%, z3, drop-shadow); mask gradien per foto dan
  `.heroOverlay` kiri solid hingga 40% lalu fade ke kanan; `.heroCopy` `clamp(360px, 38vw,
  580px)`; di < 900 px hero menjadi kolom (teks di atas, visual di bawah dengan fade atas)
  sehingga tidak ada foto menabrak teks; `.hero::after` fade 48–72 px ke linen tetap ada.
- Header transparan beranda, logo mask, value strip, dan halaman non-beranda tidak berubah.
- Verifikasi: `npm run typecheck`, `npm run test` (44 test), `npm run build`; QA CDP
  1440/1024/768/390 px — hero menempel y=0, tinggi 810 px (900 px viewport) / 726 px
  (844 px viewport), strip tepat di bawah hero tanpa gap, tanpa overflow horizontal, kotak
  teks berakhir sebelum visual di semua breakpoint, header transparan di puncak `/` dan
  solid setelah scroll / di halaman lain.

**2026-12-20 — hero editorial full-bleed & header transparan beranda (revisi menjadi split editorial di atas)**

- `frontend/public/reven-logo-mark.png` adalah mask alpha turunan dari
  `frontend/public/reven-logo.jpg` (berkas asli tetap dipertahankan).
- `components/header.tsx`: state `scrolled` dengan listener scroll pasif + sinkronisasi saat URL
  berubah (`threshold 8 px`); `headerTransparent` hanya saat `path === "/"`, belum scroll, dan
  panel menu seluler tertutup.
- `styles/components.module.css`: `.headerTransparent` (latar transparan, scrim `::before`
  gradien gelap 72 px, teks/ikon linen, logo `filter: invert(1)`, search field putih dengan ikon
  gelap) dan transisi warna; `.brandLogo` memakai mask `/reven-logo-mark.png` sehingga latar
  putih JPEG tidak tampil. Halaman non-beranda tetap memakai header solid lama.
- `components/header.test.tsx`: tambah 3 test (transparan→solid saat scroll→transparan lagi,
  solid saat menu seluler dibuka, solid di non-beranda).
- `.trustStrip` tidak memakai border atas agar menyatu dengan fade kaki hero.

**2026-12-20 — penghalusan value strip beranda**

- `routes/home.tsx`: `TRUST` mendapat properti `icon` (`tag`, `shield`, `pin`, `box`);
  komponen `TrustIcon` merender SVG stroke 18 × 18, `stroke-width: 1.5`, `currentColor`,
  `aria-hidden`; markup tiap kolom memakai `.trustHead` (ikon kiri + judul) dan `.trustText`.
  Data judul/deskripsi dan section lain tidak berubah.
- `styles/routes.module.css`: `.trustIcon` `#7A736B`; padding item 20 × 16 px (mobile) /
  24 × 20 px (desktop ≥ 1000 px), kolom pertama/kiri tanpa padding luar. Divider antar-kolom
  memakai pseudo-element hairline `#E3DFD8` inset vertikal (`top/bottom: 24px` desktop,
  `20px` mobile); pemisah baris mobile inset 16 px dari tepi luar. Judul `text-wrap: balance`,
  deskripsi `text-wrap: pretty` untuk mencegah orphan word. Layout section Kategori tidak
  disentuh.
- Verifikasi: `npm run typecheck`, `npm run test` (41 test), `npm run build`; QA CDP di
  1440/1024/768/390/360 px — 4 ikon 18 px `rgb(122, 115, 107)`, divider inset 1 px,
  `text-wrap` pretty/balance aktif, deskripsi tidak menyisakan satu kata menggantung,
  `docScrollWidth` = viewport, heading “Lima siluet utama.” tetap.

**2026-12-20 — heading testimoni & penghapusan label “Terverifikasi”**

- `routes/home.tsx`: heading section menjadi “Cerita pemakaian.”; span “Terverifikasi”
  dihapus dari `figcaption` sehingga label tidak dirender. Data `TESTIMONIALS`, urutan,
  struktur kartu, dan routing tidak berubah.
- `styles/routes.module.css`: aturan `.testimonialVerified` yang tidak terpakai dihapus;
  layout kartu, hairline divider, dan alignment tetap.
- Verifikasi: `npm run typecheck`, `npm run test` (41 test), `npm run build`; QA CDP di
  1440/1024/390 px — heading baru tampil, teks “Terverifikasi” tidak ada di DOM, tanpa
  overflow horizontal.

**2026-12-20 — penyelarasan section Ulasan Pelanggan (testimoni)**

- `routes/home.tsx`: semula menambahkan micro-label “Terverifikasi” di atas nama reviewer
  dalam `figcaption` (kemudian dihapus pada catatan berikutnya); struktur data
  `TESTIMONIALS` tidak berubah.
- `styles/routes.module.css`: `.testimonialCard` kini `margin: 0` (menghapus margin bawaan
  `<figure>` 40 px yang membuat kartu menyempit dan terasa kosong), padding `18px 20px`,
  gap 16 px; `.testimonialQuote` rata kiri tanpa margin; `.testimonialPerson` dipisah hairline
  atas + padding 12 px; `.testimonialVerified` semula 10.5 px/500 `#7A736B` (kemudian
  dihapus); grid gap 16 px, `align-items: start`, 3 kolom ≥ 820 px.
- Verifikasi: `npm run typecheck`, `npm run test` (41 test), `npm run build`; QA CDP di
  1440/1024/390 px — kartu selebar kolom grid (394.7 px di 1440), tepi kiri kutipan = nama
  = 21 px dari tepi kartu, tanpa overflow horizontal.

**2026-12-20 — ritme vertikal header katalog bertahap**

- `routes/catalog.tsx` & `styles/routes.module.css`: header katalog memakai komposisi
  `pageHead catalogHead`; hanya katalog yang berubah — breadcrumb `margin-bottom: 8px`,
  heading `12px`, lead `24px` (lead `margin-top: 0`, `pageHead` padding-bottom `0`). Halaman
  lain (keranjang, cara order) tetap memakai ritme lama.
- `styles/components.module.css`: `.filterBar` tidak lagi menambah padding atas 16 px agar
  jarak deskripsi → chip tepat 24 px.
- Verifikasi: `npm run typecheck`, `npm run test` (41 test), `npm run build`; QA CDP di
  1440/390 px — breadcrumb→heading 8 px, heading→deskripsi 12 px, deskripsi→chip 24 px,
  halaman `/keranjang` tidak berubah.

**2026-12-20 — penyelarasan editorial katalog (chip, toolbar, ritme)**

- `styles/tokens.css`: menambah `--radius-field: 10px` untuk kontrol field katalog.
- `styles/components.module.css`: chip kategori kini selalu berborder `1px solid #E3DFD8`
  dengan latar linen; hover dan chip aktif memakai surface penuh `#EFECE7`; count lebih
  subtle (opacity 0.72/0.85). Search tetap 360 px, search field dan dropdown sort disetel
  38 px (inner 36 px), radius 10 px, border hairline, latar stone, tanpa border/shadow default
  keras; label “Urutkan” 4 px dari dropdown, tetap non-uppercase, tanpa divider vertikal.
- `styles/routes.module.css`: `.resultCount` memakai margin `32px 0 40px` sehingga jarak
  toolbar → meta → grid lebih lega; caption kartu tetap seragam (kategori eyebrow, nama
  Newsreader dua baris, harga Rupiah Plus Jakarta Sans, aksi sejajar di dasar kartu).
- Verifikasi: `npm run typecheck`, `npm run test` (41 test), `npm run build`; QA CDP di
  1440/1024/390/360 px — chip 34 px border hairline, hover/active `rgb(239, 236, 231)`,
  search 360×38 px (radius 10 px, bg stone), select 38 px dengan radius/border/bg sama,
  label→dropdown 4 px, toolbar→meta 32 px, meta→grid 40 px, `docScrollWidth` = viewport,
  Enter search, sort, chip kategori, dan pagination berfungsi.

**2026-12-20 — toolbar filter katalog lebih longgar**

- `components/filter-bar.tsx`: divider vertikal dihapus.
- `styles/components.module.css`: `.filterTools` menjadi flex tanpa border/latar pembungkus;
  `.filterSearch` dibatasi `max-width: 380px` di desktop, `.sortWrap` didorong ke kanan dengan
  `margin-left: auto`; `.searchField` dan `.selectWrap` sama-sama 44 px, radius 8 px, border
  `1px solid #E3DFD8`, latar putih, dan focus ring taupe; label “Urutkan” 11 px non-uppercase;
  di < 600 px pencarian satu baris penuh dan sort/Reset turun ke baris kedua. Hover `.chip`
  memakai surface `#EFECE7` penuh; `.filterBar`/`.chipRow` diberi `min-width: 0` dan
  `max-width: 100%` agar tidak menimbulkan overflow halaman.
- Verifikasi: `npm run typecheck`, `npm run test` (41 test), `npm run build`; QA CDP di
  1440/1024/768/390/360 px — search 380×44 px di desktop, select 44 px dengan border/radius
  sama, tanpa divider, hover chip `rgb(239, 236, 231)`, `docScrollWidth` = viewport, Reset
  tampil di kanan saat filter aktif.

**2026-12-20 — perapian mega menu Kategori**

- `styles/components.module.css`: label grup (`megaGroupTitle`) menjadi 11 px weight 500
  `#7A736B` dengan letter-spacing `0.06em`, garis bawah hairline, non-interaktif
  (`pointer-events: none`), dan jarak 6 px ke item pertama; lebar panel 400 px, padding
  `18px 24px`, column-gap 36 px dengan divider di tengah, jarak item 6 px, padding item
  `5px 8px`; bayangan kartu dan backdrop `rgba(45, 42, 38, 0.14)` diperjelas halus; override
  mobile disesuaikan (column-gap 24 px).
- `styles/components.module.css`: item mega menu memakai nilai eksplisit seragam (`line-height:
  19px`, `margin: 0 -8px`, `padding: 5px 8px`, `li` tanpa margin/padding, jarak 6px) sehingga
  seluruh baris kiri (termasuk Backpack, Totebag, Sleeve) dan kanan sejajar; `.megaBackdrop`
  selalu `display: block` dengan latar `rgba(45, 42, 38, 0.14)` selama panel terbuka.
- Verifikasi: `npm run typecheck`, `npm run test` (41 test), `npm run build`; QA CDP pada
  1440/1024/390 px — panel 400 px, tidak ada overflow horizontal, judul hero tidak terpotong
  saat panel tertutup, `Escape` dan klik luar menutup panel, Grafir Nama tetap polos.

**2026-12-19 — penyempurnaan editorial katalog + heading Newsreader (v3.1)**

- `styles/tokens.css`, `styles/global.css`, `index.html`: `--font-display` diganti
  **Newsreader** (heading + nama produk) dengan `font-optical-sizing: auto`; Plus Jakarta Sans
  tetap untuk body, UI, dan harga. Logo/header tidak berubah.
- `components/filter-bar.tsx`: strip kategori menjadi pill horizontal-scroll (Semua + 10
  kategori API, total produk di “Semua”), toolbar pencarian + urutan disatukan dalam satu bar
  44 px dengan ikon kaca pembesar, divider, chevron kustom, submit via Enter (tombol “Cari”
  dihapus), dan tautan Reset di ujung kanan saat filter aktif.
- `styles/components.module.css`: gaya `.chipRow/.chip/.chipActive/.chipCount`,
  `.filterTools/.filterSearch/.filterInput/.searchIcon/.select/.resetButton`, caption kartu
  (kategori uppercase taupe, nama Newsreader 17 px dua baris dengan tinggi seragam, aksi
  sejajar di dasar kartu), dan scroll-snap strip kategori.
- `styles/routes.module.css`: judul halaman 32–44 px, spasi page head dirapatkan, baris meta
  (`resultCount`) memakai margin 24 px atas / 32 px bawah ke grid.
- Verifikasi: `npm run typecheck`, `npm run test` (41 test), `npm run build`; QA visual
  `/produk` dan `/kategori/dompet` pada 1440/1024/768/390/360 px tanpa overflow horizontal
  (strip kategori bergulir di dalam kontainernya sendiri), harga & aksi sejajar antar kartu,
  serta interaksi chip, Enter search, sort, reset, dan quick-add berfungsi.

**2026-12-18 — redesain Calm Minimalist Editorial (v3.0)**

- `styles/tokens.css` & `styles/global.css`: palet linen/stone/charcoal/taupe, heading
  Newsreader + body Plus Jakarta Sans, radius 4–8 px, `--container: 1280px`,
  `--header-height: 72px`, tombol radius 6 px dengan CTA charcoal, fokus taupe. Alias nama
  token v2 dipertahankan agar komponen lama tetap valid.
- `index.html`: preload Newsreader + Plus Jakarta Sans, `theme-color` `#f7f6f3`.
- `components/header.tsx`: announcement bar dihapus (`announcement-bar.tsx` dihapus);
  header satu baris dengan pencarian inline yang melebar ke kiri, tombol tutup, `Escape`,
  submit ke `/produk?q=`, penghitung keranjang kotak kecil.
- `components/footer.tsx`: footer charcoal 4 kolom (Brand, Katalog, Bantuan, Workshop & Kontak).
- `components/product-card.tsx`: kartu bersih tanpa badge mengambang; diskon inline di
  sebelah harga; aksi cepat teks “+ Keranjang”; hover hanya zoom gambar halus.
- `routes/home.tsx`: hero 50/50 dengan satu CTA solid + tautan teks, value strip 4 kolom,
  5 kartu kategori, tab filter garis bawah + grid produk pilihan dengan aksi cepat,
  section Material & Workshop 2 kolom, 3 kartu testimoni.
- `routes/catalog.tsx`: menambahkan aksi cepat “+ Keranjang” pada grid dengan umpan balik
  `aria-live`, memakai gaya tab underline & kartu baru.
- `styles/components.module.css` & `styles/routes.module.css`: ditulis ulang mengikuti token
  dan pola v3; tidak ada kelas announcement tersisa.
- Referensi visual disimpan di `docs/mockup-reference.html`.
- Verifikasi: `npm run typecheck`, `npm run test` (36 test), `npm run build`; QA visual di
  1440/1024/768/390/360 px tanpa overflow horizontal; pencarian melebar, tab beranda,
  quick add, dan halaman keranjang berfungsi.

**2026-12-17 — katalog, detail produk, keranjang, cara order, 404**

- `routes/catalog.tsx`: breadcrumb + lead dari deskripsi kategori, meta hasil berupa rentang
  produk, filter URL-sync dengan kategori sebagai segmen path, skeleton chip, dan CTA reset.
- `components/filter-bar.tsx`: props `loading` dan `onReset`; tombol hapus pencarian; skeleton
  pill kategori; tautan Reset muncul hanya saat filter aktif.
- `components/product-gallery.tsx` (baru): galeri 4:5 dengan caption + tiga thumbnail
  (penuh/detail kulit/detail jahitan) dari satu `image_url` API; siap menerima foto tambahan.
- `routes/product.tsx`: memakai `ProductGallery`, panel “Material & perawatan”, CTA WhatsApp
  full width, dan sticky kolom kanan hanya pada viewport tinggi.
- `routes/cart.tsx`: breadcrumb pada state isi dan kosong, stepper qty dibatasi 1–20 dengan
  tombol disabled, label CTA “Lanjut pesan via WhatsApp”; format pesan WhatsApp tidak berubah.
- `routes/how-to-order.tsx`: breadcrumb, nomor langkah `01`–`04`, dan teks langkah mengikuti
  label tombol keranjang terbaru.
- `routes/not-found.tsx`: eyebrow 404 bergaris, judul display besar, paragraf, dua CTA.
- `styles/components.module.css`: blok galeri, skeleton chip, kolom pencarian + tombol hapus,
  tautan reset. `styles/routes.module.css`: panel material, CTA WhatsApp, gaya 404, nomor langkah.
