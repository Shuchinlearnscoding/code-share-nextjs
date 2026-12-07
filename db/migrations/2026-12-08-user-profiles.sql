-- Profile fields the member edits at /profile. Before this table the form only
-- held its values in React state: saving showed a success message and stored
-- nothing.
create table if not exists user_profiles (
  user_id text primary key,
  nickname text,
  phone text,
  birthday date,
  gender text,
  bio text,
  email_notification boolean not null default true,
  report_notification boolean not null default true,
  weekly_report boolean not null default false,
  marketing_email boolean not null default false,
  show_stats boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A member asking for their account to be removed. Handled by a human, so the
-- request has to be recorded somewhere an admin can see it.
create table if not exists account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  email text,
  status text not null default 'pending',
  requested_at timestamptz not null default now(),
  handled_at timestamptz
);

create unique index if not exists account_deletion_requests_pending_uniq
  on account_deletion_requests (user_id)
  where status = 'pending';
