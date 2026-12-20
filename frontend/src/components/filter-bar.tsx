import { useEffect, useState } from "preact/hooks";
import type { Category, ProductSort } from "@/lib/api";
import styles from "@/styles/components.module.css";

const SORT_OPTIONS: { value: ProductSort; label: string }[] = [
  { value: "newest", label: "Terbaru" },
  { value: "price_asc", label: "Harga terendah" },
  { value: "price_desc", label: "Harga tertinggi" },
  { value: "name_asc", label: "Nama A–Z" },
];

interface FilterBarProps {
  categories: Category[];
  loading?: boolean;
  category: string;
  query: string;
  sort: ProductSort;
  onCategoryChange: (slug: string) => void;
  onQueryChange: (query: string) => void;
  onSortChange: (sort: ProductSort) => void;
  onReset: () => void;
}

/** Bar filter katalog: strip kategori, pencarian, dan urutan. */
export function FilterBar({
  categories,
  loading = false,
  category,
  query,
  sort,
  onCategoryChange,
  onQueryChange,
  onSortChange,
  onReset,
}: FilterBarProps) {
  const [term, setTerm] = useState(query);

  useEffect(() => setTerm(query), [query]);

  function submit(event: Event) {
    event.preventDefault();
    onQueryChange(term.trim());
  }

  function clearSearch() {
    setTerm("");
    onQueryChange("");
  }

  const hasFilters = category !== "" || query !== "" || sort !== "newest";
  const totalCount = categories.reduce((sum, item) => sum + item.product_count, 0);

  return (
    <div class={styles.filterBar} role="group" aria-label="Filter katalog">
      <div class={styles.chipRow} role="group" aria-label="Filter kategori">
        <button
          type="button"
          class={category ? styles.chip : `${styles.chip} ${styles.chipActive}`}
          aria-pressed={!category}
          onClick={() => onCategoryChange("")}
        >
          Semua
          {!loading && categories.length > 0 && (
            <span class={styles.chipCount}>{totalCount}</span>
          )}
        </button>
        {loading &&
          Array.from({ length: 5 }, (_, index) => (
            <span key={index} class={`${styles.skeleton} ${styles.chipSkeleton}`} aria-hidden="true" />
          ))}
        {!loading &&
          categories.map((item) => {
            const active = category === item.slug;
            return (
              <button
                key={item.slug}
                type="button"
                class={active ? `${styles.chip} ${styles.chipActive}` : styles.chip}
                aria-pressed={active}
                onClick={() => onCategoryChange(item.slug)}
              >
                {item.name}
                <span class={styles.chipCount}>{item.product_count}</span>
              </button>
            );
          })}
      </div>

      <div class={styles.filterTools}>
        <form role="search" class={styles.filterSearch} onSubmit={submit}>
          <div class={styles.searchField}>
            <label class="sr-only" for="catalog-search">
              Cari produk
            </label>
            <SearchIcon />
            <input
              id="catalog-search"
              class={styles.filterInput}
              type="search"
              placeholder="Cari nama produk…"
              value={term}
              enterkeyhint="search"
              autocomplete="off"
              onInput={(event) => setTerm((event.target as HTMLInputElement).value)}
            />
            {term && (
              <button
                type="button"
                class={styles.searchClear}
                aria-label="Hapus pencarian"
                onClick={clearSearch}
              >
                ×
              </button>
            )}
          </div>
        </form>

        <span class={styles.toolDivider} aria-hidden="true" />

        <div class={styles.sortWrap}>
          <label class={styles.sortLabel} for="catalog-sort">
            Urutkan
          </label>
          <span class={styles.selectWrap}>
            <select
              id="catalog-sort"
              class={styles.select}
              value={sort}
              onChange={(event) =>
                onSortChange((event.target as HTMLSelectElement).value as ProductSort)
              }
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </span>
        </div>

        {hasFilters && (
          <button type="button" class={styles.resetButton} onClick={onReset}>
            Reset
          </button>
        )}
      </div>
    </div>
  );
}

function SearchIcon() {
  return (
    <svg
      class={styles.searchIcon}
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="1.6" />
      <path d="m20 20-3.5-3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
    </svg>
  );
}
