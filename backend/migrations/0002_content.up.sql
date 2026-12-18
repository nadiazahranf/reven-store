-- 0002_content.up.sql — konten pendukung: blog, testimoni, redirect, setting.

create table if not exists posts (
  id           bigint generated always as identity primary key,
  slug         text not null unique,
  title        text not null,
  excerpt      text not null default '',
  body         text not null default '',
  image_url    text,
  status       text not null default 'published'
               check (status in ('draft', 'published')),
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists posts_published_idx on posts (status, published_at desc);

create table if not exists testimonials (
  id            bigint generated always as identity primary key,
  customer_name text not null,
  city          text,
  rating        smallint check (rating between 1 and 5),
  body          text not null,
  image_url     text,
  is_published  boolean not null default true,
  created_at    timestamptz not null default now()
);

create table if not exists redirects (
  id          bigint generated always as identity primary key,
  from_path   text not null unique,
  to_path     text not null,
  status_code smallint not null default 301
              check (status_code in (301, 302, 307, 308)),
  created_at  timestamptz not null default now()
);

create table if not exists site_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

drop trigger if exists posts_set_updated_at on posts;
create trigger posts_set_updated_at
  before update on posts
  for each row execute function set_updated_at();
