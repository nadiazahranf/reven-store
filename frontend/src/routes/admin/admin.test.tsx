import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { App } from "@/app";
import type { Category } from "@/lib/api";
import type { AdminProduct } from "@/lib/admin-api";
import { clearAdminUser } from "@/state/admin-auth";
import { takeAdminFlash } from "@/state/admin-flash";

const categories: Category[] = [
  { slug: "dompet", name: "Dompet", product_count: 10 },
  { slug: "tas-slingbag", name: "Slingbag", product_count: 5 },
];

const publishedProduct: AdminProduct = {
  id: 7,
  slug: "xavier-wallet",
  sku: "P-2ppscW",
  name: "XAVIER WALLET",
  description: "Dompet pria kulit sapi full-grain.",
  specifications: "Bahan: Kulit sapi full-grain",
  category: { slug: "dompet", name: "Dompet" },
  category_slug: "dompet",
  price: 154000,
  price_display: "Rp 154.000",
  compare_at_price: 210000,
  compare_at_price_display: "Rp 210.000",
  discount_percent: 26,
  currency: "IDR",
  stock_status: "in_stock",
  status: "published",
  is_featured: true,
  image_url: "https://img.example/xavier-wallet.jpg",
  source_url: "",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-02T00:00:00Z",
};

const draftProduct: AdminProduct = {
  ...publishedProduct,
  id: 8,
  slug: "draft-produk",
  sku: "P-DRAFT",
  name: "DRAFT PRODUK",
  specifications: "",
  compare_at_price: 0,
  compare_at_price_display: "Rp 0",
  discount_percent: 0,
  status: "draft",
  is_featured: false,
  image_url: "",
};

const createdProduct: AdminProduct = {
  ...publishedProduct,
  id: 9,
  slug: "dompet-baru",
  sku: "P-NEW",
  name: "DOMPET BARU",
  description: "Dompet baru untuk test.",
  specifications: "Bahan: Kulit sintetis",
  status: "draft",
  price: 125000,
  price_display: "Rp 125.000",
  compare_at_price: 150000,
  compare_at_price_display: "Rp 150.000",
  image_url: "https://img.example/dompet-baru.jpg",
};

const archivedProduct: AdminProduct = {
  ...publishedProduct,
  id: 10,
  slug: "xavier-arsip",
  sku: "P-ARCH",
  name: "XAVIER ARSIP",
  status: "archived",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function errorJson(
  status: number,
  code: string,
  message: string,
  details?: Record<string, unknown>,
): Response {
  return json(
    {
      error: { code, message, ...(details ? { details } : {}) },
      request_id: "req-test",
    },
    status,
  );
}

interface FetchContext {
  url: string;
  method: string;
  body: unknown;
  init: RequestInit;
}

type FetchHandler = (ctx: FetchContext) => Response | Promise<Response> | undefined;

function installFetch(overrides: Record<string, FetchHandler> = {}) {
  const routes: Record<string, FetchHandler> = {
    "POST /api/admin/login": ({ body }) => {
      const data = body as { email?: string; password?: string };
      if (data.email === "admin@reven.id" && data.password === "rahasia") {
        return json({ data: { email: "admin@reven.id" } });
      }
      return errorJson(401, "invalid_credentials", "email atau password salah");
    },
    "POST /api/admin/logout": () => new Response(null, { status: 204 }),
    "GET /api/admin/me": () => json({ data: { email: "admin@reven.id" } }),
    "GET /api/v1/categories": () =>
      json({ data: categories, meta: { total: categories.length } }),
    "GET /api/admin/products": () =>
      json({
        data: [publishedProduct, draftProduct],
        meta: { page: 1, page_size: 20, total: 2, total_pages: 1 },
      }),
    "GET /api/admin/products/7": () => json({ data: publishedProduct }),
    "GET /api/admin/products/8": () => json({ data: draftProduct }),
    "POST /api/admin/products": ({ body }) =>
      json(
        { data: { ...createdProduct, ...(body as object) } },
        201,
      ),
    "PUT /api/admin/products/7": ({ body }) =>
      json({ data: { ...publishedProduct, ...(body as object) } }),
    "PUT /api/admin/products/8": ({ body }) =>
      json({ data: { ...draftProduct, ...(body as object) } }),
    "DELETE /api/admin/products/7": () => new Response(null, { status: 204 }),
  };
  Object.assign(routes, overrides);

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init.method ?? "GET").toUpperCase();
    const path = url.split("?")[0];
    const handler = routes[`${method} ${path}`];
    if (!handler) {
      return errorJson(404, "not_found", "endpoint test tidak tersedia");
    }
    const rawBody = init.body ?? undefined;
    const body = typeof rawBody === "string" ? (JSON.parse(rawBody) as unknown) : rawBody;
    return handler({ url, method, body, init }) ?? errorJson(404, "not_found", "tidak ada");
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function findCall(
  fetchMock: ReturnType<typeof installFetch>,
  method: string,
  pathPrefix: string,
) {
  return fetchMock.mock.calls.find(([input, init]) => {
    const url = typeof input === "string" ? input : input.toString();
    const callMethod = (init?.method ?? "GET").toUpperCase();
    return callMethod === method && url.startsWith(pathPrefix);
  });
}

function requestBody(call: [RequestInfo | URL, RequestInit?]): Record<string, unknown> {
  return JSON.parse(String(call[1]?.body ?? "{}")) as Record<string, unknown>;
}

const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

function stubObjectUrl(previewUrl = "blob:preview-gambar") {
  const create = vi.fn(() => previewUrl);
  const revoke = vi.fn();
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    writable: true,
    value: create,
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    writable: true,
    value: revoke,
  });
  return { create, revoke };
}

function restoreObjectUrl() {
  if (originalCreateObjectURL) {
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      writable: true,
      value: originalCreateObjectURL,
    });
  } else {
    delete (URL as unknown as Record<string, unknown>).createObjectURL;
  }
  if (originalRevokeObjectURL) {
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      writable: true,
      value: originalRevokeObjectURL,
    });
  } else {
    delete (URL as unknown as Record<string, unknown>).revokeObjectURL;
  }
}

beforeEach(() => {
  clearAdminUser();
  takeAdminFlash();
  window.history.replaceState(null, "", "/");
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  restoreObjectUrl();
  vi.restoreAllMocks();
});

describe("Admin routes", () => {
  it("mengalihkan ke login saat belum ada sesi dan tidak memuat header/footer storefront", async () => {
    window.history.replaceState(null, "", "/admin/products");
    installFetch({
      "GET /api/admin/me": () => errorJson(401, "unauthorized", "sesi tidak valid"),
    });

    render(<App />);

    expect(
      await screen.findByRole("heading", { name: "Masuk Admin" }),
    ).toBeTruthy();
    expect(window.location.pathname).toBe("/admin/login");
    expect(screen.queryByRole("button", { name: "Bantuan Order" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Semua Produk" })).toBeNull();
  });

  it("menampilkan login admin terpusat dengan emblem REVEN tanpa badge admin atau link kembali", async () => {
    installFetch();
    window.history.replaceState(null, "", "/admin/login");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Masuk Admin", level: 1 })).toBeTruthy();
    const logo = screen.getByAltText("REVEN") as HTMLImageElement;
    expect(logo.getAttribute("src")).toBe("/reven-logo-mark.png");
    expect(screen.getByText("REVEN")).toBeTruthy();
    expect(screen.queryByText("Admin")).toBeNull();
    expect(
      screen.queryByText("Kelola produk, status publikasi, dan detail katalog Reven Leather."),
    ).toBeNull();
    expect(screen.queryByRole("link", { name: /Kembali ke toko/ })).toBeNull();
    expect(screen.getByLabelText("Email")).toBeTruthy();
    expect(screen.getByLabelText("Password")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Masuk" })).toBeTruthy();
  });

  it("menampilkan pesan jelas saat login gagal karena kredensial atau admin nonaktif", async () => {
    let loginMode: "401" | "503" = "401";
    installFetch({
      "POST /api/admin/login": () =>
        loginMode === "401"
          ? errorJson(401, "invalid_credentials", "email atau password salah")
          : errorJson(503, "admin_disabled", "fitur admin belum dikonfigurasi"),
    });
    window.history.replaceState(null, "", "/admin/login");
    render(<App />);

    fireEvent.input(screen.getByLabelText("Email"), {
      target: { value: "admin@reven.id" },
    });
    fireEvent.input(screen.getByLabelText("Password"), {
      target: { value: "salah" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Masuk" }));

    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      expect.stringMatching(/Email atau password salah/),
    );

    loginMode = "503";
    fireEvent.click(screen.getByRole("button", { name: "Masuk" }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/belum dikonfigurasi/);
    });
  });

  it("menampilkan logo REVEN dengan fallback teks dan penanda admin subtle di top bar", async () => {
    installFetch();
    window.history.replaceState(null, "", "/admin/products");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Katalog Produk", level: 1 })).toBeTruthy();
    expect(await screen.findByText("Menampilkan 1-2 dari 2 produk")).toBeTruthy();
    expect(await screen.findByText("2 produk")).toBeTruthy();
    expect(screen.queryByText("Katalog")).toBeNull();
    expect(screen.getByRole("link", { name: "+ Tambah Produk" })).toBeTruthy();
    for (const label of ["Semua", "Draft", "Published", "Archived"]) {
      expect(screen.getByRole("button", { name: new RegExp(`^${label}`) })).toBeTruthy();
    }
    expect(screen.getByLabelText("Cari produk")).toBeTruthy();
    expect(screen.getByLabelText("Filter kategori")).toBeTruthy();
    expect(screen.getByLabelText("Produk per halaman")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Halaman sebelumnya" })).toHaveProperty(
      "disabled",
      true,
    );
    expect(screen.getByRole("button", { name: "Halaman berikutnya" })).toHaveProperty(
      "disabled",
      true,
    );
    expect(await screen.findByText("Normal Rp 210.000")).toBeTruthy();
    expect(screen.queryByText(/Coret/)).toBeNull();
    for (const label of ["Produk", "Kategori", "Harga", "Status", "Aksi"]) {
      expect(screen.getByRole("columnheader", { name: label })).toBeTruthy();
    }
    const brandLink = screen.getByRole("link", { name: "Reven Admin - Produk" });
    const logo = screen.getByAltText("REVEN") as HTMLImageElement;
    expect(logo.getAttribute("src")).toBe("/reven-logo-mark.png");
    expect(logo.closest("a")).toBe(brandLink);
    expect(brandLink.textContent).toContain("|");
    expect(brandLink.textContent).toContain("Admin");
    expect(screen.getByRole("link", { name: "Produk" })).toBeTruthy();
    expect(screen.getByText("admin@reven.id")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Lihat toko" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Logout" })).toBeTruthy();

    fireEvent.error(logo);
    expect(await screen.findByText("REVEN")).toBeTruthy();
    expect(screen.queryByAltText("REVEN")).toBeNull();
    expect(brandLink.textContent).toContain("REVEN");
    expect(brandLink.textContent).toContain("Admin");
  });

  it("menampilkan jumlah per status, rentang footer, dan kontrol pagination", async () => {
    const fetchMock = installFetch({
      "GET /api/admin/products": ({ url }) => {
        const params = new URL(url, "http://localhost").searchParams;
        const status = params.get("status") ?? "";
        const pageSize = Number(params.get("page_size") ?? "20");
        const page = Number(params.get("page") ?? "1");
        if (pageSize === 1) {
          const totals: Record<string, number> = {
            "": 25,
            draft: 5,
            published: 18,
            archived: 2,
          };
          const total = totals[status] ?? 0;
          return json({
            data: [],
            meta: { page: 1, page_size: 1, total, total_pages: total },
          });
        }
        return json({
          data: status === "draft" ? [draftProduct] : [publishedProduct],
          meta: {
            page,
            page_size: pageSize,
            total: 25,
            total_pages: Math.ceil(25 / pageSize),
          },
        });
      },
    });
    window.history.replaceState(null, "", "/admin/products");
    render(<App />);

    expect(await screen.findByText("Menampilkan 1-20 dari 25 produk")).toBeTruthy();
    expect(await screen.findByText("25 produk")).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^Semua/ }).textContent).toContain("25");
    });
    expect(screen.getByRole("button", { name: /^Draft/ }).textContent).toContain("5");
    expect(screen.getByRole("button", { name: /^Published/ }).textContent).toContain("18");
    expect(screen.getByRole("button", { name: /^Archived/ }).textContent).toContain("2");

    expect(screen.getByRole("button", { name: "Halaman 1" }).getAttribute("aria-current")).toBe(
      "page",
    );
    expect(screen.getByRole("button", { name: "Halaman 2" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Halaman berikutnya" }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([input]) => String(input).includes("page=2")),
      ).toBe(true);
    });
    expect(await screen.findByText("Menampilkan 21-25 dari 25 produk")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Halaman 2" }).getAttribute("aria-current")).toBe(
      "page",
    );
    expect(screen.getByRole("button", { name: "Halaman berikutnya" })).toHaveProperty(
      "disabled",
      true,
    );

    fireEvent.change(screen.getByLabelText("Produk per halaman"), {
      target: { value: "10" },
    });
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([input]) =>
          String(input).includes("page=1&page_size=10"),
        ),
      ).toBe(true);
    });
    expect(await screen.findByText("Menampilkan 1-10 dari 25 produk")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Halaman 1" }).getAttribute("aria-current")).toBe(
      "page",
    );
    expect(screen.getByRole("button", { name: "Halaman 2" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Halaman 3" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Halaman sebelumnya" })).toHaveProperty(
      "disabled",
      true,
    );
  });

  it("hanya menampilkan tombol Hapus permanen pada produk archived", async () => {
    installFetch({
      "GET /api/admin/products": () =>
        json({
          data: [publishedProduct, draftProduct, archivedProduct],
          meta: { page: 1, page_size: 20, total: 3, total_pages: 1 },
        }),
    });
    window.history.replaceState(null, "", "/admin/products");
    render(<App />);

    expect(await screen.findByRole("link", { name: "XAVIER WALLET" })).toBeTruthy();
    const deleteButtons = screen.getAllByRole("button", { name: /^Hapus permanen / });
    expect(deleteButtons).toHaveLength(1);
    expect(deleteButtons[0].getAttribute("aria-label")).toBe("Hapus permanen XAVIER ARSIP");
    expect(screen.getAllByRole("button", { name: /^Arsipkan / })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: /^Pulihkan / })).toHaveLength(1);
  });

  it("login berhasil membuka daftar produk, filter, arsipkan, dan logout", async () => {
    const fetchMock = installFetch();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    window.history.replaceState(null, "", "/admin/login");
    render(<App />);

    fireEvent.input(screen.getByLabelText("Email"), {
      target: { value: "admin@reven.id" },
    });
    fireEvent.input(screen.getByLabelText("Password"), {
      target: { value: "rahasia" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Masuk" }));

    expect(
      await screen.findByRole("heading", { name: "Katalog Produk", level: 1 }),
    ).toBeTruthy();
    expect(window.location.pathname).toBe("/admin/products");
    expect(await screen.findByRole("link", { name: "XAVIER WALLET" })).toBeTruthy();
    expect(screen.getByText("DRAFT PRODUK")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Bantuan Order" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Pulihkan / })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Hapus permanen / })).toBeNull();

    const loginCall = findCall(fetchMock, "POST", "/api/admin/login");
    expect(loginCall).toBeTruthy();
    expect(loginCall?.[1]?.credentials).toBe("include");

    fireEvent.click(screen.getByRole("button", { name: /^Draft/ }));
    await waitFor(() => {
      const listCalls = fetchMock.mock.calls.filter(([input, init]) => {
        const url = typeof input === "string" ? input : input.toString();
        return (init?.method ?? "GET") === "GET" && url.startsWith("/api/admin/products?");
      });
      expect(
        listCalls.some(([input]) => String(input).includes("status=draft")),
      ).toBe(true);
    });

    fireEvent.input(screen.getByLabelText("Cari produk"), {
      target: { value: "wallet" },
    });
    await waitFor(() => {
      const listCalls = fetchMock.mock.calls.filter(([input, init]) => {
        const url = typeof input === "string" ? input : input.toString();
        return (init?.method ?? "GET") === "GET" && url.startsWith("/api/admin/products?");
      });
      expect(
        listCalls.some(
          ([input]) => String(input).includes("status=draft") && String(input).includes("q=wallet"),
        ),
      ).toBe(true);
    });

    const archiveButtons = await screen.findAllByRole("button", { name: /^Arsipkan / });
    const editLink = screen.getByRole("link", { name: "Edit XAVIER WALLET" });
    expect(editLink.getAttribute("title")).toBe("Edit XAVIER WALLET");
    expect(editLink.textContent).toBe("");
    expect(editLink.querySelector("svg")).toBeTruthy();
    expect(archiveButtons[0].getAttribute("title")).toBe("Arsipkan XAVIER WALLET");
    expect(archiveButtons[0].textContent).toBe("");
    expect(archiveButtons[0].querySelector("svg")).toBeTruthy();
    fireEvent.click(archiveButtons[0]);
    await waitFor(() => {
      expect(findCall(fetchMock, "DELETE", "/api/admin/products/7")).toBeTruthy();
    });
    expect(await screen.findByText(/berhasil diarsipkan/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Logout" }));
    expect(
      await screen.findByRole("heading", { name: "Masuk Admin" }),
    ).toBeTruthy();
    expect(findCall(fetchMock, "POST", "/api/admin/logout")).toBeTruthy();
    expect(window.location.pathname).toBe("/admin/login");
  });

  it("menampilkan aksi Pulihkan, Edit, dan Hapus untuk produk archived lalu memulihkan ke draft", async () => {
    const fetchMock = installFetch({
      "GET /api/admin/products": () =>
        json({
          data: [archivedProduct],
          meta: { page: 1, page_size: 20, total: 1, total_pages: 1 },
        }),
      "PUT /api/admin/products/10": ({ body }) =>
        json({ data: { ...archivedProduct, ...(body as object), status: "draft" } }),
    });
    window.history.replaceState(null, "", "/admin/products");
    render(<App />);

    const restoreButton = await screen.findByRole("button", {
      name: "Pulihkan XAVIER ARSIP",
    });
    expect(restoreButton.getAttribute("title")).toBe("Pulihkan XAVIER ARSIP");
    expect(restoreButton.textContent).toBe("");
    expect(restoreButton.querySelector("svg")).toBeTruthy();

    const deleteButton = screen.getByRole("button", {
      name: "Hapus permanen XAVIER ARSIP",
    });
    expect(deleteButton.getAttribute("title")).toBe("Hapus permanen XAVIER ARSIP");
    expect(deleteButton.textContent).toBe("");
    expect(deleteButton.querySelector("svg")).toBeTruthy();

    const editLink = screen.getByRole("link", { name: "Edit XAVIER ARSIP" });
    expect(editLink.getAttribute("title")).toBe("Edit XAVIER ARSIP");
    expect(editLink.textContent).toBe("");
    expect(editLink.querySelector("svg")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Arsipkan / })).toBeNull();

    fireEvent.click(restoreButton);
    await waitFor(() => {
      expect(findCall(fetchMock, "PUT", "/api/admin/products/10")).toBeTruthy();
    });
    const restoreCall = findCall(fetchMock, "PUT", "/api/admin/products/10");
    expect(restoreCall ? requestBody(restoreCall) : null).toMatchObject({
      status: "draft",
      slug: "xavier-arsip",
      sku: "P-ARCH",
      name: "XAVIER ARSIP",
      category_slug: "dompet",
    });
    expect(await screen.findByText(/berhasil dipulihkan sebagai draft/)).toBeTruthy();
  });

  it("meminta konfirmasi modal sebelum menghapus permanen dan menonaktifkan tombol saat proses", async () => {
    const pending: { resolve?: (response: Response) => void } = {};
    const fetchMock = installFetch({
      "GET /api/admin/products": () =>
        json({
          data: [archivedProduct],
          meta: { page: 1, page_size: 20, total: 1, total_pages: 1 },
        }),
      "DELETE /api/admin/products/10": ({ url }) => {
        expect(url).toBe("/api/admin/products/10?permanent=true");
        return new Promise<Response>((resolve) => {
          pending.resolve = resolve;
        });
      },
    });
    window.history.replaceState(null, "", "/admin/products");
    render(<App />);

    const trigger = await screen.findByRole("button", {
      name: "Hapus permanen XAVIER ARSIP",
    });
    fireEvent.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Hapus produk permanen?" });
    expect(dialog.textContent).toContain("XAVIER ARSIP");
    expect(dialog.textContent).toContain("P-ARCH");
    fireEvent.click(screen.getByRole("button", { name: "Batal" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(findCall(fetchMock, "DELETE", "/api/admin/products/10")).toBeFalsy();

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Hapus Permanen" }));
    await waitFor(() => {
      expect(pending.resolve).toBeTypeOf("function");
    });
    expect(screen.getByRole("button", { name: "Menghapus..." })).toHaveProperty(
      "disabled",
      true,
    );
    expect(screen.getByRole("button", { name: "Batal" })).toHaveProperty("disabled", true);
    expect(trigger).toHaveProperty("disabled", true);

    pending.resolve?.(new Response(null, { status: 204 }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(await screen.findByText(/"XAVIER ARSIP" berhasil dihapus permanen\./)).toBeTruthy();
  });

  it("menampilkan pesan admin nonaktif pada guard halaman admin", async () => {
    window.history.replaceState(null, "", "/admin/products");
    installFetch({
      "GET /api/admin/me": () =>
        errorJson(503, "admin_disabled", "fitur admin belum dikonfigurasi"),
    });

    render(<App />);

    expect(await screen.findByRole("heading", { name: "Admin tidak dapat diakses" })).toBeTruthy();
    expect(screen.getByText(/ADMIN_EMAIL dan ADMIN_PASSWORD_HASH/)).toBeTruthy();
  });
});

describe("Admin product form", () => {
  it("menampilkan header ringkas dan card Publikasi terpadu dengan aksi di kolom kanan", async () => {
    installFetch();
    window.history.replaceState(null, "", "/admin/products/new");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Tambah Produk", level: 1 })).toBeTruthy();
    expect(screen.getByRole("link", { name: "← Kembali ke Produk" }).getAttribute("href")).toBe(
      "/admin/products",
    );
    expect(screen.queryByText("Isi data detail produk di bawah ini.")).toBeNull();
    expect(screen.queryByText("Baru")).toBeNull();
    expect(screen.queryByRole("region", { name: "Ringkasan Produk" })).toBeNull();

    const publish = screen.getByRole("region", { name: "Publikasi" });
    const side = publish.parentElement;
    expect(side?.tagName).toBe("ASIDE");
    expect(screen.getByRole("region", { name: "Media & sumber" }).parentElement).toBe(side);
    expect(side?.lastElementChild).toBe(publish);
    expect(screen.getByText("Atur visibilitas dan simpan produk di katalog.")).toBeTruthy();
    expect(screen.getByLabelText("Status *")).toBeTruthy();
    expect(screen.getByLabelText(/Produk unggulan/)).toBeTruthy();

    const cancel = screen.getByRole("link", { name: "Batal" });
    const save = screen.getByRole("button", { name: "Simpan Produk" });
    expect(publish.contains(cancel)).toBe(true);
    expect(publish.contains(save)).toBe(true);
    expect(cancel.parentElement).toBe(save.parentElement);
    expect(cancel.parentElement?.parentElement?.parentElement).toBe(publish);
    expect(cancel.parentElement?.parentElement?.textContent).not.toContain(
      "Perubahan belum disimpan.",
    );

    fireEvent.input(screen.getByLabelText(/Nama produk/), {
      target: { value: "Dompet Ringkas" },
    });
    const actionArea = cancel.parentElement?.parentElement;
    expect(actionArea?.textContent).toContain("Perubahan belum disimpan.");
    expect(actionArea?.firstElementChild?.getAttribute("role")).toBe("status");
    expect(actionArea?.lastElementChild?.contains(save)).toBe(true);
  });

  it("menambah produk dengan payload lengkap dan menampilkan notifikasi di daftar", async () => {
    const fetchMock = installFetch();
    window.history.replaceState(null, "", "/admin/products/new");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Tambah Produk", level: 1 })).toBeTruthy();
    expect(screen.queryByText("Tambah produk")).toBeNull();
    expect(screen.queryByText(/Lengkapi detail produk/)).toBeNull();
    expect(screen.queryByText("Perubahan belum disimpan.")).toBeNull();

    fireEvent.input(screen.getByLabelText(/Nama produk/), {
      target: { value: "Dompet Baru" },
    });
    expect(screen.getByText("Perubahan belum disimpan.")).toBeTruthy();
    fireEvent.input(screen.getByLabelText("SKU"), { target: { value: "P-NEW" } });
    fireEvent.input(screen.getByLabelText(/Slug/), {
      target: { value: "Dompet-Baru" },
    });
    fireEvent.change(screen.getByLabelText(/Kategori utama/), {
      target: { value: "dompet" },
    });
    fireEvent.input(screen.getByLabelText(/Harga normal \(Rp\)/), {
      target: { value: "150000" },
    });
    const discountSwitch = screen.getByRole("switch", { name: "Aktifkan diskon" });
    expect((discountSwitch as HTMLInputElement).checked).toBe(false);
    fireEvent.click(discountSwitch);
    expect((discountSwitch as HTMLInputElement).checked).toBe(true);
    fireEvent.input(screen.getByLabelText(/Nominal diskon \(Rp\)/), {
      target: { value: "30000" },
    });
    expect(screen.getByText(/Rp\s30\.000/)).toBeTruthy();
    expect(screen.getByText("20%")).toBeTruthy();
    expect(screen.getAllByText(/Rp\s120\.000/).length).toBeGreaterThan(0);

    fireEvent.input(screen.getByLabelText("Deskripsi"), {
      target: { value: "Dompet baru untuk test." },
    });
    fireEvent.input(screen.getByLabelText("Label spesifikasi 1"), {
      target: { value: "Bahan" },
    });
    fireEvent.input(screen.getByLabelText("Nilai spesifikasi 1"), {
      target: { value: "Kulit sintetis" },
    });
    fireEvent.click(screen.getByRole("tab", { name: "URL / path" }));
    fireEvent.input(screen.getByLabelText("URL gambar"), {
      target: { value: "https://img.example/dompet-baru.jpg" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Produk" }));

    await waitFor(() => {
      expect(findCall(fetchMock, "POST", "/api/admin/products")).toBeTruthy();
    });
    const postCall = findCall(fetchMock, "POST", "/api/admin/products")!;
    expect(requestBody(postCall)).toEqual({
      slug: "dompet-baru",
      sku: "P-NEW",
      name: "Dompet Baru",
      description: "Dompet baru untuk test.",
      specifications: "Bahan: Kulit sintetis",
      category_slug: "dompet",
      price: 120000,
      compare_at_price: 150000,
      currency: "IDR",
      stock_status: "in_stock",
      status: "draft",
      is_featured: false,
      image_url: "https://img.example/dompet-baru.jpg",
      source_url: "",
    });

    expect(
      await screen.findByRole("heading", { name: "Katalog Produk", level: 1 }),
    ).toBeTruthy();
    expect(window.location.pathname).toBe("/admin/products");
    expect(await screen.findByText(/Produk "Dompet Baru" berhasil ditambahkan/)).toBeTruthy();
  });

  it("mengisi slug otomatis dari nama produk dan mengikuti perubahan selama belum diedit manual", async () => {
    installFetch();
    window.history.replaceState(null, "", "/admin/products/new");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Tambah Produk", level: 1 })).toBeTruthy();
    const nameInput = screen.getByLabelText(/Nama produk/);
    const slugInput = screen.getByLabelText(/Slug/) as HTMLInputElement;
    expect(slugInput.value).toBe("");
    expect(screen.queryByRole("button", { name: "Sesuaikan dari nama" })).toBeNull();

    fireEvent.input(nameInput, { target: { value: "  Dompet Kulit & Tas  Premium!! " } });
    expect(slugInput.value).toBe("dompet-kulit-tas-premium");
    fireEvent.input(nameInput, { target: { value: "Édition Café 2" } });
    expect(slugInput.value).toBe("edition-cafe-2");
    expect(screen.queryByRole("button", { name: "Sesuaikan dari nama" })).toBeNull();
  });

  it("menghentikan auto-sync slug setelah edit manual dan mengaktifkannya lagi lewat tombol", async () => {
    installFetch();
    window.history.replaceState(null, "", "/admin/products/new");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Tambah Produk", level: 1 })).toBeTruthy();
    const nameInput = screen.getByLabelText(/Nama produk/);
    const slugInput = screen.getByLabelText(/Slug/) as HTMLInputElement;
    fireEvent.input(nameInput, { target: { value: "Dompet Baru" } });
    expect(slugInput.value).toBe("dompet-baru");

    fireEvent.input(slugInput, { target: { value: "Slug-Kustom" } });
    expect(slugInput.value).toBe("slug-kustom");
    const syncButton = screen.getByRole("button", { name: "Sesuaikan dari nama" });

    fireEvent.input(nameInput, { target: { value: "Tas Baru" } });
    expect(slugInput.value).toBe("slug-kustom");
    expect(screen.getByRole("button", { name: "Sesuaikan dari nama" })).toBeTruthy();

    fireEvent.click(syncButton);
    expect(slugInput.value).toBe("tas-baru");
    expect(screen.queryByRole("button", { name: "Sesuaikan dari nama" })).toBeNull();

    fireEvent.input(nameInput, { target: { value: "Tas Baru Premium" } });
    expect(slugInput.value).toBe("tas-baru-premium");
  });

  it("mengunci slug produk published, memvalidasi harga, dan menampilkan error konflik server", async () => {
    let putMode: "conflict" | "ok" = "conflict";
    const fetchMock = installFetch({
      "PUT /api/admin/products/7": ({ body }) => {
        if (putMode === "conflict") {
          return errorJson(409, "conflict", "slug sudah dipakai", { field: "slug" });
        }
        return json({ data: { ...publishedProduct, ...(body as object) } });
      },
    });
    window.history.replaceState(null, "", "/admin/products/7");
    render(<App />);

    await waitFor(() => {
      expect((screen.getByLabelText(/Nama produk/) as HTMLInputElement).value).toBe(
        "XAVIER WALLET",
      );
    });
    const slugInput = screen.getByLabelText(/Slug/) as HTMLInputElement;
    expect(slugInput.disabled).toBe(true);
    expect(slugInput.value).toBe("xavier-wallet");
    expect(screen.queryByRole("button", { name: "Sesuaikan dari nama" })).toBeNull();
    fireEvent.input(screen.getByLabelText(/Nama produk/), {
      target: { value: "XAVIER WALLET BARU" },
    });
    expect(slugInput.value).toBe("xavier-wallet");
    expect(screen.queryByRole("button", { name: "Sesuaikan dari nama" })).toBeNull();
    expect((screen.getByLabelText("Label spesifikasi 1") as HTMLInputElement).value).toBe(
      "Bahan",
    );
    expect((screen.getByLabelText("Nilai spesifikasi 1") as HTMLInputElement).value).toBe(
      "Kulit sapi full-grain",
    );
    expect(screen.getByText("Perubahan belum disimpan.")).toBeTruthy();
    const cancelLink = screen.getByRole("link", { name: "Batal" });
    const saveButton = screen.getByRole("button", { name: "Simpan Perubahan" });
    expect(cancelLink.parentElement).toBe(saveButton.parentElement);
    expect(cancelLink.parentElement?.parentElement?.textContent).toContain(
      "Perubahan belum disimpan.",
    );

    // Produk lama dengan compare_at_price > price dibuka sebagai diskon aktif.
    expect((screen.getByLabelText(/Harga normal \(Rp\)/) as HTMLInputElement).value).toBe(
      "210000",
    );
    const discountSwitch = screen.getByRole("switch", {
      name: "Aktifkan diskon",
    }) as HTMLInputElement;
    expect(discountSwitch.checked).toBe(true);
    expect((screen.getByLabelText(/Nominal diskon \(Rp\)/) as HTMLInputElement).value).toBe(
      "56000",
    );
    expect(screen.getByText("26%")).toBeTruthy();

    fireEvent.input(screen.getByLabelText(/Harga normal \(Rp\)/), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Perubahan" }));
    expect(await screen.findByText("Harga normal wajib diisi.")).toBeTruthy();
    expect(findCall(fetchMock, "PUT", "/api/admin/products/7")).toBeUndefined();

    fireEvent.input(screen.getByLabelText(/Harga normal \(Rp\)/), {
      target: { value: "160000" },
    });
    fireEvent.click(discountSwitch);
    expect(discountSwitch.checked).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Simpan Perubahan" }));
    await waitFor(() => {
      expect(screen.getByText("slug sudah dipakai")).toBeTruthy();
    });

    putMode = "ok";
    fireEvent.click(screen.getByRole("button", { name: "Simpan Perubahan" }));
    expect(await screen.findByText("Perubahan produk berhasil disimpan.")).toBeTruthy();
    expect(await screen.findByText("Perubahan tersimpan.")).toBeTruthy();

    const putCall = findCall(fetchMock, "PUT", "/api/admin/products/7")!;
    const body = requestBody(putCall);
    expect(body.slug).toBe("xavier-wallet");
    expect(body.price).toBe(160000);
    expect(body.compare_at_price).toBe(0);
    expect(body.specifications).toBe("Bahan: Kulit sapi full-grain");
    expect(body.status).toBe("published");
    expect((screen.getByLabelText(/Slug/) as HTMLInputElement).disabled).toBe(true);
  });

  it("mengurai spesifikasi lama menjadi baris repeater dan mempertahankan baris tanpa titik dua", async () => {
    const legacySpecs = "Bahan: Kulit sapi\nGratis ongkir\nDimensi: 19 x 10 cm";
    const fetchMock = installFetch({
      "GET /api/admin/products/7": () =>
        json({ data: { ...publishedProduct, specifications: legacySpecs } }),
    });
    window.history.replaceState(null, "", "/admin/products/7");
    render(<App />);

    await waitFor(() => {
      expect((screen.getByLabelText("Label spesifikasi 1") as HTMLInputElement).value).toBe(
        "Bahan",
      );
    });
    expect((screen.getByLabelText("Nilai spesifikasi 1") as HTMLInputElement).value).toBe(
      "Kulit sapi",
    );
    expect((screen.getByLabelText("Label spesifikasi 2") as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("Nilai spesifikasi 2") as HTMLInputElement).value).toBe(
      "Gratis ongkir",
    );
    expect((screen.getByLabelText("Label spesifikasi 3") as HTMLInputElement).value).toBe(
      "Dimensi",
    );
    expect((screen.getByLabelText("Nilai spesifikasi 3") as HTMLInputElement).value).toBe(
      "19 x 10 cm",
    );

    fireEvent.click(screen.getByRole("button", { name: "Simpan Perubahan" }));
    await waitFor(() => {
      expect(findCall(fetchMock, "PUT", "/api/admin/products/7")).toBeTruthy();
    });
    const body = requestBody(findCall(fetchMock, "PUT", "/api/admin/products/7")!);
    expect(body.specifications).toBe(legacySpecs);
  });

  it("menambah dan menghapus baris spesifikasi lalu menyimpan serialisasi multi-baris", async () => {
    const fetchMock = installFetch();
    window.history.replaceState(null, "", "/admin/products/new");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Tambah Produk", level: 1 })).toBeTruthy();
    expect(screen.getByLabelText("Label spesifikasi 1")).toBeTruthy();
    expect(screen.queryByLabelText("Label spesifikasi 2")).toBeNull();

    fireEvent.input(screen.getByLabelText("Label spesifikasi 1"), {
      target: { value: "Bahan" },
    });
    fireEvent.input(screen.getByLabelText("Nilai spesifikasi 1"), {
      target: { value: "Kulit sapi" },
    });
    fireEvent.click(screen.getByRole("button", { name: "+ Tambah baris" }));
    fireEvent.input(screen.getByLabelText("Label spesifikasi 2"), {
      target: { value: "Warna" },
    });
    fireEvent.input(screen.getByLabelText("Nilai spesifikasi 2"), {
      target: { value: "Cokelat" },
    });
    fireEvent.click(screen.getByRole("button", { name: "+ Tambah baris" }));
    expect(screen.getByLabelText("Label spesifikasi 3")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Hapus spesifikasi 3" }));
    expect(screen.queryByLabelText("Label spesifikasi 3")).toBeNull();
    expect((screen.getByLabelText("Label spesifikasi 1") as HTMLInputElement).value).toBe(
      "Bahan",
    );
    expect((screen.getByLabelText("Nilai spesifikasi 2") as HTMLInputElement).value).toBe(
      "Cokelat",
    );

    fireEvent.input(screen.getByLabelText(/Nama produk/), {
      target: { value: "Dompet Spesifikasi" },
    });
    fireEvent.input(screen.getByLabelText(/Slug/), {
      target: { value: "dompet-spesifikasi" },
    });
    fireEvent.change(screen.getByLabelText(/Kategori utama/), {
      target: { value: "dompet" },
    });
    fireEvent.input(screen.getByLabelText(/Harga normal \(Rp\)/), {
      target: { value: "100000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Produk" }));

    await waitFor(() => {
      expect(findCall(fetchMock, "POST", "/api/admin/products")).toBeTruthy();
    });
    const body = requestBody(findCall(fetchMock, "POST", "/api/admin/products")!);
    expect(body.specifications).toBe("Bahan: Kulit sapi\nWarna: Cokelat");
  });

  it("mengizinkan slug diubah pada produk draft lalu menguncinya setelah dipublikasikan", async () => {
    const fetchMock = installFetch();
    window.history.replaceState(null, "", "/admin/products/8");
    render(<App />);

    await waitFor(() => {
      expect((screen.getByLabelText(/Nama produk/) as HTMLInputElement).value).toBe(
        "DRAFT PRODUK",
      );
    });
    const slugInput = screen.getByLabelText(/Slug/) as HTMLInputElement;
    expect(slugInput.disabled).toBe(false);
    expect((screen.getByLabelText(/Harga normal \(Rp\)/) as HTMLInputElement).value).toBe(
      "154000",
    );
    expect(
      (screen.getByRole("switch", { name: "Aktifkan diskon" }) as HTMLInputElement).checked,
    ).toBe(false);
    expect(screen.queryByRole("button", { name: "Sesuaikan dari nama" })).toBeNull();

    fireEvent.input(screen.getByLabelText(/Nama produk/), {
      target: { value: "Draft Produk Sementara" },
    });
    expect(slugInput.value).toBe("draft-produk-sementara");

    fireEvent.input(slugInput, { target: { value: "draft-produk-baru" } });
    expect(screen.getByRole("button", { name: "Sesuaikan dari nama" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Status \*/), { target: { value: "published" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Perubahan" }));

    expect(await screen.findByText("Perubahan produk berhasil disimpan.")).toBeTruthy();
    const putCall = findCall(fetchMock, "PUT", "/api/admin/products/8")!;
    const body = requestBody(putCall);
    expect(body.slug).toBe("draft-produk-baru");
    expect(body.status).toBe("published");
    expect((screen.getByLabelText(/Slug/) as HTMLInputElement).disabled).toBe(true);
  });

  it("default diskon nonaktif, memvalidasi harga normal > 0, dan mengirim price = harga normal", async () => {
    const fetchMock = installFetch();
    window.history.replaceState(null, "", "/admin/products/new");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Tambah Produk", level: 1 })).toBeTruthy();
    expect(
      (screen.getByRole("switch", { name: "Aktifkan diskon" }) as HTMLInputElement).checked,
    ).toBe(false);
    expect(screen.queryByText("Harga setelah diskon")).toBeNull();

    fireEvent.input(screen.getByLabelText(/Nama produk/), {
      target: { value: "Dompet Default" },
    });
    fireEvent.input(screen.getByLabelText(/Slug/), {
      target: { value: "dompet-default" },
    });
    fireEvent.change(screen.getByLabelText(/Kategori utama/), {
      target: { value: "dompet" },
    });

    fireEvent.input(screen.getByLabelText(/Harga normal \(Rp\)/), {
      target: { value: "0" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Produk" }));
    expect(await screen.findByText("Harga normal harus lebih dari 0.")).toBeTruthy();
    expect(findCall(fetchMock, "POST", "/api/admin/products")).toBeUndefined();

    fireEvent.input(screen.getByLabelText(/Harga normal \(Rp\)/), {
      target: { value: "99000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Produk" }));

    await waitFor(() => {
      expect(findCall(fetchMock, "POST", "/api/admin/products")).toBeTruthy();
    });
    const body = requestBody(findCall(fetchMock, "POST", "/api/admin/products")!);
    expect(body.price).toBe(99000);
    expect(body.compare_at_price).toBe(0);
    expect(await screen.findByRole("heading", { name: "Katalog Produk", level: 1 })).toBeTruthy();
  });

  it("menghitung diskon persen otomatis dan memvalidasi harga setelah diskon", async () => {
    const fetchMock = installFetch();
    window.history.replaceState(null, "", "/admin/products/new");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Tambah Produk", level: 1 })).toBeTruthy();
    fireEvent.input(screen.getByLabelText(/Nama produk/), {
      target: { value: "Dompet Persen" },
    });
    fireEvent.input(screen.getByLabelText(/Slug/), {
      target: { value: "dompet-persen" },
    });
    fireEvent.change(screen.getByLabelText(/Kategori utama/), {
      target: { value: "dompet" },
    });
    fireEvent.input(screen.getByLabelText(/Harga normal \(Rp\)/), {
      target: { value: "200000" },
    });
    fireEvent.click(screen.getByRole("switch", { name: "Aktifkan diskon" }));
    fireEvent.change(screen.getByLabelText("Jenis diskon"), {
      target: { value: "percent" },
    });
    const discountInput = () => screen.getByLabelText(/Persentase diskon \(%\)/);
    fireEvent.input(discountInput(), { target: { value: "15" } });

    expect(screen.getByText(/Rp\s30\.000/)).toBeTruthy();
    expect(screen.getByText("15%")).toBeTruthy();
    expect(screen.getAllByText(/Rp\s170\.000/).length).toBeGreaterThan(0);

    fireEvent.input(discountInput(), { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Produk" }));
    expect(await screen.findByText("Harga setelah diskon harus lebih dari 0.")).toBeTruthy();
    expect(findCall(fetchMock, "POST", "/api/admin/products")).toBeUndefined();

    fireEvent.input(discountInput(), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Produk" }));
    expect(
      await screen.findByText("Harga setelah diskon harus kurang dari harga normal."),
    ).toBeTruthy();
    expect(findCall(fetchMock, "POST", "/api/admin/products")).toBeUndefined();

    fireEvent.input(discountInput(), { target: { value: "15" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Produk" }));
    await waitFor(() => {
      expect(findCall(fetchMock, "POST", "/api/admin/products")).toBeTruthy();
    });
    const body = requestBody(findCall(fetchMock, "POST", "/api/admin/products")!);
    expect(body.price).toBe(170000);
    expect(body.compare_at_price).toBe(200000);
    expect(body.currency).toBe("IDR");
    expect(body.status).toBe("draft");
    expect(await screen.findByRole("heading", { name: "Katalog Produk", level: 1 })).toBeTruthy();
  });

  it("mengunggah gambar dari perangkat, menampilkan pratinjau instan, dan memakai URL hasil unggahan", async () => {
    let resolveUpload: (response: Response) => void = () => {};
    const uploadPromise = new Promise<Response>((resolve) => {
      resolveUpload = resolve;
    });
    let receivedFile: File | null = null;
    const fetchMock = installFetch({
      "POST /api/admin/uploads/image": ({ body }) => {
        receivedFile = (body as FormData).get("image") as File;
        return uploadPromise;
      },
    });
    const { revoke } = stubObjectUrl();
    window.history.replaceState(null, "", "/admin/products/new");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Tambah Produk", level: 1 })).toBeTruthy();
    expect(
      screen.getByRole("tab", { name: "Upload dari perangkat" }).getAttribute("aria-selected"),
    ).toBe("true");
    const fileInput = document.getElementById("product-image-file") as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "produk.png", {
      type: "image/png",
    });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(findCall(fetchMock, "POST", "/api/admin/uploads/image")).toBeTruthy();
    });
    const uploadedFile = receivedFile as File | null;
    expect(uploadedFile?.name).toBe("produk.png");
    expect(uploadedFile?.type).toBe("image/png");
    expect(screen.getByAltText("Pratinjau gambar produk").getAttribute("src")).toBe(
      "blob:preview-gambar",
    );
    expect(screen.getByText("produk.png · 4 B")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mengunggah gambar..." })).toBeTruthy();

    resolveUpload(
      json(
        {
          data: { url: "/uploads/abc123.png", content_type: "image/png", size: 4 },
        },
        201,
      ),
    );
    await waitFor(() => {
      expect(screen.getByAltText("Pratinjau gambar produk").getAttribute("src")).toBe(
        "/uploads/abc123.png",
      );
    });
    expect(revoke).toHaveBeenCalledWith("blob:preview-gambar");
    expect(screen.queryByText(/Gagal mengunggah/)).toBeNull();

    fireEvent.input(screen.getByLabelText(/Nama produk/), {
      target: { value: "Dompet Upload" },
    });
    fireEvent.input(screen.getByLabelText(/Slug/), {
      target: { value: "dompet-upload" },
    });
    fireEvent.change(screen.getByLabelText(/Kategori utama/), {
      target: { value: "dompet" },
    });
    fireEvent.input(screen.getByLabelText(/Harga normal \(Rp\)/), {
      target: { value: "100000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Produk" }));

    await waitFor(() => {
      expect(findCall(fetchMock, "POST", "/api/admin/products")).toBeTruthy();
    });
    const body = requestBody(findCall(fetchMock, "POST", "/api/admin/products")!);
    expect(body.image_url).toBe("/uploads/abc123.png");
  });

  it("membuka file picker lewat klik tombol upload dan memproses file yang dipilih", async () => {
    const fetchMock = installFetch({
      "POST /api/admin/uploads/image": () =>
        json(
          {
            data: { url: "/uploads/abc123.png", content_type: "image/png", size: 4 },
          },
          201,
        ),
    });
    stubObjectUrl();
    const clickSpy = vi
      .spyOn(HTMLInputElement.prototype, "click")
      .mockImplementation(() => {});
    window.history.replaceState(null, "", "/admin/products/new");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Tambah Produk", level: 1 })).toBeTruthy();
    const uploadButton = screen.getByRole("button", {
      name: /Pilih gambar dari perangkat/,
    });
    expect((uploadButton as HTMLButtonElement).type).toBe("button");
    const fileInput = document.getElementById("product-image-file") as HTMLInputElement;
    expect(fileInput.type).toBe("file");
    expect(fileInput.accept).toBe("image/jpeg,image/png,image/webp");

    fireEvent.click(uploadButton);
    expect(clickSpy).toHaveBeenCalledTimes(1);

    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "dipilih.png", {
      type: "image/png",
    });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(findCall(fetchMock, "POST", "/api/admin/uploads/image")).toBeTruthy();
    });
    await waitFor(() => {
      expect(screen.getByAltText("Pratinjau gambar produk").getAttribute("src")).toBe(
        "/uploads/abc123.png",
      );
    });
    clickSpy.mockRestore();
  });

  it("memvalidasi tipe dan ukuran gambar di client sebelum mengunggah", async () => {
    const fetchMock = installFetch();
    stubObjectUrl();
    window.history.replaceState(null, "", "/admin/products/new");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Tambah Produk", level: 1 })).toBeTruthy();
    const fileInput = document.getElementById("product-image-file") as HTMLInputElement;

    fireEvent.change(fileInput, {
      target: { files: [new File(["x"], "dokumen.pdf", { type: "application/pdf" })] },
    });
    expect(await screen.findByText("Format gambar harus JPG, PNG, atau WebP.")).toBeTruthy();
    expect(findCall(fetchMock, "POST", "/api/admin/uploads/image")).toBeUndefined();

    const largeFile = new File(["x"], "besar.png", { type: "image/png" });
    Object.defineProperty(largeFile, "size", { value: 5 * 1024 * 1024 + 1 });
    fireEvent.change(fileInput, { target: { files: [largeFile] } });
    expect(await screen.findByText("Ukuran gambar maksimal 5 MB.")).toBeTruthy();
    expect(findCall(fetchMock, "POST", "/api/admin/uploads/image")).toBeUndefined();
    expect(screen.queryByAltText("Pratinjau gambar produk")).toBeNull();
  });

  it("menampilkan error jelas saat unggah gagal dan kembali ke fallback pratinjau", async () => {
    const fetchMock = installFetch({
      "POST /api/admin/uploads/image": () =>
        errorJson(400, "invalid_request", "input tidak valid", {
          fields: { image: "format gambar harus JPG, PNG, atau WebP" },
        }),
    });
    const { revoke } = stubObjectUrl();
    window.history.replaceState(null, "", "/admin/products/new");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Tambah Produk", level: 1 })).toBeTruthy();
    const fileInput = document.getElementById("product-image-file") as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: {
        files: [new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "produk.png", { type: "image/png" })],
      },
    });

    expect(
      await screen.findByText(/Gagal mengunggah gambar: format gambar harus JPG, PNG, atau WebP/),
    ).toBeTruthy();
    await waitFor(() => {
      expect(revoke).toHaveBeenCalledWith("blob:preview-gambar");
    });
    expect(screen.getByText("Pratinjau gambar akan tampil di sini.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Simpan Produk" })).toBeTruthy();
    expect(findCall(fetchMock, "POST", "/api/admin/uploads/image")).toBeTruthy();
  });

  it("menampilkan fallback jelas saat gambar URL gagal dimuat", async () => {
    installFetch();
    window.history.replaceState(null, "", "/admin/products/new");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Tambah Produk", level: 1 })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "URL / path" }));
    fireEvent.input(screen.getByLabelText("URL gambar"), {
      target: { value: "https://img.example/rusak.jpg" },
    });
    fireEvent.error(await screen.findByAltText("Pratinjau gambar produk"));
    expect(await screen.findByText(/Gambar tidak dapat dimuat/)).toBeTruthy();
  });
});
