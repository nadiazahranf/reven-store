import { useEffect, useState } from "preact/hooks";
import { Link } from "@/components/link";
import { ApiError, fetchProduct, type ProductDetail } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { useDocumentMeta } from "@/lib/seo";
import { excerpt, formatDate, formatRupiah } from "@/lib/format";
import { addToCart } from "@/state/cart";
import { productWhatsAppUrl } from "@/lib/whatsapp";
import { Price } from "@/components/price";
import { StockBadge } from "@/components/badge";
import { ProductGallery } from "@/components/product-gallery";
import { ProductGrid } from "@/components/product-card";
import { ProductDetailSkeleton } from "@/components/skeleton";
import { EmptyState } from "@/components/empty-state";
import layout from "@/styles/routes.module.css";
import ui from "@/styles/components.module.css";

interface ProductProps {
  slug?: string;
}

/** Halaman detail produk: /produk/:slug. */
export function Product({ slug }: ProductProps) {
  const [reload, setReload] = useState(0);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  const state = useAsync(
    (signal) => (slug ? fetchProduct(slug, signal) : Promise.reject(new ApiError("not_found", "Produk tidak ditemukan", 404))),
    [slug, reload],
  );

  const product: ProductDetail | null = state.status === "ready" ? state.data.data : null;

  useEffect(() => setQty(1), [slug]);
  useEffect(() => setAdded(false), [slug]);

  useDocumentMeta(
    product ? product.name : "Detail Produk",
    product ? excerpt(product.description, 155) : undefined,
  );

  // Structured data produk untuk mesin pencari (CSR).
  useEffect(() => {
    if (!product) return;
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.id = "product-jsonld";
    script.text = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      sku: product.sku,
      description: product.description,
      image: product.image_url,
      brand: { "@type": "Brand", name: "Reven Leather" },
      offers: {
        "@type": "Offer",
        priceCurrency: "IDR",
        price: product.price,
        availability:
          product.stock_status === "in_stock"
            ? "https://schema.org/InStock"
            : "https://schema.org/OutOfStock",
        url: window.location.href,
      },
    });
    document.head.appendChild(script);
    return () => {
      document.getElementById("product-jsonld")?.remove();
    };
  }, [product]);

  if (state.status === "loading") {
    return (
      <div class="container">
        <ProductDetailSkeleton />
      </div>
    );
  }

  if (state.status === "error") {
    const notFound = state.error instanceof ApiError && state.error.code === "not_found";
    return (
      <div class="container">
        <div class={layout.pageHead}>
          <EmptyState
            title={notFound ? "Produk tidak ditemukan" : "Gagal memuat produk"}
            text={
              notFound
                ? "Mungkin produk sudah diganti atau tautannya salah. Lihat koleksi lain di katalog."
                : "Terjadi kendala saat mengambil data produk. Coba lagi sebentar."
            }
            actionHref="/produk"
            actionLabel="Lihat katalog"
          >
            {!notFound && (
              <button type="button" class="btn btnPrimary" onClick={() => setReload((n) => n + 1)}>
                Coba lagi
              </button>
            )}
          </EmptyState>
        </div>
      </div>
    );
  }

  if (!product) return null;

  const savings = product.compare_at_price - product.price;
  const soldOut = product.stock_status === "out_of_stock";

  function add() {
    addToCart(
      {
        slug: product!.slug,
        name: product!.name,
        price: product!.price,
        image_url: product!.image_url,
      },
      qty,
    );
    setAdded(true);
  }

  return (
    <div class="container">
      <nav class={ui.breadcrumb} aria-label="Breadcrumb">
        <Link href="/">Beranda</Link>
        <span aria-hidden="true">/</span>
        <Link href="/produk">Katalog</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/kategori/${product.category.slug}`}>{product.category.name}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{product.name}</span>
      </nav>

      <div class={layout.productLayout}>
        <div class={layout.productMedia}>
          <ProductGallery name={product.name} image={product.image_url} />
        </div>

        <div class={layout.productInfo}>
          <p class={layout.productCategory}>{product.category.name}</p>
          <h1 class={layout.productTitle}>{product.name}</h1>

          <div class={layout.productPriceRow}>
            <Price value={product.price} compareAt={product.compare_at_price} size="large" />
            <StockBadge status={product.stock_status} />
          </div>

          {savings > 0 && (
            <p class={layout.notice}>
              Hemat {formatRupiah(savings)} ({product.discount_percent}%) dari harga normal.
            </p>
          )}

          <p class={layout.productDesc}>{product.description}</p>

          <div class={layout.productActions}>
            <div class={ui.qty}>
              <button
                type="button"
                class={ui.qtyButton}
                aria-label="Kurangi jumlah"
                disabled={qty <= 1}
                onClick={() => setQty((n) => Math.max(1, n - 1))}
              >
                −
              </button>
              <span class={ui.qtyValue} aria-live="polite">
                {qty}
              </span>
              <button
                type="button"
                class={ui.qtyButton}
                aria-label="Tambah jumlah"
                disabled={qty >= 20}
                onClick={() => setQty((n) => Math.min(20, n + 1))}
              >
                +
              </button>
            </div>

            <button type="button" class="btn btnPrimary" onClick={add} disabled={soldOut}>
              {soldOut ? "Stok habis" : "Tambah ke keranjang"}
            </button>

            <a
              class={`btn btnOutline ${layout.waAction}`}
              href={productWhatsAppUrl(product.name, product.price, qty)}
              target="_blank"
              rel="noopener noreferrer"
            >
              Tanya via WhatsApp
            </a>
          </div>

          <p class="sr-only" aria-live="polite">
            {added ? `${product.name} ditambahkan ke keranjang.` : ""}
          </p>
          {added && (
            <p class={layout.addedNote}>
              Ditambahkan ke keranjang. <Link href="/keranjang">Lihat keranjang</Link>
            </p>
          )}

          <section class={layout.materialPanel} aria-labelledby="material-title">
            <h2 id="material-title" class={layout.materialTitle}>
              Material &amp; perawatan
            </h2>
            <dl class={layout.materialList}>
              <div class={layout.materialRow}>
                <dt>Material</dt>
                <dd>Kulit sapi full-grain pilihan, bukan kulit sintetis.</dd>
              </div>
              <div class={layout.materialRow}>
                <dt>Konstruksi</dt>
                <dd>Dipotong dan dijahit tangan di atelier Malang.</dd>
              </div>
              <div class={layout.materialRow}>
                <dt>Karakter</dt>
                <dd>Patina alami; warna dan kilau menua bersama pemakaian.</dd>
              </div>
              <div class={layout.materialRow}>
                <dt>Perawatan</dt>
                <dd>Lap dengan kain kering, hindari air berlebih, simpan di tempat teduh.</dd>
              </div>
            </dl>
          </section>

          <dl class={layout.metaList}>
            {product.sku && (
              <div class={layout.metaRow}>
                <dt>SKU</dt>
                <dd>{product.sku}</dd>
              </div>
            )}
            <div class={layout.metaRow}>
              <dt>Kategori</dt>
              <dd>
                <Link href={`/kategori/${product.category.slug}`}>{product.category.name}</Link>
              </dd>
            </div>
            {product.updated_at && (
              <div class={layout.metaRow}>
                <dt>Diperbarui</dt>
                <dd>{formatDate(product.updated_at)}</dd>
              </div>
            )}
            <div class={layout.metaRow}>
              <dt>Pengiriman</dt>
              <dd>Dihitung oleh CS sesuai alamat</dd>
            </div>
          </dl>

          <p class={layout.finePrint}>
            Produk handmade: warna dan serat kulit dapat sedikit berbeda antar unit. Butuh bantuan
            ukuran? <Link href="/cara-order">Baca cara order</Link>.
          </p>
        </div>
      </div>

      {product.related.length > 0 && (
        <section class={layout.section} aria-labelledby="terkait-title">
          <div class={layout.sectionHead}>
            <div>
              <h2 id="terkait-title" class={layout.sectionTitle}>
                Masih dari {product.category.name}
              </h2>
              <p class={layout.sectionLead}>Model lain yang mungkin Anda suka.</p>
            </div>
            <Link href={`/kategori/${product.category.slug}`} class={layout.sectionLink}>
              Lihat kategori
            </Link>
          </div>
          <ProductGrid products={product.related} categoryName={product.category.name} />
        </section>
      )}
    </div>
  );
}
