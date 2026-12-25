create table if not exists referral_categories (
  id text primary key,
  name text not null,
  sort_order integer not null default 0,
  source_sheet text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists referral_platforms (
  id text primary key,
  category_id text not null references referral_categories(id) on delete restrict,
  name text not null,
  slug text not null unique,
  activity_description text,
  status text not null default 'active',
  accepts_plain_code boolean not null default false,
  accepts_referral_url boolean not null default false,
  code_pattern text,
  code_example text,
  code_hint text,
  is_popular boolean not null default false,
  code_count integer not null default 0,
  source_sheet text,
  source_column integer,
  quality_flags jsonb not null default '[]'::jsonb,
  icon_url text,
  requested_by text,
  review_note text,
  reviewed_by text,
  reviewed_at timestamptz,
  merged_into text references referral_platforms(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint referral_platforms_status_check check (status in ('active', 'wanted', 'pending', 'rejected', 'inactive', 'merged'))
);

create table if not exists referral_campaigns (
  id text primary key,
  product_id text not null references referral_platforms(id) on delete restrict,
  name text not null,
  reward text,
  starts_at timestamptz,
  ends_at timestamptz,
  status text not null default 'inactive',
  input_policy text not null default 'either',
  max_contributions_per_user integer not null default 2,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint referral_campaigns_status_check check (status in ('active', 'inactive')),
  constraint referral_campaigns_input_policy_check check (input_policy in ('code_only', 'url_only', 'either')),
  constraint referral_campaigns_contribution_limit_check check (max_contributions_per_user between 1 and 100),
  constraint referral_campaigns_dates_check check (starts_at is null or ends_at is null or ends_at > starts_at),
  constraint referral_campaigns_id_product_uniq unique (id, product_id)
);

create unique index if not exists referral_campaigns_one_active_per_product
  on referral_campaigns(product_id) where status = 'active';
create index if not exists referral_campaigns_product_created_idx
  on referral_campaigns(product_id, created_at desc);

create table if not exists referral_platform_aliases (
  alias text primary key check (alias = lower(alias)),
  platform_id text not null references referral_platforms(id) on delete cascade,
  created_by text,
  created_at timestamptz not null default now()
);

create table if not exists user_notifications (
  id bigserial primary key,
  user_id text not null,
  type text not null,
  params jsonb not null default '{}'::jsonb,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists invite_codes (
  id text primary key,
  platform_id text not null references referral_platforms(id) on delete cascade,
  category_id text not null references referral_categories(id) on delete restrict,
  user_id text,
  code text,
  referral_url text,
  activity_description text,
  raw_value text,
  display_type text not null default 'code',
  status text not null default 'active',
  verification_status text not null default 'unverified',
  source_type text not null default 'seed_import',
  usage_count integer not null default 0,
  report_count integer not null default 0,
  last_used_at timestamptz,
  last_verified_at timestamptz,
  expires_at timestamptz,
  campaign_id text,
  source_sheet text,
  source_column integer,
  source_row integer,
  quality_flags jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint invite_codes_status_check check (status in ('active', 'inactive', 'reported', 'deleted')),
  constraint invite_codes_verification_status_check check (verification_status in ('unverified', 'verified', 'rejected')),
  constraint invite_codes_has_value_check check (code is not null or referral_url is not null or raw_value is not null),
  constraint invite_codes_campaign_product_fkey foreign key (campaign_id, platform_id)
    references referral_campaigns(id, product_id) on delete restrict,
  constraint invite_codes_campaign_user_check check (campaign_id is null or user_id is not null)
);

create table if not exists invite_code_reports (
  id bigserial primary key,
  invite_code_id text not null references invite_codes(id) on delete cascade,
  reporter_user_id text not null,
  reason text,
  created_at timestamptz not null default now(),
  constraint invite_code_reports_unique_reporter unique (invite_code_id, reporter_user_id)
);

create table if not exists app_settings (
  key text primary key,
  value jsonb not null,
  updated_by text,
  updated_at timestamptz not null default now()
);

create table if not exists referral_review_issues (
  id bigserial primary key,
  issue_type text not null,
  severity text not null default 'info',
  platform_name text,
  invite_code_id text,
  source_sheet text,
  source_column integer,
  source_row integer,
  raw_value text,
  value text,
  invite_code_ids jsonb,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists home_banner_slides (
  id text primary key,
  image_url text not null,
  link_href text,
  title text,
  subtitle text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists home_banner_slides_active_sort_idx on home_banner_slides(is_active, sort_order);
create index if not exists referral_platforms_category_id_idx on referral_platforms(category_id);
create index if not exists referral_platforms_status_idx on referral_platforms(status);
create index if not exists referral_platforms_is_popular_idx on referral_platforms(is_popular);
create unique index if not exists referral_platforms_pending_name_uniq
  on referral_platforms (lower(name)) where status = 'pending';
create index if not exists referral_platform_aliases_platform_id_idx on referral_platform_aliases(platform_id);
create index if not exists user_notifications_user_created_idx on user_notifications(user_id, created_at desc);
create index if not exists user_notifications_unread_idx on user_notifications(user_id) where read_at is null;
create unique index if not exists invite_codes_owner_platform_code_uniq
  on invite_codes (user_id, platform_id, code)
  where user_id is not null and campaign_id is null and code is not null and status <> 'deleted';
create unique index if not exists invite_codes_owner_campaign_code_uniq
  on invite_codes (user_id, campaign_id, code)
  where user_id is not null and campaign_id is not null and code is not null and status <> 'deleted';
create unique index if not exists invite_codes_owner_campaign_url_uniq
  on invite_codes (user_id, campaign_id, referral_url)
  where user_id is not null and campaign_id is not null and referral_url is not null and status <> 'deleted';
create index if not exists invite_codes_platform_id_idx on invite_codes(platform_id);
create index if not exists invite_codes_category_id_idx on invite_codes(category_id);
create index if not exists invite_codes_status_idx on invite_codes(status);
create index if not exists referral_review_issues_invite_code_id_idx on referral_review_issues(invite_code_id);
create index if not exists invite_code_reports_invite_code_id_idx on invite_code_reports(invite_code_id);
create index if not exists invite_code_reports_reporter_user_id_idx on invite_code_reports(reporter_user_id);

create table if not exists referral_campaign_contributions (
  user_id text not null,
  campaign_id text not null references referral_campaigns(id) on delete cascade,
  contribution_count integer not null default 0 check (contribution_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, campaign_id)
);

create or replace function validate_referral_campaign_submission()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and new.campaign_id is distinct from old.campaign_id then
    raise exception using errcode = '23514', message = 'campaign assignment is immutable';
  end if;
  if new.campaign_id is not null then
    perform 1
    from referral_campaigns c
    where c.id = new.campaign_id
      and c.product_id = new.platform_id
      and c.status = 'active'
      and (c.starts_at is null or c.starts_at <= now())
      and (c.ends_at is null or c.ends_at > now())
    for share;
    if not found then
      raise exception using errcode = '23514', message = 'campaign is not effective for this product';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists invite_codes_validate_campaign on invite_codes;
create trigger invite_codes_validate_campaign
before insert or update of campaign_id, platform_id on invite_codes
for each row execute function validate_referral_campaign_submission();

create or replace function track_referral_campaign_contribution()
returns trigger
language plpgsql
as $$
declare
  reserved_count integer;
begin
  if new.campaign_id is null or new.user_id is null then
    return new;
  end if;
  insert into referral_campaign_contributions (user_id, campaign_id, contribution_count)
  values (new.user_id, new.campaign_id, 1)
  on conflict (user_id, campaign_id) do update
    set contribution_count = referral_campaign_contributions.contribution_count + 1,
        updated_at = now()
    where referral_campaign_contributions.contribution_count < (
      select max_contributions_per_user from referral_campaigns where id = new.campaign_id
    )
  returning contribution_count into reserved_count;
  if not found then
    raise exception using
      errcode = '23514',
      message = 'campaign contribution limit reached',
      constraint = 'referral_campaign_contribution_limit';
  end if;
  return new;
end;
$$;

drop trigger if exists invite_codes_track_campaign_contribution on invite_codes;
create trigger invite_codes_track_campaign_contribution
after insert on invite_codes
for each row execute function track_referral_campaign_contribution();

create or replace function release_referral_campaign_contribution()
returns trigger
language plpgsql
as $$
begin
  if old.campaign_id is not null
    and old.user_id is not null
    and old.status <> 'deleted'
    and new.status = 'deleted' then
    update referral_campaign_contributions
    set contribution_count = greatest(contribution_count - 1, 0), updated_at = now()
    where user_id = old.user_id and campaign_id = old.campaign_id;
  end if;
  return new;
end;
$$;

drop trigger if exists invite_codes_release_campaign_contribution on invite_codes;
create trigger invite_codes_release_campaign_contribution
after update of status on invite_codes
for each row execute function release_referral_campaign_contribution();

create table if not exists admin_emails (
  email text primary key check (email = lower(email)),
  added_by text,
  created_at timestamptz not null default now()
);

-- Category for user-requested platforms until an admin assigns the real one.
insert into referral_categories (id, name, sort_order)
values ('uncategorized', '未分類', 9999)
on conflict (id) do nothing;


-- InviteBee catalog provenance, unique interactions, and optional use limits.
-- Bulk catalog import: admins paste a small, already-approved list of
-- platforms (JSON) and each one becomes a *pending* platform in the normal
-- review queue. Nothing is published by the import itself.
--
-- This table is the provenance of every imported platform: the official page
-- the admin checked, and on what basis its icon may be shown. A platform with
-- no recorded icon rights cannot get an icon through the upload route.
--
-- import_key (the normalised name at import time) makes a repeated import
-- recognise its own rows even after the admin renamed or merged them.

create table if not exists referral_platform_imports (
  platform_id text primary key references referral_platforms(id) on delete cascade,
  import_key text not null unique check (import_key = lower(import_key)),
  source_url text not null check (source_url ~* '^https?://'),
  icon_license text check (icon_license in ('own-work', 'written-permission', 'press-kit', 'cc0', 'cc-by')),
  icon_source_url text check (icon_source_url ~* '^https?://'),
  icon_note text,
  batch_label text,
  imported_by text not null,
  imported_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A licence means nothing without where it came from, and vice versa.
  constraint referral_platform_imports_icon_rights_check
    check ((icon_license is null) = (icon_source_url is null))
);

-- Owner-facing "unique users" metric: one row per (invite code, signed-in
-- visitor) who copied the code or opened its referral link.
--
-- invite_codes.usage_count is a raw click counter: anonymous clicks, the
-- owner's own clicks and every retry all add one, so it overstated how many
-- people a code reached. It stays as-is (legacy, not shown to owners) and is
-- deliberately NOT used to backfill this table — those clicks cannot be tied
-- to a person, so the new count starts from zero.
--
-- This records interaction, not a confirmed sign-up on the platform: the site
-- has no way to verify a redemption.
--
-- actor_user_id is the Neon Auth user id from the server session. It is never
-- returned to the code owner; owners only see counts.
create table if not exists invite_code_unique_users (
  invite_code_id text not null references invite_codes(id) on delete cascade,
  actor_user_id text not null,
  first_interacted_at timestamptz not null default now(),
  constraint invite_code_unique_users_pkey primary key (invite_code_id, actor_user_id)
);

-- The primary key already serves per-code counts; this one is for
-- account-deletion clean-up by user.
create index if not exists invite_code_unique_users_actor_idx
  on invite_code_unique_users(actor_user_id);

-- Limited-use codes: the owner can say a code works only N times (often 1),
-- and can mark it used up once they know it is.
--
-- use_limit null means the owner set no limit; we never guess a platform's
-- own rules. exhausted_at is set only by the owner. Copying a code or opening
-- its link is not a redemption and never sets it.
--
-- Matching (lib/codeAvailability.js) skips exhausted and expired codes, and
-- serves a limited code that has already been tried by as many people as its
-- limit only when nothing else is left, with a notice that it may be claimed.
--
-- Apply this before deploying the code that reads these columns. Existing
-- rows get null for both, i.e. they behave exactly as before.
alter table invite_codes
  add column if not exists use_limit integer,
  add column if not exists exhausted_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'invite_codes_use_limit_check'
  ) then
    alter table invite_codes
      add constraint invite_codes_use_limit_check
      check (use_limit is null or use_limit between 1 and 1000);
  end if;
end $$;

-- Brand pages (DAI-181). Brand rows are data, created by
-- db/migrations/2026-12-17-referral-brands.sql.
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

-- Merchant promo codes (DAI-166 / Route 1B lite DB).
-- Strictly isolated from member referral tables (invite_codes, referral_campaigns).
create table if not exists promo_codes (
  id text primary key,
  platform_id text references referral_platforms(id) on delete set null,
  merchant_slug text not null,
  merchant_name text not null,
  code text,
  title text not null,
  summary text,
  conditions text,
  offer_type text not null default 'general',
  payment_requirement text,
  quota_note text,
  destination_url text,
  destination_url_type text,
  official_url text,
  affiliate_network text,
  starts_at timestamptz,
  expires_at timestamptz,
  status text not null default 'draft',
  source_channel text,
  source_message_ts text,
  source_permalink text,
  source_raw_text text,
  created_by text,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint promo_codes_merchant_slug_check
    check (btrim(merchant_slug) <> '' and merchant_slug = lower(btrim(merchant_slug))),
  constraint promo_codes_merchant_name_check
    check (btrim(merchant_name) <> ''),
  constraint promo_codes_code_trim_check
    check (code is null or (btrim(code) <> '' and code = btrim(code))),
  constraint promo_codes_title_check
    check (btrim(title) <> ''),
  constraint promo_codes_offer_type_check
    check (offer_type in ('general', 'category', 'payment_card')),
  constraint promo_codes_status_check
    check (status in ('draft', 'pending_review', 'active', 'inactive')),
  constraint promo_codes_destination_url_type_check
    check (destination_url_type is null or destination_url_type in ('affiliate', 'official')),
  constraint promo_codes_destination_url_pair_check
    check ((destination_url is null) = (destination_url_type is null)),
  constraint promo_codes_destination_https_check
    check (destination_url is null or destination_url ~ '^https://'),
  constraint promo_codes_official_https_check
    check (official_url is null or official_url ~ '^https://'),
  constraint promo_codes_dates_check
    check (starts_at is null or expires_at is null or expires_at > starts_at)
);

create unique index if not exists promo_codes_merchant_code_uniq
  on promo_codes (lower(merchant_slug), code)
  where code is not null and status <> 'inactive';

create index if not exists promo_codes_active_window_idx
  on promo_codes (status, starts_at, expires_at);

create index if not exists promo_codes_merchant_slug_idx
  on promo_codes (lower(merchant_slug));

create index if not exists promo_codes_platform_id_idx
  on promo_codes (platform_id)
  where platform_id is not null;
