import { Link } from "@/components/link";
import { useDocumentMeta } from "@/lib/seo";
import { STORE_ADDRESS, STORE_EMAIL, WA_NUMBER } from "@/lib/whatsapp";
import styles from "@/styles/routes.module.css";

const STEPS = [
  {
    title: "Pilih produk",
    text: "Jelajahi katalog, buka detail produk, lalu tambahkan ke keranjang. Anda juga bisa langsung bertanya lewat WhatsApp bila ingin memastikan ukuran.",
  },
  {
    title: "Kirim pesanan",
    text: "Buka halaman keranjang dan tekan “Lanjut pesan via WhatsApp”. Daftar produk, jumlah, dan total estimasi otomatis terisi di chat.",
  },
  {
    title: "Konfirmasi stok & ongkir",
    text: "CS memeriksa ketersediaan, menghitung ongkir sesuai alamat, dan mengirimkan rincian pembayaran. Tidak ada pembayaran di situs ini.",
  },
  {
    title: "Bayar & terima produk",
    text: "Setelah pembayaran dikonfirmasi, pesanan dikemas dan dikirim. Nomor resi dikirim melalui WhatsApp.",
  },
];

/** Halaman cara order: alur pembelian dan informasi kontak. */
export function HowToOrder() {
  useDocumentMeta(
    "Cara Order",
    "Alur pemesanan Reven Leather: pilih produk, kirim pesanan via WhatsApp, konfirmasi stok dan ongkir.",
  );

  return (
    <div class="container">
      <header class={styles.pageHead}>
        <nav class={styles.pageEyebrow} aria-label="Breadcrumb">
          <Link href="/">Beranda</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Cara order</span>
        </nav>
        <h1 class={styles.pageTitle}>Cara order</h1>
        <p class={styles.pageLead}>
          Pemesanan dilakukan lewat WhatsApp agar stok, ukuran, dan ongkir bisa dipastikan langsung oleh
          tim kami.
        </p>
      </header>

      <ol class={styles.steps}>
        {STEPS.map((step, index) => (
          <li key={step.title} class={styles.step}>
            <span class={styles.stepNumber} aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div>
              <h2 class={styles.stepTitle}>{step.title}</h2>
              <p class={styles.stepText}>{step.text}</p>
            </div>
          </li>
        ))}
      </ol>

      <section class={styles.infoGrid} aria-labelledby="info-title">
        <h2 id="info-title" class="sr-only">
          Informasi tambahan
        </h2>

        <article class={styles.infoCard}>
          <h3 class={styles.infoTitle}>Pembayaran</h3>
          <p class={styles.infoText}>
            Transfer bank atau e-wallet. Nomor rekening dan nominal akhir dikirim oleh CS setelah
            pesanan dicek. Kami tidak meminta pembayaran melalui tautan selain yang dikirim resmi dari
            nomor WhatsApp toko.
          </p>
        </article>

        <article class={styles.infoCard}>
          <h3 class={styles.infoTitle}>Pengiriman</h3>
          <p class={styles.infoText}>
            Dikirim dari Malang melalui ekspedisi pilihan Anda. Ongkir dihitung berdasarkan berat dan
            alamat. Produk bisa juga diambil langsung di toko dengan janji temu.
          </p>
        </article>

        <article class={styles.infoCard}>
          <h3 class={styles.infoTitle}>Garansi & perawatan</h3>
          <p class={styles.infoText}>
            Simpan produk dari air berlebih dan jemur di tempat teduh. Bila ada kendala jahitan pada
            pemakaian wajar, hubungi kami dengan foto produk untuk ditindaklanjuti.
          </p>
        </article>
      </section>

      <section class={styles.contactBand} aria-labelledby="kontak-title">
        <div>
          <h2 id="kontak-title" class={styles.contactTitle}>
            Butuh bantuan?
          </h2>
          <p class={styles.contactText}>
            Kami biasa membalas pada jam kerja, Senin–Sabtu 09.00–17.00 WIB.
          </p>
          <ul class={styles.contactList}>
            <li>
              <a href={`https://wa.me/${WA_NUMBER}`} target="_blank" rel="noopener noreferrer">
                WhatsApp +{WA_NUMBER}
              </a>
            </li>
            <li>
              <a href={`mailto:${STORE_EMAIL}`}>{STORE_EMAIL}</a>
            </li>
            <li>{STORE_ADDRESS}</li>
          </ul>
        </div>
        <Link href="/produk" class="btn btnLight">
          Mulai belanja
        </Link>
      </section>
    </div>
  );
}
