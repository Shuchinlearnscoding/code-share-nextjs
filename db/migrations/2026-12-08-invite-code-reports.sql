-- Report tracking: one row per (invite code, reporting user).
-- Replaces the old localStorage-only report store, which could never count
-- more than one report per browser and so never reached the suspend threshold.
create table if not exists invite_code_reports (
  id bigserial primary key,
  invite_code_id text not null references invite_codes(id) on delete cascade,
  reporter_user_id text not null,
  reason text,
  created_at timestamptz not null default now(),
  constraint invite_code_reports_unique_reporter unique (invite_code_id, reporter_user_id)
);

create index if not exists invite_code_reports_invite_code_id_idx
  on invite_code_reports(invite_code_id);
create index if not exists invite_code_reports_reporter_user_id_idx
  on invite_code_reports(reporter_user_id);

-- Backfill report_count from any rows that already exist (no-op on a fresh table).
update invite_codes ic
set report_count = sub.count
from (
  select invite_code_id, count(*)::integer as count
  from invite_code_reports
  group by invite_code_id
) sub
where sub.invite_code_id = ic.id
  and ic.report_count <> sub.count;
