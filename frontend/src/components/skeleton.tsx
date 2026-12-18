import styles from "@/styles/components.module.css";

/** Placeholder grid produk saat data dimuat. */
export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div class={styles.grid} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} class={styles.card}>
          <div class={`${styles.skeleton} ${styles.skeletonMedia}`} />
          <div class={styles.cardBody}>
            <div class={`${styles.skeleton} ${styles.skeletonLineShort}`} />
            <div class={`${styles.skeleton} ${styles.skeletonLine}`} />
            <div class={`${styles.skeleton} ${styles.skeletonPrice}`} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Placeholder halaman detail produk. */
export function ProductDetailSkeleton() {
  return (
    <div class={styles.detailSkeleton} aria-hidden="true">
      <div class={`${styles.skeleton} ${styles.skeletonDetailMedia}`} />
      <div class={styles.detailSkeletonInfo}>
        <div class={`${styles.skeleton} ${styles.skeletonLineShort}`} />
        <div class={`${styles.skeleton} ${styles.skeletonTitle}`} />
        <div class={`${styles.skeleton} ${styles.skeletonPrice}`} />
        <div class={`${styles.skeleton} ${styles.skeletonLine}`} />
        <div class={`${styles.skeleton} ${styles.skeletonLine}`} />
        <div class={`${styles.skeleton} ${styles.skeletonButton}`} />
      </div>
    </div>
  );
}
