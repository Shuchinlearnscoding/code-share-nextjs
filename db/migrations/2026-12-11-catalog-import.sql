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
