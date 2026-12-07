-- Operational settings an admin can change from /admin/settings without a redeploy.
create table if not exists app_settings (
  key text primary key,
  value jsonb not null,
  updated_by text,
  updated_at timestamptz not null default now()
);
