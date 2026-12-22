import { useEffect, useRef, useState } from "preact/hooks";
import { Link } from "@/components/link";
import { fetchCategories, fetchProducts } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { useDocumentMeta } from "@/lib/seo";
import { imageUrl } from "@/lib/format";
import { ProductGrid, type CardProduct } from "@/components/product-card";
import { ProductGridSkeleton } from "@/components/skeleton";
import { EmptyState } from "@/components/empty-state";
import { addToCart } from "@/state/cart";
import { STORE_ADDRESS } from "@/lib/whatsapp";
import styles from "@/styles/routes.module.css";

type TrustIconName = "tag" | "shield" | "pin" | "box";

const TRUST: { icon: TrustIconName; title: string; text: string }[] = [
  {
    icon: "tag",
    title: "100% Kulit Sapi Asli",
    text: "Full-grain pilihan, bukan bahan sintetis.",
  },
  {
    icon: "shield",
    title: "Garansi Jahitan",
    text: "Pendampingan perbaikan langsung dari workshop.",
  },
  {
    icon: "pin",
    title: "Buatan Malang",
    text: "Dijahit teliti dengan kontrol kualitas satu per satu.",
  },
  {
    icon: "box",
    title: "Pengiriman Seluruh Indonesia",
    text: "Kemasan rapi dan aman sampai tujuan.",
  },
];

const CATEGORY_CURATION = [
  {
    slug: "tas-slingbag",
    label: "Tas Selempang",
    note: "Ringan, praktis, siap menemani hari.",
  },
  {
    slug: "dompet",
    label: "Dompet Kulit",
    note: "Ringkas dengan karakter kulit yang kuat.",
  },
  {
    slug: "backpack",
    label: "Ransel & Kerja",
    note: "Ruang terstruktur untuk mobilitas harian.",
  },
  {
    slug: "totebag",
    label: "Tote Bag",
    note: "Luas, tenang, dibuat untuk jangka panjang.",
  },
  {
    slug: "aksesories",
    label: "Aksesoris",
    note: "Detail kecil yang menyelesaikan gaya.",
  },
];

const WORKSHOP_POINTS: { number: string; title: string; text: string; meta?: string }[] = [
  {
    number: "01",
    title: "Konsultasi & ukuran",
    text: "Tanya kecocokan model atau warna lewat WhatsApp CS.",
  },
  {
    number: "02",
    title: "Pembayaran fleksibel",
    text: "Transfer bank, e-wallet, atau metode yang tersedia saat checkout.",
  },
  {
    number: "03",
    title: "Pengiriman Bululawang",
    text: "Dikemas dan diperiksa sebelum dikirim ke seluruh Indonesia.",
    meta: STORE_ADDRESS,
  },
];

const TESTIMONIALS = [
  {
    quote:
      "Jahitannya rapi dan kulitnya makin lentur setelah dipakai setahun. Ukuran dompetnya pas di saku depan.",
    name: "Nadia R.",
    meta: "Jakarta · Dompet kulit",
  },
  {
    quote:
      "Ukuran slingbag-nya cukup untuk bawa barang kerja harian. Konsultasi ukuran lewat WhatsApp juga cepat dibalas.",
    name: "Bagas P.",
    meta: "Surabaya · Tas selempang",
  },
  {
    quote:
      "Ranselnya kokoh, warna kulitnya tenang, dan pengemasannya rapi saat sampai di Bandung.",
    name: "Ayu L.",
    meta: "Bandung · Ransel & kerja",
  },
];

type TabKey = "all" | "tas" | "dompet" | "ransel" | "aksesoris";

const TABS: { key: TabKey; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "tas", label: "Tas" },
  { key: "dompet", label: "Dompet" },
  { key: "ransel", label: "Ransel" },
  { key: "aksesoris", label: "Aksesoris" },
];

const TAB_CATEGORIES: Record<Exclude<TabKey, "all">, string[]> = {
  tas: ["tas-slingbag", "handbag", "waistbag", "totebag"],
  dompet: ["dompet"],
  ransel: ["backpack"],
  aksesoris: ["aksesories", "ikat-pinggang", "grafir-nama", "sleeve"],
};

interface ShowcaseCategory {
  slug: string;
  label: string;
  note: string;
  count: number;
  image_url?: string;
  image_alt?: string;
}

/**
 * Sebar kategori pada 8 produk pertama tab "Semua": ambil dari bucket kategori terbanyak,
 * larang tiga kategori sama berurutan, dan saat seri utamakan kategori berbeda dari
 * sebelumnya. Urutan bucket mengikuti kemunculan pertama (produk terbaru). Data sumber
 * serta urutan filter tab lain tidak diubah.
 */
function spreadFeatured<T extends { category: { slug: string } }>(products: T[]): T[] {
  const buckets = new Map<string, T[]>();
  for (const product of products) {
    const bucket = buckets.get(product.category.slug);
    if (bucket) bucket.push(product);
    else buckets.set(product.category.slug, [product]);
  }
  const order = [...buckets.keys()];
  const result: T[] = [];
  let lastSlug = "";
  let run = 0;

  while (result.length < products.length) {
    const remaining = (slug: string) => buckets.get(slug)?.length ?? 0;
    const candidates = order.filter((slug) => remaining(slug) > 0);
    candidates.sort((a, b) => {
      const aBlocked = a === lastSlug && run >= 2 ? 1 : 0;
      const bBlocked = b === lastSlug && run >= 2 ? 1 : 0;
      if (aBlocked !== bBlocked) return aBlocked - bBlocked;
      const countDiff = remaining(b) - remaining(a);
      if (countDiff !== 0) return countDiff;
      const aPrev = a === lastSlug ? 1 : 0;
      const bPrev = b === lastSlug ? 1 : 0;
      if (aPrev !== bPrev) return aPrev - bPrev;
      return order.indexOf(a) - order.indexOf(b);
    });
    const slug = candidates[0];
    const bucket = buckets.get(slug);
    const next = bucket?.shift();
    if (!next) break;
    result.push(next);
    run = slug === lastSlug ? run + 1 : 1;
    lastSlug = slug;
  }

  return result;
}

/**
 * Reveal halus khusus Beranda: elemen [data-reveal] dan blok [data-editorial] mulai dari
 * state tersembunyi lalu di-reveal sekali saat benar-benar isIntersecting di viewport.
 * Fallback statis hanya dipakai untuk reduced motion atau browser tanpa IntersectionObserver.
 */
function useHomeReveal(rootRef: { current: HTMLDivElement | null }) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const nodes = Array.from(
      root.querySelectorAll<HTMLElement>("[data-reveal], [data-editorial], [data-workshop]"),
    );
    if (nodes.length === 0) return;

    const revealAll = () => {
      nodes.forEach((node) => node.setAttribute("data-revealed", "true"));
    };

    const reduceMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduceMotion || typeof IntersectionObserver === "undefined") {
      revealAll();
      return;
    }

    const observers: IntersectionObserver[] = [];
    let stopFastScrollFallback: (() => void) | null = null;
    const startObserving = () => {
      // Scroll Beranda berjalan di viewport dokumen (html/body overflow: visible),
      // jadi root observer adalah viewport (null), bukan wrapper internal.
      const rootMargin = "0px 0px -8% 0px";
      const baseThreshold = 0.12;
      const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 1;

      // Kelompokkan per threshold agar elemen normal memakai 0.12, sementara elemen
      // sangat tinggi (grid produk di layar pendek) tetap mencapai ambang saat masuk layar.
      const groups = new Map<number, HTMLElement[]>();
      nodes.forEach((node) => {
        const height = node.getBoundingClientRect().height || 1;
        const reachableRatio = (viewportHeight * 0.15) / height;
        const threshold = Math.min(
          baseThreshold,
          Math.max(0.02, Math.round(reachableRatio * 1000) / 1000),
        );
        const group = groups.get(threshold);
        if (group) group.push(node);
        else groups.set(threshold, [node]);
      });

      groups.forEach((groupNodes, threshold) => {
        const observer = new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (!entry.isIntersecting) return;
              entry.target.setAttribute("data-revealed", "true");
              observer.unobserve(entry.target);
            });
          },
          { root: null, rootMargin, threshold },
        );
        groupNodes.forEach((node) => observer.observe(node));
        observers.push(observer);
      });

      // Fallback ringan bila scroll sangat cepat melewati callback observer.
      // Hanya elemen yang benar-benar sudah berada di viewport yang di-reveal.
      let frame = 0;
      const revealVisible = () => {
        frame = 0;
        const viewportH = window.innerHeight || document.documentElement.clientHeight;
        nodes.forEach((node) => {
          if (node.getAttribute("data-revealed") === "true") return;
          const rect = node.getBoundingClientRect();
          if (rect.top < viewportH && rect.bottom > 0) {
            node.setAttribute("data-revealed", "true");
          }
        });
      };
      const schedule = () => {
        if (frame) return;
        frame = window.requestAnimationFrame(revealVisible);
      };
      window.addEventListener("scroll", schedule, { passive: true });
      window.addEventListener("resize", schedule, { passive: true });
      stopFastScrollFallback = () => {
        window.removeEventListener("scroll", schedule);
        window.removeEventListener("resize", schedule);
        if (frame) window.cancelAnimationFrame(frame);
      };
    };

    // Saat kembali dari Katalog/Keranjang, router melakukan smooth scroll ke atas.
    // Tunggu posisi scroll stabil dulu agar elemen yang dilewati saat reset tidak ikut ter-reveal.
    let stopWaiting: (() => void) | null = null;
    if (window.scrollY > 0) {
      let lastY = window.scrollY;
      let settleTimer = 0;
      let maxTimer = 0;
      let started = false;
      const finish = () => {
        if (started) return;
        started = true;
        window.removeEventListener("scroll", onScroll);
        window.clearTimeout(settleTimer);
        window.clearTimeout(maxTimer);
        startObserving();
      };
      const onScroll = () => {
        window.clearTimeout(settleTimer);
        if (Math.abs(window.scrollY - lastY) >= 1) lastY = window.scrollY;
        settleTimer = window.setTimeout(finish, 120);
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      settleTimer = window.setTimeout(finish, 120);
      maxTimer = window.setTimeout(finish, 900);
      stopWaiting = () => {
        window.removeEventListener("scroll", onScroll);
        window.clearTimeout(settleTimer);
        window.clearTimeout(maxTimer);
      };
    } else {
      startObserving();
    }

    // Cleanup saat pindah route; saat kembali ke Beranda komponen remount dan observer baru dipasang.
    return () => {
      stopWaiting?.();
      stopFastScrollFallback?.();
      observers.forEach((observer) => observer.disconnect());
    };
  }, [rootRef]);
}

/** Beranda: hero tenang, value strip, kategori, produk pilihan, cerita, workshop, testimoni. */
export function Home() {
  const [categoryReload, setCategoryReload] = useState(0);
  const [productReload, setProductReload] = useState(0);
  const [addedSlug, setAddedSlug] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("all");
  const pageRef = useRef<HTMLDivElement>(null);
  useHomeReveal(pageRef);

  useDocumentMeta(
    "Warisan Kerajinan Kulit Asli",
    "Tas, dompet, ransel, dan aksesoris kulit sapi asli buatan tangan di Malang. Warisan kerajinan kulit Indonesia.",
  );

  const categories = useAsync(async (signal) => {
    const categoryRes = await fetchCategories(signal);
    const cards = await Promise.all(
      CATEGORY_CURATION.map(async (curation): Promise<ShowcaseCategory | null> => {
        const category = categoryRes.data.find((item) => item.slug === curation.slug);
        if (!category) return null;

        const visual = await fetchProducts(
          { category: curation.slug, sort: "newest", page_size: 1 },
          signal,
        )
          .then((res) => res.data.find((item) => item.image_url))
          .catch(() => undefined);

        return {
          slug: category.slug,
          label: curation.label,
          note: curation.note,
          count: category.product_count,
          image_url: visual?.image_url,
          image_alt: visual?.name,
        };
      }),
    );

    return cards.filter((card): card is ShowcaseCategory => card !== null);
  }, [categoryReload]);

  const featured = useAsync(
    (signal) => fetchProducts({ sort: "newest", page_size: 24 }, signal),
    [productReload],
  );

  const products = featured.status === "ready" ? featured.data.data : [];
  const imageProducts = products.filter((product) => product.image_url);
  const heroProduct = imageProducts[0];
  const workshopImage = imageProducts[1] ?? heroProduct;

  const filtered =
    tab === "all"
      ? products
      : products.filter((product) => TAB_CATEGORIES[tab].includes(product.category.slug));
  const picked = filtered.slice(0, 8);
  const visibleProducts = tab === "all" ? spreadFeatured(picked) : picked;

  useEffect(() => {
    if (!addedSlug) return;
    const timer = window.setTimeout(() => setAddedSlug(null), 2400);
    return () => window.clearTimeout(timer);
  }, [addedSlug]);

  function quickAdd(product: CardProduct) {
    if (product.stock_status === "out_of_stock") return;
    addToCart(
      {
        slug: product.slug,
        name: product.name,
        price: product.price,
        image_url: product.image_url,
      },
      1,
    );
    setAddedSlug(product.slug);
  }

  return (
    <div ref={pageRef} class={styles.homePage}>
      <section class={styles.hero} aria-labelledby="hero-title">
        <div class={styles.heroVisual} aria-hidden="true">
          <img
            class={styles.heroMedia}
            src="/hero/workshop-hero.jpg"
            alt=""
            width={1920}
            height={1080}
            loading="eager"
            decoding="async"
            fetchpriority="high"
          />
        </div>
        <div class={styles.heroOverlay} aria-hidden="true" />

        <div class={`container ${styles.heroInner}`}>
          <div class={styles.heroCopy}>
            <p class={styles.heroEyebrow}>Atelier Kulit Asli · Malang</p>
            <h1 id="hero-title" class={styles.heroTitle}>
              Tas dan dompet kulit sapi asli, dibuat tenang untuk pemakaian harian.
            </h1>
            <p class={styles.heroLead}>
              Warisan Kerajinan Kulit Asli Indonesia. Diproduksi langsung oleh pengrajin kami di
              Bululawang, Malang dari kulit full-grain pilihan yang lentur, awet, dan semakin
              nyaman seiring waktu.
            </p>
            <div class={styles.heroActions}>
              <Link href="/produk" class={`btn ${styles.heroCta}`}>
                Lihat Koleksi
              </Link>
              <Link href="/cara-order" class={styles.heroTextLink}>
                Cara Order &amp; Konsultasi
                <span class={styles.heroArrow} aria-hidden="true">
                  →
                </span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section class={styles.trustStrip} aria-label="Keunggulan Reven Leather">
        <div class={`container ${styles.trustGrid}`}>
          {TRUST.map((item) => (
            <div key={item.title} class={styles.trustItem}>
              <div class={styles.trustHead}>
                <span class={styles.trustIcon} aria-hidden="true">
                  <TrustIcon name={item.icon} />
                </span>
                <strong>{item.title}</strong>
              </div>
              <span class={styles.trustText}>{item.text}</span>
            </div>
          ))}
        </div>
      </section>

      <section class={`container ${styles.homeSection} ${styles.categorySection}`} aria-labelledby="kategori-title">
        <div class={styles.homeSectionHead} data-reveal>
          <div>
            <p class={styles.homeSectionEyebrow}>Kategori</p>
            <h2 id="kategori-title" class={styles.homeSectionTitle}>
              Lima siluet utama.
            </h2>
          </div>
          <Link href="/produk" class={styles.homeSectionLink}>
            Lihat semua produk
          </Link>
        </div>

        <div data-reveal>
          {categories.status === "loading" && (
            <div class={styles.categoryStrip} aria-hidden="true">
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} class={`${styles.categoryCard} ${styles.categorySkeleton}`} />
              ))}
            </div>
          )}

          {categories.status === "error" && (
            <EmptyState
              title="Koleksi belum bisa dimuat"
              text="Server sedang tidak merespons. Coba lagi atau langsung buka katalog."
            >
              <button type="button" class="btn btnPrimary" onClick={() => setCategoryReload((n) => n + 1)}>
                Coba lagi
              </button>
            </EmptyState>
          )}

          {categories.status === "ready" &&
            (categories.data.length > 0 ? (
              <div class={styles.categoryStrip}>
                {categories.data.map((category) => (
                  <Link
                    key={category.slug}
                    href={`/kategori/${category.slug}`}
                    class={styles.categoryCard}
                    aria-label={`${category.label}, ${category.count} produk`}
                  >
                    <div class={styles.categoryMedia}>
                      {category.image_url ? (
                        <img
                          class={styles.categoryImg}
                          src={imageUrl(category.image_url, 600)}
                          alt={category.image_alt ?? `Koleksi ${category.label}`}
                          width={600}
                          height={750}
                          loading="lazy"
                          decoding="async"
                        />
                      ) : (
                        <span class={styles.categoryMediaFallback} aria-hidden="true">
                          REVEN
                        </span>
                      )}
                    </div>
                    <span class={styles.categoryName}>{category.label}</span>
                    <span class={styles.categoryCount}>{category.count} produk</span>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState
                title="Kategori belum tersedia"
                text="Koleksi sedang diperbarui. Sementara itu, lihat seluruh produk di katalog."
                actionHref="/produk"
                actionLabel="Buka katalog"
              />
            ))}
        </div>
      </section>

      <section class={styles.productBand} aria-labelledby="produk-title">
        <div class={`container ${styles.productSection}`}>
          <div class={styles.productHead} data-reveal>
            <div>
              <p class={styles.homeSectionEyebrow}>Katalog</p>
              <h2 id="produk-title" class={styles.homeSectionTitle}>
                Produk pilihan.
              </h2>
            </div>

            <div class={styles.productTabs} role="group" aria-label="Filter produk pilihan">
              {TABS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  class={tab === item.key ? `${styles.tab} ${styles.tabActive}` : styles.tab}
                  aria-pressed={tab === item.key}
                  onClick={() => setTab(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <p class="sr-only" role="status" aria-live="polite">
            {addedSlug
              ? `${products.find((product) => product.slug === addedSlug)?.name ?? "Produk"} ditambahkan ke keranjang.`
              : ""}
          </p>

          <div data-reveal>
            {featured.status === "loading" && <ProductGridSkeleton count={8} />}

            {featured.status === "error" && (
              <EmptyState
                title="Katalog belum bisa dimuat"
                text="Server sedang tidak merespons. Coba muat ulang atau buka katalog."
              >
                <button type="button" class="btn btnPrimary" onClick={() => setProductReload((n) => n + 1)}>
                  Coba lagi
                </button>
              </EmptyState>
            )}

            {featured.status === "ready" &&
              (visibleProducts.length > 0 ? (
                <ProductGrid
                  products={visibleProducts}
                  onQuickAdd={quickAdd}
                  addedSlug={addedSlug}
                />
              ) : (
                <EmptyState
                  title="Belum ada produk di kategori ini"
                  text="Lihat seluruh koleksi untuk menemukan siluet lain yang sesuai."
                  actionHref="/produk"
                  actionLabel="Buka katalog"
                />
              ))}

            <div class={styles.homeSectionFoot}>
              <Link href="/produk?sort=newest" class={styles.homeSectionLink}>
                Semua produk
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section class={styles.editorialSection} aria-labelledby="editorial-title">
        <div class={`container ${styles.editorialInner}`} data-editorial>
          <h2 id="editorial-title" class={styles.editorialEyebrow}>
            Dari Bululawang
          </h2>
          <figure class={styles.editorialFigure}>
            <blockquote class={styles.editorialQuote}>
              “Kulit yang baik tidak perlu banyak diucapkan. Cukup dirawat, dipakai setiap hari, dan
              dibiarkan menua dengan jujur.”
            </blockquote>
            <figcaption class={styles.editorialCite}>
              Reven Leather · Pengrajin kulit Bululawang, Malang
            </figcaption>
          </figure>
          <p class={styles.editorialNote}>
            Di bengkel kecil kami di Bululawang, Kabupaten Malang, setiap potong kulit sapi dipilih,
            dijahit, dan diperiksa dengan tangan sebelum dikirim ke seluruh Indonesia.
          </p>
        </div>
      </section>

      <section class={styles.workshopSection} aria-labelledby="workshop-title">
        <div class={`container ${styles.workshopGrid}`} data-workshop>
          <div class={styles.workshopVisual}>
            {workshopImage ? (
              <img
                class={styles.workshopImage}
                src={imageUrl(workshopImage.image_url, 1200)}
                alt={workshopImage.name}
                width={1000}
                height={750}
                loading="lazy"
                decoding="async"
              />
            ) : (
              <div class={styles.workshopPlaceholder} aria-hidden="true">
                REVEN
              </div>
            )}
          </div>

          <div class={styles.workshopCopy}>
            <p class={styles.homeSectionEyebrow}>Material &amp; Workshop</p>
            <h2 id="workshop-title" class={styles.workshopTitle}>
              Kulit full-grain yang matang mengikuti pemakaian.
            </h2>
            <p class={styles.workshopLead}>
              Setiap produk Reven dibuat dari kulit sapi lokal tanpa lapisan penutup berlebihan.
              Seiring pemakaian, tekstur dan kilau alaminya berkembang secara bertahap membentuk
              patina yang unik.
            </p>

            <div class={styles.workshopPoints}>
              {WORKSHOP_POINTS.map((point) => (
                <div key={point.number} class={styles.workshopPoint}>
                  <span class={styles.workshopPointNo} aria-hidden="true">
                    {point.number}
                  </span>
                  <div class={styles.workshopPointBody}>
                    <p class={styles.workshopPointText}>
                      <strong>{point.title}:</strong> {point.text}
                    </p>
                    {point.meta && <span class={styles.workshopPointMeta}>{point.meta}</span>}
                  </div>
                </div>
              ))}
            </div>

            <Link href="/cara-order" class={styles.workshopLink}>
              Cara order &amp; konsultasi
            </Link>
          </div>
        </div>
      </section>

      <section id="testimoni" class={`container ${styles.testimonialSection}`} aria-labelledby="testimoni-title">
        <div class={styles.testimonialHead} data-reveal>
          <p class={styles.homeSectionEyebrow}>Ulasan Pelanggan</p>
          <h2 id="testimoni-title" class={styles.homeSectionTitle}>
            Cerita pemakaian.
          </h2>
        </div>

        <div class={styles.testimonialGrid} data-reveal>
          {TESTIMONIALS.map((item) => (
            <figure key={item.name} class={styles.testimonialCard}>
              <blockquote class={styles.testimonialQuote}>“{item.quote}”</blockquote>
              <figcaption class={styles.testimonialPerson}>
                <strong class={styles.testimonialName}>{item.name}</strong>
                <span class={styles.testimonialMeta}>{item.meta}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
    </div>
  );
}

function TrustIcon({ name }: { name: TrustIconName }) {
  const props = {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    "aria-hidden": true,
  };

  if (name === "tag") {
    return (
      <svg {...props}>
        <path
          d="M20 13.2 13.2 20a1.8 1.8 0 0 1-2.5 0L3.5 12.8V4h8.8l7.7 7.7a1.1 1.1 0 0 1 0 1.5Z"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linejoin="round"
        />
        <circle cx="8" cy="8.2" r="1.25" stroke="currentColor" stroke-width="1.5" />
      </svg>
    );
  }

  if (name === "shield") {
    return (
      <svg {...props}>
        <path
          d="M12 3.2 19 6v5.4c0 4.4-2.8 7.7-7 9.4-4.2-1.7-7-5-7-9.4V6l7-2.8Z"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linejoin="round"
        />
        <path
          d="m8.8 11.9 2.1 2.1 4.3-4.3"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    );
  }

  if (name === "pin") {
    return (
      <svg {...props}>
        <path
          d="M12 21s6.2-5.3 6.2-10.5a6.2 6.2 0 1 0-12.4 0C5.8 15.7 12 21 12 21Z"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linejoin="round"
        />
        <circle cx="12" cy="10.4" r="2.1" stroke="currentColor" stroke-width="1.5" />
      </svg>
    );
  }

  return (
    <svg {...props}>
      <path
        d="m12 3.5 7.5 4v9L12 20.5l-7.5-4v-9L12 3.5Z"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
      <path
        d="m4.8 7.7 7.2 3.9 7.2-3.9M12 11.6v8.6"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
    </svg>
  );
}
