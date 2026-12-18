-- 0002_content.down.sql

drop trigger if exists posts_set_updated_at on posts;

drop table if exists site_settings;
drop table if exists redirects;
drop table if exists testimonials;
drop table if exists posts;
