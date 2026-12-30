// src/lib/admin-api.ts — satu-satunya pintu keluar HTTP untuk endpoint admin.
// Semua request membawa cookie sesi (credentials: "include").
import type { CategoryRef, StockStatus } from "@/lib/api";

const PUBLIC_API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "/api/v1";
const ADMIN_API_BASE =
  (import.meta.env.VITE_ADMIN_API_BASE as string | undefined) ??
  PUBLIC_API_BASE.replace(/\/v1\/?$/, "/admin");

export type AdminProductStatus = "draft" | "published" | "archived";

export interface AdminUser {
  email: string;
}

export interface AdminProduct {
  id: number;
  slug: string;
  sku: string;
  name: string;
  description: string;
  specifications: string;
  category: CategoryRef;
  category_slug: string;
  price: number;
  price_display: string;
  compare_at_price: number;
  compare_at_price_display: string;
  discount_percent: number;
  currency: string;
  stock_status: StockStatus;
  status: AdminProductStatus;
  is_featured: boolean;
  image_url: string;
  source_url: string;
  created_at: string;
  updated_at: string;
}

export interface AdminProductInput {
  slug: string;
  sku: string;
  name: string;
  description: string;
  specifications: string;
  category_slug: string;
  price: number;
  compare_at_price: number;
  currency: string;
  stock_status: StockStatus;
  status: AdminProductStatus;
  is_featured: boolean;
  image_url: string;
  source_url: string;
}

export interface AdminProductQuery {
  status?: AdminProductStatus;
  category?: string;
  q?: string;
  page?: number;
  page_size?: number;
}

export interface AdminProductMeta {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
  status?: string;
  category?: string;
  q?: string;
}

export interface AdminProductList {
  data: AdminProduct[];
  meta: AdminProductMeta;
}

export interface AdminImageUpload {
  url: string;
  content_type: string;
  size: number;
}

interface DataResponse<T> {
  data: T;
}

interface ErrorBody {
  error?: {
    code?: string;
    message?: string;
    details?: {
      fields?: Record<string, string>;
      field?: string;
    };
  };
}

/** Error API admin, termasuk error validasi per field dari server. */
export class AdminApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly fields: Record<string, string>;

  constructor(
    code: string,
    message: string,
    status: number,
    fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = "AdminApiError";
    this.code = code;
    this.status = status;
    this.fields = fields;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
}

async function adminRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  let body: BodyInit | undefined;
  if (options.body instanceof FormData) {
    // Biarkan browser memasang Content-Type multipart beserta boundary-nya.
    body = options.body;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  let res: Response;
  try {
    res = await fetch(`${ADMIN_API_BASE}${path}`, {
      method: options.method ?? "GET",
      headers,
      body,
      credentials: "include",
      signal: options.signal,
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new AdminApiError(
      "network_error",
      "Tidak dapat menghubungi server. Periksa koneksi Anda.",
      0,
    );
  }

  let parsed: unknown = null;
  if (res.status !== 204) {
    try {
      parsed = await res.json();
    } catch {
      // respons tanpa body / bukan JSON; ditangani di bawah
    }
  }

  if (!res.ok) {
    const detail = (parsed as ErrorBody | null)?.error;
    const fields: Record<string, string> = { ...(detail?.details?.fields ?? {}) };
    if (detail?.details?.field && !fields[detail.details.field]) {
      fields[detail.details.field] = detail.message ?? "Nilai sudah dipakai.";
    }
    throw new AdminApiError(
      detail?.code ?? "unknown_error",
      detail?.message ?? "Permintaan gagal.",
      res.status,
      fields,
    );
  }

  return parsed as T;
}

/** Cek sesi admin aktif. Melempar AdminApiError 401 bila belum login. */
export async function fetchAdminMe(signal?: AbortSignal): Promise<AdminUser> {
  const body = await adminRequest<DataResponse<AdminUser>>("/me", { signal });
  return body.data;
}

/** Login admin; server memasang cookie HttpOnly. */
export async function loginAdmin(
  email: string,
  password: string,
): Promise<AdminUser> {
  const body = await adminRequest<DataResponse<AdminUser>>("/login", {
    method: "POST",
    body: { email, password },
  });
  return body.data;
}

/** Logout admin; menghapus sesi server dan cookie. */
export async function logoutAdmin(): Promise<void> {
  await adminRequest<void>("/logout", { method: "POST" });
}

/** Mengambil daftar produk admin (semua status). */
export function fetchAdminProducts(query: AdminProductQuery = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  if (query.status) params.set("status", query.status);
  if (query.category) params.set("category", query.category);
  if (query.q) params.set("q", query.q);
  if (query.page) params.set("page", String(query.page));
  if (query.page_size) params.set("page_size", String(query.page_size));
  const qs = params.toString();
  return adminRequest<AdminProductList>(`/products${qs ? `?${qs}` : ""}`, { signal });
}

/** Mengambil satu produk admin berdasarkan ID. */
export async function fetchAdminProduct(id: number, signal?: AbortSignal): Promise<AdminProduct> {
  const body = await adminRequest<DataResponse<AdminProduct>>(`/products/${id}`, { signal });
  return body.data;
}

/** Membuat produk baru (default draft ditentukan server bila status kosong). */
export async function createAdminProduct(input: AdminProductInput): Promise<AdminProduct> {
  const body = await adminRequest<DataResponse<AdminProduct>>("/products", {
    method: "POST",
    body: input,
  });
  return body.data;
}

/** Mengganti seluruh field produk yang dapat diedit. */
export async function updateAdminProduct(
  id: number,
  input: AdminProductInput,
): Promise<AdminProduct> {
  const body = await adminRequest<DataResponse<AdminProduct>>(`/products/${id}`, {
    method: "PUT",
    body: input,
  });
  return body.data;
}

/** Soft delete: status produk diubah menjadi archived. */
export async function archiveAdminProduct(id: number): Promise<void> {
  await adminRequest<void>(`/products/${id}`, { method: "DELETE" });
}

/** Hapus permanen produk archived melalui DELETE ?permanent=true. */
export async function deleteAdminProductPermanently(id: number): Promise<void> {
  await adminRequest<void>(`/products/${id}?permanent=true`, { method: "DELETE" });
}

/**
 * Memulihkan produk archived ke status draft melalui update penuh yang sudah ada.
 * Status sebelumnya tidak disimpan server, jadi draft dipakai sebagai default aman.
 */
export async function restoreAdminProduct(product: AdminProduct): Promise<AdminProduct> {
  return updateAdminProduct(product.id, {
    slug: product.slug,
    sku: product.sku,
    name: product.name,
    description: product.description,
    specifications: product.specifications,
    category_slug: product.category_slug,
    price: product.price,
    compare_at_price: product.compare_at_price,
    currency: product.currency,
    stock_status: product.stock_status,
    status: "draft",
    is_featured: product.is_featured,
    image_url: product.image_url,
    source_url: product.source_url,
  });
}

/**
 * Mengunggah gambar produk lewat endpoint admin terproteksi.
 * File dikirim sebagai multipart/form-data; server mengembalikan URL publik
 * yang siap dipakai sebagai `image_url` produk.
 */
export async function uploadAdminImage(
  file: File,
  signal?: AbortSignal,
): Promise<AdminImageUpload> {
  const form = new FormData();
  form.append("image", file, file.name || "gambar");
  const body = await adminRequest<DataResponse<AdminImageUpload>>("/uploads/image", {
    method: "POST",
    body: form,
    signal,
  });
  return body.data;
}
