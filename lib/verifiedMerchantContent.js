// Hand-checked facts about a merchant's own referral programme, keyed by
// platform slug. An entry here is the only thing that keeps a /p/<slug> page
// with no shared codes indexable (see lib/merchantPages.js), so every field
// must be read off the merchant's official page by a person:
//   rewards:     what each side gets, as the official page states it
//   eligibility: who qualifies
//   steps:       how to join, in order
//   sourceUrl:   the official https page the above was read from
//   checkedAt:   'YYYY-MM-DD' the source was last read
//   redemptionWindow: optional; the redemption period exactly as the official
//                page states it. Leave it out rather than guess.
// A platform's activity_description is free text typed by users and admins,
// not a verified source, and never counts as one of these.
//
// Empty on purpose: nothing has been verified yet. Add a merchant only after
// checking its official page; never fill in fields from memory.
// Kept free of other imports so it runs under plain `node --test`.

const ENTRIES = {};

function nonEmptyStringList(value) {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => typeof item === 'string' && item.trim() !== '')
  );
}

function officialHttpsUrl(value) {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && url.hostname !== '';
  } catch {
    return false;
  }
}

function pastCalendarDate(value, now) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // Rejects 2026-02-30 and friends, which Date would roll over.
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
  return date.getTime() <= now.getTime();
}

function optionalNonEmptyString(value) {
  // Leaving it out is fine; an explicit blank or non-string value is not.
  return value === undefined || (typeof value === 'string' && value.trim() !== '');
}

/** True only when every field a reader needs is present and well formed. */
export function isCompleteVerifiedContent(entry, now = new Date()) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
  return (
    nonEmptyStringList(entry.rewards) &&
    nonEmptyStringList(entry.eligibility) &&
    nonEmptyStringList(entry.steps) &&
    officialHttpsUrl(entry.sourceUrl) &&
    pastCalendarDate(entry.checkedAt, now) &&
    optionalNonEmptyString(entry.redemptionWindow)
  );
}

/** The verified entry for a slug, or null. Incomplete entries count as none. */
export function getVerifiedMerchantContent(slug, registry = ENTRIES, now = new Date()) {
  if (typeof slug !== 'string' || !Object.hasOwn(registry, slug)) return null;
  const entry = registry[slug];
  if (!isCompleteVerifiedContent(entry, now)) return null;
  return {
    rewards: [...entry.rewards],
    eligibility: [...entry.eligibility],
    steps: [...entry.steps],
    sourceUrl: entry.sourceUrl,
    checkedAt: entry.checkedAt,
    ...(entry.redemptionWindow !== undefined && { redemptionWindow: entry.redemptionWindow }),
  };
}
