import { describe, expect, it } from "vitest";
import { excerpt, formatDate, formatProductName, formatRupiah, imageUrl, stockLabel } from "@/lib/format";

describe("formatRupiah", () => {
  it("memformat integer rupiah dengan pemisah ribuan", () => {
    const text = formatRupiah(154000).replace(/\s/g, " ");
    expect(text).toBe("Rp 154.000");
  });

  it("tidak menampilkan desimal", () => {
    expect(formatRupiah(30010)).not.toContain(",00");
  });

  it("aman untuk nilai tidak valid", () => {
    expect(formatRupiah(Number.NaN)).toBe("Rp 0");
  });
});

describe("imageUrl", () => {
  it("mengganti ukuran CDN", () => {
    const url = "https://img.berdu.my.id/img/1200/abc/file.jpg";
    expect(imageUrl(url, 600)).toBe("https://img.berdu.my.id/img/600/abc/file.jpg");
    expect(imageUrl(url, 1200)).toBe(url);
  });

  it("mengembalikan string kosong bila tidak ada gambar", () => {
    expect(imageUrl(undefined)).toBe("");
  });
});

describe("excerpt", () => {
  it("memotong di batas kata", () => {
    const text = "Kulit asli premium dengan jahitan tangan rapi dan kuat untuk pemakaian harian";
    const result = excerpt(text, 30);
    expect(result.endsWith("…")).toBe(true);
    expect(result.length).toBeLessThanOrEqual(31);
    expect(result).not.toContain("  ");
  });

  it("membiarkan teks pendek", () => {
    expect(excerpt("Dompet kecil", 50)).toBe("Dompet kecil");
  });
});

describe("formatProductName", () => {
  it("mengubah nama all-caps menjadi Title Case", () => {
    expect(formatProductName("VIRELLO WALLET")).toBe("Virello Wallet");
    expect(formatProductName("HARIER BACKPACK")).toBe("Harier Backpack");
    expect(formatProductName("APOLLO LONG WALLET")).toBe("Apollo Long Wallet");
    expect(formatProductName("SAYEKTI BELT")).toBe("Sayekti Belt");
  });

  it("merapikan spasi berlebih dan string kosong", () => {
    expect(formatProductName("  ATHENA   WALLET ")).toBe("Athena Wallet");
    expect(formatProductName("")).toBe("");
  });
});

describe("formatDate", () => {
  it("mengembalikan string kosong untuk tanggal tidak valid", () => {
    expect(formatDate(undefined)).toBe("");
    expect(formatDate("bukan-tanggal")).toBe("");
  });

  it("memformat tanggal ISO", () => {
    expect(formatDate("2026-12-14T03:06:56.374Z")).toMatch(/2026/);
  });
});

describe("stockLabel", () => {
  it("memberi label bahasa Indonesia", () => {
    expect(stockLabel("in_stock")).toBe("Tersedia");
    expect(stockLabel("out_of_stock")).toBe("Stok habis");
    expect(stockLabel("preorder")).toBe("Pre-order");
  });
});
