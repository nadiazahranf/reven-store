import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import Router, { Route } from "preact-router";
import { Header } from "@/components/header";
import { clearCart } from "@/state/cart";
import type { Category } from "@/lib/api";

const categories: Category[] = [
  { slug: "dompet", name: "Dompet", product_count: 17 },
  { slug: "ikat-pinggang", name: "Ikat Pinggang", product_count: 5 },
  { slug: "tas-slingbag", name: "Slingbag", product_count: 19 },
  { slug: "waistbag", name: "Waistbag", product_count: 4 },
  { slug: "handbag", name: "Handbag", product_count: 24 },
  { slug: "aksesories", name: "Aksesoris", product_count: 5 },
  { slug: "backpack", name: "Backpack", product_count: 4 },
  { slug: "grafir-nama", name: "Grafir Nama", product_count: 1 },
  { slug: "totebag", name: "Totebag", product_count: 1 },
  { slug: "sleeve", name: "Sleeve", product_count: 3 },
];

beforeEach(() => {
  clearCart();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  Object.defineProperty(window, "scrollY", { value: 0, configurable: true, writable: true });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      new Response(JSON.stringify({ data: categories, meta: { total: categories.length } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Header", () => {
  it("menampilkan brand, navigasi utama, dan utilitas", async () => {
    render(<Header />);

    const logo = screen.getByAltText("Reven Leather");
    expect(logo.getAttribute("src")).toBe("/reven-logo.jpg");
    expect(screen.getByRole("link", { name: "Semua Produk" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Kategori/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Testimoni" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Blog" }).getAttribute("href")).toBe("/blog");
    expect(screen.getByRole("link", { name: "Keranjang, 0 item" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Bantuan Order" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Login" })).toBeNull();
    await waitFor(() => expect(fetch).toHaveBeenCalled());
  });

  it("membuka modal Bantuan Order berisi alur belanja tanpa akun dan kontak admin", async () => {
    render(<Header />);
    const trigger = screen.getByRole("button", { name: "Bantuan Order" });
    fireEvent.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Belanja tanpa perlu akun" });
    expect(within(dialog).getByText(/Tidak ada login atau pembayaran/)).toBeTruthy();
    expect(within(dialog).getByText("Katalog")).toBeTruthy();
    expect(within(dialog).getByText("Keranjang")).toBeTruthy();
    expect(within(dialog).getByText("WhatsApp")).toBeTruthy();
    expect(
      within(dialog).getByRole("link", { name: "WhatsApp +6285852289466" }).getAttribute("href"),
    ).toBe("https://wa.me/6285852289466");
    expect(
      within(dialog).getByRole("link", { name: "csreven106@gmail.com" }).getAttribute("href"),
    ).toBe("mailto:csreven106@gmail.com");
    expect(
      within(dialog).getByRole("link", { name: "Panduan lengkap" }).getAttribute("href"),
    ).toBe("/cara-order");
    expect(
      within(dialog).getByRole("link", { name: "Mulai belanja" }).getAttribute("href"),
    ).toBe("/produk");

    const closeButton = within(dialog).getByRole("button", { name: "Tutup Bantuan Order" });
    await waitFor(() => expect(document.activeElement).toBe(closeButton));
    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(trigger);
    expect(document.body.style.overflow).toBe("");

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Tutup Bantuan Order" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("membuka mega menu dua kolom berisi 10 kategori dari API", async () => {
    render(<Header />);
    fireEvent.click(screen.getByRole("button", { name: /Kategori/ }));

    const region = await screen.findByRole("region", { name: "Kategori produk" });
    expect(region).toBeTruthy();
    expect(await screen.findByText("Tas & Perjalanan")).toBeTruthy();
    expect(screen.getByText("Dompet & Detail")).toBeTruthy();

    for (const name of [
      "Slingbag",
      "Waistbag",
      "Handbag",
      "Backpack",
      "Totebag",
      "Sleeve",
      "Dompet",
      "Ikat Pinggang",
      "Aksesoris",
    ]) {
      expect(screen.getByRole("link", { name })).toBeTruthy();
    }

    const grafir = screen.getByRole("link", { name: "Grafir Nama" });
    expect(grafir.getAttribute("href")).toBe("/kategori/grafir-nama");
    expect(screen.queryByText("Opsional")).toBeNull();
    expect(screen.queryByText("Bisa request di detail produk")).toBeNull();
  });

  it("menutup mega menu dan search dengan Escape atau klik di luar", async () => {
    render(<Header />);

    const categoryButton = screen.getByRole("button", { name: /Kategori/ });
    fireEvent.click(categoryButton);
    expect(await screen.findByRole("region", { name: "Kategori produk" })).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Kategori produk" })).toBeNull(),
    );

    fireEvent.click(categoryButton);
    expect(await screen.findByRole("region", { name: "Kategori produk" })).toBeTruthy();
    fireEvent.mouseDown(document.body);
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Kategori produk" })).toBeNull(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Buka pencarian" }));
    expect(screen.getByRole("button", { name: "Tutup pencarian" })).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Tutup pencarian" })).toBeNull(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Buka pencarian" }));
    expect(screen.getByRole("button", { name: "Tutup pencarian" })).toBeTruthy();
    fireEvent.mouseDown(document.body);
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Tutup pencarian" })).toBeNull(),
    );
  });

  it("membuka mega menu saat Kategori di-hover dan menutupnya saat pointer keluar", async () => {
    render(<Header />);
    const wrap = screen.getByRole("button", { name: /Kategori/ }).parentElement!;

    fireEvent.mouseEnter(wrap);
    expect(await screen.findByRole("region", { name: "Kategori produk" })).toBeTruthy();

    fireEvent.mouseLeave(wrap);
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Kategori produk" })).toBeNull(),
    );
  });

  it("meneruskan pencarian ke URL katalog", async () => {
    render(
      <>
        <Header />
        <Router>
          <Route path="/" component={() => <div>Beranda</div>} />
          <Route path="/produk" component={() => <div>Katalog</div>} />
        </Router>
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Buka pencarian" }));

    const input = screen.getByLabelText("Cari produk");
    fireEvent.input(input, { target: { value: "dompet" } });
    fireEvent.submit(input.closest("form")!);

    expect(window.location.pathname).toBe("/produk");
    expect(window.location.search).toBe("?q=dompet");
  });

  it("transparan di beranda saat di puncak dan solid setelah scroll", async () => {
    renderHeaderAtCurrentPath();
    const header = document.querySelector("header")!;

    expect(header.className).toMatch(/headerTransparent/);

    Object.defineProperty(window, "scrollY", { value: 120, configurable: true, writable: true });
    fireEvent.scroll(window);
    await waitFor(() => expect(header.className).not.toMatch(/headerTransparent/));

    Object.defineProperty(window, "scrollY", { value: 0, configurable: true, writable: true });
    fireEvent.scroll(window);
    await waitFor(() => expect(header.className).toMatch(/headerTransparent/));
  });

  it("kembali solid saat panel menu seluler dibuka di beranda", () => {
    renderHeaderAtCurrentPath();
    const header = document.querySelector("header")!;

    expect(header.className).toMatch(/headerTransparent/);
    fireEvent.click(screen.getByRole("button", { name: "Buka menu" }));
    expect(header.className).not.toMatch(/headerTransparent/);
  });

  it("solid di halaman non-beranda", () => {
    window.history.replaceState(null, "", "/produk");
    renderHeaderAtCurrentPath();

    const header = document.querySelector("header")!;
    expect(header.className).not.toMatch(/headerTransparent/);
  });
});

function renderHeaderAtCurrentPath() {
  return render(
    <Router>
      <Route path="/" component={() => <Header />} />
      <Route path="/produk" component={() => <Header />} />
    </Router>,
  );
}
