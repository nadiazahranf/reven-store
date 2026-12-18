#!/usr/bin/env node
// gen-docs.mjs — menghasilkan docs/product-inventory.md dari data/catalog.json.
//
// Pakai:
//   node tools/gen-docs.mjs            # tulis docs/product-inventory.md
//   node tools/gen-docs.mjs --check    # gagal bila file tidak sinkron (CI)
//   node tools/gen-docs.mjs --out -    # cetak ke stdout
import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const catalogPath = resolve(root, "data/catalog.json");
const defaultOut = resolve(root, "docs/product-inventory.md");

const args = process.argv.slice(2);
const check = args.includes("--check");
const outIndex = args.indexOf("--out");
const outPath = outIndex >= 0 ? args[outIndex + 1] : defaultOut;

const rupiah = (n) => `Rp ${Number(n).toLocaleString("id-ID")}`;
const escapeCell = (value) => String(value ?? "").replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();

function formatDate(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
}

function build(catalog) {
  const products = [...catalog.products];
  const categories = catalog.categories ?? [];
  const order = new Map(categories.map((c, index) => [c.slug, index]));

  const sorted = products.sort((a, b) => {
    const ca = order.get(a.category) ?? 99;
    const cb = order.get(b.category) ?? 99;
    if (ca !== cb) return ca - cb;
    return a.name.localeCompare(b.name, "id");
  });

  const prices = products.map((p) => p.price).filter((n) => Number.isFinite(n));
  const min = prices.length ? Math.min(...prices) : 0;
  const max = prices.length ? Math.max(...prices) : 0;
  const avg = prices.length ? Math.round(prices.reduce((sum, n) => sum + n, 0) / prices.length) : 0;
  const discounted = products.filter((p) => p.compare_at_price > p.price);
  const missingImage = products.filter((p) => !p.image_url);
  const missingSku = products.filter((p) => !p.sku);

  const bySku = new Map();
  for (const p of products) {
    if (!p.sku) continue;
    bySku.set(p.sku, [...(bySku.get(p.sku) ?? []), p.slug]);
  }
  const duplicateSku = [...bySku.entries()].filter(([, slugs]) => slugs.length > 1);

  const badSlug = products.filter((p) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug));

  const categoryRows = categories.map((category) => {
    const items = products.filter((p) => p.category === category.slug);
    const categoryPrices = items.map((p) => p.price);
    return {
      ...category,
      count: items.length,
      min: categoryPrices.length ? Math.min(...categoryPrices) : 0,
      max: categoryPrices.length ? Math.max(...categoryPrices) : 0,
    };
  });

  const lines = [];
  lines.push("# Inventaris Produk Reven");
  lines.push("");
  lines.push("> **Generated** oleh `node tools/gen-docs.mjs` dari `data/catalog.json`.");
  lines.push("> Jangan edit manual: ubah data hasil crawl lalu jalankan ulang generator.");
  lines.push("");
  lines.push(`- Sumber: <${catalog.source ?? "https://reven.id"}>`);
  lines.push(`- Waktu crawl: ${formatDate(catalog.scraped_at)}`);
  lines.push(`- Produk: **${products.length}**, kategori: **${categories.length}**`);
  lines.push(`- Rentang harga: ${rupiah(min)} – ${rupiah(max)} (rata-rata ${rupiah(avg)})`);
  lines.push(`- Produk diskon: ${discounted.length} · tanpa gambar: ${missingImage.length} · tanpa SKU: ${missingSku.length}`);
  lines.push("");
  lines.push("## Ringkasan kategori");
  lines.push("");
  lines.push("| Kategori | Slug | Produk | Harga minimum | Harga maksimum |");
  lines.push("|----------|------|-------:|---------------|----------------|");
  for (const row of categoryRows) {
    lines.push(
      `| ${escapeCell(row.name)} | \`${row.slug}\` | ${row.count} | ${rupiah(row.min)} | ${rupiah(row.max)} |`,
    );
  }
  lines.push("");
  lines.push("## Daftar produk");
  lines.push("");
  lines.push("| # | Produk | Kategori | Harga | Harga coret | Diskon | SKU | Sumber |");
  lines.push("|--:|--------|----------|------:|------------:|-------:|-----|--------|");
  sorted.forEach((p, index) => {
    const discount = p.compare_at_price > p.price && p.compare_at_price > 0
      ? `${Math.round(((p.compare_at_price - p.price) / p.compare_at_price) * 100)}%`
      : "—";
    lines.push(
      [
        index + 1,
        escapeCell(p.name),
        `\`${p.category}\``,
        rupiah(p.price),
        p.compare_at_price > 0 ? rupiah(p.compare_at_price) : "—",
        discount,
        p.sku ? `\`${p.sku}\`` : "—",
        p.source_url ? `[link](${p.source_url})` : "—",
      ].join(" | ").replace(/^/, "| ").concat(" |"),
    );
  });
  lines.push("");
  lines.push("## Catatan kualitas data");
  lines.push("");
  lines.push(
    "- Harga dan harga coret berasal dari kartu kategori; diskon dihitung ulang oleh aplikasi (tidak disimpan).",
  );
  lines.push("- Stok tidak dipublikasikan di situs sumber, sehingga semua produk bertanda `in_stock`.");
  lines.push("- Deskripsi dari JSON-LD terpotong sekitar 300 karakter; tim konten perlu melengkapi.");
  lines.push("- Gambar memakai CDN sumber (`img.berdu.my.id`); hak aset tetap milik brand.");
  if (duplicateSku.length) {
    lines.push(`- SKU duplikat: ${duplicateSku.map(([sku, slugs]) => `\`${sku}\` (${slugs.join(", ")})`).join("; ")}.`);
  } else {
    lines.push("- Tidak ada SKU duplikat.");
  }
  if (badSlug.length) {
    lines.push(`- Slug tidak sesuai pola: ${badSlug.map((p) => `\`${p.slug}\``).join(", ")}.`);
  } else {
    lines.push("- Semua slug sesuai pola `a-z0-9-`.");
  }
  if (missingImage.length) {
    lines.push(`- Produk tanpa gambar: ${missingImage.map((p) => `\`${p.slug}\``).join(", ")}.`);
  }
  lines.push("");

  return `${lines.join("\n")}\n`;
}

async function main() {
  if (!existsSync(catalogPath)) {
    console.error(`catalog tidak ditemukan: ${catalogPath}`);
    process.exit(1);
  }
  const catalog = JSON.parse(await readFile(catalogPath, "utf8"));
  const content = build(catalog);

  if (outPath === "-") {
    process.stdout.write(content);
    return;
  }
  const target = resolve(outPath);

  if (check) {
    const current = existsSync(target) ? await readFile(target, "utf8") : "";
    if (current !== content) {
      console.error(`docs tidak sinkron: ${target}\njalankan: node tools/gen-docs.mjs`);
      process.exit(1);
    }
    console.log(`ok: ${target} sinkron`);
    return;
  }

  await writeFile(target, content, "utf8");
  console.log(`ditulis: ${target} (${catalog.products.length} produk)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
