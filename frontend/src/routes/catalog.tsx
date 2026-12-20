import { useEffect, useState } from "preact/hooks";
import { route } from "preact-router";
import { fetchCategories, fetchProducts, ApiError, type ProductSort } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { useDocumentMeta } from "@/lib/seo";
import { addToCart } from "@/state/cart";
import { Link } from "@/components/link";
import { FilterBar } from "@/components/filter-bar";
import { ProductGrid, type CardProduct } from "@/components/product-card";
import { ProductGridSkeleton } from "@/components/skeleton";
import { EmptyState } from "@/components/empty-state";
import styles from "@/styles/routes.module.css";

const PAGE_SIZE = 12;
const SORTS: ProductSort[] = ["newest", "price_asc", "price_desc", "name_asc"];

interface CatalogProps {
  slug?: string;
  url?: string;
}

interface FilterState {
  category: string;
  query: string;
  sort: ProductSort;
  page: number;
}

/** Membaca filter katalog dari URL; URL adalah sumber kebenaran. */
function parseQuery(url: string | undefined, slug: string | undefined): FilterState {
  const search = (url ?? "").split("?")[1] ?? "";
  const params = new URLSearchParams(search);
  const sortRaw = params.get("sort");
  const sort = SORTS.includes(sortRaw as ProductSort) ? (sortRaw as ProductSort) : "newest";
  const page = Number.parseInt(params.get("page") ?? "1", 10);

  return {
    category: slug ?? params.get("category") ?? "",
    query: (params.get("q") ?? "").trim(),
    sort,
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

/** Menyusun URL katalog; kategori memakai route sendiri, default tidak ditulis. */
function catalogUrl(filter: FilterState): string {
  const params = new URLSearchParams();
  if (filter.query) params.set("q", filter.query);
  if (filter.sort !== "newest") params.set("sort", filter.sort);
  if (filter.page > 1) params.set("page", String(filter.page));
  const search = params.toString();
  const path = filter.category ? `/kategori/${encodeURIComponent(filter.category)}` : "/produk";
  return search ? `${path}?${search}` : path;
}

/** Halaman katalog: /produk dan /kategori/:slug. */
export function Catalog({ slug, url }: CatalogProps) {
  const filter = parseQuery(url, slug);
  const [reload, setReload] = useState(0);
  const [addedSlug, setAddedSlug] = useState<string | null>(null);

  useEffect(() => {
    if (!addedSlug) return;
    const timer = window.setTimeout(() => setAddedSlug(null), 2400);
    return () => window.clearTimeout(timer);
  }, [addedSlug]);

  function quickAdd(product: CardProduct) {
    if (product.stock_status === "out_of_stock") return;
    addToCart(
      {
        slug: product.slug,
        name: product.name,
        price: product.price,
        image_url: product.image_url,
      },
      1,
    );
    setAddedSlug(product.slug);
  }

  const categories = useAsync((signal) => fetchCategories(signal), []);
  const products = useAsync(
    (signal) =>
      fetchProducts(
        {
          category: filter.category || undefined,
          q: filter.query || undefined,
          sort: filter.sort,
          page: filter.page,
          page_size: PAGE_SIZE,
        },
        signal,
      ),
    [filter.category, filter.query, filter.sort, filter.page, reload],
  );

  const activeCategory =
    categories.status === "ready"
      ? categories.data.data.find((item) => item.slug === filter.category)
      : undefined;

  const unknownCategory =
    filter.category !== "" && categories.status === "ready" && !activeCategory;

  const heading = filter.category ? (activeCategory?.name ?? "Koleksi") : "Semua produk";
  const hasFilters = filter.category !== "" || filter.query !== "" || filter.sort !== "newest";

  const lead = filter.query
    ? `Hasil pencarian untuk “${filter.query}”${activeCategory ? ` di ${activeCategory.name}` : ""}.`
    : unknownCategory
      ? "Kategori tidak ditemukan. Pilih kategori lain di bawah atau kembali ke katalog."
      : filter.category
        ? activeCategory?.description?.trim() ||
          `Koleksi ${activeCategory?.name ?? "pilihan"} Reven: kulit sapi asli, dibuat tangan di Malang.`
        : "Semua produk di bawah adalah buatan tangan dengan bahan kulit asli.";

  useDocumentMeta(
    filter.category ? `${heading} — Katalog` : "Katalog Produk",
    `Koleksi ${heading.toLowerCase()} Reven Leather: kulit asli, handmade di Malang.`,
  );

  function apply(next: Partial<FilterState>) {
    route(catalogUrl({ ...filter, page: 1, ...next }));
  }

  const meta = products.status === "ready" ? products.data.meta : null;
  const totalPages = meta?.total_pages ?? 0;
  const from = meta && meta.total > 0 ? (meta.page - 1) * meta.page_size + 1 : 0;
  const to = meta ? Math.min(meta.page * meta.page_size, meta.total) : 0;

  return (
    <div class="container">
      <header class={`${styles.pageHead} ${styles.catalogHead}`}>
        <nav class={styles.pageEyebrow} aria-label="Breadcrumb">
          <Link href="/">Beranda</Link>{" "}
          <span aria-hidden="true">/</span>{" "}
          {filter.category ? (
            <>
              <Link href="/produk">Katalog</Link>{" "}
              <span aria-hidden="true">/</span>{" "}
              <span aria-current="page">{activeCategory?.name ?? "Kategori"}</span>
            </>
          ) : (
            <span aria-current="page">Katalog</span>
          )}
        </nav>
        <h1 class={styles.pageTitle}>{heading}</h1>
        <p class={styles.pageLead}>{lead}</p>
      </header>

      <FilterBar
        categories={categories.status === "ready" ? categories.data.data : []}
        loading={categories.status === "loading"}
        category={filter.category}
        query={filter.query}
        sort={filter.sort}
        onCategoryChange={(category) => apply({ category })}
        onQueryChange={(query) => apply({ query })}
        onSortChange={(sort) => apply({ sort })}
        onReset={() => route("/produk")}
      />

      {meta && (
        <p class={styles.catalogResultCount} role="status">
          {meta.total === 0 ? "Tidak ada produk" : `${from}–${to} dari ${meta.total} produk`}
          {filter.query ? ` untuk “${filter.query}”` : ""}
          {meta.total_pages > 1 ? ` · halaman ${meta.page} dari ${meta.total_pages}` : ""}
        </p>
      )}

      {products.status === "loading" && (
        <>
          <p class="sr-only" role="status">
            Memuat produk…
          </p>
          <ProductGridSkeleton count={PAGE_SIZE} />
        </>
      )}

      {products.status === "error" && (
        <EmptyState
          title="Gagal memuat produk"
          text={
            products.error instanceof ApiError && products.error.code === "unknown_category"
              ? "Kategori yang Anda buka tidak tersedia."
              : "Terjadi kendala saat mengambil data. Periksa koneksi lalu coba lagi."
          }
        >
          <button type="button" class="btn btnPrimary" onClick={() => setReload((n) => n + 1)}>
            Coba lagi
          </button>
        </EmptyState>
      )}

      {products.status === "ready" &&
        (products.data.data.length > 0 ? (
          <ProductGrid
            products={products.data.data}
            categoryName={activeCategory?.name}
            onQuickAdd={quickAdd}
            addedSlug={addedSlug}
          />
        ) : (
          <EmptyState
            title="Produk tidak ditemukan"
            text={
              filter.query
                ? `Tidak ada hasil untuk “${filter.query}”. Coba kata kunci lain atau lihat semua produk.`
                : "Belum ada produk pada kategori ini."
            }
            actionHref="/produk"
            actionLabel={hasFilters ? "Reset filter" : "Lihat semua produk"}
          />
        ))}

      {products.status === "ready" && totalPages > 1 && (
        <nav class={styles.catalogPagination} aria-label="Navigasi halaman">
          <button
            type="button"
            class="btn btnGhost"
            disabled={filter.page <= 1}
            onClick={() => route(catalogUrl({ ...filter, page: filter.page - 1 }))}
          >
            Sebelumnya
          </button>
          <span>
            Halaman {filter.page} dari {totalPages}
          </span>
          <button
            type="button"
            class="btn btnGhost"
            disabled={filter.page >= totalPages}
            onClick={() => route(catalogUrl({ ...filter, page: filter.page + 1 }))}
          >
            Berikutnya
          </button>
        </nav>
      )}
    </div>
  );
}
