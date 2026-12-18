import { beforeEach, describe, expect, it } from "vitest";
import {
  addToCart,
  cart,
  cartCount,
  cartEmpty,
  cartTotal,
  clearCart,
  removeFromCart,
  setQty,
} from "@/state/cart";

const wallet = { slug: "xavier-wallet", name: "XAVIER WALLET", price: 154000 };
const bag = { slug: "marque-slingbag", name: "MARQUE SLINGBAG", price: 711000 };

beforeEach(() => {
  clearCart();
  localStorage.clear();
});

describe("cart", () => {
  it("mulai kosong", () => {
    expect(cart.value).toEqual([]);
    expect(cartEmpty.value).toBe(true);
    expect(cartCount.value).toBe(0);
    expect(cartTotal.value).toBe(0);
  });

  it("menambah produk baru", () => {
    addToCart(wallet, 2);
    expect(cart.value).toHaveLength(1);
    expect(cart.value[0].qty).toBe(2);
    expect(cartCount.value).toBe(2);
    expect(cartTotal.value).toBe(308000);
  });

  it("menggabungkan qty untuk slug yang sama", () => {
    addToCart(wallet, 1);
    addToCart(wallet, 2);
    expect(cart.value).toHaveLength(1);
    expect(cartCount.value).toBe(3);
  });

  it("membatasi qty maksimum 20", () => {
    addToCart(wallet, 19);
    addToCart(wallet, 10);
    expect(cart.value[0].qty).toBe(20);
  });

  it("mengubah qty", () => {
    addToCart(wallet, 1);
    addToCart(bag, 1);
    setQty(wallet.slug, 4);
    expect(cartCount.value).toBe(5);
    expect(cartTotal.value).toBe(154000 * 4 + 711000);
  });

  it("qty < 1 menghapus baris", () => {
    addToCart(wallet, 1);
    setQty(wallet.slug, 0);
    expect(cart.value).toHaveLength(0);
  });

  it("menghapus satu baris tanpa mengganggu baris lain", () => {
    addToCart(wallet, 1);
    addToCart(bag, 1);
    removeFromCart(wallet.slug);
    expect(cart.value.map((line) => line.slug)).toEqual([bag.slug]);
  });

  it("menyimpan cart ke localStorage", () => {
    addToCart(bag, 1);
    const raw = localStorage.getItem("reven.cart.v1");
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw ?? "[]")).toHaveLength(1);
  });
});
