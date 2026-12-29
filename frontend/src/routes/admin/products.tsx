import { useEffect, useRef, useState } from "preact/hooks";
import { route } from "preact-router";
import { Link } from "@/components/link";
import { StatusBadge, STATUS_LABEL } from "@/components/admin/status-badge";
import { useAsync } from "@/lib/use-async";
import { fetchCategories, type StockStatus } from "@/lib/api";
import {
  AdminApiError,
  archiveAdminProduct,
  fetchAdminProducts,
  type AdminProduct,
  type AdminProductStatus,
} from "@/lib/admin-api";
import { clearAdminUser } from "@/state/admin-auth";
import { takeAdminFlash } from "@/state/admin-flash";
import { useDocumentMeta } from "@/lib/seo";
import styles from "@/styles/admin.module.css";

const PAGE_SIZE = 20;

const STATUS_FILTERS: ReadonlyArray<{ value: AdminProductStatus | ""; label: string }> = [
  { value: "", label: "Semua" },
  { value: "draft", label: STATUS_LABEL.draft },
  { value: "published", label: STATUS_LABEL.published },
  { value: "archived", label: STATUS_LABEL.archived },
];

const STOCK_LABEL: Record<StockStatus, string> = {
  in_stock: "Tersedia",
  out_of_stock: "Habis",
  preorder: "Preorder",
};

/** Daftar produk admin: /admin/products. */
export function AdminProducts() {
  useDocumentMeta("Kelola Produk");
  const [status, setStatus] = useState<AdminProductStatus | "">("");
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(() => takeAdminFlash());
  const [archivingId, setArchivingId] = useState<number | null>(null);
  const listPageRef = useRef<HTMLDivElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);

  const categories = useAsync((signal) => fetchCategories(signal), []);
  const products = useAsync(
    (signal) =>
      fetchAdminProducts(
        {
          status: status || undefined,
          category: category || undefined,
          q: query.trim() || undefined,
          page,
          page_size: PAGE_SIZE,
        },
        signal,
      ),
    [status, category, query, page, reload],
  );

  const unauthorized =
    products.status === "error" &&
    products.error instanceof AdminApiError &&
    products.error.status === 401;

  useEffect(() => {
    if (!unauthorized) return;
    clearAdminUser();
    route("/admin/login", true);
  }, [unauthorized]);

  // Offset sticky thead mengikuti tinggi blok judul + toolbar yang sedang aktif.
  useEffect(() => {
    const page = listPageRef.current;
    const sticky = stickyRef.current;
    if (!page || !sticky) return;

    const syncHeight = () => {
      const height = sticky.getBoundingClientRect().height;
      if (height > 0) {
        page.style.setProperty("--admin-list-sticky-height", `${height}px`);
      }
    };

    syncHeight();
    window.addEventListener("resize", syncHeight);
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncHeight) : null;
    observer?.observe(sticky);
    return () => {
      window.removeEventListener("resize", syncHeight);
      observer?.disconnect();
    };
  }, []);

  async function handleArchive(product: AdminProduct) {
    if (product.status === "archived" || archivingId !== null) return;
    const confirmed = window.confirm(
      `Arsipkan "${product.name}"? Produk tidak akan tampil di katalog publik.`,
    );
    if (!confirmed) return;

    setActionError(null);
    setNotice(null);
    setArchivingId(product.id);
    try {
      await archiveAdminProduct(product.id);
      setNotice(`"${product.name}" berhasil diarsipkan.`);
      if (products.status === "ready" && products.data.data.length === 1 && page > 1) {
        setPage(page - 1);
      } else {
        setReload((value) => value + 1);
      }
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) {
        clearAdminUser();
        route("/admin/login", true);
        return;
      }
      setActionError(
        err instanceof AdminApiError
          ? err.message
          : "Gagal mengarsipkan produk. Coba lagi.",
      );
    } finally {
      setArchivingId(null);
    }
  }

  const meta = products.status === "ready" ? products.data.meta : null;
  const items = products.status === "ready" ? products.data.data : [];
  const hasFilter = status !== "" || category !== "" || query.trim() !== "";

  function resetFilters() {
    setStatus("");
    setCategory("");
    setQuery("");
    setPage(1);
  }

  return (
    <div class={styles.listPage} ref={listPageRef}>
      <div class={styles.listSticky} ref={stickyRef}>
        <div class={`${styles.pageHeader} ${styles.pageHeaderList}`}>
          <div>
            <h1 class={styles.pageTitle}>Katalog Produk</h1>
            <p class={styles.pageSubtitle}>Kelola produk dan stok toko.</p>
          </div>
          <Link href="/admin/products/new" class={styles.btnPrimary}>
            + Tambah Produk
          </Link>
        </div>

        <div class={styles.toolbar}>
          <div class={styles.statusTabs} role="group" aria-label="Filter status produk">
            {STATUS_FILTERS.map((option) => (
              <button
                key={option.value || "all"}
                type="button"
                class={`${styles.tab} ${status === option.value ? styles.tabActive : ""}`}
                aria-pressed={status === option.value}
                onClick={() => {
                  setStatus(option.value);
                  setPage(1);
                }}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div class={styles.filters}>
            <input
              class={styles.searchInput}
              type="search"
              placeholder="Cari nama, slug, atau SKU..."
              aria-label="Cari produk"
              value={query}
              onInput={(event) => {
                setQuery((event.currentTarget as HTMLInputElement).value);
                setPage(1);
              }}
            />
            <select
              class={styles.select}
              aria-label="Filter kategori"
              value={category}
              onChange={(event) => {
                setCategory((event.currentTarget as HTMLSelectElement).value);
                setPage(1);
              }}
            >
              <option value="">Semua kategori</option>
              {categories.status === "ready"
                ? categories.data.data.map((item) => (
                    <option key={item.slug} value={item.slug}>
                      {item.name}
                    </option>
                  ))
                : null}
            </select>
          </div>
        </div>
      </div>

      {actionError ? (
        <div class={styles.alertError} role="alert">
          {actionError}
        </div>
      ) : null}
      {notice ? (
        <div class={styles.alertSuccess} role="status">
          {notice}
        </div>
      ) : null}

      <section class={`${styles.panel} ${styles.panelList}`} aria-label="Daftar produk">
        {products.status === "loading" ? (
          <div class={styles.loadingPanel} role="status">
            Memuat produk...
          </div>
        ) : products.status === "error" ? (
          unauthorized ? null : (
            <div class={styles.errorPanel} role="alert">
              <p class={styles.errorTitle}>Daftar produk gagal dimuat</p>
              <p class={styles.errorText}>
                {products.error instanceof AdminApiError
                  ? products.error.message
                  : "Terjadi kesalahan saat memuat produk."}
              </p>
              <button
                type="button"
                class={styles.btnOutline}
                onClick={() => setReload((value) => value + 1)}
              >
                Coba lagi
              </button>
            </div>
          )
        ) : items.length === 0 ? (
          <div class={styles.emptyPanel}>
            <p class={styles.emptyTitle}>Tidak ada produk ditemukan</p>
            <p class={styles.emptyText}>
              {hasFilter
                ? "Coba ubah kata kunci atau filter status/kategori."
                : "Belum ada produk di katalog. Mulai dengan menambahkan produk baru."}
            </p>
            {hasFilter ? (
              <button type="button" class={styles.btnOutline} onClick={resetFilters}>
                Hapus filter
              </button>
            ) : (
              <Link href="/admin/products/new" class={styles.btnPrimary}>
                + Tambah Produk
              </Link>
            )}
          </div>
        ) : (
          <>
            <p class={styles.resultCount} aria-live="polite">
              {meta ? `${meta.total} produk` : `${items.length} produk`}
            </p>
            <div class={styles.tableWrap}>
              <table class={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Produk</th>
                    <th scope="col">Kategori</th>
                    <th scope="col">Harga</th>
                    <th scope="col">Status</th>
                    <th scope="col" class={styles.thActions}>
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((product) => (
                    <tr key={product.id}>
                      <td>
                        <div class={styles.productCell}>
                          {product.image_url ? (
                            <img
                              class={styles.thumb}
                              src={product.image_url}
                              alt=""
                              loading="lazy"
                              width="40"
                              height="40"
                            />
                          ) : (
                            <span class={styles.thumbPlaceholder} aria-hidden="true">
                              {product.name.slice(0, 1).toUpperCase()}
                            </span>
                          )}
                          <div class={styles.productInfo}>
                            <Link
                              href={`/admin/products/${product.id}`}
                              class={styles.productName}
                            >
                              {product.name}
                            </Link>
                            <p class={styles.metaText}>
                              /{product.slug}
                              {product.sku ? ` · ${product.sku}` : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td>{product.category?.name || product.category_slug}</td>
                      <td>
                        <span class={styles.price}>{product.price_display}</span>
                        {product.compare_at_price > 0 ? (
                          <p class={styles.metaText}>
                            Normal {product.compare_at_price_display}
                          </p>
                        ) : null}
                      </td>
                      <td>
                        <StatusBadge status={product.status} />
                        <p class={styles.metaText}>{STOCK_LABEL[product.stock_status]}</p>
                      </td>
                      <td>
                        <div class={styles.rowActions}>
                          <Link
                            href={`/admin/products/${product.id}`}
                            class={styles.btnSmallOutline}
                          >
                            Edit
                          </Link>
                          <button
                            type="button"
                            class={styles.btnSmallDanger}
                            disabled={product.status === "archived" || archivingId !== null}
                            onClick={() => handleArchive(product)}
                          >
                            {product.status === "archived"
                              ? "Diarsipkan"
                              : archivingId === product.id
                                ? "Mengarsipkan..."
                                : "Arsipkan"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {meta && meta.total_pages > 1 ? (
              <div class={styles.pagination}>
                <button
                  type="button"
                  class={styles.btnSmallOutline}
                  disabled={meta.page <= 1}
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                >
                  Sebelumnya
                </button>
                <span class={styles.paginationInfo}>
                  Halaman {meta.page} dari {meta.total_pages}
                </span>
                <button
                  type="button"
                  class={styles.btnSmallOutline}
                  disabled={meta.page >= meta.total_pages}
                  onClick={() => setPage((value) => value + 1)}
                >
                  Berikutnya
                </button>
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
