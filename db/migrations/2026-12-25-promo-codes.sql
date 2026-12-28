-- Merchant promo codes (DAI-166 / Route 1B lite DB).
-- Kept strictly isolated from member referral tables (invite_codes,
-- referral_campaigns, invite_code_reports, invite_code_unique_users).
-- Apply manually before or alongside deploying /promos and /admin/promos.
-- App code degrades gracefully on 42P01/42703 until this migration runs.

create table if not exists promo_codes (
  id text primary key,
  platform_id text references referral_platforms(id) on delete set null,
  merchant_slug text not null,
  merchant_name text not null,
  -- Nullable to support both code-based promos and code-less / claim-link offers.
  -- Preserves original casing and non-ASCII / Chinese characters; only outer whitespace is disallowed.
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
  -- Internal attribution and intake provenance fields (never exposed by public APIs).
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

-- Deduplicate code-based offers per merchant by exact trimmed code (preserving
-- case and non-ASCII/Chinese characters) among non-inactive entries.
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
