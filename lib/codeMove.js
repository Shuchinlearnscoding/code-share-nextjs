// Admin-only, one-at-a-time move of a single invite code to another platform
// (DAI-181): for codes whose product an admin has confirmed, e.g. a code on
// the general 聯邦銀行 page that is really for one card. There is no batch move
// and no code-level review queue on purpose.
//
// Takes `sql` and `notify` as arguments so it runs under plain `node --test`
// against PGlite; lib/brandServer.js binds the real ones.
import { validateInviteValue } from './inviteCodeFormat.js';

export const CODE_MOVE_ERRORS = {
  invalid_request: [400, '請求內容不正確'],
  code_not_found: [404, '找不到這組邀請碼'],
  stale_source: [409, '這組邀請碼已經不在原平台了，請重新整理後再試'],
  same_platform: [400, '目標平台和原平台相同'],
  target_not_found: [400, '找不到目標平台'],
  target_not_live: [400, '只能搬到上架中的平台'],
  conflict: [409, '搬移時資料有變動，請重新整理後再試'],
};

// Outcomes, also the `outcome` param of the owner's notification.
export const MOVE_OUTCOMES = Object.freeze({
  moved: 'moved',
  movedInactive: 'moved_inactive',
  duplicateRemoved: 'duplicate_removed',
});

function text(value, max = 64) {
  return typeof value === 'string' && value.trim() && value.trim().length <= max ? value.trim() : '';
}

export function parseMoveCodeRequest(body) {
  const codeId = text(body?.codeId);
  const fromPlatformId = text(body?.fromPlatformId);
  const targetPlatformId = text(body?.targetPlatformId);
  if (!codeId || !fromPlatformId || !targetPlatformId) return { error: 'invalid_request' };
  if (fromPlatformId === targetPlatformId) return { error: 'same_platform' };
  return { codeId, fromPlatformId, targetPlatformId };
}

/** Does the value pass the target platform's rules (format, known link shapes)? */
export function fitsPlatform(code, platform) {
  const value = code.referral_url || code.code || code.raw_value || '';
  return !validateInviteValue({
    name: platform.name,
    slug: platform.slug,
    acceptsPlainCode: platform.accepts_plain_code,
    acceptsReferralUrl: platform.accepts_referral_url,
    codePattern: platform.code_pattern,
  }, value).error;
}

/** Codes from one platform, for the admin to pick from. Never deleted ones. */
export async function listPlatformCodes(sql, platformId) {
  const rows = await sql`
    select id, code, referral_url, raw_value, status, source_type, user_id, created_at
    from invite_codes
    where platform_id = ${platformId} and status <> 'deleted'
    order by created_at asc, id asc
  `;
  return rows.map((row) => ({
    id: row.id,
    value: row.referral_url || row.code || row.raw_value || '',
    status: row.status,
    sourceType: row.source_type,
    hasOwner: Boolean(row.user_id),
    createdAt: row.created_at,
  }));
}

/**
 * Move one code. The request names the platform the admin saw it on, so a
 * code that moved meanwhile is refused instead of being moved twice.
 *  - The same owner already has this code/link on the target: the moved copy
 *    is removed (soft delete), so they never end up with two.
 *  - The value breaks the target's rules: it moves but goes offline.
 * The owner is told either way.
 */
export async function moveInviteCode(sql, notify, request) {
  const parsed = parseMoveCodeRequest(request);
  if (parsed.error) return parsed;
  const { codeId, fromPlatformId, targetPlatformId } = parsed;

  const [code] = await sql`
    select id, platform_id, user_id, code, referral_url, raw_value, status
    from invite_codes where id = ${codeId} and status <> 'deleted'
  `;
  if (!code) return { error: 'code_not_found' };
  if (code.platform_id !== fromPlatformId) return { error: 'stale_source' };

  const platforms = await sql`
    select id, name, slug, status, category_id, accepts_plain_code, accepts_referral_url, code_pattern
    from referral_platforms where id = any(${[fromPlatformId, targetPlatformId]}::text[])
  `;
  const source = platforms.find((p) => p.id === fromPlatformId);
  const target = platforms.find((p) => p.id === targetPlatformId);
  if (!target) return { error: 'target_not_found' };
  if (!['active', 'wanted'].includes(target.status)) return { error: 'target_not_live' };

  let duplicate = false;
  if (code.user_id) {
    const [same] = await sql`
      select id from invite_codes
      where platform_id = ${targetPlatformId} and user_id = ${code.user_id} and status <> 'deleted'
        and ((${code.code}::text is not null and code = ${code.code})
          or (${code.referral_url}::text is not null and referral_url = ${code.referral_url}))
      limit 1
    `;
    duplicate = Boolean(same);
  }

  let outcome;
  let rows;
  try {
    if (duplicate) {
      outcome = MOVE_OUTCOMES.duplicateRemoved;
      rows = await sql`
        update invite_codes set status = 'deleted', updated_at = now()
        where id = ${codeId} and platform_id = ${fromPlatformId} and status <> 'deleted'
        returning id
      `;
    } else {
      const goesOffline = code.status === 'active' && !fitsPlatform(code, target);
      outcome = goesOffline ? MOVE_OUTCOMES.movedInactive : MOVE_OUTCOMES.moved;
      rows = await sql`
        update invite_codes set
          platform_id = ${targetPlatformId},
          category_id = ${target.category_id},
          status = case when ${goesOffline}::boolean then 'inactive' else status end,
          updated_at = now()
        where id = ${codeId} and platform_id = ${fromPlatformId} and status <> 'deleted'
        returning id
      `;
    }
  } catch (err) {
    // The owner/platform/code unique index: the same code arrived on the
    // target between our check and the update.
    if (err?.code === '23505') return { error: 'conflict' };
    throw err;
  }
  if (rows.length === 0) return { error: 'stale_source' };

  if (code.user_id) {
    await notify([code.user_id], {
      type: 'code_moved',
      params: {
        fromPlatformName: source?.name || '',
        platformName: target.name,
        slug: target.slug,
        outcome,
      },
      link: '/manageCode',
    });
  }

  return {
    outcome,
    codeId,
    source: source ? { id: source.id, slug: source.slug } : null,
    target: { id: target.id, slug: target.slug, name: target.name },
  };
}
