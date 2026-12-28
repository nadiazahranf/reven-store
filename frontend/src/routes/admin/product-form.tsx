import { useEffect, useState } from "preact/hooks";
import { route } from "preact-router";
import { Link } from "@/components/link";
import { StatusBadge } from "@/components/admin/status-badge";
import { useAsync } from "@/lib/use-async";
import { useDocumentMeta } from "@/lib/seo";
import { fetchCategories, type Category, type StockStatus } from "@/lib/api";
import {
  AdminApiError,
  createAdminProduct,
  fetchAdminProduct,
  updateAdminProduct,
  type AdminProduct,
  type AdminProductInput,
  type AdminProductStatus,
} from "@/lib/admin-api";
import { clearAdminUser } from "@/state/admin-auth";
import { setAdminFlash } from "@/state/admin-flash";
import styles from "@/styles/admin.module.css";

interface AdminProductFormPageProps {
  mode: "new" | "edit";
  id?: string;
}

interface FormValues {
  name: string;
  sku: string;
  slug: string;
  categorySlug: string;
  status: AdminProductStatus;
  price: string;
  compareAtPrice: string;
  stockStatus: StockStatus;
  isFeatured: boolean;
  description: string;
  specifications: string;
  imageUrl: string;
  sourceUrl: string;
}

const EMPTY_FORM: FormValues = {
  name: "",
  sku: "",
  slug: "",
  categorySlug: "",
  status: "draft",
  price: "",
  compareAtPrice: "",
  stockStatus: "in_stock",
  isFeatured: false,
  description: "",
  specifications: "",
  imageUrl: "",
  sourceUrl: "",
};

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SPECIFICATIONS = 5000;
const MAX_URL_LENGTH = 2048;

const FIELD_ERROR_KEYS: Record<keyof FormValues, string | null> = {
  name: "name",
  sku: "sku",
  slug: "slug",
  categorySlug: "category_slug",
  status: "status",
  price: "price",
  compareAtPrice: "compare_at_price",
  stockStatus: "stock_status",
  isFeatured: null,
  description: "description",
  specifications: "specifications",
  imageUrl: "image_url",
  sourceUrl: "source_url",
};

const SERVER_FIELD_KEYS = new Set(
  Object.values(FIELD_ERROR_KEYS).filter((key): key is string => key !== null),
);

const STATUS_HINT: Record<AdminProductStatus, string> = {
  draft: "Hanya terlihat di panel admin, belum tampil di katalog publik.",
  published: "Tampil di katalog publik dan dapat dilihat pelanggan.",
  archived: "Disembunyikan dari publik (soft delete) dan tidak muncul di katalog.",
};

function valuesFromProduct(product: AdminProduct): FormValues {
  return {
    name: product.name,
    sku: product.sku,
    slug: product.slug,
    categorySlug: product.category_slug || product.category?.slug || "",
    status: product.status,
    price: String(product.price),
    compareAtPrice: product.compare_at_price > 0 ? String(product.compare_at_price) : "",
    stockStatus: product.stock_status,
    isFeatured: product.is_featured,
    description: product.description,
    specifications: product.specifications ?? "",
    imageUrl: product.image_url ?? "",
    sourceUrl: product.source_url ?? "",
  };
}

function isValidImageUrl(value: string): boolean {
  if (value.startsWith("/")) {
    return !value.startsWith("//") && !/\s/.test(value);
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname !== "";
  } catch {
    return false;
  }
}

function isValidSourceUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname !== "";
  } catch {
    return false;
  }
}

interface ValidationResult {
  errors: Record<string, string>;
  input: AdminProductInput | null;
}

function validateForm(values: FormValues): ValidationResult {
  const errors: Record<string, string> = {};

  const name = values.name.trim();
  if (!name) errors.name = "Nama produk wajib diisi.";
  else if ([...name].length > 200) errors.name = "Nama produk maksimal 200 karakter.";

  const sku = values.sku.trim();
  if ([...sku].length > 100) errors.sku = "SKU maksimal 100 karakter.";

  const slug = values.slug.trim().toLowerCase();
  if (!slug) errors.slug = "Slug wajib diisi.";
  else if (slug.length > 120) errors.slug = "Slug maksimal 120 karakter.";
  else if (!SLUG_PATTERN.test(slug)) {
    errors.slug = "Slug hanya boleh huruf kecil, angka, dan tanda hubung tunggal.";
  }

  const categorySlug = values.categorySlug.trim();
  if (!categorySlug) errors.category_slug = "Kategori utama wajib dipilih.";

  const priceRaw = values.price.trim();
  let price = 0;
  if (priceRaw === "") {
    errors.price = "Harga wajib diisi.";
  } else if (!/^\d+$/.test(priceRaw)) {
    errors.price = "Harga harus bilangan bulat 0 atau lebih.";
  } else {
    price = Number(priceRaw);
    if (!Number.isSafeInteger(price)) errors.price = "Harga terlalu besar.";
  }

  const compareRaw = values.compareAtPrice.trim();
  let compareAtPrice = 0;
  if (compareRaw !== "") {
    if (!/^\d+$/.test(compareRaw)) {
      errors.compare_at_price = "Harga coret harus bilangan bulat 0 atau lebih.";
    } else {
      compareAtPrice = Number(compareRaw);
      if (!Number.isSafeInteger(compareAtPrice)) {
        errors.compare_at_price = "Harga coret terlalu besar.";
      } else if (compareAtPrice !== 0 && !errors.price && compareAtPrice <= price) {
        errors.compare_at_price = "Harga coret harus 0 atau lebih besar dari harga jual.";
      }
    }
  }

  const specifications = values.specifications.trim();
  if ([...specifications].length > MAX_SPECIFICATIONS) {
    errors.specifications = `Spesifikasi maksimal ${MAX_SPECIFICATIONS} karakter.`;
  }

  const imageUrl = values.imageUrl.trim();
  if (imageUrl) {
    if (imageUrl.length > MAX_URL_LENGTH) {
      errors.image_url = `URL gambar maksimal ${MAX_URL_LENGTH} karakter.`;
    } else if (!isValidImageUrl(imageUrl)) {
      errors.image_url = "Gambar harus URL https yang valid atau path yang diawali /.";
    }
  }

  const sourceUrl = values.sourceUrl.trim();
  if (sourceUrl) {
    if (sourceUrl.length > MAX_URL_LENGTH) {
      errors.source_url = `URL sumber maksimal ${MAX_URL_LENGTH} karakter.`;
    } else if (!isValidSourceUrl(sourceUrl)) {
      errors.source_url = "Sumber harus URL http atau https yang valid.";
    }
  }

  if (Object.keys(errors).length > 0) {
    return { errors, input: null };
  }

  return {
    errors,
    input: {
      slug,
      sku,
      name,
      description: values.description.trim(),
      specifications,
      category_slug: categorySlug,
      price,
      compare_at_price: compareAtPrice,
      currency: "IDR",
      stock_status: values.stockStatus,
      status: values.status,
      is_featured: values.isFeatured,
      image_url: imageUrl,
      source_url: sourceUrl,
    },
  };
}

interface ProductFormProps {
  mode: "new" | "edit";
  product: AdminProduct | null;
  categories: Category[];
}

function ProductForm({ mode, product, categories }: ProductFormProps) {
  const [baseProduct, setBaseProduct] = useState<AdminProduct | null>(product);
  const [values, setValues] = useState<FormValues>(() =>
    product ? valuesFromProduct(product) : EMPTY_FORM,
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);

  useEffect(() => setPreviewFailed(false), [values.imageUrl]);

  const slugLocked = mode === "edit" && baseProduct !== null && baseProduct.status !== "draft";

  function updateField<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
    const errorKey = FIELD_ERROR_KEYS[key];
    if (errorKey) {
      setFieldErrors((prev) => {
        if (!(errorKey in prev)) return prev;
        const next = { ...prev };
        delete next[errorKey];
        return next;
      });
    }
    setSuccess(null);
    setFormError(null);
  }

  function fieldError(key: string) {
    const message = fieldErrors[key];
    if (!message) return null;
    return (
      <p class={styles.fieldError} id={`field-error-${key.replace(/_/g, "-")}`}>
        {message}
      </p>
    );
  }

  async function handleSubmit(event: Event) {
    event.preventDefault();
    if (saving) return;
    setSuccess(null);
    setFormError(null);

    const { errors, input } = validateForm(values);
    if (!input) {
      setFieldErrors(errors);
      setFormError("Periksa kembali isian formulir yang ditandai.");
      return;
    }
    setFieldErrors({});

    setSaving(true);
    try {
      if (mode === "edit") {
        if (!baseProduct) {
          setFormError("Produk tidak tersedia untuk diperbarui.");
          return;
        }
        const updated = await updateAdminProduct(baseProduct.id, input);
        setBaseProduct(updated);
        setSuccess("Perubahan produk berhasil disimpan.");
      } else {
        const created = await createAdminProduct(input);
        setAdminFlash(`Produk "${created.name}" berhasil ditambahkan.`);
        route("/admin/products", true);
      }
    } catch (err) {
      if (err instanceof AdminApiError) {
        if (err.status === 401) {
          clearAdminUser();
          route("/admin/login", true);
          return;
        }
        const knownErrors: Record<string, string> = {};
        const unknownMessages: string[] = [];
        for (const [key, message] of Object.entries(err.fields)) {
          if (SERVER_FIELD_KEYS.has(key)) knownErrors[key] = message;
          else unknownMessages.push(message);
        }
        if (Object.keys(knownErrors).length > 0) {
          setFieldErrors(knownErrors);
          setFormError("Periksa kembali isian formulir yang ditandai.");
        } else {
          setFormError(unknownMessages[0] ?? err.message);
        }
      } else {
        setFormError("Gagal menyimpan produk. Periksa koneksi lalu coba lagi.");
      }
    } finally {
      setSaving(false);
    }
  }

  const selectedCategoryExists =
    values.categorySlug !== "" && categories.some((c) => c.slug === values.categorySlug);
  const fallbackCategory =
    !selectedCategoryExists && values.categorySlug !== ""
      ? { slug: values.categorySlug, name: baseProduct?.category?.name || values.categorySlug }
      : null;

  const showPreview = values.imageUrl.trim() !== "" && !previewFailed;

  return (
    <>
      <Link href="/admin/products" class={styles.backLink}>
        ← Semua produk
      </Link>

      <div class={styles.pageHeader}>
        <div>
          <p class={styles.eyebrow}>{mode === "new" ? "Tambah produk" : "Edit produk"}</p>
          <div class={styles.titleRow}>
            <h1 class={styles.pageTitle}>
              {mode === "new" ? "Produk Baru" : baseProduct?.name || "Edit Produk"}
            </h1>
            {baseProduct ? <StatusBadge status={baseProduct.status} /> : null}
          </div>
          <p class={styles.pageLead}>
            {mode === "new"
              ? "Lengkapi detail produk. Produk baru tersimpan sebagai draft sampai Anda mengubah statusnya menjadi published."
              : "Perbarui informasi produk, harga, status publikasi, dan medianya."}
          </p>
        </div>
      </div>

      {formError ? (
        <div class={styles.alertError} role="alert">
          {formError}
        </div>
      ) : null}
      {success ? (
        <div class={styles.alertSuccess} role="status">
          {success}
        </div>
      ) : null}

      <form class={styles.formGrid} onSubmit={handleSubmit} noValidate>
        <div class={styles.formMain}>
          <section class={styles.formCard} aria-labelledby="section-basic">
            <h2 class={styles.formSectionTitle} id="section-basic">
              Informasi dasar
            </h2>
            <p class={styles.formSectionLead}>
              Nama produk, SKU, alamat slug, dan kategori utama yang mewakili produk.
            </p>

            <div class={styles.formRow}>
              <div class={styles.field}>
                <label class={styles.label} for="product-name">
                  Nama produk <span class={styles.required}>*</span>
                </label>
                <input
                  id="product-name"
                  class={styles.input}
                  type="text"
                  name="name"
                  maxLength={200}
                  value={values.name}
                  onInput={(event) =>
                    updateField("name", (event.currentTarget as HTMLInputElement).value)
                  }
                  placeholder="Contoh: XAVIER WALLET"
                  aria-invalid={fieldErrors.name ? "true" : undefined}
                  aria-describedby={fieldErrors.name ? "field-error-name" : undefined}
                />
                {fieldError("name")}
              </div>

              <div class={styles.field}>
                <label class={styles.label} for="product-sku">
                  SKU
                </label>
                <input
                  id="product-sku"
                  class={styles.input}
                  type="text"
                  name="sku"
                  maxLength={100}
                  value={values.sku}
                  onInput={(event) =>
                    updateField("sku", (event.currentTarget as HTMLInputElement).value)
                  }
                  placeholder="Contoh: P-REVEN-001"
                  aria-invalid={fieldErrors.sku ? "true" : undefined}
                  aria-describedby={fieldErrors.sku ? "field-error-sku" : undefined}
                />
                <p class={styles.fieldHint}>Opsional. Kosongkan bila produk belum memiliki SKU.</p>
                {fieldError("sku")}
              </div>
            </div>

            <div class={styles.formRow}>
              <div class={styles.field}>
                <label class={styles.label} for="product-slug">
                  Slug <span class={styles.required}>*</span>
                </label>
                <input
                  id="product-slug"
                  class={`${styles.input} ${slugLocked ? styles.inputLocked : ""}`}
                  type="text"
                  name="slug"
                  maxLength={120}
                  value={values.slug}
                  disabled={slugLocked}
                  onInput={(event) =>
                    updateField(
                      "slug",
                      (event.currentTarget as HTMLInputElement).value.toLowerCase(),
                    )
                  }
                  placeholder="contoh: xavier-wallet"
                  aria-invalid={fieldErrors.slug ? "true" : undefined}
                  aria-describedby={
                    fieldErrors.slug ? "field-error-slug product-slug-hint" : "product-slug-hint"
                  }
                />
                <p class={styles.fieldHint} id="product-slug-hint">
                  {slugLocked
                    ? "Slug terkunci karena produk sudah dipublikasikan atau diarsipkan."
                    : "Huruf kecil, angka, dan tanda hubung tunggal. Slug terkunci setelah produk dipublikasikan."}
                </p>
                {fieldError("slug")}
              </div>

              <div class={styles.field}>
                <label class={styles.label} for="product-category">
                  Kategori utama <span class={styles.required}>*</span>
                </label>
                <select
                  id="product-category"
                  class={styles.selectInput}
                  name="category_slug"
                  value={values.categorySlug}
                  onChange={(event) =>
                    updateField("categorySlug", (event.currentTarget as HTMLSelectElement).value)
                  }
                  aria-invalid={fieldErrors.category_slug ? "true" : undefined}
                  aria-describedby={
                    fieldErrors.category_slug ? "field-error-category-slug" : undefined
                  }
                >
                  <option value="">Pilih kategori</option>
                  {categories.map((category) => (
                    <option key={category.slug} value={category.slug}>
                      {category.name}
                    </option>
                  ))}
                  {fallbackCategory ? (
                    <option value={fallbackCategory.slug}>{fallbackCategory.name}</option>
                  ) : null}
                </select>
                {fieldError("category_slug")}
              </div>
            </div>
          </section>

          <section class={styles.formCard} aria-labelledby="section-price">
            <h2 class={styles.formSectionTitle} id="section-price">
              Harga & ketersediaan
            </h2>
            <p class={styles.formSectionLead}>
              Semua harga dalam Rupiah (IDR) dan berupa bilangan bulat tanpa titik pemisah.
            </p>

            <div class={styles.formRow}>
              <div class={styles.field}>
                <label class={styles.label} for="product-price">
                  Harga (Rp) <span class={styles.required}>*</span>
                </label>
                <input
                  id="product-price"
                  class={styles.input}
                  type="number"
                  name="price"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  value={values.price}
                  onInput={(event) =>
                    updateField("price", (event.currentTarget as HTMLInputElement).value)
                  }
                  placeholder="0"
                  aria-invalid={fieldErrors.price ? "true" : undefined}
                  aria-describedby={fieldErrors.price ? "field-error-price" : undefined}
                />
                {fieldError("price")}
              </div>

              <div class={styles.field}>
                <label class={styles.label} for="product-compare-price">
                  Harga coret (Rp)
                </label>
                <input
                  id="product-compare-price"
                  class={styles.input}
                  type="number"
                  name="compare_at_price"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  value={values.compareAtPrice}
                  onInput={(event) =>
                    updateField("compareAtPrice", (event.currentTarget as HTMLInputElement).value)
                  }
                  placeholder="0"
                  aria-invalid={fieldErrors.compare_at_price ? "true" : undefined}
                  aria-describedby={
                    fieldErrors.compare_at_price
                      ? "field-error-compare-at-price product-compare-price-hint"
                      : "product-compare-price-hint"
                  }
                />
                <p class={styles.fieldHint} id="product-compare-price-hint">
                  Opsional. Isi 0 atau kosongkan bila tidak ada harga coret.
                </p>
                {fieldError("compare_at_price")}
              </div>
            </div>

            <div class={styles.formRow}>
              <div class={styles.field}>
                <label class={styles.label} for="product-stock">
                  Status stok <span class={styles.required}>*</span>
                </label>
                <select
                  id="product-stock"
                  class={styles.selectInput}
                  name="stock_status"
                  value={values.stockStatus}
                  onChange={(event) =>
                    updateField(
                      "stockStatus",
                      (event.currentTarget as HTMLSelectElement).value as StockStatus,
                    )
                  }
                >
                  <option value="in_stock">Tersedia</option>
                  <option value="out_of_stock">Habis</option>
                  <option value="preorder">Preorder</option>
                </select>
                {fieldError("stock_status")}
              </div>
            </div>
          </section>

          <section class={styles.formCard} aria-labelledby="section-content">
            <h2 class={styles.formSectionTitle} id="section-content">
              Deskripsi & spesifikasi
            </h2>
            <p class={styles.formSectionLead}>
              Ceritakan keunggulan produk dan detail teknisnya untuk kebutuhan katalog admin.
            </p>

            <div class={styles.field}>
              <label class={styles.label} for="product-description">
                Deskripsi
              </label>
              <textarea
                id="product-description"
                class={styles.textarea}
                name="description"
                rows={6}
                value={values.description}
                onInput={(event) =>
                  updateField("description", (event.currentTarget as HTMLTextAreaElement).value)
                }
                placeholder="Deskripsi singkat produk, bahan, dan keunggulannya."
              />
            </div>

            <div class={styles.field}>
              <label class={styles.label} for="product-specifications">
                Spesifikasi
              </label>
              <textarea
                id="product-specifications"
                class={styles.textarea}
                name="specifications"
                rows={6}
                maxLength={MAX_SPECIFICATIONS}
                value={values.specifications}
                onInput={(event) =>
                  updateField("specifications", (event.currentTarget as HTMLTextAreaElement).value)
                }
                placeholder={"Contoh:\nBahan: Kulit sapi full-grain\nDimensi: 19 x 10 x 2 cm"}
                aria-invalid={fieldErrors.specifications ? "true" : undefined}
                aria-describedby={
                  fieldErrors.specifications
                    ? "field-error-specifications product-specifications-hint"
                    : "product-specifications-hint"
                }
              />
              <p class={styles.fieldHint} id="product-specifications-hint">
                Maksimal {MAX_SPECIFICATIONS} karakter. Satu spesifikasi per baris agar mudah dibaca.
              </p>
              {fieldError("specifications")}
            </div>
          </section>
        </div>

        <aside class={styles.formSide}>
          <section class={styles.formCard} aria-labelledby="section-publish">
            <h2 class={styles.formSectionTitle} id="section-publish">
              Publikasi
            </h2>
            <p class={styles.formSectionLead}>Atur visibilitas produk di katalog publik.</p>

            <div class={styles.field}>
              <label class={styles.label} for="product-status">
                Status <span class={styles.required}>*</span>
              </label>
              <select
                id="product-status"
                class={styles.selectInput}
                name="status"
                value={values.status}
                onChange={(event) =>
                  updateField(
                    "status",
                    (event.currentTarget as HTMLSelectElement).value as AdminProductStatus,
                  )
                }
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
              </select>
              <p class={styles.fieldHint}>{STATUS_HINT[values.status]}</p>
              {fieldError("status")}
            </div>

            <label class={styles.checkboxRow}>
              <input
                class={styles.checkbox}
                type="checkbox"
                name="is_featured"
                checked={values.isFeatured}
                onChange={(event) =>
                  updateField(
                    "isFeatured",
                    (event.currentTarget as HTMLInputElement).checked,
                  )
                }
              />
              <span>
                <span class={styles.checkboxText}>Produk unggulan</span>
                <span class={styles.checkboxHint}>
                  Tandai untuk menampilkan produk sebagai sorotan pilihan.
                </span>
              </span>
            </label>
          </section>

          <section class={styles.formCard} aria-labelledby="section-media">
            <h2 class={styles.formSectionTitle} id="section-media">
              Media & sumber
            </h2>
            <p class={styles.formSectionLead}>
              Satu gambar utama produk dan tautan referensi bila ada.
            </p>

            <div class={styles.field}>
              <label class={styles.label} for="product-image-url">
                URL gambar
              </label>
              <input
                id="product-image-url"
                class={styles.input}
                type="url"
                name="image_url"
                value={values.imageUrl}
                onInput={(event) =>
                  updateField("imageUrl", (event.currentTarget as HTMLInputElement).value)
                }
                placeholder="https://... atau /images/produk.jpg"
                aria-invalid={fieldErrors.image_url ? "true" : undefined}
                aria-describedby={
                  fieldErrors.image_url
                    ? "field-error-image-url product-image-url-hint"
                    : "product-image-url-hint"
                }
              />
              <p class={styles.fieldHint} id="product-image-url-hint">
                Gunakan URL https yang valid atau path lokal yang diawali /. Maksimal 2048 karakter.
              </p>
              {fieldError("image_url")}
            </div>

            <div class={styles.mediaPreview}>
              {showPreview ? (
                <img
                  src={values.imageUrl.trim()}
                  alt="Pratinjau gambar produk"
                  onError={() => setPreviewFailed(true)}
                />
              ) : (
                <span class={styles.mediaPreviewEmpty}>
                  {previewFailed
                    ? "Gambar tidak dapat dimuat. Periksa kembali URL gambar."
                    : "Pratinjau gambar akan tampil di sini."}
                </span>
              )}
            </div>

            <div class={styles.field}>
              <label class={styles.label} for="product-source-url">
                URL sumber
              </label>
              <input
                id="product-source-url"
                class={styles.input}
                type="url"
                name="source_url"
                value={values.sourceUrl}
                onInput={(event) =>
                  updateField("sourceUrl", (event.currentTarget as HTMLInputElement).value)
                }
                placeholder="https://..."
                aria-invalid={fieldErrors.source_url ? "true" : undefined}
                aria-describedby={
                  fieldErrors.source_url
                    ? "field-error-source-url product-source-url-hint"
                    : "product-source-url-hint"
                }
              />
              <p class={styles.fieldHint} id="product-source-url-hint">
                Opsional. Tautan referensi produk di situs lain.
              </p>
              {fieldError("source_url")}
            </div>
          </section>
        </aside>

        <div class={styles.formActions}>
          <Link href="/admin/products" class={styles.btnOutline}>
            Batal
          </Link>
          <button type="submit" class={styles.btnPrimary} disabled={saving}>
            {saving
              ? "Menyimpan..."
              : mode === "new"
                ? "Simpan Produk"
                : "Simpan Perubahan"}
          </button>
        </div>
      </form>
    </>
  );
}

/** Halaman tambah/edit produk admin: /admin/products/new dan /admin/products/:id. */
export function AdminProductFormPage({ mode, id }: AdminProductFormPageProps) {
  useDocumentMeta(mode === "new" ? "Tambah Produk" : "Edit Produk");

  const [reload, setReload] = useState(0);
  const parsedId = mode === "edit" ? Number(id) : 0;
  const invalidId = mode === "edit" && (!Number.isInteger(parsedId) || parsedId <= 0);

  const categoriesState = useAsync((signal) => fetchCategories(signal), [reload]);
  const productState = useAsync(
    (signal) => {
      if (mode === "new") return Promise.resolve<AdminProduct | null>(null);
      if (invalidId) {
        return Promise.reject(new AdminApiError("invalid_id", "ID produk tidak valid.", 400));
      }
      return fetchAdminProduct(parsedId, signal);
    },
    [mode, parsedId, invalidId, reload],
  );

  const unauthorized =
    (categoriesState.status === "error" &&
      categoriesState.error instanceof AdminApiError &&
      categoriesState.error.status === 401) ||
    (productState.status === "error" &&
      productState.error instanceof AdminApiError &&
      productState.error.status === 401);

  useEffect(() => {
    if (!unauthorized) return;
    clearAdminUser();
    route("/admin/login", true);
  }, [unauthorized]);

  if (unauthorized) {
    return (
      <div class={styles.statePage} role="status" aria-live="polite">
        <div class={styles.stateCard}>
          <span class={styles.stateEyebrow}>Reven Admin</span>
          <p class={styles.stateText}>Mengalihkan ke halaman login...</p>
        </div>
      </div>
    );
  }

  if (categoriesState.status === "loading" || productState.status === "loading") {
    return (
      <>
        <Link href="/admin/products" class={styles.backLink}>
          ← Semua produk
        </Link>
        <div class={styles.loadingPanel} role="status">
          Memuat data produk...
        </div>
      </>
    );
  }

  if (categoriesState.status === "error" || productState.status === "error") {
    const error =
      categoriesState.status === "error"
        ? categoriesState.error
        : productState.status === "error"
          ? productState.error
          : null;
    const notFound = error instanceof AdminApiError && error.status === 404;
    const message =
      error instanceof AdminApiError
        ? error.message
        : "Terjadi kesalahan saat memuat data produk.";
    return (
      <>
        <Link href="/admin/products" class={styles.backLink}>
          ← Semua produk
        </Link>
        <section class={styles.panel} aria-label="Gagal memuat produk">
          <div class={styles.errorPanel} role="alert">
            <p class={styles.errorTitle}>
              {notFound ? "Produk tidak ditemukan" : "Data produk gagal dimuat"}
            </p>
            <p class={styles.errorText}>
              {notFound
                ? "Produk dengan ID tersebut mungkin sudah tidak tersedia. Kembali ke daftar produk."
                : message}
            </p>
            <div class={styles.stateActions}>
              {!notFound ? (
                <button
                  type="button"
                  class={styles.btnPrimary}
                  onClick={() => setReload((value) => value + 1)}
                >
                  Coba lagi
                </button>
              ) : null}
              <Link href="/admin/products" class={styles.btnOutline}>
                Kembali ke daftar
              </Link>
            </div>
          </div>
        </section>
      </>
    );
  }

  const product = mode === "edit" ? (productState.data ?? null) : null;
  return (
    <ProductForm
      key={product ? product.id : "new"}
      mode={mode}
      product={product}
      categories={categoriesState.data.data}
    />
  );
}
