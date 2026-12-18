-- 0001_init.up.sql — skema inti katalog.
-- Uang disimpan sebagai bigint rupiah utuh. Diskon tidak disimpan.

create table if not exists categories (
  id          bigint generated always as identity primary key,
  slug        text not null unique,
  name        text not null,
  description text not null default '',
  sort_order  int  not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists products (
  id               bigint generated always as identity primary key,
  slug             text not null unique,
  legacy_slug      text unique,
  sku              text unique,
  name             text not null,
  description      text not null default '',
  price            bigint not null check (price >= 0),
  compare_at_price bigint not null default 0 check (compare_at_price = 0 or compare_at_price > price),
  currency         text not null default 'IDR',
  stock_status     text not null default 'in_stock'
                   check (stock_status in ('in_stock', 'out_of_stock', 'preorder')),
  status           text not null default 'active'
                   check (status in ('draft', 'active', 'archived')),
  type             text not null default 'simple'
                   check (type in ('simple', 'addon')),
  is_featured      boolean not null default false,
  image_url        text not null default '',
  source_url       text not null default '',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists products_status_updated_idx on products (status, updated_at desc);
create index if not exists products_price_idx on products (price);

create table if not exists product_categories (
  product_id  bigint not null references products (id) on delete cascade,
  category_id bigint not null references categories (id) on delete restrict,
  is_primary  boolean not null default false,
  primary key (product_id, category_id)
);

create index if not exists product_categories_category_idx on product_categories (category_id);
create unique index if not exists product_categories_primary_uidx
  on product_categories (product_id) where is_primary;

create table if not exists product_images (
  id         bigint generated always as identity primary key,
  product_id bigint not null references products (id) on delete cascade,
  url        text not null,
  alt        text not null default '',
  sort_order int not null default 0
);

create index if not exists product_images_product_idx on product_images (product_id, sort_order);

create table if not exists product_variants (
  id          bigint generated always as identity primary key,
  product_id  bigint not null references products (id) on delete cascade,
  name        text not null,
  sku         text,
  price_delta bigint not null default 0,
  stock_qty   int not null default 0 check (stock_qty >= 0),
  is_active   boolean not null default true
);

create index if not exists product_variants_product_idx on product_variants (product_id);

-- Trigger updated_at dipakai semua tabel yang punya kolom tersebut.
create or replace function set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists categories_set_updated_at on categories;
create trigger categories_set_updated_at
  before update on categories
  for each row execute function set_updated_at();

drop trigger if exists products_set_updated_at on products;
create trigger products_set_updated_at
  before update on products
  for each row execute function set_updated_at();
