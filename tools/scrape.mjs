// scrape.mjs — memetakan katalog produk reven.id (read-only).
// Sumber: sitemap.xml (daftar + lastmod), halaman kategori (kartu produk SSR),
// dan halaman produk (JSON-LD Product).
// Output: data/catalog.json, data/blog.json, data/scrape-report.json
//
// Jalankan: node tools/scrape.mjs
import { writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const BASE = "https://reven.id";
const UA = "Mozilla/5.0 (compatible; reven-mapper/1.0)";
const CONCURRENCY = 6;

const CATEGORIES = [
  "dompet",
  "ikat-pinggang",
  "tas-slingbag",
  "waistbag",
  "handbag",
  "aksesories",
  "backpack",
  "grafir-nama",
  "totebag",
  "sleeve",
];

const CATEGORY_LABEL = {
  dompet: "Dompet",
  "ikat-pinggang": "Ikat Pinggang",
  "tas-slingbag": "Slingbag",
  waistbag: "Waistbag",
  handbag: "Handbag",
  aksesories: "Aksesoris",
  backpack: "Backpack",
  "grafir-nama": "Grafir Nama",
  totebag: "Totebag",
  sleeve: "Sleeve",
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, attempt = 0) {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } catch (err) {
    if (attempt >= 3) throw err;
    await sleep(400 * (attempt + 1));
    return get(url, attempt + 1);
  }
}

const toInt = (s) => Number(String(s).replace(/[^\d]/g, "")) || 0;
const decode = (s = "") =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .trim();

/* ---------- 1. Sitemap: slug produk + lastmod + blog ---------- */
async function fetchSitemap() {
  const xml = await get(`${BASE}/sitemap.xml`);
  const entries = [...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?/g)].map(
    (m) => ({ loc: m[1], lastmod: m[2] ?? null }),
  );
  const products = entries
    .filter((e) => /\/product\/(?!category)/.test(e.loc))
    .map((e) => ({
      slug: e.loc.split("/product/")[1].replace(/\/$/, ""),
      lastmod: e.lastmod,
    }));
  const blog = entries
    .filter((e) => /\/blog\//.test(e.loc))
    .map((e) => ({ slug: e.loc.replace(`${BASE}/blog/`, ""), lastmod: e.lastmod }));
  return { totalUrls: entries.length, products, blog };
}

/* ---------- 2. Halaman kategori: kartu produk ---------- */
// Kartu produk di halaman kategori: gambar -> harga normal (line-through) ->
// harga jual -> nama (span height:2.8em) -> badge diskon.
const CARD_NAME = /href="https:\/\/reven\.id\/product\/([a-z0-9-]+)"><span style="height:2\.8em[^>]*>([^<]+)<\/span>/g;

function parseCards(html, categorySlug) {
  const matches = [...html.matchAll(CARD_NAME)];
  const cards = [];

  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const before = html.slice(i === 0 ? 0 : matches[i - 1].index, m.index);
    const after = html.slice(m.index, matches[i + 1]?.index ?? html.length);

    const prices = [...before.matchAll(/<span style="([^"]*)"[^>]*>Rp ([\d.]+)<\/span>/g)].map((p) => ({
      strike: p[1].includes("line-through"),
      value: toInt(p[2]),
    }));
    const compareAt = prices.find((p) => p.strike)?.value ?? 0;
    const sale = prices.find((p) => !p.strike)?.value ?? compareAt;

    const badge = Number(after.match(/>(\d{1,2})%<\/span>/)?.[1] ?? 0);

    const srcset = before.match(/srcSet="([^"]+)"/)?.[1] ?? "";
    const image =
      [...srcset.matchAll(/(\/\/[^\s,]+)\s(\d+)w/g)]
        .map((s) => ({ u: `https:${s[1]}`, w: Number(s[2]) }))
        .sort((a, b) => b.w - a.w)[0]?.u ?? null;

    cards.push({
      slug: m[1],
      name: decode(m[2]),
      category: categorySlug,
      price: sale,
      compare_at_price: compareAt > sale ? compareAt : 0,
      discount_percent:
        badge || (compareAt > sale ? Math.round(((compareAt - sale) / compareAt) * 100) : 0),
      image_url: image,
      source_url: `${BASE}/product/${m[1]}`,
    });
  }
  return cards;
}

async function crawlCategory(slug) {
  const html = await get(`${BASE}/product/category/${slug}`);
  return { slug, cards: parseCards(html, slug) };
}

/* ---------- 3. Halaman produk: JSON-LD ---------- */
function parseProductLd(html) {
  const raw = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
  if (!raw) return null;
  try {
    const ld = JSON.parse(raw);
    if (ld["@type"] !== "Product") return null;
    const offer = ld.offers ?? {};
    return {
      sku: ld.sku ?? ld.mpn ?? null,
      name: ld.name ? decode(ld.name) : null,
      description: decode(ld.description ?? ""),
      price: Number(offer.price ?? 0),
      currency: offer.priceCurrency ?? "IDR",
      availability: String(offer.availability ?? "").split("/").pop() || null,
      image_url: ld.image?.url ?? null,
    };
  } catch {
    return null;
  }
}

async function crawlProduct(slug) {
  const html = await get(`${BASE}/product/${slug}`);
  return { slug, url: `${BASE}/product/${slug}`, ld: parseProductLd(html) };
}

/* ---------- 4. Util ---------- */
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (cursor < items.length) {
        const idx = cursor++;
        try {
          out[idx] = await fn(items[idx], idx);
        } catch (err) {
          out[idx] = { slug: items[idx]?.slug ?? items[idx], error: String(err.message ?? err) };
        }
      }
    }),
  );
  return out;
}

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function main() {
  const startedAt = new Date().toISOString();
  console.error("→ membaca sitemap…");
  const sitemap = await fetchSitemap();

  console.error(`→ crawl ${CATEGORIES.length} halaman kategori…`);
  const categoryPages = await mapLimit(CATEGORIES, 4, (c) => crawlCategory(c));

  console.error(`→ crawl ${sitemap.products.length} halaman produk…`);
  const productPages = await mapLimit(sitemap.products, CONCURRENCY, (p) => crawlProduct(p.slug));

  const lastmod = new Map(sitemap.products.map((p) => [p.slug, p.lastmod]));
  const detail = new Map(
    productPages.filter((p) => p && !p.error && p.ld).map((p) => [p.slug, p.ld]),
  );

  // Gabungkan kartu kategori (harga + keanggotaan kategori) dengan detail JSON-LD.
  const merged = new Map();
  for (const page of categoryPages) {
    for (const card of page.cards ?? []) {
      const prev = merged.get(card.slug);
      if (!prev) merged.set(card.slug, { ...card, categories: [page.slug] });
      else {
        if (!prev.categories.includes(page.slug)) prev.categories.push(page.slug);
        if (!prev.price && card.price) Object.assign(prev, { price: card.price });
      }
    }
  }

  const slugs = [...new Set([...merged.keys(), ...[...detail.keys()]])];
  const products = slugs.map((slug) => {
    const card = merged.get(slug) ?? {};
    const ld = detail.get(slug) ?? {};
    const price = card.price || ld.price || 0;
    const compareAt = card.compare_at_price || 0;
    const categories = card.categories ?? [];
    const category = categories[0] ?? slugify(ld.name ?? slug).split("-")[0];
    return {
      id: slug,
      slug,
      sku: ld.sku ?? null,
      name: ld.name ?? card.name ?? slug.toUpperCase(),
      description: ld.description ?? "",
      category,
      categories,
      price,
      compare_at_price: compareAt,
      discount_percent:
        card.discount_percent ??
        (compareAt > price ? Math.round(((compareAt - price) / compareAt) * 100) : 0),
      currency: ld.currency ?? "IDR",
      stock_status: ld.availability === "OutOfStock" ? "out_of_stock" : "in_stock",
      image_url: ld.image_url ?? card.image_url ?? null,
      source_url: `${BASE}/product/${slug}`,
      updated_at: lastmod.get(slug) ?? null,
    };
  });
  products.sort((a, b) => a.name.localeCompare(b.name));

  const categories = CATEGORIES.map((slug) => ({
    slug,
    name: CATEGORY_LABEL[slug] ?? slug,
    product_count: products.filter((p) => p.categories.includes(slug)).length,
  }));

  const catalog = {
    source: BASE,
    scraped_at: startedAt,
    currency: "IDR",
    categories,
    products,
  };

  const report = {
    started_at: startedAt,
    finished_at: new Date().toISOString(),
    sitemap_urls: sitemap.totalUrls,
    product_urls_in_sitemap: sitemap.products.length,
    category_pages_crawled: categoryPages.filter((c) => c && !c.error).length,
    category_errors: categoryPages.filter((c) => c?.error).map((c) => c.slug),
    product_pages_crawled: productPages.filter((p) => p && !p.error).length,
    product_errors: productPages.filter((p) => p?.error).map((p) => p.slug),
    products_in_catalog: products.length,
    products_by_category: categories.map((c) => ({ category: c.slug, count: c.product_count })),
    discounted: products.filter((p) => p.compare_at_price > p.price).length,
    out_of_stock: products.filter((p) => p.stock_status === "out_of_stock").length,
    missing_images: products.filter((p) => !p.image_url).length,
    price_range: {
      min: Math.min(...products.map((p) => p.price).filter(Boolean)),
      max: Math.max(...products.map((p) => p.price)),
    },
  };

  const outDir = resolve(process.cwd(), "data");
  await mkdir(outDir, { recursive: true });
  await writeFile(`${outDir}/catalog.json`, JSON.stringify(catalog, null, 2), "utf8");

  console.error(`→ crawl ${sitemap.blog.length} artikel blog…`);
  const posts = await mapLimit(sitemap.blog, 3, async (entry) => {
    const html = await get(`${BASE}/blog/${entry.slug}`);
    return {
      slug: entry.slug,
      title: decode(html.match(/<title>([^<]+)<\/title>/)?.[1] ?? entry.slug),
      excerpt: decode(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? ""),
      image_url: html.match(/<meta property="og:image" content="([^"]*)"/)?.[1] ?? null,
      published_at: entry.lastmod,
      source_url: `${BASE}/blog/${entry.slug}`,
    };
  });
  await writeFile(
    `${outDir}/blog.json`,
    JSON.stringify(posts.filter((p) => p && !p.error), null, 2),
    "utf8",
  );
  report.blog_posts = posts.filter((p) => p && !p.error).length;

  await writeFile(`${outDir}/scrape-report.json`, JSON.stringify(report, null, 2), "utf8");
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
