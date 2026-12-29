// src/state/admin-auth.ts — identitas admin aktif (token ada di cookie HttpOnly).
import { signal } from "@preact/signals";
import type { AdminUser } from "@/lib/admin-api";

export const adminUser = signal<AdminUser | null>(null);

export function setAdminUser(user: AdminUser): void {
  adminUser.value = user;
}

export function clearAdminUser(): void {
  adminUser.value = null;
}
