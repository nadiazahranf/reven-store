import { useEffect } from "preact/hooks";
import type { ComponentChildren } from "preact";
import { route } from "preact-router";
import { Link } from "@/components/link";
import { useAsync } from "@/lib/use-async";
import { AdminApiError, fetchAdminMe } from "@/lib/admin-api";
import { clearAdminUser, setAdminUser } from "@/state/admin-auth";
import styles from "@/styles/admin.module.css";

interface RequireAdminProps {
  children: ComponentChildren;
}

/**
 * Guard halaman admin: cek sesi lewat GET /api/admin/me.
 * 401 → redirect ke /admin/login; error lain ditampilkan jelas.
 */
export function RequireAdmin({ children }: RequireAdminProps) {
  const session = useAsync(async (signal) => {
    try {
      const user = await fetchAdminMe(signal);
      setAdminUser(user);
      return user;
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) clearAdminUser();
      throw err;
    }
  }, []);

  const unauthorized =
    session.status === "error" &&
    session.error instanceof AdminApiError &&
    session.error.status === 401;

  useEffect(() => {
    if (unauthorized) route("/admin/login", true);
  }, [unauthorized]);

  if (session.status === "loading" || unauthorized) {
    return (
      <div class={styles.statePage} role="status" aria-live="polite">
        <div class={styles.stateCard}>
          <span class={styles.stateEyebrow}>Reven Admin</span>
          <p class={styles.stateText}>Memeriksa sesi admin...</p>
        </div>
      </div>
    );
  }

  if (session.status === "error") {
    const err = session.error;
    const message =
      err instanceof AdminApiError ? err.message : "Terjadi kesalahan saat memeriksa sesi.";
    const disabled = err instanceof AdminApiError && (err.status === 503 || err.code === "admin_disabled");
    return (
      <div class={styles.statePage}>
        <div class={styles.stateCard} role="alert">
          <span class={styles.stateEyebrow}>Reven Admin</span>
          <h1 class={styles.stateTitle}>Admin tidak dapat diakses</h1>
          <p class={styles.stateText}>
            {disabled
              ? "Fitur admin belum dikonfigurasi di server. Isi ADMIN_EMAIL dan ADMIN_PASSWORD_HASH lalu restart backend."
              : message}
          </p>
          <div class={styles.stateActions}>
            <button
              type="button"
              class={styles.btnPrimary}
              onClick={() => window.location.reload()}
            >
              Coba lagi
            </button>
            <Link href="/admin/login" class={styles.btnOutline}>
              Ke halaman login
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
