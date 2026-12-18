// src/lib/seo.ts — mengatur judul & deskripsi halaman (CSR).
import { useEffect } from "preact/hooks";

const BRAND = "Reven Leather";

/** Memasang document.title dan meta description untuk halaman aktif. */
export function useDocumentMeta(title: string, description?: string): void {
  useEffect(() => {
    document.title = title === BRAND ? BRAND : `${title} — ${BRAND}`;
    if (!description) return;
    let tag = document.head.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!tag) {
      tag = document.createElement("meta");
      tag.name = "description";
      document.head.appendChild(tag);
    }
    tag.content = description;
  }, [title, description]);
}
