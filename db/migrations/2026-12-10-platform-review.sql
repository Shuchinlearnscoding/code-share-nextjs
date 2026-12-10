-- Platform review: user-requested platforms are stored as real (pending)
-- platforms with the user's code attached, so approving one makes the code
-- live at once instead of it having been thrown away. Admins approve, merge
-- (typos / duplicates into one canonical platform) or reject with a reason,
-- and the users concerned get an in-app notification.

-- 'merged': a pending platform folded into another one; its codes moved there.
alter table referral_platforms drop constraint if exists referral_platforms_status_check;
alter table referral_platforms add constraint referral_platforms_status_check
  check (status in ('active', 'wanted', 'pending', 'rejected', 'inactive', 'merged'));

alter table referral_platforms add column if not exists icon_url text;
alter table referral_platforms add column if not exists requested_by text;
alter table referral_platforms add column if not exists review_note text;
alter table referral_platforms add column if not exists reviewed_by text;
alter table referral_platforms add column if not exists reviewed_at timestamptz;
alter table referral_platforms add column if not exists merged_into text references referral_platforms(id) on delete set null;

-- Requested platforms need a category before an admin has picked the real one.
insert into referral_categories (id, name, sort_order)
values ('uncategorized', '未分類', 9999)
on conflict (id) do nothing;

-- Other spellings that resolve to a platform. Written when a request is merged,
-- so the next person who types the same typo lands on the right platform.
create table if not exists referral_platform_aliases (
  alias text primary key check (alias = lower(alias)),
  platform_id text not null references referral_platforms(id) on delete cascade,
  created_by text,
  created_at timestamptz not null default now()
);

create index if not exists referral_platform_aliases_platform_id_idx on referral_platform_aliases(platform_id);

-- In-app notifications (the bell). Text is not stored: `type` + `params` are
-- rendered by the client in the reader's language.
create table if not exists user_notifications (
  id bigserial primary key,
  user_id text not null,
  type text not null,
  params jsonb not null default '{}'::jsonb,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists user_notifications_user_created_idx on user_notifications(user_id, created_at desc);
create index if not exists user_notifications_unread_idx on user_notifications(user_id) where read_at is null;

-- Earlier requests were only logged in referral_review_issues and their codes
-- were dropped. Turn each distinct requested name (that is not already a
-- platform) into a pending platform so it can still be reviewed and the
-- requester notified; they will have to add the code again once approved.
insert into referral_platforms (id, category_id, name, slug, status, requested_by, created_at, updated_at)
select
  substr(md5(random()::text || req.key), 1, 16),
  'uncategorized',
  req.name,
  'pending-' || substr(md5(req.key), 1, 12),
  'pending',
  req.requested_by,
  req.first_at,
  now()
from (
  select distinct on (lower(trim(platform_name)))
    lower(trim(platform_name)) as key,
    trim(platform_name) as name,
    payload->>'userId' as requested_by,
    min(created_at) over (partition by lower(trim(platform_name))) as first_at
  from referral_review_issues
  where issue_type = 'platform_requested' and coalesce(trim(platform_name), '') <> ''
  order by lower(trim(platform_name)), created_at asc
) req
where not exists (
  select 1 from referral_platforms p where lower(p.name) = req.key
)
on conflict (slug) do nothing;

-- Two people requesting the same new name share one pending platform.
create unique index if not exists referral_platforms_pending_name_uniq
  on referral_platforms (lower(name)) where status = 'pending';
