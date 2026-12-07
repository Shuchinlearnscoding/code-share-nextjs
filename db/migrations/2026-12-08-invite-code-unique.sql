-- Stop the duplicate invite codes the testers hit by double-clicking "新增".
-- Soft-delete any existing duplicate first (keep the oldest row of each group),
-- using the app's own soft-delete convention rather than removing data.
update invite_codes
set status = 'deleted', updated_at = now()
where id in (
  select id from (
    select id,
           row_number() over (
             partition by user_id, platform_id, code
             order by created_at asc, id asc
           ) as rn
    from invite_codes
    where status <> 'deleted' and user_id is not null and code is not null
  ) ranked
  where ranked.rn > 1
);

-- Partial unique index: one live code per (owner, platform, code).
-- Deleted rows are excluded so a user can re-add a code they removed.
create unique index if not exists invite_codes_owner_platform_code_uniq
  on invite_codes (user_id, platform_id, code)
  where user_id is not null and code is not null and status <> 'deleted';
