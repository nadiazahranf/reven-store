import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/preact";
import { Blog, BlogPostDetail } from "@/routes/blog";
import { BLOG_POSTS } from "@/data/blog";

afterEach(() => cleanup());

describe("Blog", () => {
  it("merender breadcrumb dan seluruh artikel tanpa heading atau filter kategori", () => {
    render(<Blog />);

    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(screen.getByRole("navigation", { name: "Breadcrumb" }).textContent).toMatch(
      /Beranda.*Blog/,
    );
    expect(screen.queryByRole("group", { name: /Filter kategori/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Event" })).toBeNull();
    expect(screen.getAllByRole("link", { name: /Baca artikel/ })).toHaveLength(BLOG_POSTS.length);
  });

  it("merender halaman baca artikel dengan tautan kembali", () => {
    render(<BlogPostDetail slug="produk-kulit-asli" />);

    expect(
      screen.getByRole("heading", { name: "Produk kulit asli", level: 1 }),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: /Kembali ke blog/ }).getAttribute("href")).toBe(
      "/blog",
    );
    expect(screen.getByRole("heading", { name: "Artikel lainnya" })).toBeTruthy();
  });

  it("menampilkan fallback aman untuk slug yang tidak dikenal", () => {
    render(<BlogPostDetail slug="tidak-ada" />);

    expect(
      screen.getByRole("heading", { name: "Artikel tidak ditemukan", level: 1 }),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Lihat semua artikel" }).getAttribute("href")).toBe(
      "/blog",
    );
  });
});
