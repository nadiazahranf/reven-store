import { useState } from "preact/hooks";
import { Link } from "@/components/link";
import { cart, cartCount, cartEmpty, cartTotal, clearCart, removeFromCart, setQty } from "@/state/cart";
import { useDocumentMeta } from "@/lib/seo";
import { formatProductName, formatRupiah, imageUrl } from "@/lib/format";
import { cartWhatsAppUrl } from "@/lib/whatsapp";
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
        <header class={`${styles.pageHead} ${styles.cartHead}`}>
          <nav class={`${styles.pageEyebrow} ${styles.cartBreadcrumb}`} aria-label="Breadcrumb">
            <Link href="/">Beranda</Link>{" "}
            <span aria-hidden="true">/</span>{" "}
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
      <header class={`${styles.pageHead} ${styles.cartHead}`}>
        <nav class={`${styles.pageEyebrow} ${styles.cartBreadcrumb}`} aria-label="Breadcrumb">
          <Link href="/">Beranda</Link>{" "}
          <span aria-hidden="true">/</span>{" "}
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
            {lines.map((line) => {
              const displayName = formatProductName(line.name) || line.name;
              return (
                <li key={line.slug} class={styles.cartLine}>
                  {line.image_url ? (
                    <img
                      class={styles.cartLineMedia}
                      src={imageUrl(line.image_url, 600)}
                      alt={displayName}
                      width={104}
                      height={104}
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <div
                      class={`${styles.cartLineMedia} ${styles.cartLineMediaEmpty}`}
                      aria-hidden="true"
                    />
                  )}

                  <div class={styles.cartLineInfo}>
                    <Link href={`/produk/${line.slug}`} class={styles.cartLineName}>
                      {displayName}
                    </Link>
                    <p class={styles.cartLinePrice}>{formatRupiah(line.price)} / item</p>
                    <div
                      class={styles.qtyInline}
                      role="group"
                      aria-label={`Jumlah ${displayName}`}
                    >
                      <button
                        type="button"
                        class={styles.qtySmall}
                        aria-label={`Kurangi jumlah ${displayName}`}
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
                        aria-label={`Tambah jumlah ${displayName}`}
                        disabled={line.qty >= 20}
                        onClick={() => setQty(line.slug, line.qty + 1)}
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div class={styles.cartLineSide}>
                    <strong class={styles.cartLineTotal}>
                      {formatRupiah(line.price * line.qty)}
                    </strong>
                    <button
                      type="button"
                      class={styles.removeLink}
                      onClick={() => removeFromCart(line.slug)}
                    >
                      Hapus
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          <div class={styles.cartFooter}>
            <Link href="/produk" class={styles.cartBackLink}>
              ← Lanjut belanja
            </Link>
            {confirming ? (
              <span class={styles.confirmRow}>
                <span>Kosongkan keranjang?</span>
                <button type="button" class={styles.removeLink} onClick={emptyCart}>
                  Ya, kosongkan
                </button>
                <button
                  type="button"
                  class={styles.cancelLink}
                  onClick={() => setConfirming(false)}
                >
                  Batal
                </button>
              </span>
            ) : (
              <button
                type="button"
                class={styles.clearLink}
                onClick={() => setConfirming(true)}
              >
                Kosongkan keranjang
              </button>
            )}
          </div>
        </div>

        <aside class={styles.cartSummary} aria-label="Ringkasan pesanan">
          <h2 class={styles.summaryTitle}>Ringkasan</h2>
          <div class={styles.summaryRow}>
            <span>Subtotal ({cartCount.value} item)</span>
            <span class={styles.summaryValue}>{formatRupiah(total)}</span>
          </div>
          <div class={styles.summaryRow}>
            <span>Ongkos kirim</span>
            <span class={styles.summaryValueMuted}>Dihitung CS</span>
          </div>
          <div class={styles.summaryTotal}>
            <span>Total estimasi</span>
            <strong>{formatRupiah(total)}</strong>
          </div>
          <a
            class={`btn btnPrimary btnBlock ${styles.cartCta}`}
            href={cartWhatsAppUrl(lines, total)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Lanjut pesan via WhatsApp
          </a>
        </aside>
      </div>
    </div>
  );
}
