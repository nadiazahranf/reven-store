-- 0003_admin_products.down.sql — kembalikan status ke skema lama (active).

alter table products drop constraint if exists products_status_check;

update products
set status = 'active'
where status = 'published';

alter table products
  alter column status set default 'active';

alter table products
  add constraint products_status_check
  check (status in ('draft', 'active', 'archived'));
