import { useEffect, useRef, useState } from "preact/hooks";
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
  uploadAdminImage,
  type AdminProduct,
  type AdminProductInput,
  type AdminProductStatus,
} from "@/lib/admin-api";
import { clearAdminUser } from "@/state/admin-auth";
import { setAdminFlash } from "@/state/admin-flash";
import { formatRupiah } from "@/lib/format";
import styles from "@/styles/admin.module.css";

interface AdminProductFormPageProps {
  mode: "new" | "edit";
  id?: string;
}

type DiscountType = "nominal" | "percent";
type ImageSourceMode = "upload" | "url";

const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const IMAGE_EXTENSION_PATTERN = /\.(jpe?g|png|webp)$/i;

function validateImageFile(file: File): string | null {
  const type = file.type.toLowerCase();
  if (type !== "") {
    if (!ACCEPTED_IMAGE_TYPES.has(type)) {
      return "Format gambar harus JPG, PNG, atau WebP.";
    }
  } else if (!IMAGE_EXTENSION_PATTERN.test(file.name)) {
    return "Format gambar harus JPG, PNG, atau WebP.";
  }
  if (file.size <= 0) return "File gambar kosong.";
  if (file.size > MAX_IMAGE_UPLOAD_BYTES) return "Ukuran gambar maksimal 5 MB.";
  return null;
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
  }
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

interface SpecificationRow {
  id: number;
  label: string;
  value: string;
}

interface FormValues {
  name: string;
  sku: string;
  slug: string;
  categorySlug: string;
  status: AdminProductStatus;
  normalPrice: string;
  discountEnabled: boolean;
  discountType: DiscountType;
  discountValue: string;
  stockStatus: StockStatus;
  isFeatured: boolean;
  description: string;
  specifications: SpecificationRow[];
  imageUrl: string;
  sourceUrl: string;
}

const EMPTY_FORM: FormValues = {
  name: "",
  sku: "",
  slug: "",
  categorySlug: "",
  status: "draft",
  normalPrice: "",
  discountEnabled: false,
  discountType: "nominal",
  discountValue: "",
  stockStatus: "in_stock",
  isFeatured: false,
  description: "",
  specifications: [],
  imageUrl: "",
  sourceUrl: "",
};

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 120;
const MAX_SPECIFICATIONS = 5000;
const MAX_URL_LENGTH = 2048;

function slugifyName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");
}

let nextSpecificationRowId = 0;

function createSpecificationRow(label = "", value = ""): SpecificationRow {
  nextSpecificationRowId += 1;
  return { id: nextSpecificationRowId, label, value };
}

function createEmptyForm(): FormValues {
  return { ...EMPTY_FORM, specifications: [createSpecificationRow()] };
}

/**
 * Mengurai format lama `Label: Nilai` per baris menjadi baris repeater.
 * Baris tanpa `:` tetap disimpan utuh sebagai nilai agar tidak hilang.
 */
function parseSpecifications(raw: string): SpecificationRow[] {
  const rows: SpecificationRow[] = [];
  for (const line of raw.split(/\r?\n/)) {
    if (line.trim() === "") continue;
    const separator = line.indexOf(":");
    if (separator === -1) {
      rows.push(createSpecificationRow("", line.trim()));
    } else {
      rows.push(
        createSpecificationRow(
          line.slice(0, separator).trim(),
          line.slice(separator + 1).trim(),
        ),
      );
    }
  }
  return rows;
}

/** Menserialisasi baris repeater kembali ke format payload `Label: Nilai`. */
function serializeSpecifications(rows: SpecificationRow[]): string {
  const lines: string[] = [];
  for (const row of rows) {
    const label = row.label.trim();
    const value = row.value.trim();
    if (label === "" && value === "") continue;
    if (label === "") {
      lines.push(value);
    } else if (value === "") {
      lines.push(`${label}:`);
    } else {
      lines.push(`${label}: ${value}`);
    }
  }
  return lines.join("\n");
}

const FIELD_ERROR_KEYS: Record<keyof FormValues, string | null> = {
  name: "name",
  sku: "sku",
  slug: "slug",
  categorySlug: "category_slug",
  status: "status",
  normalPrice: "price",
  discountEnabled: "discount",
  discountType: "discount",
  discountValue: "discount",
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
  // Field API lama: price = harga jual aktif, compare_at_price = harga normal/coret.
  const hasDiscount = product.compare_at_price > product.price && product.price > 0;
  const normalPrice = hasDiscount ? product.compare_at_price : product.price;
  return {
    name: product.name,
    sku: product.sku,
    slug: product.slug,
    categorySlug: product.category_slug || product.category?.slug || "",
    status: product.status,
    normalPrice: normalPrice > 0 ? String(normalPrice) : "",
    discountEnabled: hasDiscount,
    discountType: "nominal",
    discountValue: hasDiscount ? String(product.compare_at_price - product.price) : "",
    stockStatus: product.stock_status,
    isFeatured: product.is_featured,
    description: product.description,
    specifications: parseSpecifications(product.specifications ?? ""),
    imageUrl: product.image_url ?? "",
    sourceUrl: product.source_url ?? "",
  };
}

interface DiscountCalculation {
  normalPrice: number;
  discountAmount: number;
  discountPercent: number;
  finalPrice: number;
}

function parsePositivePrice(raw: string): number | null {
  const value = raw.trim();
  if (!/^\d+$/.test(value)) return null;
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  return amount;
}

/**
 * Menghitung diskon dari harga normal. Mengembalikan null bila input belum
 * berupa bilangan bulat valid atau perhitungannya melewati batas aman.
 */
function calculateDiscount(
  normalRaw: string,
  type: DiscountType,
  discountRaw: string,
): DiscountCalculation | null {
  const normalPrice = parsePositivePrice(normalRaw);
  if (normalPrice === null) return null;

  const raw = discountRaw.trim();
  if (!/^\d+$/.test(raw)) return null;
  const entered = Number(raw);
  if (!Number.isSafeInteger(entered)) return null;

  let discountAmount: number;
  let discountPercent: number;
  if (type === "percent") {
    const product = normalPrice * entered;
    if (!Number.isSafeInteger(product)) return null;
    discountAmount = Math.round(product / 100);
    discountPercent = entered;
  } else {
    const percentProduct = entered * 100;
    if (!Number.isSafeInteger(percentProduct)) return null;
    discountAmount = entered;
    discountPercent = Math.floor(percentProduct / normalPrice);
  }

  return {
    normalPrice,
    discountAmount,
    discountPercent,
    finalPrice: normalPrice - discountAmount,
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
  else if (slug.length > MAX_SLUG_LENGTH) {
    errors.slug = `Slug maksimal ${MAX_SLUG_LENGTH} karakter.`;
  }
  else if (!SLUG_PATTERN.test(slug)) {
    errors.slug = "Slug hanya boleh huruf kecil, angka, dan tanda hubung tunggal.";
  }

  const categorySlug = values.categorySlug.trim();
  if (!categorySlug) errors.category_slug = "Kategori utama wajib dipilih.";

  const normalRaw = values.normalPrice.trim();
  let normalPrice = 0;
  if (normalRaw === "") {
    errors.price = "Harga normal wajib diisi.";
  } else if (!/^\d+$/.test(normalRaw)) {
    errors.price = "Harga normal harus bilangan bulat lebih dari 0.";
  } else {
    normalPrice = Number(normalRaw);
    if (!Number.isSafeInteger(normalPrice)) {
      errors.price = "Harga normal terlalu besar.";
    } else if (normalPrice <= 0) {
      errors.price = "Harga normal harus lebih dari 0.";
    }
  }

  // Mapping kompatibel dengan API: price = harga jual aktif, compare_at_price = harga normal.
  let price = normalPrice;
  let compareAtPrice = 0;
  if (values.discountEnabled) {
    const discountRaw = values.discountValue.trim();
    if (discountRaw === "") {
      errors.discount = "Nilai diskon wajib diisi saat diskon aktif.";
    } else if (!/^\d+$/.test(discountRaw)) {
      errors.discount =
        values.discountType === "percent"
          ? "Persentase diskon harus bilangan bulat lebih dari 0."
          : "Nominal diskon harus bilangan bulat lebih dari 0.";
    } else if (!errors.price) {
      const calc = calculateDiscount(normalRaw, values.discountType, discountRaw);
      if (!calc) {
        errors.discount = "Nilai diskon terlalu besar.";
      } else if (calc.finalPrice <= 0) {
        errors.discount = "Harga setelah diskon harus lebih dari 0.";
      } else if (calc.finalPrice >= calc.normalPrice) {
        errors.discount = "Harga setelah diskon harus kurang dari harga normal.";
      } else {
        price = calc.finalPrice;
        compareAtPrice = calc.normalPrice;
      }
    }
  }

  const specifications = serializeSpecifications(values.specifications);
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
    product ? valuesFromProduct(product) : createEmptyForm(),
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [imageMode, setImageMode] = useState<ImageSourceMode>(() =>
    product?.image_url ? "url" : "upload",
  );
  const [selectedImage, setSelectedImage] = useState<{ name: string; size: number } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [slugAutoSync, setSlugAutoSync] = useState(
    () => mode === "new" || product?.status === "draft",
  );
  const uploadSeqRef = useRef(0);
  const localPreviewRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const slugInputRef = useRef<HTMLInputElement>(null);

  const previewSrc = localPreviewUrl ?? values.imageUrl.trim();
  useEffect(() => setPreviewFailed(false), [previewSrc]);
  useEffect(
    () => () => {
      uploadSeqRef.current += 1;
      if (localPreviewRef.current && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(localPreviewRef.current);
      }
      localPreviewRef.current = null;
    },
    [],
  );

  function clearLocalPreview() {
    const current = localPreviewRef.current;
    localPreviewRef.current = null;
    if (current && typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(current);
    }
    setLocalPreviewUrl(null);
  }

  async function handleImageFileChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = "";
    if (!file) return;

    const validationError = validateImageFile(file);
    if (validationError) {
      setUploadError(validationError);
      return;
    }

    const seq = ++uploadSeqRef.current;
    if (localPreviewRef.current && typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(localPreviewRef.current);
    }
    localPreviewRef.current = null;
    let previewUrl: string | null = null;
    if (typeof URL.createObjectURL === "function") {
      previewUrl = URL.createObjectURL(file);
      localPreviewRef.current = previewUrl;
    }
    setLocalPreviewUrl(previewUrl);
    setSelectedImage({ name: file.name, size: file.size });
    setUploadError(null);
    setUploading(true);
    setSuccess(null);
    setFormError(null);
    setFieldErrors((prev) => {
      if (!("image_url" in prev)) return prev;
      const next = { ...prev };
      delete next.image_url;
      return next;
    });

    try {
      const uploaded = await uploadAdminImage(file);
      if (seq !== uploadSeqRef.current) return;
      updateField("imageUrl", uploaded.url);
      clearLocalPreview();
    } catch (err) {
      if (seq !== uploadSeqRef.current) return;
      clearLocalPreview();
      setSelectedImage(null);
      if (err instanceof AdminApiError) {
        if (err.status === 401) {
          clearAdminUser();
          route("/admin/login", true);
          return;
        }
        const reason = err.fields.image ?? err.fields.file ?? err.message;
        setUploadError(`Gagal mengunggah gambar: ${reason}`);
      } else {
        setUploadError("Gagal mengunggah gambar. Periksa koneksi lalu coba lagi.");
      }
    } finally {
      if (seq === uploadSeqRef.current) setUploading(false);
    }
  }

  function handleImageUrlInput(value: string) {
    updateField("imageUrl", value);
    setSelectedImage(null);
    setUploadError(null);
  }

  const slugLocked = mode === "edit" && baseProduct !== null && baseProduct.status !== "draft";

  function updateField<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
    const errorKey = FIELD_ERROR_KEYS[key];
    const keysToClear = key === "normalPrice" && errorKey ? [errorKey, "discount"] : errorKey ? [errorKey] : [];
    if (keysToClear.length > 0) {
      setFieldErrors((prev) => {
        if (!keysToClear.some((item) => item in prev)) return prev;
        const next = { ...prev };
        for (const item of keysToClear) delete next[item];
        return next;
      });
    }
    setSuccess(null);
    setFormError(null);
    setDirty(true);
  }

  function handleNameInput(value: string) {
    updateField("name", value);
    if (slugAutoSync && !slugLocked) {
      updateField("slug", slugifyName(value));
    }
  }

  function handleSlugInput(value: string) {
    if (slugLocked) return;
    setSlugAutoSync(false);
    updateField("slug", value.toLowerCase());
  }

  function syncSlugFromName() {
    if (slugLocked) return;
    setSlugAutoSync(true);
    updateField("slug", slugifyName(values.name));
    slugInputRef.current?.focus();
  }

  function updateSpecifications(updater: (rows: SpecificationRow[]) => SpecificationRow[]) {
    setValues((prev) => ({ ...prev, specifications: updater(prev.specifications) }));
    setFieldErrors((prev) => {
      if (!("specifications" in prev)) return prev;
      const next = { ...prev };
      delete next.specifications;
      return next;
    });
    setSuccess(null);
    setFormError(null);
    setDirty(true);
  }

  function updateSpecificationRow(
    id: number,
    field: "label" | "value",
    text: string,
  ) {
    updateSpecifications((rows) =>
      rows.map((row) => (row.id === id ? { ...row, [field]: text } : row)),
    );
  }

  function addSpecificationRow() {
    updateSpecifications((rows) => [...rows, createSpecificationRow()]);
  }

  function removeSpecificationRow(id: number) {
    updateSpecifications((rows) => rows.filter((row) => row.id !== id));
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
    if (saving || uploading) return;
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
        setDirty(false);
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
          let target: string | null = null;
          if (key === "compare_at_price" || key === "discount") {
            target = "discount";
          } else if (key === "price") {
            target = values.discountEnabled ? "discount" : "price";
          } else if (SERVER_FIELD_KEYS.has(key)) {
            target = key;
          }
          if (target) knownErrors[target] = message;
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

  const showPreview = previewSrc !== "" && !previewFailed;
  const parsedNormalPrice = parsePositivePrice(values.normalPrice);
  const discountCalc = values.discountEnabled
    ? calculateDiscount(values.normalPrice, values.discountType, values.discountValue)
    : null;
  const discountValueLabel =
    values.discountType === "percent" ? "Persentase diskon (%)" : "Nominal diskon (Rp)";
  const hasActionError = formError !== null && !saving && !uploading;
  const actionStatus = uploading
    ? "Mengunggah gambar..."
    : saving
      ? "Menyimpan..."
      : hasActionError
        ? formError
        : success
          ? "Perubahan tersimpan."
          : dirty
            ? "Perubahan belum disimpan."
            : "";
  const actionStatusClass = [
    styles.formActionStatus,
    success && !saving && !uploading && !hasActionError
      ? styles.formActionStatusSaved
      : "",
    hasActionError ? styles.formActionStatusError : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div class={styles.formPage}>
      <Link
        href="/admin/products"
        class={`${styles.backLink} ${mode === "new" ? styles.backLinkCompact : ""}`}
      >
        ← Semua produk
      </Link>

      {mode === "new" ? (
        <div class={styles.pageHeaderSimple}>
          <h1 class={styles.pageTitle}>Tambah Produk</h1>
        </div>
      ) : (
        <div class={styles.pageHeader}>
          <div>
            <p class={styles.eyebrow}>Edit produk</p>
            <div class={styles.titleRow}>
              <h1 class={styles.pageTitle}>{baseProduct?.name || "Edit Produk"}</h1>
              {baseProduct ? <StatusBadge status={baseProduct.status} /> : null}
            </div>
            <p class={styles.pageLead}>
              Perbarui informasi produk, harga, status publikasi, dan medianya.
            </p>
          </div>
        </div>
      )}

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
                    handleNameInput((event.currentTarget as HTMLInputElement).value)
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
                <div class={styles.labelRow}>
                  <label class={styles.label} for="product-slug">
                    Slug <span class={styles.required}>*</span>
                  </label>
                  {!slugLocked && !slugAutoSync ? (
                    <button
                      type="button"
                      class={styles.slugSyncButton}
                      onClick={syncSlugFromName}
                    >
                      Sesuaikan dari nama
                    </button>
                  ) : null}
                </div>
                <input
                  ref={slugInputRef}
                  id="product-slug"
                  class={`${styles.input} ${slugLocked ? styles.inputLocked : ""}`}
                  type="text"
                  name="slug"
                  maxLength={MAX_SLUG_LENGTH}
                  value={values.slug}
                  disabled={slugLocked}
                  onInput={(event) =>
                    handleSlugInput((event.currentTarget as HTMLInputElement).value)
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
                    : slugAutoSync
                      ? "Diisi otomatis dari nama produk. Huruf kecil, angka, dan tanda hubung tunggal."
                      : "Diatur manual. Klik \"Sesuaikan dari nama\" untuk mengisi otomatis lagi."}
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
                <label class={styles.label} for="product-normal-price">
                  Harga normal (Rp) <span class={styles.required}>*</span>
                </label>
                <input
                  id="product-normal-price"
                  class={styles.input}
                  type="number"
                  name="normal_price"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  value={values.normalPrice}
                  onInput={(event) =>
                    updateField("normalPrice", (event.currentTarget as HTMLInputElement).value)
                  }
                  placeholder="0"
                  aria-invalid={fieldErrors.price ? "true" : undefined}
                  aria-describedby={
                    fieldErrors.price
                      ? "field-error-price product-normal-price-hint"
                      : "product-normal-price-hint"
                  }
                />
                <p class={styles.fieldHint} id="product-normal-price-hint">
                  Harga acuan sebelum diskon. Wajib lebih dari 0.
                </p>
                {fieldError("price")}
              </div>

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

            <div
              class={`${styles.discountBox} ${values.discountEnabled ? styles.discountBoxActive : ""}`}
            >
              <label class={styles.switchRow}>
                <input
                  id="product-discount-enabled"
                  class={styles.switchInput}
                  type="checkbox"
                  role="switch"
                  name="discount_enabled"
                  aria-label="Aktifkan diskon"
                  checked={values.discountEnabled}
                  onChange={(event) =>
                    updateField(
                      "discountEnabled",
                      (event.currentTarget as HTMLInputElement).checked,
                    )
                  }
                />
                <span class={styles.switchTrack} aria-hidden="true">
                  <span class={styles.switchThumb} />
                </span>
                <span class={styles.switchText}>
                  <span class={styles.switchLabel}>Aktifkan diskon</span>
                  <span class={styles.switchHint}>
                    Hitung harga jual otomatis dari harga normal.
                  </span>
                </span>
              </label>

              {values.discountEnabled ? (
                <div class={styles.discountBody}>
                  <div class={styles.formRow}>
                    <div class={styles.field}>
                      <label class={styles.label} for="product-discount-type">
                        Jenis diskon
                      </label>
                      <select
                        id="product-discount-type"
                        class={styles.selectInput}
                        name="discount_type"
                        value={values.discountType}
                        onChange={(event) =>
                          updateField(
                            "discountType",
                            (event.currentTarget as HTMLSelectElement).value as DiscountType,
                          )
                        }
                      >
                        <option value="nominal">Nominal (Rp)</option>
                        <option value="percent">Persen (%)</option>
                      </select>
                    </div>

                    <div class={styles.field}>
                      <label class={styles.label} for="product-discount-value">
                        {discountValueLabel} <span class={styles.required}>*</span>
                      </label>
                      <input
                        id="product-discount-value"
                        class={styles.input}
                        type="number"
                        name="discount_value"
                        min="0"
                        step="1"
                        inputMode="numeric"
                        value={values.discountValue}
                        onInput={(event) =>
                          updateField(
                            "discountValue",
                            (event.currentTarget as HTMLInputElement).value,
                          )
                        }
                        placeholder={values.discountType === "percent" ? "10" : "0"}
                        aria-invalid={fieldErrors.discount ? "true" : undefined}
                        aria-describedby={
                          fieldErrors.discount
                            ? "field-error-discount product-discount-value-hint"
                            : "product-discount-value-hint"
                        }
                      />
                      <p class={styles.fieldHint} id="product-discount-value-hint">
                        {values.discountType === "percent"
                          ? "Bilangan bulat. Harga setelah diskon harus lebih dari 0."
                          : "Potongan dalam Rupiah. Harus lebih kecil dari harga normal."}
                      </p>
                      {fieldError("discount")}
                    </div>
                  </div>

                  <dl class={styles.discountSummary} aria-live="polite">
                    <div class={styles.discountSummaryItem}>
                      <dt>Nominal diskon</dt>
                      <dd>{discountCalc ? formatRupiah(discountCalc.discountAmount) : "—"}</dd>
                    </div>
                    <div class={styles.discountSummaryItem}>
                      <dt>Persentase diskon</dt>
                      <dd>{discountCalc ? `${discountCalc.discountPercent}%` : "—"}</dd>
                    </div>
                    <div
                      class={`${styles.discountSummaryItem} ${styles.discountSummaryFinal}`}
                    >
                      <dt>Harga setelah diskon</dt>
                      <dd>{discountCalc ? formatRupiah(discountCalc.finalPrice) : "—"}</dd>
                    </div>
                  </dl>
                </div>
              ) : (
                <p class={styles.discountOffHint}>
                  {parsedNormalPrice !== null
                    ? `Harga jual = ${formatRupiah(parsedNormalPrice)} dan tidak ada diskon.`
                    : "Harga jual sama dengan harga normal dan tidak ada diskon."}
                </p>
              )}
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
                rows={4}
                value={values.description}
                onInput={(event) =>
                  updateField("description", (event.currentTarget as HTMLTextAreaElement).value)
                }
                placeholder="Deskripsi singkat produk, bahan, dan keunggulannya."
              />
            </div>

            <fieldset class={styles.specFieldset}>
              <legend class={styles.label}>Spesifikasi</legend>
              {values.specifications.length > 0 ? (
                <>
                  <div class={styles.specHeader} aria-hidden="true">
                    <span>Label</span>
                    <span>Nilai</span>
                    <span />
                  </div>
                  <div class={styles.specList}>
                    {values.specifications.map((row, index) => {
                      const position = index + 1;
                      return (
                        <div class={styles.specRow} key={row.id}>
                          <input
                            type="text"
                            class={styles.input}
                            name={`specification_label_${position}`}
                            value={row.label}
                            maxLength={MAX_SPECIFICATIONS}
                            onInput={(event) =>
                              updateSpecificationRow(
                                row.id,
                                "label",
                                (event.currentTarget as HTMLInputElement).value,
                              )
                            }
                            placeholder="Contoh: Bahan"
                            aria-label={`Label spesifikasi ${position}`}
                            aria-invalid={fieldErrors.specifications ? "true" : undefined}
                            aria-describedby={
                              fieldErrors.specifications
                                ? "field-error-specifications product-specifications-hint"
                                : "product-specifications-hint"
                            }
                          />
                          <input
                            type="text"
                            class={styles.input}
                            name={`specification_value_${position}`}
                            value={row.value}
                            maxLength={MAX_SPECIFICATIONS}
                            onInput={(event) =>
                              updateSpecificationRow(
                                row.id,
                                "value",
                                (event.currentTarget as HTMLInputElement).value,
                              )
                            }
                            placeholder="Contoh: Kulit sapi full-grain"
                            aria-label={`Nilai spesifikasi ${position}`}
                            aria-invalid={fieldErrors.specifications ? "true" : undefined}
                            aria-describedby={
                              fieldErrors.specifications
                                ? "field-error-specifications product-specifications-hint"
                                : "product-specifications-hint"
                            }
                          />
                          <button
                            type="button"
                            class={styles.specRemoveButton}
                            onClick={() => removeSpecificationRow(row.id)}
                            aria-label={`Hapus spesifikasi ${position}`}
                          >
                            Hapus
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p class={styles.specEmpty}>
                  Belum ada spesifikasi. Tambahkan baris untuk menulis label dan nilai.
                </p>
              )}
              <button
                type="button"
                class={styles.specAddButton}
                onClick={addSpecificationRow}
              >
                + Tambah baris
              </button>
              <p class={styles.fieldHint} id="product-specifications-hint">
                Setiap baris disimpan dalam format "Label: Nilai". Maksimal{" "}
                {MAX_SPECIFICATIONS} karakter total.
              </p>
              {fieldError("specifications")}
            </fieldset>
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

            <div class={styles.mediaTabs} role="tablist" aria-label="Sumber gambar">
              <button
                type="button"
                role="tab"
                id="media-tab-upload"
                aria-selected={imageMode === "upload"}
                aria-controls="media-panel-upload"
                tabIndex={imageMode === "upload" ? 0 : -1}
                class={`${styles.mediaTab} ${imageMode === "upload" ? styles.mediaTabActive : ""}`}
                onClick={() => setImageMode("upload")}
                disabled={uploading}
              >
                Upload dari perangkat
              </button>
              <button
                type="button"
                role="tab"
                id="media-tab-url"
                aria-selected={imageMode === "url"}
                aria-controls="media-panel-url"
                tabIndex={imageMode === "url" ? 0 : -1}
                class={`${styles.mediaTab} ${imageMode === "url" ? styles.mediaTabActive : ""}`}
                onClick={() => setImageMode("url")}
                disabled={uploading}
              >
                URL / path
              </button>
            </div>

            {imageMode === "upload" ? (
              <div
                id="media-panel-upload"
                role="tabpanel"
                aria-labelledby="media-tab-upload"
                class={styles.mediaPanel}
              >
                <input
                  ref={fileInputRef}
                  id="product-image-file"
                  class={styles.fileInput}
                  type="file"
                  name="image_file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageFileChange}
                  disabled={uploading}
                  tabIndex={-1}
                />
                <button
                  type="button"
                  class={`${styles.uploadDropzone} ${uploading ? styles.uploadDropzoneBusy : ""}`}
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  aria-describedby={
                    uploadError
                      ? "product-image-upload-hint field-error-image-upload"
                      : "product-image-upload-hint"
                  }
                  aria-invalid={uploadError ? "true" : undefined}
                >
                  <span class={styles.uploadTitle}>
                    {uploading
                      ? "Mengunggah gambar..."
                      : selectedImage
                        ? "Ganti gambar dari perangkat"
                        : "Pilih gambar dari perangkat"}
                  </span>
                  <span class={styles.uploadHint} id="product-image-upload-hint">
                    JPG, PNG, atau WebP. Maksimal 5 MB.
                  </span>
                </button>
                {selectedImage ? (
                  <p class={styles.uploadFileMeta}>
                    {selectedImage.name} · {formatFileSize(selectedImage.size)}
                  </p>
                ) : null}
                {uploadError ? (
                  <p class={styles.fieldError} id="field-error-image-upload" role="alert">
                    {uploadError}
                  </p>
                ) : null}
              </div>
            ) : (
              <div
                id="media-panel-url"
                role="tabpanel"
                aria-labelledby="media-tab-url"
                class={styles.mediaPanel}
              >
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
                      handleImageUrlInput((event.currentTarget as HTMLInputElement).value)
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
                    Gunakan URL https yang valid atau path lokal yang diawali /. Maksimal 2048
                    karakter.
                  </p>
                </div>
              </div>
            )}
            {fieldError("image_url")}

            <div class={styles.mediaPreview}>
              {showPreview ? (
                <img
                  src={previewSrc}
                  alt="Pratinjau gambar produk"
                  onError={() => setPreviewFailed(true)}
                />
              ) : (
                <span class={styles.mediaPreviewEmpty}>
                  {previewFailed
                    ? "Gambar tidak dapat dimuat. Periksa kembali URL atau unggah ulang gambar."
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
          <div class={styles.formActionButtons}>
            <Link
              href="/admin/products"
              class={`${styles.btnOutline} ${styles.formActionButton}`}
            >
              Batal
            </Link>
            <button
              type="submit"
              class={`${styles.btnPrimary} ${styles.formActionButton}`}
              disabled={saving || uploading}
            >
              {saving
                ? "Menyimpan..."
                : uploading
                  ? "Mengunggah gambar..."
                  : mode === "new"
                    ? "Simpan Produk"
                    : "Simpan Perubahan"}
            </button>
          </div>
          <p class={actionStatusClass} role="status" aria-live="polite">
            {actionStatus}
          </p>
        </div>
      </form>
    </div>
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
