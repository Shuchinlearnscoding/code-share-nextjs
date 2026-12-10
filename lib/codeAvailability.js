// Limited-use codes and the "try another" pick, kept free of other imports so
// it can be tested with plain `node --test` (see tests/codeAvailability.test.mjs).
//
// What we know about a code, and where it comes from:
// - use_limit: how many times the owner says it can be used (null = the
//   owner set no limit). We never guess a platform's own rules.
// - exhausted_at: the owner marked it used up. This is the only way a code
//   becomes "known exhausted"; copying or opening it never does.
// - attempt_count: distinct signed-in visitors who copied or opened it
//   (invite_code_unique_users). An attempt, not a confirmed redemption.

export const MAX_USE_LIMIT = 1000;

/** Owner input -> { value: null | 1..MAX_USE_LIMIT } or { error }. Blank means no limit. */
export function parseUseLimit(input) {
  if (input === undefined || input === null || String(input).trim() === '') {
    return { value: null };
  }
  const n = typeof input === 'number' ? input : Number(String(input).trim());
  if (!Number.isInteger(n) || n < 1 || n > MAX_USE_LIMIT) {
    return { error: 'invalid_use_limit' };
  }
  return { value: n };
}

/**
 * 'exhausted' and 'expired' are never served. Of the rest:
 * - 'open': no limit declared, so earlier attempts say nothing about it.
 * - 'untried': limited, and nobody we know of has tried it.
 * - 'partly_tried': limited, tried by fewer people than the limit.
 * - 'possibly_claimed': limited, tried by at least as many people as the
 *   limit. Nobody has confirmed a redemption, so it may or may not work.
 */
export function availabilityOf(row, now = new Date()) {
  if (row.exhausted_at) return 'exhausted';
  if (row.expires_at && new Date(row.expires_at).getTime() <= now.getTime()) return 'expired';

  const limit = row.use_limit ?? null;
  // The old action counter may include anonymous attempts. Use it only as a yes/no signal, never as a count of distinct users or redemptions.
  const attempts = Math.max(Number(row.attempt_count) || 0, Number(row.usage_count) > 0 ? 1 : 0);
  if (limit === null) return 'open';
  if (attempts === 0) return 'untried';
  if (attempts < limit) return 'partly_tried';
  return 'possibly_claimed';
}

const TIER = { open: 0, untried: 0, partly_tried: 1, possibly_claimed: 2 };

/**
 * Pick one code from a platform's candidates.
 *
 * Lower tiers always win; within a tier the pick is weighted by how many
 * platforms the owner contributes to (power(random, 1/w), largest key wins —
 * the same weighting the match query used before). A 'possibly_claimed' code
 * is only returned when nothing better is left, and the caller must tell the
 * visitor so.
 *
 * With `tryAnother`, codes this visitor already tried (`viewer_tried`) are
 * skipped too. Returns null when nothing is left — no other match is shown.
 */
export function pickCandidate(rows, { excludeIds = [], tryAnother = false, now = new Date(), random = Math.random } = {}) {
  const excluded = new Set(excludeIds);
  let best = null;

  for (const row of rows || []) {
    if (excluded.has(row.id)) continue;
    if (tryAnother && row.viewer_tried) continue;

    const availability = availabilityOf(row, now);
    const tier = TIER[availability];
    if (tier === undefined) continue;

    const weight = Math.max(Number(row.weight) || 1, 1);
    const key = random() ** (1 / weight);
    if (!best || tier < best.tier || (tier === best.tier && key > best.key)) {
      best = { row, tier, key, availability };
    }
  }

  return best ? { row: best.row, possiblyClaimed: ['partly_tried', 'possibly_claimed'].includes(best.availability) } : null;
}
