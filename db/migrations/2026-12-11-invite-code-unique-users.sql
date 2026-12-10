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
