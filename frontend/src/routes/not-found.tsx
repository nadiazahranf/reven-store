import { Link } from "@/components/link";
import { useDocumentMeta } from "@/lib/seo";
import styles from "@/styles/routes.module.css";

/** Halaman 404. */
export function NotFound() {
  useDocumentMeta("Halaman tidak ditemukan");

  return (
    <div class="container">
      <div class={styles.notFound}>
        <p class={styles.notFoundEyebrow}>404</p>
        <h1 class={styles.notFoundTitle}>Halaman tidak ditemukan</h1>
        <p class={styles.notFoundText}>
          Tautan yang Anda buka mungkin sudah berubah. Mulai lagi dari katalog atau beranda.
        </p>
        <div class={styles.notFoundActions}>
          <Link href="/produk" class="btn btnPrimary">
            Buka katalog
          </Link>
          <Link href="/" class="btn btnOutline">
            Ke beranda
          </Link>
        </div>
      </div>
    </div>
  );
}
