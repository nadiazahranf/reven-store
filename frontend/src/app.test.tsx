import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { App } from "@/app";
import { addToCart, clearCart } from "@/state/cart";
import type { Category, Product, ProductDetail } from "@/lib/api";

const wallet: Product = {
  slug: "xavier-wallet",
  name: "XAVIER WALLET",
  sku: "P-2ppscW",
  description: "Dompet pria maskulin dengan bahan berkualitas premium",
  category: { slug: "dompet", name: "Dompet" },
  price: 154000,
  price_display: "Rp 154.000",
  compare_at_price: 210000,
  compare_at_price_display: "Rp 210.000",
  discount_percent: 26,
  currency: "IDR",
  stock_status: "in_stock",
  on_sale: true,
  image_url: "https://img.berdu.my.id/img/1200/abc/wallet.jpg",
  image_alt: "XAVIER WALLET",
};

const bag: Product = {
  ...wallet,
  slug: "marque-slingbag",
  name: "MARQUE SLINGBAG",
  category: { slug: "tas-slingbag", name: "Slingbag" },
  price: 711000,
  price_display: "Rp 711.000",
  compare_at_price: 0,
  compare_at_price_display: "Rp 0",
  discount_percent: 0,
  on_sale: false,
};

const categories: Category[] = [
  { slug: "dompet", name: "Dompet", product_count: 17 },
  { slug: "tas-slingbag", name: "Slingbag", product_count: 19 },
];

const detail: ProductDetail = { ...wallet, related: [bag] };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function mockApi() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.startsWith("/api/v1/categories")) {
      return json({ data: categories, meta: { total: categories.length } });
    }
    if (url === "/api/v1/products/xavier-wallet") {
      return json({ data: detail });
    }
    if (url.startsWith("/api/v1/products")) {
      return json({
        data: [wallet, bag],
        meta: { page: 1, page_size: 12, total: 2, total_pages: 1, sort: "newest" },
      });
    }
    return json({ error: { code: "not_found", message: "tidak ada" } }, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
}

beforeEach(() => {
  clearCart();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  mockApi();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("App", () => {
  it("merender beranda dengan hero, kategori, dan produk", async () => {
    render(<App />);

    expect(screen.getByText(/Warisan Kerajinan Kulit Asli Indonesia/)).toBeTruthy();
    expect(await screen.findAllByText("Xavier Wallet")).not.toHaveLength(0);
    expect(await screen.findByText("Marque Slingbag")).toBeTruthy();
    expect(screen.getAllByText("Dompet").length).toBeGreaterThan(0);
  });

  it("menampilkan CTA Cara Order di hero dan halaman cara order yang ringkas", async () => {
    render(<App />);

    const heroCta = screen.getByRole("link", { name: "Cara Order" });
    expect(heroCta.getAttribute("href")).toBe("/cara-order");
    fireEvent.click(heroCta);

    expect(await screen.findByRole("heading", { name: "Cara order", level: 1 })).toBeTruthy();
    for (const title of [
      "Pilih produk",
      "Masukkan ke keranjang",
      "Konfirmasi pesanan & pembayaran",
      "Pengiriman",
    ]) {
      expect(screen.getByRole("heading", { name: title, level: 2 })).toBeTruthy();
    }
  });

  it("menambah produk dari kartu pilihan di beranda", async () => {
    render(<App />);

    expect(await screen.findAllByText("Xavier Wallet")).not.toHaveLength(0);
    fireEvent.click(screen.getAllByRole("button", { name: "Tambah" })[0]);

    expect(await screen.findByRole("button", { name: "Ditambahkan" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Keranjang, 1 item" })).toBeTruthy();
    const stored = JSON.parse(localStorage.getItem("reven.cart.v1") ?? "[]");
    expect(stored).toEqual([
      expect.objectContaining({ slug: "xavier-wallet", qty: 1, price: 154000 }),
    ]);
  });

  it("berpindah ke katalog lewat navigasi", async () => {
    render(<App />);
    fireEvent.click(screen.getByRole("link", { name: "Semua Produk" }));

    expect(await screen.findByRole("heading", { name: "Semua produk", level: 1 })).toBeTruthy();
    expect(window.location.pathname).toBe("/produk");
    expect(await screen.findByText(/2 produk/)).toBeTruthy();
  });

  it("menampilkan detail produk dan menambah ke keranjang", async () => {
    window.history.replaceState(null, "", "/produk/xavier-wallet");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "XAVIER WALLET", level: 1 })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tambah ke keranjang" }));

    expect(await screen.findByText(/Ditambahkan ke keranjang/)).toBeTruthy();
    const stored = JSON.parse(localStorage.getItem("reven.cart.v1") ?? "[]");
    expect(stored).toEqual([
      expect.objectContaining({ slug: "xavier-wallet", qty: 1, price: 154000 }),
    ]);
  });

  it("menampilkan keranjang kosong", async () => {
    window.history.replaceState(null, "", "/keranjang");
    render(<App />);

    expect(await screen.findByText("Keranjang masih kosong")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Mulai belanja" })).toBeTruthy();
  });

  it("menampilkan item keranjang dengan nama Title Case dan total", async () => {
    addToCart(
      {
        slug: "virello-wallet",
        name: "VIRELLO WALLET",
        price: 184000,
        image_url: "https://img.berdu.my.id/img/1200/abc/wallet.jpg",
      },
      2,
    );
    window.history.replaceState(null, "", "/keranjang");
    render(<App />);

    expect(await screen.findByText("Virello Wallet")).toBeTruthy();
    expect(screen.getByText("Subtotal (2 item)")).toBeTruthy();
    expect(screen.getAllByText("Rp 368.000").length).toBeGreaterThan(0);

    const wa = screen.getByRole("link", { name: "Lanjut pesan via WhatsApp" }) as HTMLAnchorElement;
    expect(wa.href).toContain("https://wa.me/6285852289466");
    expect(decodeURIComponent(wa.href)).toContain("VIRELLO WALLET");

    fireEvent.click(screen.getByRole("button", { name: "Tambah jumlah Virello Wallet" }));
    expect(await screen.findByText("Subtotal (3 item)")).toBeTruthy();
    expect(screen.getAllByText("Rp 552.000").length).toBeGreaterThan(0);
  });

  it("menampilkan 404 untuk route tak dikenal", async () => {
    window.history.replaceState(null, "", "/tidak-ada");
    render(<App />);

    expect(await screen.findByText("Halaman tidak ditemukan")).toBeTruthy();
  });

  it("menampilkan kategori dari URL", async () => {
    window.history.replaceState(null, "", "/kategori/dompet");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Dompet", level: 1 })).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/2 produk/)).toBeTruthy());
  });
});
