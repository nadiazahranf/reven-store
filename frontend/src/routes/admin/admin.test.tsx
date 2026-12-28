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

type FetchHandler = (ctx: FetchContext) => Response | undefined;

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
    const body = typeof init.body === "string" ? (JSON.parse(init.body) as unknown) : undefined;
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

beforeEach(() => {
  clearAdminUser();
  takeAdminFlash();
  window.history.replaceState(null, "", "/");
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Admin routes", () => {
  it("mengalihkan ke login saat belum ada sesi dan tidak memuat header/footer storefront", async () => {
    window.history.replaceState(null, "", "/admin/products");
    installFetch({
      "GET /api/admin/me": () => errorJson(401, "unauthorized", "sesi tidak valid"),
    });

    render(<App />);

    expect(
      await screen.findByRole("heading", { name: "Masuk ke panel admin" }),
    ).toBeTruthy();
    expect(window.location.pathname).toBe("/admin/login");
    expect(screen.queryByRole("button", { name: "Bantuan Order" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Semua Produk" })).toBeNull();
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
      await screen.findByRole("heading", { name: "Produk", level: 1 }),
    ).toBeTruthy();
    expect(window.location.pathname).toBe("/admin/products");
    expect(await screen.findByRole("link", { name: "XAVIER WALLET" })).toBeTruthy();
    expect(screen.getByText("DRAFT PRODUK")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Bantuan Order" })).toBeNull();

    const loginCall = findCall(fetchMock, "POST", "/api/admin/login");
    expect(loginCall).toBeTruthy();
    expect(loginCall?.[1]?.credentials).toBe("include");

    fireEvent.click(screen.getByRole("button", { name: "Draft" }));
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

    const archiveButtons = await screen.findAllByRole("button", { name: "Arsipkan" });
    fireEvent.click(archiveButtons[0]);
    await waitFor(() => {
      expect(findCall(fetchMock, "DELETE", "/api/admin/products/7")).toBeTruthy();
    });
    expect(await screen.findByText(/berhasil diarsipkan/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Logout" }));
    expect(
      await screen.findByRole("heading", { name: "Masuk ke panel admin" }),
    ).toBeTruthy();
    expect(findCall(fetchMock, "POST", "/api/admin/logout")).toBeTruthy();
    expect(window.location.pathname).toBe("/admin/login");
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
  it("menambah produk dengan payload lengkap dan menampilkan notifikasi di daftar", async () => {
    const fetchMock = installFetch();
    window.history.replaceState(null, "", "/admin/products/new");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Produk Baru" })).toBeTruthy();

    fireEvent.input(screen.getByLabelText(/Nama produk/), {
      target: { value: "Dompet Baru" },
    });
    fireEvent.input(screen.getByLabelText("SKU"), { target: { value: "P-NEW" } });
    fireEvent.input(screen.getByLabelText(/Slug/), {
      target: { value: "Dompet-Baru" },
    });
    fireEvent.change(screen.getByLabelText(/Kategori utama/), {
      target: { value: "dompet" },
    });
    fireEvent.input(screen.getByLabelText(/Harga \(Rp\)/), {
      target: { value: "125000" },
    });
    fireEvent.input(screen.getByLabelText("Harga coret (Rp)"), {
      target: { value: "150000" },
    });
    fireEvent.input(screen.getByLabelText("Deskripsi"), {
      target: { value: "Dompet baru untuk test." },
    });
    fireEvent.input(screen.getByLabelText("Spesifikasi"), {
      target: { value: "Bahan: Kulit sintetis" },
    });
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
      price: 125000,
      compare_at_price: 150000,
      currency: "IDR",
      stock_status: "in_stock",
      status: "draft",
      is_featured: false,
      image_url: "https://img.example/dompet-baru.jpg",
      source_url: "",
    });

    expect(
      await screen.findByRole("heading", { name: "Produk", level: 1 }),
    ).toBeTruthy();
    expect(window.location.pathname).toBe("/admin/products");
    expect(await screen.findByText(/Produk "Dompet Baru" berhasil ditambahkan/)).toBeTruthy();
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

    fireEvent.input(screen.getByLabelText(/Harga \(Rp\)/), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Perubahan" }));
    expect(await screen.findByText("Harga wajib diisi.")).toBeTruthy();
    expect(findCall(fetchMock, "PUT", "/api/admin/products/7")).toBeUndefined();

    fireEvent.input(screen.getByLabelText(/Harga \(Rp\)/), {
      target: { value: "160000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Perubahan" }));
    await waitFor(() => {
      expect(screen.getByText("slug sudah dipakai")).toBeTruthy();
    });

    putMode = "ok";
    fireEvent.click(screen.getByRole("button", { name: "Simpan Perubahan" }));
    expect(await screen.findByText("Perubahan produk berhasil disimpan.")).toBeTruthy();

    const putCall = findCall(fetchMock, "PUT", "/api/admin/products/7")!;
    const body = requestBody(putCall);
    expect(body.slug).toBe("xavier-wallet");
    expect(body.price).toBe(160000);
    expect(body.specifications).toBe("Bahan: Kulit sapi full-grain");
    expect(body.status).toBe("published");
    expect((screen.getByLabelText(/Slug/) as HTMLInputElement).disabled).toBe(true);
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

    fireEvent.input(slugInput, { target: { value: "draft-produk-baru" } });
    fireEvent.change(screen.getByLabelText(/^Status \*/), { target: { value: "published" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Perubahan" }));

    expect(await screen.findByText("Perubahan produk berhasil disimpan.")).toBeTruthy();
    const putCall = findCall(fetchMock, "PUT", "/api/admin/products/8")!;
    const body = requestBody(putCall);
    expect(body.slug).toBe("draft-produk-baru");
    expect(body.status).toBe("published");
    expect((screen.getByLabelText(/Slug/) as HTMLInputElement).disabled).toBe(true);
  });
});
