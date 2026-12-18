import { useState } from "preact/hooks";
import { Link } from "@/components/link";
import { cart, cartCount, cartEmpty, cartTotal, clearCart, removeFromCart, setQty } from "@/state/cart";
import { useDocumentMeta } from "@/lib/seo";
import { formatRupiah, imageUrl } from "@/lib/format";
import { cartWhatsAppUrl, STORE_ADDRESS, WA_NUMBER } from "@/lib/whatsapp";
import { EmptyState } from "@/components/empty-state";
import styles from "@/styles/routes.module.css";

/** Halaman keranjang: ubah jumlah lalu lanjut ke WhatsApp. */
export function Cart() {
  useDocumentMeta("Keranjang", "Rincian produk yang akan Anda pesan dari Reven Leather.");
  const [confirming, setConfirming] = useState(false);

  const lines = cart.value;
  const total = cartTotal.value;

  function emptyCart() {
    clearCart();
    setConfirming(false);
  }

  if (cartEmpty.value) {
    return (
      <div class="container">
        <header class={styles.pageHead}>
          <nav class={styles.pageEyebrow} aria-label="Breadcrumb">
            <Link href="/">Beranda</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Keranjang</span>
          </nav>
          <h1 class={styles.pageTitle}>Keranjang</h1>
          <p class={styles.pageLead}>Belum ada produk di keranjang Anda.</p>
        </header>
        <EmptyState
          title="Keranjang masih kosong"
          text="Pilih tas atau dompet favorit Anda, lalu kembali ke halaman ini untuk memesan."
          actionHref="/produk"
          actionLabel="Mulai belanja"
        />
      </div>
    );
  }

  return (
    <div class="container">
      <header class={styles.pageHead}>
        <nav class={styles.pageEyebrow} aria-label="Breadcrumb">
          <Link href="/">Beranda</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Keranjang</span>
        </nav>
        <h1 class={styles.pageTitle}>Keranjang</h1>
        <p class={styles.pageLead}>
          Periksa pesanan Anda, lalu lanjutkan ke WhatsApp untuk konfirmasi stok dan ongkir.
        </p>
      </header>

      <p class="sr-only" aria-live="polite">
        {cartCount.value} item di keranjang, total {formatRupiah(total)}.
      </p>

      <div class={styles.cartLayout}>
        <div>
          <ul class={styles.cartLines}>
            {lines.map((line) => (
              <li key={line.slug} class={styles.cartLine}>
                {line.image_url ? (
                  <img
                    class={styles.cartLineMedia}
                    src={imageUrl(line.image_url, 600)}
                    alt={line.name}
                    width={88}
                    height={88}
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <div class={`${styles.cartLineMedia} ${styles.cartLineMediaEmpty}`} aria-hidden="true" />
                )}

                <div>
                  <Link href={`/produk/${line.slug}`} class={styles.cartLineName}>
                    {line.name}
                  </Link>
                  <p class={styles.cartLinePrice}>{formatRupiah(line.price)} / item</p>
                  <button
                    type="button"
                    class={styles.removeLink}
                    onClick={() => removeFromCart(line.slug)}
                  >
                    Hapus
                  </button>
                </div>

                <div class={styles.cartLineActions}>
                  <div
                    class={styles.qtyInline}
                    role="group"
                    aria-label={`Jumlah ${line.name}`}
                  >
                    <button
                      type="button"
                      class={styles.qtySmall}
                      aria-label={`Kurangi jumlah ${line.name}`}
                      disabled={line.qty <= 1}
                      onClick={() => setQty(line.slug, line.qty - 1)}
                    >
                      −
                    </button>
                    <span class={styles.qtyValueSmall} aria-live="polite">
                      {line.qty}
                    </span>
                    <button
                      type="button"
                      class={styles.qtySmall}
                      aria-label={`Tambah jumlah ${line.name}`}
                      disabled={line.qty >= 20}
                      onClick={() => setQty(line.slug, line.qty + 1)}
                    >
                      +
                    </button>
                  </div>
                  <strong class={styles.cartLineTotal}>{formatRupiah(line.price * line.qty)}</strong>
                </div>
              </li>
            ))}
          </ul>

          <div class={styles.cartFooter}>
            <Link href="/produk" class={styles.sectionLink}>
              ← Lanjut belanja
            </Link>
            {confirming ? (
              <span class={styles.confirmRow}>
                <span>Kosongkan keranjang?</span>
                <button type="button" class={styles.removeLink} onClick={emptyCart}>
                  Ya, kosongkan
                </button>
                <button type="button" class={styles.cancelLink} onClick={() => setConfirming(false)}>
                  Batal
                </button>
              </span>
            ) : (
              <button type="button" class={styles.removeLink} onClick={() => setConfirming(true)}>
                Kosongkan keranjang
              </button>
            )}
          </div>
        </div>

        <aside class={styles.cartSummary} aria-label="Ringkasan pesanan">
          <h2 class={styles.summaryTitle}>Ringkasan</h2>
          <div class={styles.summaryRow}>
            <span>Subtotal ({cartCount.value} item)</span>
            <span>{formatRupiah(total)}</span>
          </div>
          <div class={styles.summaryRow}>
            <span>Ongkos kirim</span>
            <span>Dihitung CS</span>
          </div>
          <div class={styles.summaryTotal}>
            <span>Total estimasi</span>
            <strong>{formatRupiah(total)}</strong>
          </div>
          <a
            class="btn btnPrimary btnBlock"
            href={cartWhatsAppUrl(lines, total)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Lanjut pesan via WhatsApp
          </a>
          <p class={styles.summaryHint}>
            Pesanan diteruskan ke CS Reven (+{WA_NUMBER}) berisi daftar produk dan total estimasi.
            Pembayaran dan ongkir dikonfirmasi di sana.
          </p>
          <p class={styles.summaryHint}>
            Ambil di toko: {STORE_ADDRESS}
          </p>
        </aside>
      </div>
    </div>
  );
}
