import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AdminApiError,
  archiveAdminProduct,
  deleteAdminProductPermanently,
  fetchAdminProducts,
  fetchAdminMe,
  loginAdmin,
  restoreAdminProduct,
  updateAdminProduct,
  uploadAdminImage,
} from "@/lib/admin-api";
import type { AdminProduct } from "@/lib/admin-api";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("admin-api", () => {
  it("memakai base /api/admin, credential include, dan query filter", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json({ data: [], meta: { page: 2, page_size: 20, total: 0, total_pages: 0 } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await fetchAdminProducts({
      status: "draft",
      category: "dompet",
      q: "wallet",
      page: 2,
      page_size: 20,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/products?status=draft&category=dompet&q=wallet&page=2&page_size=20",
      expect.objectContaining({
        method: "GET",
        credentials: "include",
      }),
    );
  });

  it("mengirim login JSON dan mengembalikan data admin", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ data: { email: "admin@reven.id" } }));
    vi.stubGlobal("fetch", fetchMock);

    const user = await loginAdmin("admin@reven.id", "rahasia");

    expect(user).toEqual({ email: "admin@reven.id" });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/login",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({ email: "admin@reven.id", password: "rahasia" }),
      }),
    );
  });

  it("memetakan error validasi field dan konflik menjadi AdminApiError", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          json({ error: { code: "invalid_request", details: { fields: { price: "harga tidak valid" } } } }, 400),
        )
        .mockResolvedValueOnce(
          json({ error: { code: "conflict", details: { field: "slug" } } }, 409),
        ),
    );

    await expect(updateAdminProduct(1, {} as never)).rejects.toMatchObject({
      code: "invalid_request",
      status: 400,
      fields: { price: "harga tidak valid" },
    });
    await expect(updateAdminProduct(1, {} as never)).rejects.toMatchObject({
      code: "conflict",
      status: 409,
      fields: { slug: expect.any(String) },
    });
  });

  it("menangani sesi 401 dan soft delete 204", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ error: { code: "unauthorized", message: "sesi tidak valid" } }, 401))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchAdminMe()).rejects.toBeInstanceOf(AdminApiError);
    await expect(archiveAdminProduct(7)).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/admin/products/7",
      expect.objectContaining({ method: "DELETE", credentials: "include" }),
    );
  });

  it("menghapus permanen lewat query permanent dan memulihkan archived lewat PUT draft", async () => {
    const product: AdminProduct = {
      id: 7,
      slug: "xavier-arsip",
      sku: "P-ARCH",
      name: "XAVIER ARSIP",
      description: "dompet",
      specifications: "",
      category: { slug: "dompet", name: "Dompet" },
      category_slug: "dompet",
      price: 100000,
      price_display: "Rp 100.000",
      compare_at_price: 0,
      compare_at_price_display: "Rp 0",
      discount_percent: 0,
      currency: "IDR",
      stock_status: "in_stock",
      status: "archived",
      is_featured: false,
      image_url: "",
      source_url: "",
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(json({ data: { ...product, status: "draft" } }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(deleteAdminProductPermanently(7)).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/admin/products/7?permanent=true",
      expect.objectContaining({ method: "DELETE", credentials: "include" }),
    );

    const restored = await restoreAdminProduct(product);
    expect(restored.status).toBe("draft");
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/admin/products/7",
      expect.objectContaining({ method: "PUT", credentials: "include" }),
    );
    const putInit = fetchMock.mock.calls[1][1] as RequestInit;
    expect(JSON.parse(String(putInit.body))).toMatchObject({
      status: "draft",
      slug: "xavier-arsip",
      sku: "P-ARCH",
      name: "XAVIER ARSIP",
      category_slug: "dompet",
    });
  });

  it("mengunggah gambar sebagai multipart FormData tanpa Content-Type JSON", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json({
        data: { url: "/uploads/abc.png", content_type: "image/png", size: 4 },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const file = new File(["abcd"], "produk.png", { type: "image/png" });

    const uploaded = await uploadAdminImage(file);

    expect(uploaded).toEqual({
      url: "/uploads/abc.png",
      content_type: "image/png",
      size: 4,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/admin/uploads/image");
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("include");
    expect(init.body).toBeInstanceOf(FormData);
    const form = init.body as FormData;
    expect(form.get("image")).toBeInstanceOf(File);
    expect((form.get("image") as File).name).toBe("produk.png");
    const headers = init.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBeUndefined();
    expect(headers.Accept).toBe("application/json");
  });
});
