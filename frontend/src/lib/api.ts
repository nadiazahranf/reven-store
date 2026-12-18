// src/lib/api.ts — satu-satunya pintu keluar HTTP ke backend.
// Tipe di sini adalah cermin kontrak docs/03-api-contract.md.

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "/api/v1";

export type StockStatus = "in_stock" | "out_of_stock" | "preorder";
export type ProductSort = "newest" | "price_asc" | "price_desc" | "name_asc";

export interface CategoryRef {
  slug: string;
  name: string;
}

export interface Category extends CategoryRef {
  description?: string;
  product_count: number;
}

export interface Product {
  slug: string;
  name: string;
  sku?: string;
  description: string;
  category: CategoryRef;
  categories?: CategoryRef[];
  price: number;
  price_display: string;
  compare_at_price: number;
  compare_at_price_display: string;
  discount_percent: number;
  currency: string;
  stock_status: StockStatus;
  on_sale: boolean;
  image_url?: string;
  image_alt: string;
  source_url?: string;
  updated_at?: string;
}

export interface ProductCard {
  slug: string;
  name: string;
  price: number;
  price_display: string;
  compare_at_price: number;
  discount_percent: number;
  image_url?: string;
  stock_status: StockStatus;
}

export interface ProductDetail extends Product {
  related: ProductCard[];
}

export interface ListMeta {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
  sort?: string;
  category?: string;
  q?: string;
}

export interface ProductQuery {
  category?: string;
  q?: string;
  sort?: ProductSort;
  page?: number;
  page_size?: number;
}

interface ListResponse<T> {
  data: T[];
  meta: ListMeta;
}

interface DataResponse<T> {
  data: T;
}

interface ErrorBody {
  error?: { code?: string; message?: string };
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

async function request<T>(path: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      headers: { Accept: "application/json" },
      signal,
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError("network_error", "Tidak dapat menghubungi server. Periksa koneksi Anda.", 0);
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // biarkan null; ditangani di bawah
  }

  if (!res.ok) {
    const err = (body as ErrorBody | null)?.error;
    throw new ApiError(err?.code ?? "unknown_error", err?.message ?? "Permintaan gagal.", res.status);
  }
  return body as T;
}

/** Mengambil daftar produk dengan filter, sort, dan pagination. */
export function fetchProducts(query: ProductQuery = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  if (query.category) params.set("category", query.category);
  if (query.q) params.set("q", query.q);
  if (query.sort) params.set("sort", query.sort);
  if (query.page) params.set("page", String(query.page));
  if (query.page_size) params.set("page_size", String(query.page_size));
  const qs = params.toString();
  return request<ListResponse<Product>>(`/products${qs ? `?${qs}` : ""}`, signal);
}

/** Mengambil detail satu produk beserta produk terkait. */
export function fetchProduct(slug: string, signal?: AbortSignal) {
  return request<DataResponse<ProductDetail>>(`/products/${encodeURIComponent(slug)}`, signal);
}

/** Mengambil seluruh kategori. */
export function fetchCategories(signal?: AbortSignal) {
  return request<ListResponse<Category>>("/categories", signal);
}
