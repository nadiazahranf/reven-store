-- 0001_init.down.sql — hapus skema inti (urutan terbalik karena FK).

drop trigger if exists products_set_updated_at on products;
drop trigger if exists categories_set_updated_at on categories;

drop table if exists product_variants;
drop table if exists product_images;
drop table if exists product_categories;
drop table if exists products;
drop table if exists categories;

drop function if exists set_updated_at();
