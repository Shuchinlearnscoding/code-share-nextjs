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
