-- 0004_product_specifications.down.sql

alter table products
  drop column if exists specifications;
