import { useEffect, useRef, useState } from "preact/hooks";
import type { ComponentChildren } from "preact";
import { route } from "preact-router";
import { Link } from "@/components/link";
import { logoutAdmin } from "@/lib/admin-api";
import { adminUser, clearAdminUser } from "@/state/admin-auth";
import styles from "@/styles/admin.module.css";

interface AdminShellProps {
  children: ComponentChildren;
  dense?: boolean;
  surface?: "default" | "white";
}

/** Shell dashboard admin: dipisah total dari Header/Footer storefront. */
export function AdminShell({
  children,
  dense = false,
  surface = "default",
}: AdminShellProps) {
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);
  const topbarRef = useRef<HTMLElement>(null);
  const user = adminUser.value;

  // Pastikan area luar viewport (html/body) juga putih pada permukaan katalog.
  useEffect(() => {
    if (surface !== "white") return;
    const root = document.documentElement;
    const body = document.body;
    const previousRoot = root.style.backgroundColor;
    const previousBody = body.style.backgroundColor;
    root.style.backgroundColor = "#ffffff";
    body.style.backgroundColor = "#ffffff";
    return () => {
      root.style.backgroundColor = previousRoot;
      body.style.backgroundColor = previousBody;
    };
  }, [surface]);

  // Ukur tinggi top bar nyata agar sticky header di bawahnya tidak tumpang tindih.
  useEffect(() => {
    const page = pageRef.current;
    const topbar = topbarRef.current;
    if (!page || !topbar) return;

    const syncHeight = () => {
      const height = topbar.getBoundingClientRect().height;
      if (height > 0) {
        page.style.setProperty("--admin-topbar-height", `${height}px`);
      }
    };

    syncHeight();
    window.addEventListener("resize", syncHeight);
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncHeight) : null;
    observer?.observe(topbar);
    return () => {
      window.removeEventListener("resize", syncHeight);
      observer?.disconnect();
    };
  }, []);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logoutAdmin();
    } catch {
      // Sesi lokal tetap dibersihkan meskipun server tidak terjangkau.
    } finally {
      clearAdminUser();
      setLoggingOut(false);
      route("/admin/login", true);
    }
  }

  return (
    <div
      class={`${styles.adminPage} ${
        surface === "white" ? styles.adminPageWhite : ""
      }`}
      ref={pageRef}
    >
      <header class={styles.topbar} ref={topbarRef}>
        <div class={styles.topbarInner}>
          <div class={styles.topbarLeft}>
            <Link href="/admin/products" class={styles.brand} aria-label="Reven Admin - Produk">
              {logoFailed ? (
                <span class={styles.brandFallback}>REVEN</span>
              ) : (
                <img
                  src="/reven-logo-mark.png"
                  alt="REVEN"
                  class={styles.brandLogo}
                  width="22"
                  height="22"
                  onError={() => setLogoFailed(true)}
                />
              )}
              <span class={styles.brandSeparator} aria-hidden="true">
                |
              </span>
              <span class={styles.brandAdmin}>Admin</span>
            </Link>
            <nav class={styles.topNav} aria-label="Navigasi admin">
              <Link href="/admin/products" class={styles.topNavLink}>
                Produk
              </Link>
            </nav>
          </div>
          <div class={styles.topbarRight}>
            {user ? <span class={styles.userEmail}>{user.email}</span> : null}
            <a href="/" class={styles.storeLink} data-native="true">
              Lihat toko
            </a>
            <button
              type="button"
              class={styles.logoutBtn}
              onClick={handleLogout}
              disabled={loggingOut}
            >
              {loggingOut ? "Keluar..." : "Logout"}
            </button>
          </div>
        </div>
      </header>
      <main
        id="main"
        class={dense ? `${styles.adminMain} ${styles.adminMainDense}` : styles.adminMain}
        tabIndex={-1}
      >
        <div class={styles.container}>{children}</div>
      </main>
    </div>
  );
}
