import { useEffect, useRef, useState } from "preact/hooks";
import { route, useRouter } from "preact-router";
import { Link } from "@/components/link";
import { fetchCategories, type Category } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { cartCount } from "@/state/cart";
import styles from "@/styles/components.module.css";

interface CategoryGroupDef {
  title: string;
  slugs: readonly string[];
}

/** Dua kolom mega menu; urutan mengikuti kategori asli dari API. */
const CATEGORY_GROUPS: readonly CategoryGroupDef[] = [
  {
    title: "Tas & Perjalanan",
    slugs: ["tas-slingbag", "waistbag", "handbag", "backpack", "totebag", "sleeve"],
  },
  {
    title: "Dompet & Detail",
    slugs: ["dompet", "ikat-pinggang", "aksesories", "grafir-nama"],
  },
];

const HOVER_CLOSE_DELAY = 140;
const HEADER_SCROLL_THRESHOLD = 8;

/** Header situs: brand, navigasi utama dengan mega menu, aksi utilitas. */
export function Header() {
  const [{ url }] = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileCategoryOpen, setMobileCategoryOpen] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [scrolled, setScrolled] = useState(
    () => typeof window !== "undefined" && window.scrollY > HEADER_SCROLL_THRESHOLD,
  );

  const headerRef = useRef<HTMLElement>(null);
  const megaRef = useRef<HTMLDivElement>(null);
  const categoryButtonRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const hoverTimer = useRef<number | undefined>(undefined);
  const hoverOpenedAt = useRef(0);

  const categories = useAsync((signal) => fetchCategories(signal), []);

  const path = (url || "/").split("?")[0];
  const isHome = path === "/";
  const isProductsActive = path === "/produk" || path.startsWith("/produk/");
  const isCategoryActive = path.startsWith("/kategori/") || megaOpen;
  const isBlogActive = path === "/blog" || path.startsWith("/blog/");

  function clearHoverTimer() {
    if (hoverTimer.current !== undefined) {
      window.clearTimeout(hoverTimer.current);
      hoverTimer.current = undefined;
    }
  }

  function closeMega() {
    clearHoverTimer();
    hoverOpenedAt.current = 0;
    setMegaOpen(false);
  }

  function closeSearch() {
    setSearchOpen(false);
    setTerm("");
  }

  function closeMobileNav() {
    setMenuOpen(false);
    setMobileCategoryOpen(false);
  }

  function closeAllMenus() {
    closeMega();
    closeSearch();
    closeMobileNav();
  }

  useEffect(() => {
    closeAllMenus();
    // Tutup semua panel saat URL berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  useEffect(() => {
    const syncScroll = () => setScrolled(window.scrollY > HEADER_SCROLL_THRESHOLD);
    syncScroll();
    window.addEventListener("scroll", syncScroll, { passive: true });
    return () => window.removeEventListener("scroll", syncScroll);
  }, []);

  useEffect(() => {
    setScrolled(window.scrollY > HEADER_SCROLL_THRESHOLD);
  }, [url]);

  useEffect(() => {
    if (searchOpen) inputRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => () => clearHoverTimer(), []);

  // Click outside: tutup mega menu, search, dan panel menu seluler.
  useEffect(() => {
    if (!megaOpen && !searchOpen && !menuOpen) return;

    function handleOutside(event: Event) {
      const target = event.target as Node | null;
      if (!target) return;

      if (megaOpen && !megaRef.current?.contains(target)) closeMega();
      if (searchOpen && !searchRef.current?.contains(target)) closeSearch();
      if (menuOpen && !headerRef.current?.contains(target)) closeMobileNav();
    }

    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("mousedown", handleOutside);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("mousedown", handleOutside);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [megaOpen, searchOpen, menuOpen]);

  // Escape menutup mega menu, search, dan menu seluler.
  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (megaOpen) {
        closeMega();
        categoryButtonRef.current?.focus();
      }
      if (searchOpen) closeSearch();
      if (menuOpen) closeMobileNav();
    }

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [megaOpen, searchOpen, menuOpen]);

  function openMegaByHover() {
    if (searchOpen) return;
    clearHoverTimer();
    setMegaOpen(true);
    hoverOpenedAt.current = Date.now();
  }

  function scheduleMegaClose() {
    clearHoverTimer();
    hoverTimer.current = window.setTimeout(() => {
      setMegaOpen(false);
      hoverOpenedAt.current = 0;
    }, HOVER_CLOSE_DELAY);
  }

  function toggleMega() {
    clearHoverTimer();
    if (megaOpen) {
      // Klik tepat setelah hover hanya mengonfirmasi panel tetap terbuka.
      if (hoverOpenedAt.current && Date.now() - hoverOpenedAt.current < 500) {
        hoverOpenedAt.current = 0;
        return;
      }
      closeMega();
      return;
    }
    closeSearch();
    closeMobileNav();
    hoverOpenedAt.current = 0;
    setMegaOpen(true);
  }

  function toggleMobileCategory() {
    setMobileCategoryOpen((open) => !open);
  }

  function toggleMenu() {
    const next = !menuOpen;
    closeMega();
    closeSearch();
    setMobileCategoryOpen(false);
    setMenuOpen(next);
  }

  function openSearch() {
    closeMega();
    closeMobileNav();
    setSearchOpen(true);
  }

  function search(event: Event) {
    event.preventDefault();
    const q = term.trim();
    closeAllMenus();
    route(q ? `/produk?q=${encodeURIComponent(q)}` : "/produk");
  }

  function onSearchKey(event: KeyboardEvent) {
    if (event.key === "Escape") closeSearch();
  }

  function handleMegaLink() {
    closeAllMenus();
  }

  function goToTestimoni(event: MouseEvent) {
    event.preventDefault();
    closeAllMenus();
    const scrollToSection = () => {
      document.getElementById("testimoni")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    };
    if (window.location.pathname === "/") {
      scrollToSection();
    } else {
      route("/");
      window.setTimeout(scrollToSection, 150);
    }
  }

  function renderMegaContent() {
    if (categories.status === "loading") {
      return (
        <div class={styles.megaGrid} aria-hidden="true">
          {[6, 4].map((rows, column) => (
            <div key={column} class={styles.megaCol}>
              <span class={styles.megaSkeletonTitle} />
              {Array.from({ length: rows }, (_, index) => (
                <span key={index} class={styles.megaSkeletonRow} />
              ))}
            </div>
          ))}
        </div>
      );
    }

    if (categories.status === "error") {
      return (
        <div class={styles.megaEmpty}>
          <p>Kategori belum bisa dimuat.</p>
          <Link href="/produk" class={styles.megaAllLink} onClick={handleMegaLink}>
            Lihat Semua Produk
          </Link>
        </div>
      );
    }

    const bySlug = new Map<string, Category>(
      categories.data.data.map((category) => [category.slug, category]),
    );
    const groups = CATEGORY_GROUPS.map((group) => ({
      title: group.title,
      items: group.slugs
        .map((slug) => bySlug.get(slug))
        .filter((category): category is Category => category !== undefined),
    })).filter((group) => group.items.length > 0);

    if (groups.length === 0) {
      return (
        <div class={styles.megaEmpty}>
          <p>Kategori belum tersedia.</p>
          <Link href="/produk" class={styles.megaAllLink} onClick={handleMegaLink}>
            Lihat Semua Produk
          </Link>
        </div>
      );
    }

    return (
      <div class={styles.megaGrid}>
        {groups.map((group) => (
          <div key={group.title} class={styles.megaCol}>
            <p class={styles.megaGroupTitle}>{group.title}</p>
            <ul class={styles.megaList}>
              {group.items.map((item) => (
                <li key={item.slug}>
                  <Link
                    href={`/kategori/${item.slug}`}
                    class={styles.megaItem}
                    onClick={handleMegaLink}
                  >
                    {item.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    );
  }

  // Header transparan hanya di beranda saat masih di puncak halaman.
  // Panel menu seluler membuat header kembali solid agar teks & logo tetap terbaca.
  const transparentHeader = isHome && !scrolled && !menuOpen;
  const headerClass = [
    styles.header,
    transparentHeader ? styles.headerTransparent : "",
    searchOpen ? styles.headerSearchOpen : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      <header ref={headerRef} class={headerClass}>
        <div class={`container ${styles.headerInner}`}>
          <Link href="/" class={styles.brand} aria-label="Reven Leather — beranda">
            <img
              src="/reven-logo.jpg"
              alt="Reven Leather"
              class={styles.brandLogo}
              width="40"
              height="40"
            />
          </Link>

          <nav
            class={searchOpen ? `${styles.nav} ${styles.navDim}` : styles.nav}
            aria-label="Navigasi utama"
          >
            <Link
              href="/produk"
              class={
                isProductsActive ? `${styles.navLink} ${styles.navLinkActive}` : styles.navLink
              }
              aria-current={isProductsActive ? "page" : undefined}
            >
              Semua Produk
            </Link>

            <div
              ref={megaRef}
              class={styles.megaWrap}
              onMouseEnter={openMegaByHover}
              onMouseLeave={scheduleMegaClose}
            >
              <button
                ref={categoryButtonRef}
                type="button"
                class={
                  isCategoryActive
                    ? `${styles.categoryButton} ${styles.categoryButtonActive}`
                    : styles.categoryButton
                }
                aria-expanded={megaOpen}
                aria-controls="category-mega"
                onClick={toggleMega}
              >
                Kategori
                <ChevronIcon open={megaOpen} />
              </button>

              {megaOpen && (
                <div
                  id="category-mega"
                  class={styles.megaPanel}
                  onMouseEnter={clearHoverTimer}
                >
                  <div class={styles.megaCard} role="region" aria-label="Kategori produk">
                    {renderMegaContent()}
                  </div>
                </div>
              )}
            </div>

            <a
              href="/#testimoni"
              data-native
              class={`${styles.navLink} ${styles.navSecondary}`}
              onClick={goToTestimoni}
            >
              Testimoni
            </a>
            <Link
              href="/blog"
              class={
                isBlogActive
                  ? `${styles.navLink} ${styles.navSecondary} ${styles.navLinkActive}`
                  : `${styles.navLink} ${styles.navSecondary}`
              }
              aria-current={isBlogActive ? "page" : undefined}
            >
              Blog
            </Link>
          </nav>

          <div class={styles.headerActions}>
            <div class={styles.utilityGroup}>
              <form
                ref={searchRef}
                class={searchOpen ? `${styles.searchWrap} ${styles.searchOpen}` : styles.searchWrap}
                role="search"
                onSubmit={search}
              >
                <label class="sr-only" for="header-search">
                  Cari produk
                </label>
                <input
                  ref={inputRef}
                  id="header-search"
                  class={styles.searchInput}
                  type="search"
                  placeholder="Cari Produk..."
                  value={term}
                  tabIndex={searchOpen ? 0 : -1}
                  aria-hidden={!searchOpen}
                  autocomplete="off"
                  onInput={(event) => setTerm((event.target as HTMLInputElement).value)}
                  onKeyDown={onSearchKey}
                />
                {searchOpen && (
                  <button
                    type="button"
                    class={styles.searchClose}
                    aria-label="Tutup pencarian"
                    onClick={closeSearch}
                  >
                    <CloseIcon size={16} />
                  </button>
                )}
                {searchOpen ? (
                  <button type="submit" class={styles.searchToggle} aria-label="Cari">
                    <SearchIcon />
                  </button>
                ) : (
                  <button
                    type="button"
                    class={styles.searchToggle}
                    aria-label="Buka pencarian"
                    aria-expanded={searchOpen}
                    aria-controls="header-search"
                    onClick={openSearch}
                  >
                    <SearchIcon />
                  </button>
                )}
              </form>

              <Link
                href="/keranjang"
                class={styles.cartLink}
                aria-label={`Keranjang, ${cartCount.value} item`}
              >
                <CartIcon />
                <span class={styles.cartLabel}>Keranjang</span>
                <span class={styles.cartCount} aria-hidden="true">
                  {cartCount.value}
                </span>
              </Link>

              <Link href="/login" class={styles.loginLink}>
                Login
              </Link>
            </div>

            <button
              type="button"
              class={styles.menuButton}
              aria-label={menuOpen ? "Tutup menu" : "Buka menu"}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              onClick={toggleMenu}
            >
              {menuOpen ? <CloseIcon /> : <MenuIcon />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div class={styles.mobileNavWrap}>
            <nav id="mobile-nav" class={`container ${styles.mobileNav}`} aria-label="Navigasi seluler">
              <Link
                href="/produk"
                class={styles.mobileNavLink}
                aria-current={isProductsActive ? "page" : undefined}
                onClick={closeMobileNav}
              >
                Semua Produk
              </Link>

              <button
                type="button"
                class={styles.mobileNavLink}
                aria-expanded={mobileCategoryOpen}
                aria-controls="category-mega-mobile"
                onClick={toggleMobileCategory}
              >
                Kategori
                <ChevronIcon open={mobileCategoryOpen} />
              </button>

              {mobileCategoryOpen && (
                <div id="category-mega-mobile" class={styles.mobileMega}>
                  {renderMegaContent()}
                </div>
              )}

              <a href="/#testimoni" data-native class={styles.mobileNavLink} onClick={goToTestimoni}>
                Testimoni
              </a>
              <Link
                href="/blog"
                class={styles.mobileNavLink}
                aria-current={isBlogActive ? "page" : undefined}
                onClick={closeMobileNav}
              >
                Blog
              </Link>
              <Link href="/login" class={`${styles.mobileNavLink} ${styles.mobileLogin}`} onClick={closeMobileNav}>
                Login
              </Link>
            </nav>
          </div>
        )}
      </header>

      {megaOpen && <div class={styles.megaBackdrop} aria-hidden="true" />}
    </>
  );
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="1.6" />
      <path d="m20 20-3.5-3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 7h12l1 13H5L6 7z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
      <path d="M9 7V5a3 3 0 0 1 6 0v2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
    </svg>
  );
}

function CloseIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
    </svg>
  );
}

function ChevronIcon({ open = false }: { open?: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      class={open ? styles.chevronOpen : styles.chevron}
    >
      <path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}
