import { useState } from "preact/hooks";
import type { ComponentChildren } from "preact";
import { route } from "preact-router";
import { Link } from "@/components/link";
import { logoutAdmin } from "@/lib/admin-api";
import { adminUser, clearAdminUser } from "@/state/admin-auth";
import styles from "@/styles/admin.module.css";

interface AdminShellProps {
  children: ComponentChildren;
}

/** Shell dashboard admin: dipisah total dari Header/Footer storefront. */
export function AdminShell({ children }: AdminShellProps) {
  const [loggingOut, setLoggingOut] = useState(false);
  const user = adminUser.value;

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
    <div class={styles.adminPage}>
      <header class={styles.topbar}>
        <div class={styles.topbarInner}>
          <div class={styles.topbarLeft}>
            <Link href="/admin/products" class={styles.brand} aria-label="Reven Admin - Produk">
              <span class={styles.brandWord}>REVEN</span>
              <span class={styles.brandTag}>Admin</span>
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
      <main id="main" class={styles.adminMain} tabIndex={-1}>
        <div class={styles.container}>{children}</div>
      </main>
    </div>
  );
}
