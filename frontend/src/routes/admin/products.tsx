import { useEffect, useRef, useState } from "preact/hooks";
import { route } from "preact-router";
import { Link } from "@/components/link";
import { StatusBadge, STATUS_LABEL } from "@/components/admin/status-badge";
import { useAsync } from "@/lib/use-async";
import { fetchCategories, type StockStatus } from "@/lib/api";
import {
  AdminApiError,
  archiveAdminProduct,
  deleteAdminProductPermanently,
  fetchAdminProducts,
  restoreAdminProduct,
  type AdminProduct,
  type AdminProductStatus,
} from "@/lib/admin-api";
import { clearAdminUser } from "@/state/admin-auth";
import { takeAdminFlash } from "@/state/admin-flash";
import { useDocumentMeta } from "@/lib/seo";
import styles from "@/styles/admin.module.css";

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;
const DEFAULT_PAGE_SIZE = 20;

function getPaginationItems(
  currentPage: number,
  totalPages: number,
): Array<number | "ellipsis"> {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages = new Set<number>([1, totalPages, currentPage]);
  if (currentPage > 1) pages.add(currentPage - 1);
  if (currentPage < totalPages) pages.add(currentPage + 1);
  if (currentPage <= 3) {
    pages.add(2);
    pages.add(3);
    pages.add(4);
  }
  if (currentPage >= totalPages - 2) {
    pages.add(totalPages - 1);
    pages.add(totalPages - 2);
    pages.add(totalPages - 3);
  }

  const sorted = [...pages]
    .filter((pageNumber) => pageNumber >= 1 && pageNumber <= totalPages)
    .sort((a, b) => a - b);
  const items: Array<number | "ellipsis"> = [];
  sorted.forEach((pageNumber, index) => {
    const previous = index > 0 ? sorted[index - 1] : undefined;
    if (previous !== undefined && pageNumber - previous > 1) {
      items.push("ellipsis");
    }
    items.push(pageNumber);
  });
  return items;
}

const STATUS_FILTERS: ReadonlyArray<{ value: AdminProductStatus | ""; label: string }> = [
  { value: "", label: "Semua" },
  { value: "draft", label: STATUS_LABEL.draft },
  { value: "published", label: STATUS_LABEL.published },
  { value: "archived", label: STATUS_LABEL.archived },
];

type StatusCounts = Record<AdminProductStatus | "all", number>;

const STOCK_LABEL: Record<StockStatus, string> = {
  in_stock: "Tersedia",
  out_of_stock: "Habis",
  preorder: "Preorder",
};

function SearchIcon() {
  return (
    <svg
      class={styles.searchIcon}
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <circle
        cx="11"
        cy="11"
        r="6.5"
        stroke="currentColor"
        stroke-width="1.6"
      />
      <path
        d="m16 16 4.5 4.5"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
      />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

function ArchiveIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="3"
        y="4"
        width="18"
        height="4"
        rx="1"
        stroke="currentColor"
        stroke-width="1.7"
      />
      <path
        d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4"
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

function RestoreIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3 12a9 9 0 1 0 3-6.7L3 8"
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <path
        d="M3 3v5h5"
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6M10 11v6M14 11v6"
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

/** Daftar produk admin: /admin/products. */
export function AdminProducts() {
  useDocumentMeta("Kelola Produk");
  const [status, setStatus] = useState<AdminProductStatus | "">("");
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [reload, setReload] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(() => takeAdminFlash());
  const [archivingId, setArchivingId] = useState<number | null>(null);
  const [restoringId, setRestoringId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminProduct | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const listPageRef = useRef<HTMLDivElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const deleteCancelRef = useRef<HTMLButtonElement>(null);

  const categories = useAsync((signal) => fetchCategories(signal), []);
  const products = useAsync(
    (signal) =>
      fetchAdminProducts(
        {
          status: status || undefined,
          category: category || undefined,
          q: query.trim() || undefined,
          page,
          page_size: pageSize,
        },
        signal,
      ),
    [status, category, query, page, pageSize, reload],
  );

  const statusCounts = useAsync<StatusCounts>(async (signal) => {
    const base = {
      category: category || undefined,
      q: query.trim() || undefined,
      page: 1,
      page_size: 1,
    };
    const [all, draft, published, archived] = await Promise.all([
      fetchAdminProducts(base, signal),
      fetchAdminProducts({ ...base, status: "draft" }, signal),
      fetchAdminProducts({ ...base, status: "published" }, signal),
      fetchAdminProducts({ ...base, status: "archived" }, signal),
    ]);
    return {
      all: all.meta.total,
      draft: draft.meta.total,
      published: published.meta.total,
      archived: archived.meta.total,
    };
  }, [category, query, reload]);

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

  const actionBusy =
    archivingId !== null || restoringId !== null || deletingId !== null;

  useEffect(() => {
    if (!deleteTarget) return;
    deleteCancelRef.current?.focus();
  }, [deleteTarget]);

  function reloadAfterItemRemoved() {
    if (products.status === "ready" && products.data.data.length === 1 && page > 1) {
      setPage(page - 1);
    }
    setReload((value) => value + 1);
  }

  function redirectIfUnauthorized(err: unknown): boolean {
    if (err instanceof AdminApiError && err.status === 401) {
      clearAdminUser();
      route("/admin/login", true);
      return true;
    }
    return false;
  }

  async function handleArchive(product: AdminProduct) {
    if (product.status === "archived" || actionBusy) return;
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
      reloadAfterItemRemoved();
    } catch (err) {
      if (redirectIfUnauthorized(err)) return;
      setActionError(
        err instanceof AdminApiError
          ? err.message
          : "Gagal mengarsipkan produk. Coba lagi.",
      );
    } finally {
      setArchivingId(null);
    }
  }

  async function handleRestore(product: AdminProduct) {
    if (product.status !== "archived" || actionBusy) return;
    setActionError(null);
    setNotice(null);
    setRestoringId(product.id);
    try {
      await restoreAdminProduct(product);
      setNotice(`"${product.name}" berhasil dipulihkan sebagai draft.`);
      reloadAfterItemRemoved();
    } catch (err) {
      if (redirectIfUnauthorized(err)) return;
      setActionError(
        err instanceof AdminApiError
          ? err.message
          : "Gagal memulihkan produk. Coba lagi.",
      );
    } finally {
      setRestoringId(null);
    }
  }

  function openDeleteModal(product: AdminProduct) {
    if (product.status !== "archived" || actionBusy) return;
    setDeleteError(null);
    setDeleteTarget(product);
  }

  function closeDeleteModal() {
    if (deletingId !== null) return;
    setDeleteTarget(null);
    setDeleteError(null);
  }

  async function handleDeletePermanent(product: AdminProduct) {
    if (deletingId !== null) return;
    setActionError(null);
    setNotice(null);
    setDeleteError(null);
    setDeletingId(product.id);
    try {
      await deleteAdminProductPermanently(product.id);
      setDeleteTarget(null);
      setNotice(`"${product.name}" berhasil dihapus permanen.`);
      reloadAfterItemRemoved();
    } catch (err) {
      if (redirectIfUnauthorized(err)) return;
      setDeleteError(
        err instanceof AdminApiError
          ? err.message
          : "Gagal menghapus produk permanen. Coba lagi.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  const meta = products.status === "ready" ? products.data.meta : null;
  const items = products.status === "ready" ? products.data.data : [];
  const hasFilter = status !== "" || category !== "" || query.trim() !== "";
  const rangeStart =
    meta && meta.total > 0 ? (meta.page - 1) * meta.page_size + 1 : 0;
  const rangeEnd = meta ? Math.min(meta.page * meta.page_size, meta.total) : items.length;
  const totalItems = meta ? meta.total : items.length;
  const totalCount =
    statusCounts.status === "ready"
      ? statusCounts.data.all
      : products.status === "ready"
        ? totalItems
        : null;
  const currentPage = meta?.page ?? 1;
  const totalPages = Math.max(1, meta?.total_pages ?? 1);
  const paginationItems = getPaginationItems(currentPage, totalPages);

  function resetFilters() {
    setStatus("");
    setCategory("");
    setQuery("");
    setPage(1);
  }

  return (
    <div class={styles.listPage} ref={listPageRef}>
      <div class={styles.listSticky} ref={stickyRef}>
        <div class={styles.listHeader}>
          <div class={styles.listTitleGroup}>
            <h1 class={styles.listTitle}>Katalog Produk</h1>
            {totalCount !== null ? (
              <span class={styles.listCount}>{totalCount} produk</span>
            ) : null}
          </div>

          <div class={styles.listControls}>
            <div class={styles.searchField}>
              <SearchIcon />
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
            </div>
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
            <Link
              href="/admin/products/new"
              class={`${styles.btnPrimary} ${styles.addButton}`}
            >
              + Tambah Produk
            </Link>
          </div>
        </div>

        <div class={styles.statusChips} role="group" aria-label="Filter status produk">
          {STATUS_FILTERS.map((option) => (
            <button
              key={option.value || "all"}
              type="button"
              class={`${styles.statusChip} ${
                status === option.value ? styles.statusChipActive : ""
              }`}
              aria-pressed={status === option.value}
              onClick={() => {
                setStatus(option.value);
                setPage(1);
              }}
            >
              <span>{option.label}</span>
              {statusCounts.status === "ready" ? (
                <span class={styles.statusChipCount}>
                  {statusCounts.data[option.value || "all"]}
                </span>
              ) : null}
            </button>
          ))}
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
                              width="44"
                              height="44"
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
                          <p class={styles.comparePrice}>
                            Normal {product.compare_at_price_display}
                          </p>
                        ) : null}
                      </td>
                      <td>
                        <StatusBadge status={product.status} />
                        <p class={`${styles.metaText} ${styles.stockText}`}>
                          {STOCK_LABEL[product.stock_status]}
                        </p>
                      </td>
                      <td>
                        <div class={styles.rowActions}>
                          {product.status !== "archived" ? (
                            <>
                              <Link
                                href={`/admin/products/${product.id}`}
                                class={`${styles.btnSmallOutline} ${styles.btnIcon}`}
                                aria-label={`Edit ${product.name}`}
                                title={`Edit ${product.name}`}
                              >
                                <PencilIcon />
                              </Link>
                              <button
                                type="button"
                                class={`${styles.btnSmallDanger} ${styles.btnIcon}`}
                                disabled={actionBusy}
                                aria-label={
                                  archivingId === product.id
                                    ? `Sedang mengarsipkan ${product.name}`
                                    : `Arsipkan ${product.name}`
                                }
                                title={
                                  archivingId === product.id
                                    ? "Sedang mengarsipkan produk..."
                                    : `Arsipkan ${product.name}`
                                }
                                onClick={() => handleArchive(product)}
                              >
                                <ArchiveIcon />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                class={`${styles.btnSmallOutline} ${styles.btnIcon}`}
                                disabled={actionBusy}
                                aria-label={
                                  restoringId === product.id
                                    ? `Sedang memulihkan ${product.name}`
                                    : `Pulihkan ${product.name}`
                                }
                                title={
                                  restoringId === product.id
                                    ? "Sedang memulihkan produk..."
                                    : `Pulihkan ${product.name}`
                                }
                                onClick={() => handleRestore(product)}
                              >
                                <RestoreIcon />
                              </button>
                              <Link
                                href={`/admin/products/${product.id}`}
                                class={`${styles.btnSmallOutline} ${styles.btnIcon}`}
                                aria-label={`Edit ${product.name}`}
                                title={`Edit ${product.name}`}
                              >
                                <PencilIcon />
                              </Link>
                              <button
                                type="button"
                                class={`${styles.btnSmallDanger} ${styles.btnIcon}`}
                                disabled={actionBusy}
                                aria-label={`Hapus permanen ${product.name}`}
                                title={`Hapus permanen ${product.name}`}
                                onClick={() => openDeleteModal(product)}
                              >
                                <TrashIcon />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div class={styles.tableFooter}>
              <p class={styles.tableRange} aria-live="polite">
                Menampilkan {rangeStart}-{rangeEnd} dari {totalItems} produk
              </p>

              <div class={styles.tableFooterControls}>
                <label class={styles.pageSizeControl}>
                  <span>Baris</span>
                  <select
                    class={styles.pageSizeSelect}
                    aria-label="Produk per halaman"
                    value={pageSize}
                    onChange={(event) => {
                      setPageSize(Number((event.currentTarget as HTMLSelectElement).value));
                      setPage(1);
                    }}
                  >
                    {PAGE_SIZE_OPTIONS.map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </label>

                <nav class={styles.pager} aria-label="Pagination produk">
                  <button
                    type="button"
                    class={styles.pagerButton}
                    disabled={!meta || currentPage <= 1}
                    aria-label="Halaman sebelumnya"
                    title="Halaman sebelumnya"
                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                  >
                    <span aria-hidden="true">{"<"}</span>
                  </button>
                  {paginationItems.map((item, index) =>
                    item === "ellipsis" ? (
                      <span
                        key={`ellipsis-${index}`}
                        class={styles.pagerEllipsis}
                        aria-hidden="true"
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        class={`${styles.pagerButton} ${
                          item === currentPage ? styles.pagerButtonActive : ""
                        }`}
                        aria-label={`Halaman ${item}`}
                        aria-current={item === currentPage ? "page" : undefined}
                        title={`Halaman ${item}`}
                        onClick={() => setPage(item)}
                      >
                        {item}
                      </button>
                    ),
                  )}
                  <button
                    type="button"
                    class={styles.pagerButton}
                    disabled={!meta || currentPage >= totalPages}
                    aria-label="Halaman berikutnya"
                    title="Halaman berikutnya"
                    onClick={() => setPage((value) => value + 1)}
                  >
                    <span aria-hidden="true">{">"}</span>
                  </button>
                </nav>
              </div>
            </div>
          </>
        )}
      </section>

      {deleteTarget ? (
        <div
          class={styles.modalBackdrop}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeDeleteModal();
          }}
        >
          <div
            class={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-product-title"
            aria-describedby="delete-product-desc"
            onKeyDown={(event) => {
              if (event.key === "Escape") closeDeleteModal();
            }}
          >
            <h2 id="delete-product-title" class={styles.modalTitle}>
              Hapus produk permanen?
            </h2>
            <p id="delete-product-desc" class={styles.modalText}>
              Produk berikut akan dihapus permanen dan tidak dapat dipulihkan.
            </p>
            <dl class={styles.deleteSummary}>
              <div class={styles.deleteSummaryRow}>
                <dt>Nama</dt>
                <dd>{deleteTarget.name}</dd>
              </div>
              <div class={styles.deleteSummaryRow}>
                <dt>SKU</dt>
                <dd>{deleteTarget.sku || "-"}</dd>
              </div>
            </dl>
            {deleteError ? (
              <p class={styles.modalError} role="alert">
                {deleteError}
              </p>
            ) : null}
            <div class={styles.modalActions}>
              <button
                ref={deleteCancelRef}
                type="button"
                class={styles.btnOutline}
                disabled={deletingId !== null}
                onClick={closeDeleteModal}
              >
                Batal
              </button>
              <button
                type="button"
                class={styles.btnDangerSolid}
                disabled={deletingId !== null}
                onClick={() => handleDeletePermanent(deleteTarget)}
              >
                {deletingId === deleteTarget.id ? "Menghapus..." : "Hapus Permanen"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
