import type { ComponentChildren } from "preact";
import { Link } from "@/components/link";
import styles from "@/styles/components.module.css";

interface EmptyStateProps {
  title: string;
  text?: string;
  actionHref?: string;
  actionLabel?: string;
  children?: ComponentChildren;
}

/** Tampilan saat daftar kosong atau halaman tidak ditemukan. */
export function EmptyState({ title, text, actionHref, actionLabel, children }: EmptyStateProps) {
  return (
    <div class={styles.empty}>
      <h2 class={styles.emptyTitle}>{title}</h2>
      {text && <p class={styles.emptyText}>{text}</p>}
      {children}
      {actionHref && actionLabel && (
        <Link href={actionHref} class="btn btnPrimary">
          {actionLabel}
        </Link>
      )}
    </div>
  );
}
