import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/preact";
import { ProductCardItem } from "@/components/product-card";
import type { Product } from "@/lib/api";

afterEach(cleanup);

const fixture: Product = {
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
  image_url: "https://img.berdu.my.id/img/1200/abc/file.jpg",
  image_alt: "XAVIER WALLET",
};

describe("ProductCardItem", () => {
  it("menampilkan nama, harga, dan kategori", () => {
    render(<ProductCardItem product={fixture} />);
    expect(screen.getByText("Xavier Wallet")).toBeTruthy();
    expect(screen.getByText("Rp 154.000")).toBeTruthy();
    expect(screen.getByText("Dompet")).toBeTruthy();
  });

  it("memakai alt = nama produk dan gambar ukuran kartu", () => {
    render(<ProductCardItem product={fixture} />);
    const image = screen.getByAltText("Xavier Wallet") as HTMLImageElement;
    expect(image.src).toContain("/img/600/");
    expect(image.getAttribute("loading")).toBe("lazy");
  });

  it("menautkan ke halaman detail", () => {
    render(<ProductCardItem product={fixture} />);
    const links = screen.getAllByRole("link") as HTMLAnchorElement[];
    expect(links.some((link) => link.getAttribute("href") === "/produk/xavier-wallet")).toBe(true);
  });

  it("menampilkan badge diskon", () => {
    render(<ProductCardItem product={fixture} />);
    expect(screen.getByText("-26%")).toBeTruthy();
  });

  it("menandai produk stok habis", () => {
    render(<ProductCardItem product={{ ...fixture, stock_status: "out_of_stock" }} />);
    expect(screen.getByText("Stok habis")).toBeTruthy();
  });
});
