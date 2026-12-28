-- 0003_admin_products.up.sql — status publikasi admin: draft/published/archived.
-- Data lama berstatus 'active' dipetakan ke 'published' agar tetap tampil publik.

alter table products drop constraint if exists products_status_check;

update products
set status = 'published'
where status = 'active';

alter table products
  alter column status set default 'draft';

alter table products
  add constraint products_status_check
  check (status in ('draft', 'published', 'archived'));
