// src/state/admin-flash.ts — pesan singkat antar-halaman admin (sekali ambil).
import { signal } from "@preact/signals";

export const adminFlash = signal<string | null>(null);

export function setAdminFlash(message: string): void {
  adminFlash.value = message;
}

/** Mengambil pesan lalu mengosongkannya agar tidak tampil dua kali. */
export function takeAdminFlash(): string | null {
  const message = adminFlash.value;
  adminFlash.value = null;
  return message;
}
