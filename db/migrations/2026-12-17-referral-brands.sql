-- Brand pages from the database (DAI-181). A brand (聯邦銀行, 第一銀行) groups
-- existing platforms by product type on /brand/<key>; each product stays its
-- own platform with its own /p/<slug> page. Brands are created here in SQL;
-- admins only assign platforms to them.
--
-- Safe to run more than once. Existing platforms get null for every new
-- column (no brand), except the three First Bank pages, which move from the
-- old in-code registry (lib/brandHubs.js) into the database below.
--
-- The app reads these tables only when they exist: before this runs it keeps
-- serving First Bank from its built-in copy, exactly as before.

create table if not exists referral_brands (
  id text primary key,
  key text not null unique check (key ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  name text not null,
  -- Page <title>; the h1 when null.
  title text,
  heading text not null,
  description text not null,
  intro text,
  -- Home page link text; the name when null.
  link_text text,
  -- Exact home-search queries that mean the whole brand, besides key and name.
  search_terms text[] not null default '{}',
  sort_order integer not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- restrict, not set null: a branded platform must always have a type, and a
-- brand that still has platforms should not vanish from under them.
alter table referral_platforms add column if not exists brand_id text references referral_brands(id) on delete restrict;
alter table referral_platforms add column if not exists product_type text;
-- Short name on the brand page ("吉鶴卡"); the platform's full name keeps the
-- brand prefix because link checks and paste matching rely on it.
alter table referral_platforms add column if not exists brand_display_name text;
alter table referral_platforms add column if not exists brand_sort_order integer;

alter table referral_platforms drop constraint if exists referral_platforms_product_type_check;
alter table referral_platforms add constraint referral_platforms_product_type_check
  check (product_type is null or product_type in ('credit_card', 'bank_account'));

-- Brand fields only make sense together: a branded platform has a type, an
-- unbranded one has none of them.
alter table referral_platforms drop constraint if exists referral_platforms_brand_fields_check;
alter table referral_platforms add constraint referral_platforms_brand_fields_check
  check (
    (brand_id is not null and product_type is not null)
    or (brand_id is null and product_type is null and brand_display_name is null and brand_sort_order is null)
  );

create index if not exists referral_platforms_brand_id_idx on referral_platforms(brand_id) where brand_id is not null;

-- First Bank, moved from lib/brandHubs.js with the same copy and pages.
insert into referral_brands (id, key, name, title, heading, description, intro, link_text, search_terms, sort_order, is_published)
values (
  'brand-firstbank',
  'firstbank',
  '第一銀行',
  '第一銀行推薦活動總覽：iLEO數位帳戶、信用卡與聯名卡',
  '第一銀行（First Bank）推薦活動總覽',
  '整理 PromoHorse 上與第一銀行相關的頁面：iLEO數位帳戶、iLEO信用卡、桃園市聯名卡／認同卡。點進各頁查看目前可用的推薦碼與推薦連結，或分享你自己的。',
  '第一銀行在 PromoHorse 上有以下幾個頁面。每一頁各自整理該產品的推薦碼與推薦連結；活動內容與資格以第一銀行官方公告為準。',
  '第一銀行 First Bank',
  array['first bank'],
  10,
  true
)
on conflict (key) do nothing;

-- Only platforms that have no brand yet, so re-running never undoes an
-- admin's later change.
update referral_platforms set brand_id = 'brand-firstbank', product_type = 'bank_account',
  brand_display_name = 'iLEO數位帳戶', brand_sort_order = 10
where slug = 'ileo-1f382b91' and brand_id is null;
update referral_platforms set brand_id = 'brand-firstbank', product_type = 'credit_card',
  brand_display_name = 'iLEO信用卡', brand_sort_order = 20
where slug = 'ileo-3f262bfd' and brand_id is null;
update referral_platforms set brand_id = 'brand-firstbank', product_type = 'credit_card',
  brand_display_name = '第一銀行 桃園市聯名卡／認同卡', brand_sort_order = 30
where slug = '第一銀行-桃園市聯名卡-認同卡' and brand_id is null;

-- 聯邦銀行 (/brand/ubot). Unpublished: it has no product platforms yet, and
-- the existing /p/聯邦銀行 page is deliberately left unassigned. Publish once
-- admins have assigned real products:
--   update referral_brands set is_published = true, updated_at = now() where key = 'ubot';
insert into referral_brands (id, key, name, title, heading, description, intro, link_text, search_terms, sort_order, is_published)
values (
  'brand-ubot',
  'ubot',
  '聯邦銀行',
  '聯邦銀行推薦碼總覽：信用卡與銀行帳戶',
  '聯邦銀行（Union Bank of Taiwan）推薦活動總覽',
  '整理 PromoHorse 上與聯邦銀行相關的頁面，依信用卡與銀行帳戶分類。點進各頁查看目前可用的推薦碼與推薦連結，或分享你自己的。',
  '聯邦銀行在 PromoHorse 上有以下幾個頁面，依產品類型分組。每一頁各自整理該產品的推薦碼與推薦連結；活動內容與資格以聯邦銀行官方公告為準。',
  '聯邦銀行 Union Bank',
  array['union bank', 'ubot'],
  20,
  false
)
on conflict (key) do nothing;
