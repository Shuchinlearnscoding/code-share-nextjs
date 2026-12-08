-- Who may use /admin. Replaces the ADMIN_EMAILS env var; managed at /admin/admins.
-- Addresses are stored lowercased. Seed the first admin by hand (this repo is
-- public, so no real address belongs in a migration):
--   insert into admin_emails (email) values ('you@example.com');
create table if not exists admin_emails (
  email text primary key check (email = lower(email)),
  added_by text,
  created_at timestamptz not null default now()
);
