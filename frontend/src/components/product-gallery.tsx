import { useEffect, useState } from "preact/hooks";
import { imageUrl } from "@/lib/format";
import styles from "@/styles/components.module.css";

interface ProductGalleryProps {
  name: string;
  image?: string;
}

/**
 * Galeri detail produk. API hanya menyediakan satu foto per produk, jadi
 * thumbnail menampilkan tiga sudut pandang dari foto yang sama: tampak penuh,
 * detail kulit, dan detail jahitan. Struktur ini siap menerima foto tambahan
 * bila kontrak API berkembang.
 */
const VIEWS = [
  { id: "full", label: "Tampak penuh", className: "" },
  { id: "grain", label: "Detail kulit", className: styles.galleryViewGrain },
  { id: "stitch", label: "Detail jahitan", className: styles.galleryViewStitch },
] as const;

type ViewId = (typeof VIEWS)[number]["id"];

export function ProductGallery({ name, image }: ProductGalleryProps) {
  const [active, setActive] = useState<ViewId>("full");

  useEffect(() => setActive("full"), [image, name]);

  if (!image) {
    return (
      <div class={styles.gallery}>
        <div class={styles.galleryStage}>
          <div class={styles.galleryEmpty} aria-hidden="true">
            REVEN
          </div>
        </div>
      </div>
    );
  }

  const view = VIEWS.find((item) => item.id === active) ?? VIEWS[0];

  return (
    <div class={styles.gallery}>
      <div class={styles.galleryStage}>
        <img
          class={view.className ? `${styles.galleryImage} ${view.className}` : styles.galleryImage}
          src={imageUrl(image, 1200)}
          alt={`${name} — ${view.label}`}
          width={1200}
          height={1500}
          loading="eager"
          decoding="async"
          fetchpriority="high"
        />
        <span class={styles.galleryCaption}>{view.label}</span>
      </div>

      <div class={styles.galleryThumbs} role="group" aria-label={`Galeri foto ${name}`}>
        {VIEWS.map((item) => (
          <button
            key={item.id}
            type="button"
            class={styles.galleryThumb}
            aria-label={item.label}
            aria-pressed={active === item.id}
            onClick={() => setActive(item.id)}
          >
            <img
              class={item.className ? item.className : undefined}
              src={imageUrl(image, 600)}
              alt=""
              width={300}
              height={300}
              loading="lazy"
              decoding="async"
            />
          </button>
        ))}
      </div>
    </div>
  );
}
