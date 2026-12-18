// src/lib/whatsapp.ts — handoff order ke CS via WhatsApp (alur bisnis Reven).
import type { CartLine } from "@/state/cart";
import { formatRupiah } from "@/lib/format";

export const WA_NUMBER = "6285852289466";
export const STORE_EMAIL = "csreven106@gmail.com";
export const STORE_ADDRESS =
  "Jl. Pahlawan I Kav. 9, Karang Rejo, Bululawang, Kab. Malang, Jawa Timur 65171";

/** Membuat link WhatsApp berisi ringkasan pesanan. */
export function cartWhatsAppUrl(lines: CartLine[], total: number): string {
  const header = "Halo Reven, saya mau pesan produk berikut:";
  const items = lines.map(
    (l, i) => `${i + 1}. ${l.name} — ${l.qty} x ${formatRupiah(l.price)}`,
  );
  const footer = [`Total estimasi: ${formatRupiah(total)}`, "Mohon info ketersediaan & ongkirnya. Terima kasih."];
  const text = [header, "", ...items, "", ...footer].join("\n");
  return `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`;
}

/** Link WhatsApp untuk satu produk (dari halaman detail). */
export function productWhatsAppUrl(name: string, price: number, qty = 1): string {
  const text = `Halo Reven, saya tertarik dengan ${name} (${qty} pcs, ${formatRupiah(price)}). Apakah stoknya tersedia?`;
  return `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`;
}
