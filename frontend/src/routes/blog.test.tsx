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
    expect(screen.queryByText(/menit baca/i)).toBeNull();
    expect(screen.getAllByRole("link", { name: /Baca artikel/ })).toHaveLength(BLOG_POSTS.length);
  });

  it("merender halaman baca artikel dengan metadata dan navigasi prev/next", () => {
    render(<BlogPostDetail slug="hardiknas-2023-dari-reven-untuk-para-pejuang-pendidikan" />);

    expect(
      screen.getByRole("heading", {
        name: "Hardiknas 2023: Dari Reven untuk Para Pejuang Pendidikan",
        level: 1,
      }),
    ).toBeTruthy();
    const breadcrumb = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(breadcrumb.textContent).toBe("Beranda/Blog/Cerita Komunitas");
    expect(screen.getAllByText("Cerita Komunitas")).toHaveLength(1);
    expect(screen.getAllByText("14 Mei 2023").length).toBeGreaterThan(0);
    expect(screen.queryByText(/menit baca/i)).toBeNull();
    expect(screen.queryByRole("complementary", { name: "Informasi artikel" })).toBeNull();
    expect(screen.queryByText("Tag")).toBeNull();
    expect(screen.queryByRole("link", { name: /Kembali ke Blog/ })).toBeNull();
    expect(screen.getByRole("heading", { name: "Artikel lainnya" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Semua artikel" }).getAttribute("href")).toBe("/blog");

    const postNav = screen.getByRole("navigation", { name: "Navigasi artikel" });
    expect(postNav).toBeTruthy();
    const prevLink = screen.getByRole("link", { name: "Artikel sebelumnya" });
    expect(prevLink.getAttribute("href")).toBe(
      "/blog/reven-turut-meramaikan-pesta-wirausaha-nasional-2023-di-bandung",
    );
    expect(prevLink.textContent).toBe("← Artikel sebelumnya");
    expect(prevLink.textContent).not.toContain("Reven Turut Meramaikan");
    const nextLink = screen.getByRole("link", { name: "Artikel berikutnya" });
    expect(nextLink.getAttribute("href")).toBe(
      "/blog/reven-leather-x-nocturnal-cabin-a-collaboration-you-didn-t-know-you-needed",
    );
    expect(nextLink.textContent).toBe("Artikel berikutnya →");
    expect(nextLink.textContent).not.toContain("Nocturnal Cabin");
  });

  it("menyembunyikan arah navigasi yang tidak tersedia di ujung daftar", () => {
    render(<BlogPostDetail slug="reven-berpartisipasi-di-pesta-wirausaha-surabaya-2023" />);
    expect(screen.queryByRole("link", { name: "Artikel sebelumnya" })).toBeNull();
    expect(screen.getByRole("link", { name: "Artikel berikutnya" }).getAttribute("href")).toBe(
      "/blog/reven-turut-meramaikan-pesta-wirausaha-nasional-2023-di-bandung",
    );

    cleanup();
    render(<BlogPostDetail slug="produk-kulit-asli" />);
    expect(screen.queryByRole("link", { name: "Artikel berikutnya" })).toBeNull();
    expect(screen.getByRole("link", { name: "Artikel sebelumnya" }).getAttribute("href")).toBe(
      "/blog/desain-stylish-terbuat-dari-kulit-asli",
    );
  });

  it("menampilkan tanggal dan kategori yang sama antara daftar dan detail", () => {
    const post = BLOG_POSTS.find((item) => item.slug === "produk-kulit-asli");
    expect(post).toBeTruthy();
    if (!post) return;

    render(<Blog />);
    const card = screen.getByRole("link", { name: "Produk Kulit Asli" }).closest("article");
    expect(card?.textContent).toContain(post.category);
    expect(card?.textContent).toContain("25 Mei 2021");

    cleanup();
    render(<BlogPostDetail slug={post.slug} />);
    expect(screen.getAllByText(post.category).length).toBeGreaterThan(0);
    expect(screen.getAllByText("25 Mei 2021").length).toBeGreaterThan(0);
  });

  it("menampilkan fallback aman untuk slug yang tidak dikenal", () => {
    render(<BlogPostDetail slug="tidak-ada" />);

    expect(
      screen.getByRole("heading", { name: "Artikel tidak ditemukan", level: 1 }),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Kembali ke Blog" }).getAttribute("href")).toBe(
      "/blog",
    );
  });
});
