import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, fetchCategories, fetchProduct, fetchProducts } from "@/lib/api";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchProducts", () => {
  it("menyusun query string dari filter", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ data: [], meta: { page: 1, page_size: 12, total: 0, total_pages: 0 } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await fetchProducts({ category: "dompet", q: "kulit", sort: "price_asc", page: 2, page_size: 12 });

    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toBe("/api/v1/products?category=dompet&q=kulit&sort=price_asc&page=2&page_size=12");
  });

  it("tidak menulis query kosong", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ data: [], meta: { page: 1, page_size: 12, total: 0, total_pages: 0 } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await fetchProducts();
    expect(String(fetchMock.mock.calls[0][0])).toBe("/api/v1/products");
  });
});

describe("penanganan error", () => {
  it("melempar ApiError dengan kode dari body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({ error: { code: "unknown_category", message: "kategori tidak dikenal" } }, 400),
      ),
    );

    await expect(fetchProducts({ category: "sepatu" })).rejects.toMatchObject({
      name: "ApiError",
      code: "unknown_category",
      status: 400,
      message: "kategori tidak dikenal",
    });
  });

  it("melempar ApiError saat jaringan gagal", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("failed to fetch")));

    const error = await fetchProducts().catch((err: unknown) => err);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe("network_error");
  });
});

describe("fetchProduct & fetchCategories", () => {
  it("meng-encode slug pada URL", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ data: {} }));
    vi.stubGlobal("fetch", fetchMock);

    await fetchProduct("khalid clucth");
    expect(String(fetchMock.mock.calls[0][0])).toBe("/api/v1/products/khalid%20clucth");
  });

  it("mengambil kategori", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ data: [], meta: { total: 0 } }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchCategories();
    expect(result.meta.total).toBe(0);
    expect(String(fetchMock.mock.calls[0][0])).toBe("/api/v1/categories");
  });
});
