# 06 — MCP Server (pemetaan & pengambilan data produk)

MCP server disediakan agar **agent/AI tooling bisa membaca katalog tanpa scraping
ulang**. Semua data berasal dari `data/catalog.json` (hasil crawl) melalui layer usecase
yang sama dengan REST API — jadi angka yang dilihat agent identik dengan yang dilihat
pengunjung.

- Binary: `backend/cmd/mcp`
- Transport: **stdio** (JSON-RPC 2.0, satu pesan per baris)
- Protocol version: `2024-11-05`
- Dependency: **nol** (stdlib Go)

## 1. Menjalankan

```bash
cd backend
go run ./cmd/mcp

# atau dengan data lain
CATALOG_PATH=../data/catalog.json go run ./cmd/mcp
```

Log diagnostic ditulis ke **stderr**; stdout khusus protokol (wajib).

## 2. Konfigurasi di OpenCode / klien MCP

Contoh `opencode.json` / `mcp.json`:

```json
{
  "mcp": {
    "reven-catalog": {
      "type": "local",
      "command": ["go", "run", "./cmd/mcp"],
      "cwd": "C:/Users/Nadia Zahra/reven-store/backend",
      "enabled": true
    }
  }
}
```

Bila binary sudah di-build:

```json
{
  "mcp": {
    "reven-catalog": {
      "type": "local",
      "command": ["C:/Users/Nadia Zahra/reven-store/backend/bin/reven-mcp"],
      "enabled": true
    }
  }
}
```

## 3. Kapabilitas

### 3.1 Tools

| Tool | Deskripsi | Input |
|------|-----------|-------|
| `catalog_search` | Cari produk berdasarkan kata kunci, kategori, dan batas harga | `query?`, `category?`, `max_price?`, `limit?` |
| `product_get` | Detail satu produk (termasuk produk terkait) | `slug` (wajib) |
| `category_list` | Daftar kategori + jumlah produk + rentang harga | — |
| `catalog_stats` | Statistik katalog: total, diskon, harga min/max/rata-rata, stok | — |

Contoh `tools/call`:

```json
{ "jsonrpc": "2.0", "id": 3, "method": "tools/call",
  "params": { "name": "catalog_search",
              "arguments": { "category": "dompet", "max_price": 250000, "limit": 5 } } }
```

Hasil berupa `content: [{ "type": "text", "text": "<json>" }]` — JSON yang sama dengan
DTO REST (`docs/03-api-contract.md`), sehingga agent bisa mengutip harga dengan yakin.

### 3.2 Resources

| URI | MIME | Isi |
|-----|------|-----|
| `reven://catalog/summary` | `application/json` | ringkasan katalog + kategori |
| `reven://catalog/products` | `application/json` | seluruh produk (83) |
| `reven://catalog/product/{slug}` | `application/json` | satu produk (template) |

Resource cocok untuk konteks besar yang dibaca sekali; tool cocok untuk kueri berulang.

### 3.3 Prompts

Tidak disediakan di fase 1 (tidak ada kebutuhan berulang yang stabil).

## 4. Bentuk pesan yang didukung

| Method | Arah | Keterangan |
|--------|------|------------|
| `initialize` | klien → server | negosiasi versi + capabilities |
| `notifications/initialized` | klien → server | notifikasi (tanpa balasan) |
| `ping` | klien → server | health |
| `tools/list` | klien → server | daftar tool |
| `tools/call` | klien → server | eksekusi tool |
| `resources/list` | klien → server | daftar resource |
| `resources/templates/list` | klien → server | template resource |
| `resources/read` | klien → server | baca resource |

Error mengikuti JSON-RPC: `-32700` parse, `-32600` invalid request, `-32601` method
tidak dikenal, `-32602` params salah, `-32603` internal. Error domain (mis. produk tidak
ditemukan) dikembalikan sebagai `isError: true` di dalam hasil tool, bukan JSON-RPC error,
agar agent bisa memulihkan diri.

## 5. Alur pemetaan data (yang direkomendasikan)

```
1. node tools/scrape.mjs                 # refresh data/catalog.json dari reven.id
2. catalog_stats (MCP)                   # validasi: 83 produk, 10 kategori, tanpa gambar hilang
3. catalog_search (MCP)                  # spot-check harga & kategori produk kunci
4. go run ./cmd/seed > seed.sql && psql "$DATABASE_URL" -f seed.sql  # masuk ke Postgres
5. GET /api/v1/products (REST)           # verifikasi paritas MCP vs API
```

Langkah 2 penting: kalau `catalog_stats` melaporkan `missing_image > 0` atau
`total_products < 80`, hentikan proses migrasi dan periksa `data/scrape-report.json`.

## 6. Batasan

- Read-only. Tidak ada tool tulis (harga/stok) — perubahan data lewat admin (fase 2).
- Data statis per proses start; setelah `scrape.mjs` dijalankan ulang, restart MCP
  server agar data baru terbaca.
- Tidak mengambil gambar; hanya URL.
- Tidak menyimpan riwayat harga (lihat roadmap: `product_price_history`).
