// src/state/cart.ts — state keranjang (signal) + persistensi localStorage.
import { computed, effect, signal } from "@preact/signals";

export interface CartLine {
  slug: string;
  name: string;
  price: number;
  qty: number;
  image_url?: string;
}

const STORAGE_KEY = "reven.cart.v1";
const MAX_QTY = 20;

/** Membaca cart dari localStorage dengan validasi bentuk. */
function loadCart(): CartLine[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((l): l is CartLine => {
        if (typeof l !== "object" || l === null) return false;
        const line = l as Partial<CartLine>;
        return (
          typeof line.slug === "string" &&
          typeof line.name === "string" &&
          typeof line.price === "number" &&
          typeof line.qty === "number" &&
          line.qty > 0
        );
      })
      .map((l) => ({ ...l, qty: Math.min(l.qty, MAX_QTY) }));
  } catch {
    return [];
  }
}

export const cart = signal<CartLine[]>(loadCart());

export const cartCount = computed(() => cart.value.reduce((n, l) => n + l.qty, 0));
export const cartTotal = computed(() => cart.value.reduce((n, l) => n + l.price * l.qty, 0));
export const cartEmpty = computed(() => cart.value.length === 0);

effect(() => {
  if (typeof localStorage === "undefined") return;
  try {
    if (cart.value.length === 0) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(cart.value));
  } catch {
    // quota penuh / mode privat: abaikan, cart tetap jalan di memori
  }
});

/** Menambah produk ke cart; qty digabung bila slug sama. */
export function addToCart(item: Omit<CartLine, "qty">, qty = 1): void {
  const add = Math.max(1, Math.min(Math.trunc(qty), MAX_QTY));
  const existing = cart.value.find((l) => l.slug === item.slug);
  if (existing) {
    cart.value = cart.value.map((l) =>
      l.slug === item.slug ? { ...l, qty: Math.min(l.qty + add, MAX_QTY) } : l,
    );
    return;
  }
  cart.value = [...cart.value, { ...item, qty: add }];
}

/** Mengubah qty satu baris; qty < 1 menghapus baris. */
export function setQty(slug: string, qty: number): void {
  const next = Math.trunc(qty);
  if (next < 1) {
    removeFromCart(slug);
    return;
  }
  cart.value = cart.value.map((l) => (l.slug === slug ? { ...l, qty: Math.min(next, MAX_QTY) } : l));
}

/** Menghapus satu baris. */
export function removeFromCart(slug: string): void {
  cart.value = cart.value.filter((l) => l.slug !== slug);
}

/** Mengosongkan cart. */
export function clearCart(): void {
  cart.value = [];
}
