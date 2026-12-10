// Unique-user tracking for invite codes, kept free of other imports so it can
// be tested with plain `node --test` (see tests/codeInteractions.test.mjs).
//
// "Unique users" = distinct signed-in visitors, other than the owner, who
// copied a code or opened its referral link. It is an interaction count, not
// a verified redemption: nothing tells us the visitor actually signed up.

/**
 * Turn the row from the record query into an outcome. Exported for tests.
 * The owner id is used only for the comparison and never leaves this module.
 */
export function classifyInteraction(row, actorUserId) {
  if (!row || row.found === 0) return { counted: false, reason: 'not_found' };
  if (!row.owner_id) return { counted: false, reason: 'no_owner' };
  if (row.owner_id === actorUserId) return { counted: false, reason: 'own_code' };
  if (row.inserted > 0) return { counted: true, reason: 'counted' };
  return { counted: false, reason: 'already_counted' };
}

/**
 * Record that `actorUserId` interacted with `inviteCodeId`, at most once ever.
 *
 * `actorUserId` must come from the server session, never the request body.
 * Anonymous visitors are not counted and cause no write. Deduplication is the
 * (invite_code_id, actor_user_id) primary key plus `on conflict do nothing`,
 * so retries, double clicks, and the same person arriving from the home page
 * and from /p/[slug] all land on the same row. The eligibility checks (code
 * exists, has an owner, actor is not the owner) are in the same statement as
 * the insert, so there is no window between checking and writing.
 */
export async function recordUniqueInteraction(sql, { inviteCodeId, actorUserId }) {
  if (!actorUserId) return { counted: false, reason: 'anonymous' };
  if (!inviteCodeId) return { counted: false, reason: 'not_found' };

  const [row] = await sql`
    with target as (
      select id, user_id
      from invite_codes
      where id = ${inviteCodeId} and status <> 'deleted'
    ),
    inserted as (
      insert into invite_code_unique_users (invite_code_id, actor_user_id)
      select id, ${actorUserId}
      from target
      where user_id is not null and user_id <> ${actorUserId}
      on conflict (invite_code_id, actor_user_id) do nothing
      returning invite_code_id
    )
    select
      (select count(*) from target)::integer as found,
      (select user_id from target) as owner_id,
      (select count(*) from inserted)::integer as inserted
  `;

  return classifyInteraction(row, actorUserId);
}
