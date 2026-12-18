import { Link } from "@/components/link";
import { STORE_ADDRESS, STORE_EMAIL, WA_NUMBER } from "@/lib/whatsapp";
import styles from "@/styles/components.module.css";

/** Footer situs: brand, katalog, bantuan, dan workshop/kontak. */
export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer class={styles.footer}>
      <div class={`container ${styles.footerGrid}`}>
        <div class={styles.footerBrandCol}>
          <Link href="/" class={styles.footerBrand} aria-label="Reven Leather — beranda">
            <img
              src="/reven-logo.jpg"
              alt="Reven Leather"
              class={styles.footerBrandLogo}
              width="48"
              height="48"
            />
          </Link>
          <p class={styles.footerText}>
            Tas, dompet, ransel, dan aksesoris kulit sapi asli buatan tangan di Malang.
          </p>
          <a
            class={styles.footerWa}
            href={`https://wa.me/${WA_NUMBER}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            WhatsApp CS: +{WA_NUMBER}
          </a>
        </div>

        <div>
          <p class={styles.footerTitle}>Katalog</p>
          <nav class={styles.footerList} aria-label="Navigasi katalog footer">
            <Link href="/produk">Semua produk</Link>
            <Link href="/kategori/tas-slingbag">Tas selempang</Link>
            <Link href="/kategori/dompet">Dompet kulit</Link>
            <Link href="/kategori/backpack">Ransel &amp; kerja</Link>
            <Link href="/kategori/aksesories">Aksesoris</Link>
          </nav>
        </div>

        <div>
          <p class={styles.footerTitle}>Bantuan</p>
          <nav class={styles.footerList} aria-label="Navigasi bantuan footer">
            <Link href="/cara-order">Cara order</Link>
            <Link href="/keranjang">Keranjang belanja</Link>
            <Link href="/cara-order">Garansi &amp; perawatan</Link>
            <Link href="/cara-order">Pengiriman</Link>
          </nav>
        </div>

        <div class={styles.footerContactCol}>
          <p class={styles.footerTitle}>Workshop &amp; Kontak</p>
          <ul class={styles.footerList}>
            <li>{STORE_ADDRESS}</li>
            <li>Senin–Sabtu, 09.00–17.00 WIB</li>
            <li>
              <a href={`mailto:${STORE_EMAIL}`}>{STORE_EMAIL}</a>
            </li>
          </ul>
        </div>
      </div>

      <div class="container">
        <div class={styles.footerBottom}>
          <span>© {year} Reven Leather (CV Reven Kreatif Industri).</span>
          <span>Transfer bank &amp; e-wallet · Dikirim ke seluruh Indonesia</span>
        </div>
      </div>
    </footer>
  );
}
