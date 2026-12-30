import { useEffect, useState } from "preact/hooks";
import { route } from "preact-router";
import { useDocumentMeta } from "@/lib/seo";
import { AdminApiError, loginAdmin } from "@/lib/admin-api";
import { adminUser, setAdminUser } from "@/state/admin-auth";
import styles from "@/styles/admin.module.css";

function loginErrorMessage(err: unknown): string {
  if (err instanceof AdminApiError) {
    if (err.status === 503 || err.code === "admin_disabled") {
      return "Fitur admin belum dikonfigurasi di server. Isi ADMIN_EMAIL dan ADMIN_PASSWORD_HASH lalu restart backend.";
    }
    if (err.status === 401 || err.code === "invalid_credentials") {
      return "Email atau password salah. Periksa kembali lalu coba lagi.";
    }
    if (err.status === 429 || err.code === "rate_limited") {
      return "Terlalu banyak percobaan login. Tunggu beberapa saat sebelum mencoba lagi.";
    }
    if (err.code === "network_error") {
      return "Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.";
    }
    return err.message;
  }
  return "Terjadi kesalahan. Coba lagi.";
}

/** Halaman login admin: /admin/login (tanpa Header/Footer storefront). */
export function AdminLogin() {
  useDocumentMeta("Masuk Admin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    if (adminUser.value) route("/admin/products", true);
  }, []);

  async function handleSubmit(event: Event) {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    if (!email.trim() || !password) {
      setError("Email dan password wajib diisi.");
      return;
    }
    setSubmitting(true);
    try {
      const user = await loginAdmin(email.trim(), password);
      setAdminUser(user);
      route("/admin/products", true);
    } catch (err) {
      setError(loginErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div class={styles.authPage}>
      <div class={styles.authCard}>
        <div class={styles.authBrand}>
          {logoFailed ? null : (
            <img
              src="/reven-logo-mark.png"
              alt="REVEN"
              class={styles.authLogo}
              width="52"
              height="52"
              onError={() => setLogoFailed(true)}
            />
          )}
          <span class={styles.authWordmark}>REVEN</span>
        </div>
        <h1 class={styles.authTitle}>Masuk Admin</h1>

        {error ? (
          <div class={styles.alertError} role="alert">
            {error}
          </div>
        ) : null}

        <form class={styles.authForm} onSubmit={handleSubmit} noValidate>
          <div class={styles.field}>
            <label class={styles.label} for="admin-email">
              Email
            </label>
            <input
              id="admin-email"
              class={styles.input}
              type="email"
              name="email"
              autocomplete="username"
              value={email}
              onInput={(event) => setEmail((event.currentTarget as HTMLInputElement).value)}
              placeholder="admin@reven.id"
              required
            />
          </div>
          <div class={styles.field}>
            <label class={styles.label} for="admin-password">
              Password
            </label>
            <input
              id="admin-password"
              class={styles.input}
              type="password"
              name="password"
              autocomplete="current-password"
              value={password}
              onInput={(event) => setPassword((event.currentTarget as HTMLInputElement).value)}
              placeholder="Masukkan password"
              required
            />
          </div>
          <button
            type="submit"
            class={`${styles.btnPrimary} ${styles.btnBlock} ${styles.authSubmit}`}
            disabled={submitting}
          >
            {submitting ? "Memproses..." : "Masuk"}
          </button>
        </form>
      </div>
    </div>
  );
}
