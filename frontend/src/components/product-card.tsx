import type { Product, ProductCard } from "@/lib/api";
import { imageUrl, formatProductName } from "@/lib/format";
import { Link } from "@/components/link";
import { Price } from "@/components/price";
import styles from "@/styles/components.module.css";

type CardProduct = Product | ProductCard;
export type { CardProduct };

interface ProductCardProps {
  product: CardProduct;
  /** Nama kategori; hanya dikirim bila produk tidak membawa objek kategori. */
  categoryName?: string;
  priority?: boolean;
  /** Bila diisi, kartu menampilkan aksi cepat tambah ke keranjang. */
  onQuickAdd?: (product: CardProduct) => void;
  /** Sorot tombol tambah setelah produk berhasil masuk keranjang. */
  added?: boolean;
}

/** Kartu produk untuk grid katalog & section beranda. */
export function ProductCardItem({
  product,
  categoryName,
  priority = false,
  onQuickAdd,
  added = false,
}: ProductCardProps) {
  const category = "category" in product ? product.category.name : categoryName;
  const out = product.stock_status === "out_of_stock";
  const discount = product.discount_percent;
  const displayName = formatProductName(product.name);

  return (
    <article class={out ? `${styles.card} ${styles.cardSoldOut}` : styles.card}>
      <Link href={`/produk/${product.slug}`} aria-label={`Lihat detail ${displayName}`}>
        <div class={styles.cardMedia}>
          {product.image_url ? (
            <img
              class={styles.cardImg}
              src={imageUrl(product.image_url, 600)}
              alt={displayName}
              width={600}
              height={750}
              loading={priority ? "eager" : "lazy"}
              decoding="async"
            />
          ) : (
            <div class={styles.cardMediaEmpty} aria-hidden="true">
              REVEN
            </div>
          )}
          {out && <span class={styles.cardStock}>Stok habis</span>}
        </div>
      </Link>
      <div class={styles.cardBody}>
        {category ? (
          <span class={styles.cardCategory}>{category}</span>
        ) : (
          <span class={`${styles.cardCategory} ${styles.cardCategoryBlank}`} aria-hidden="true" />
        )}
        <Link href={`/produk/${product.slug}`}>
          <h3 class={styles.cardName}>{displayName}</h3>
        </Link>
        <div class={styles.cardPriceLine}>
          <Price value={product.price} compareAt={product.compare_at_price} />
          {discount > 0 && <span class={styles.cardDiscount}>-{discount}%</span>}
        </div>
        {onQuickAdd && (
          <div class={styles.cardActions}>
            <button
              type="button"
              class={styles.cardAction}
              disabled={out}
              aria-label={out ? "Stok habis" : added ? "Ditambahkan" : "Tambah"}
              onClick={() => onQuickAdd(product)}
            >
              {out ? "Stok habis" : added ? "Ditambahkan" : "+ Keranjang"}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

interface ProductGridProps {
  products: CardProduct[];
  categoryName?: string;
  onQuickAdd?: (product: CardProduct) => void;
  addedSlug?: string | null;
}

/** Grid kartu produk dengan fallback jumlah item. */
export function ProductGrid({ products, categoryName, onQuickAdd, addedSlug }: ProductGridProps) {
  return (
    <div class={styles.grid}>
      {products.map((p, i) => (
        <ProductCardItem
          key={p.slug}
          product={p}
          categoryName={categoryName}
          priority={i < 4}
          onQuickAdd={onQuickAdd}
          added={addedSlug === p.slug}
        />
      ))}
    </div>
  );
}
