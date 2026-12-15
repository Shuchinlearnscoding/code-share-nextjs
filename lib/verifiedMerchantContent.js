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
//   expiresAt:   optional; when the programme ends, as an ISO 8601 timestamp
//                with an explicit offset. Exclusive: from this instant on the
//                entry counts as missing, so the page stops showing it and the
//                sitemap stops listing the page on its account. Codes users
//                shared for the platform are not affected.
// A platform's activity_description is free text typed by users and admins,
// not a verified source, and never counts as one of these.
//
// Add a merchant only after checking its official page; never fill in fields
// from memory. Copy is paraphrased, not quoted.
// Kept free of other imports so it runs under plain `node --test`.

const ENTRIES = {
  // 第一銀行 iLEO 數位帳戶「2026iLEO MGM」推薦活動.
  'ileo-1f382b91': {
    rewards: [
      '推薦人：符合資格者可獲得新臺幣 200 元，撥入本人的 iLEO 帳戶。',
      '被推薦的新戶：符合資格者可獲得新臺幣 100 元，撥入本人的 iLEO 帳戶。',
      '名額有限，以前 20,000 名為限，額滿即止；是否獲得獎勵以第一銀行認定為準，不保證每位參加者都能拿到。',
    ],
    eligibility: [
      '活動期間：2026/10/1 至 2026/12/31（台灣時間）。',
      '推薦人：已持有 iLEO 數位帳戶的本國自然人。',
      '被推薦人：從未開立過 iLEO 數位帳戶的本國自然人。',
    ],
    steps: [
      '推薦人取得第一銀行提供的專屬推薦連結，分享給親友。',
      '新戶透過這個推薦連結，首次申請 iLEO 數位帳戶。',
      '在銀行的申請流程中選擇「2026iLEO MGM」活動。',
      '新戶在 2027/1/31 前，登入第一銀行支援的網路銀行或行動銀行 App。',
      '符合所有條件後，獎勵依第一銀行規定分別撥入雙方的 iLEO 帳戶。',
    ],
    sourceUrl: 'https://www.firstbank.com.tw/sites/fcb/zh_TW/1565714066268',
    checkedAt: '2026-12-15',
    // End of 2026/12/31 in Taiwan.
    expiresAt: '2027-01-01T00:00:00+08:00',
  },
};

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

const ISO_TIMESTAMP_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

function notYetExpired(value, now) {
  // Leaving it out means no known end date. A timestamp without an offset
  // would depend on the server's time zone, so it is rejected.
  if (value === undefined) return true;
  if (typeof value !== 'string' || !ISO_TIMESTAMP_WITH_OFFSET.test(value)) return false;
  const expiry = Date.parse(value);
  return !Number.isNaN(expiry) && now.getTime() < expiry;
}

/**
 * True only when every field a reader needs is present and well formed, and
 * the programme has not passed its expiresAt.
 */
export function isCompleteVerifiedContent(entry, now = new Date()) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
  return (
    nonEmptyStringList(entry.rewards) &&
    nonEmptyStringList(entry.eligibility) &&
    nonEmptyStringList(entry.steps) &&
    officialHttpsUrl(entry.sourceUrl) &&
    pastCalendarDate(entry.checkedAt, now) &&
    optionalNonEmptyString(entry.redemptionWindow) &&
    notYetExpired(entry.expiresAt, now)
  );
}

/** The verified entry for a slug, or null. Incomplete or expired entries count as none. */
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
    // Carried along so merchantIndexDecision re-checks the same expiry.
    ...(entry.expiresAt !== undefined && { expiresAt: entry.expiresAt }),
  };
}
