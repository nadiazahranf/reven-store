import { stockLabel } from "@/lib/format";
import type { StockStatus } from "@/lib/api";
import styles from "@/styles/components.module.css";

/** Badge diskon di sudut gambar produk. */
export function SaleBadge({ percent }: { percent: number }) {
  if (!percent || percent <= 0) return null;
  return (
    <span class={`${styles.badge} ${styles.badgeSale}`} aria-label={`Diskon ${percent} persen`}>
      -{percent}%
    </span>
  );
}

/** Badge status stok. */
export function StockBadge({ status }: { status: StockStatus }) {
  const out = status === "out_of_stock";
  return (
    <span class={out ? `${styles.badge} ${styles.badgeOut}` : `${styles.badge} ${styles.badgeStock}`}>
      {stockLabel(status)}
    </span>
  );
}
