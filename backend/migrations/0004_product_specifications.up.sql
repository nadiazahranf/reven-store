-- 0004_product_specifications.up.sql — field spesifikasi produk untuk form admin.
-- Tidak diekspos di API publik; hanya dikelola lewat endpoint admin.

alter table products
  add column if not exists specifications text not null default '';
