import { formatRupiah } from "@/lib/format";
import styles from "@/styles/components.module.css";

interface PriceProps {
  value: number;
  compareAt?: number;
  size?: "default" | "large";
}

/** Satu-satunya komponen yang menampilkan harga. */
export function Price({ value, compareAt = 0, size = "default" }: PriceProps) {
  const hasCompare = compareAt > value;
  return (
    <p class={styles.cardPriceRow}>
      <span class={size === "large" ? `${styles.price} ${styles.priceLarge}` : styles.price}>
        {formatRupiah(value)}
      </span>
      {hasCompare && <span class={styles.priceCompare}>{formatRupiah(compareAt)}</span>}
    </p>
  );
}
