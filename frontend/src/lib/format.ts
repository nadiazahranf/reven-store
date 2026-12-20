// src/lib/format.ts — format tampilan. Uang selalu integer rupiah.

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

/** Format integer rupiah: 711000 → "Rp 711.000". */
export function formatRupiah(amount: number): string {
  if (!Number.isFinite(amount)) return "Rp 0";
  return rupiah.format(amount);
}

/** Tampilkan nama produk API (all-caps) sebagai Title Case: "VIRELLO WALLET" → "Virello Wallet". */
export function formatProductName(name: string): string {
  const clean = (name ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  return clean
    .toLocaleLowerCase("id-ID")
    .replace(/(^|[\s\-/(])(\p{L})/gu, (_, lead: string, char: string) => `${lead}${char.toLocaleUpperCase("id-ID")}`);
}

/** Format tanggal ISO menjadi "10 Des 2026" (id-ID). */
export function formatDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

/** Label status stok untuk UI. */
export function stockLabel(status: string): string {
  switch (status) {
    case "out_of_stock":
      return "Stok habis";
    case "preorder":
      return "Pre-order";
    default:
      return "Tersedia";
  }
}

/**
 * Mengubah URL CDN ke ukuran yang dibutuhkan.
 * `https://img.berdu.my.id/img/1200/…` → `/img/600/…`
 */
export function imageUrl(url: string | undefined, size: 600 | 800 | 1200 = 600): string {
  if (!url) return "";
  return url.replace(/\/img\/\d+\//, `/img/${size}/`);
}

/** Memotong teks panjang tanpa memotong kata di tengah. */
export function excerpt(text: string, max = 150): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${cut.slice(0, lastSpace > 40 ? lastSpace : max).trimEnd()}…`;
}
