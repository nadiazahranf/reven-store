import type { AdminProductStatus } from "@/lib/admin-api";
import styles from "@/styles/admin.module.css";

export const STATUS_LABEL: Record<AdminProductStatus, string> = {
  draft: "Draft",
  published: "Published",
  archived: "Archived",
};

interface StatusBadgeProps {
  status: AdminProductStatus;
}

/** Badge status publikasi produk di area admin. */
export function StatusBadge({ status }: StatusBadgeProps) {
  const tone =
    status === "published"
      ? styles.badgePublished
      : status === "draft"
        ? styles.badgeDraft
        : styles.badgeArchived;
  return (
    <span class={`${styles.badge} ${tone}`}>
      <span class={styles.badgeDot} aria-hidden="true" />
      {STATUS_LABEL[status]}
    </span>
  );
}
