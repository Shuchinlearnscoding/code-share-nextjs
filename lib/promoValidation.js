// Pure validation, formatting, allowlist projection and SEO helpers for
// merchant promo codes (/promos). Zero DB or Next.js imports so it runs
// cleanly in client components and plain `node --test`.

export const PROMO_OFFER_TYPES = Object.freeze(['general', 'category', 'payment_card']);
export const PROMO_STATUSES = Object.freeze(['draft', 'pending_review', 'active', 'inactive']);
export const PROMO_URL_TYPES = Object.freeze(['affiliate', 'official']);

export const TAIPEI_OFFSET = '+08:00';
export const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const OFFER_TYPE_SET = new Set(PROMO_OFFER_TYPES);
const STATUS_SET = new Set(PROMO_STATUSES);
const URL_TYPE_SET = new Set(PROMO_URL_TYPES);

const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const LOCAL_DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/;
const ISO_OFFSET_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|([+-])(\d{2}):(\d{2}))$/;

function isValidCalendarParts(year, month, day, hour = 0, minute = 0, second = 0) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) return false;
  const check = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() + 1 === month &&
    check.getUTCDate() === day &&
    check.getUTCHours() === hour &&
    check.getUTCMinutes() === minute &&
    check.getUTCSeconds() === second
  );
}

/**
 * Normalizes a promo code without altering casing or restricting non-ASCII /
 * Chinese characters. Only outer whitespace is trimmed. Empty input returns
 * null (code-less / claim-link offer). Returns undefined on invalid input.
 */
export function normalizePromoCode(raw) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > 120 || CONTROL_CHARS.test(trimmed)) return undefined;
  return trimmed;
}

/**
 * Normalizes a merchant slug for stable /promos#<merchant-slug> anchors and
 * case-insensitive merchant grouping. Supports ASCII and CJK characters.
 */
export function normalizeMerchantSlug(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[/?#%\\"'<>]+/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100);
}

/**
 * Per-merchant deduplication key for code-based promos: lowercased merchant
 * slug + exact outer-trimmed code (preserving case and non-ASCII characters).
 * Returns null for code-less offers.
 */
export function promoCodeDedupeKey(merchantSlug, rawCode) {
  const slug = normalizeMerchantSlug(merchantSlug);
  const code = normalizePromoCode(rawCode);
  if (!slug || !code) return null;
  return `${slug}\u0000${code}`;
}

/**
 * Validates an external promo URL: strictly https://, non-empty host, no
 * embedded credentials, no whitespace or control characters.
 * Returns { valid: true, url: string | null } or { valid: false, error: string }.
 */
export function parseSafeHttpsUrl(raw) {
  if (raw === undefined || raw === null) return { valid: true, url: null };
  if (typeof raw !== 'string') return { valid: false, error: '網址格式不正確' };
  const trimmed = raw.trim();
  if (!trimmed) return { valid: true, url: null };
  if (trimmed.length > 2000 || /\s/.test(trimmed) || CONTROL_CHARS.test(trimmed)) {
    return { valid: false, error: '網址不可包含空白或無效字元' };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: '網址格式不正確' };
  }
  if (parsed.protocol !== 'https:') {
    return { valid: false, error: '網址必須使用 https://' };
  }
  if (!parsed.hostname || parsed.username || parsed.password) {
    return { valid: false, error: '網址不可包含帳密資訊且須含有效網域' };
  }
  return { valid: true, url: parsed.href };
}

/** Convenience wrapper returning the safe https:// URL string or null. */
export function sanitizePromoUrl(raw) {
  const result = parseSafeHttpsUrl(raw);
  return result.valid ? result.url : null;
}

/**
 * Required HTML rel attribute for outbound promo links.
 * Affiliate links MUST carry `sponsored noopener noreferrer`;
 * non-affiliate official links use `noopener noreferrer`.
 */
export function relForPromoUrl(urlType) {
  return urlType === 'affiliate'
    ? 'sponsored noopener noreferrer'
    : 'noopener noreferrer';
}

/**
 * Parses a timestamp using Taiwan time (+08:00) semantics:
 * - Empty/null -> null
 * - ISO string with explicit offset (Z or ±HH:MM) -> validated ISO string
 * - Local datetime string without offset (YYYY-MM-DDTHH:mm[:ss]) -> interpreted as +08:00
 * - Date-only string (YYYY-MM-DD):
 *     mode='start' -> YYYY-MM-DDT00:00:00+08:00
 *     mode='end'   -> exclusive next-day 00:00:00+08:00 (end of that Taiwan day)
 * Returns undefined when malformed or non-existent calendar date.
 */
export function parseTaipeiTimestamp(raw, { mode = 'start' } = {}) {
  if (raw === undefined || raw === null) return null;
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? undefined : raw.toISOString();
  }
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const dateOnly = DATE_ONLY_RE.exec(trimmed);
  if (dateOnly) {
    const [, y, m, d] = dateOnly;
    const year = Number(y);
    const month = Number(m);
    const day = Number(d);
    if (!isValidCalendarParts(year, month, day)) return undefined;
    const utcMs = Date.UTC(year, month - 1, day, 0, 0, 0) - TAIPEI_OFFSET_MS;
    const finalMs = mode === 'end' ? utcMs + DAY_MS : utcMs;
    return new Date(finalMs).toISOString();
  }

  const localMatch = LOCAL_DATETIME_RE.exec(trimmed);
  if (localMatch) {
    const [, y, m, d, hh, mm, ss = '0', ms = '0'] = localMatch;
    const year = Number(y);
    const month = Number(m);
    const day = Number(d);
    const hour = Number(hh);
    const minute = Number(mm);
    const second = Number(ss);
    if (!isValidCalendarParts(year, month, day, hour, minute, second)) return undefined;
    const millis = Number(ms.padEnd(3, '0'));
    const utcMs = Date.UTC(year, month - 1, day, hour, minute, second, millis) - TAIPEI_OFFSET_MS;
    return new Date(utcMs).toISOString();
  }

  const isoMatch = ISO_OFFSET_RE.exec(trimmed);
  if (isoMatch) {
    const [, y, m, d, hh, mm, ss = '0', ms = '0', tz, sign, tzH, tzM] = isoMatch;
    const year = Number(y);
    const month = Number(m);
    const day = Number(d);
    const hour = Number(hh);
    const minute = Number(mm);
    const second = Number(ss);
    if (!isValidCalendarParts(year, month, day, hour, minute, second)) return undefined;
    if (tz !== 'Z') {
      const offH = Number(tzH);
      const offM = Number(tzM);
      if (offH > 23 || offM > 59) return undefined;
      const offsetMinutes = (sign === '+' ? 1 : -1) * (offH * 60 + offM);
      const millis = Number(ms.padEnd(3, '0'));
      const utcMs = Date.UTC(year, month - 1, day, hour, minute, second, millis) - offsetMinutes * 60 * 1000;
      return new Date(utcMs).toISOString();
    }
    const millis = Number(ms.padEnd(3, '0'));
    return new Date(Date.UTC(year, month - 1, day, hour, minute, second, millis)).toISOString();
  }

  return undefined;
}

/**
 * Formats an ISO timestamp into a Taiwan-time (+08:00) `YYYY-MM-DDTHH:mm`
 * string suitable for `<input type="datetime-local">` in the admin form.
 */
export function formatTaipeiDateTimeInput(value) {
  if (!value) return '';
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  if (Number.isNaN(ms)) return '';
  const taipei = new Date(ms + TAIPEI_OFFSET_MS);
  const pad = (n) => String(n).padStart(2, '0');
  return `${taipei.getUTCFullYear()}-${pad(taipei.getUTCMonth() + 1)}-${pad(taipei.getUTCDate())}T${pad(taipei.getUTCHours())}:${pad(taipei.getUTCMinutes())}`;
}

/**
 * Formats an ISO timestamp for display in Taiwan time (+08:00).
 * Exclusive midnight boundaries (00:00:00.000 +08:00, e.g. 2027-01-01T00:00:00+08:00
 * representing end of 2026/12/31) display as the inclusive calendar day (2026/12/31).
 */
export function getTaipeiExpiryInfo(expiresAt, now = new Date()) {
  if (!expiresAt) return null;
  const expiryMs = expiresAt instanceof Date ? expiresAt.getTime() : Date.parse(expiresAt);
  if (Number.isNaN(expiryMs)) return null;
  const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);
  if (Number.isNaN(nowMs)) return null;

  const isExpired = nowMs >= expiryMs;
  const shiftedExpiry = new Date(expiryMs + TAIPEI_OFFSET_MS);
  const isExclusiveMidnight =
    shiftedExpiry.getUTCHours() === 0 &&
    shiftedExpiry.getUTCMinutes() === 0 &&
    shiftedExpiry.getUTCSeconds() === 0 &&
    shiftedExpiry.getUTCMilliseconds() === 0;

  const displayDate = new Date((isExclusiveMidnight ? expiryMs - 1 : expiryMs) + TAIPEI_OFFSET_MS);
  const pad = (n) => String(n).padStart(2, '0');
  const y = displayDate.getUTCFullYear();
  const m = pad(displayDate.getUTCMonth() + 1);
  const d = pad(displayDate.getUTCDate());
  const dateText = `${y}/${m}/${d}`;
  const isoDate = `${y}-${m}-${d}`;

  const nowTaipei = new Date(nowMs + TAIPEI_OFFSET_MS);
  const nowDayNum = Math.floor(
    Date.UTC(nowTaipei.getUTCFullYear(), nowTaipei.getUTCMonth(), nowTaipei.getUTCDate()) / DAY_MS,
  );
  const expiryDayNum = Math.floor(
    Date.UTC(displayDate.getUTCFullYear(), displayDate.getUTCMonth(), displayDate.getUTCDate()) / DAY_MS,
  );
  const daysLeft = expiryDayNum - nowDayNum;

  return {
    dateText,
    isoDate,
    daysLeft,
    isExpired,
    isToday: !isExpired && daysLeft <= 0,
    isExpiringSoon: !isExpired && daysLeft <= 3,
  };
}

/**
 * Checks whether a promo row (camelCase or snake_case) is currently active at
 * `now`: status === 'active', startsAt <= now, and now < expiresAt.
 */
export function isPromoActiveAt(promo, now = new Date()) {
  if (!promo || typeof promo !== 'object') return false;
  if (promo.status !== undefined && promo.status !== 'active') return false;
  const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);
  if (Number.isNaN(nowMs)) return false;

  const startsRaw = promo.startsAt !== undefined ? promo.startsAt : promo.starts_at;
  const expiresRaw = promo.expiresAt !== undefined ? promo.expiresAt : promo.expires_at;

  if (startsRaw) {
    const startsMs = startsRaw instanceof Date ? startsRaw.getTime() : Date.parse(startsRaw);
    if (Number.isNaN(startsMs) || nowMs < startsMs) return false;
  }
  if (expiresRaw) {
    const expiresMs = expiresRaw instanceof Date ? expiresRaw.getTime() : Date.parse(expiresRaw);
    if (Number.isNaN(expiresMs) || nowMs >= expiresMs) return false;
  }
  return true;
}

function toIsoOrNull(value) {
  if (!value) return null;
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

/**
 * Strict public allowlist projection for GET /api/promos and /promos SSR.
 * Internal fields (status, affiliateNetwork, sourceChannel, sourceMessageTs,
 * sourcePermalink, sourceRawText, createdBy, updatedBy, createdAt, updatedAt)
 * are never emitted here.
 */
export function toPublicPromoOffer(row) {
  const rawDestUrl = row.destinationUrl !== undefined ? row.destinationUrl : row.destination_url;
  const rawDestType = row.destinationUrlType !== undefined ? row.destinationUrlType : row.destination_url_type;
  const rawOfficialUrl = row.officialUrl !== undefined ? row.officialUrl : row.official_url;

  const destinationUrl = sanitizePromoUrl(rawDestUrl);
  const destinationUrlType = destinationUrl && URL_TYPE_SET.has(rawDestType) ? rawDestType : null;
  const safeDestinationUrl = destinationUrlType ? destinationUrl : null;
  const officialUrl = sanitizePromoUrl(rawOfficialUrl);

  const rawCode = row.code !== undefined ? row.code : null;
  const normalizedCode = normalizePromoCode(rawCode);
  const code = normalizedCode === undefined ? null : normalizedCode;

  const offerTypeRaw = row.offerType !== undefined ? row.offerType : row.offer_type;
  const offerType = OFFER_TYPE_SET.has(offerTypeRaw) ? offerTypeRaw : 'general';

  return {
    id: String(row.id),
    platformId: (row.platformId ?? row.platform_id) || null,
    merchantSlug: normalizeMerchantSlug(row.merchantSlug ?? row.merchant_slug ?? ''),
    merchantName: String(row.merchantName ?? row.merchant_name ?? '').trim(),
    code,
    title: String(row.title ?? '').trim(),
    summary: (row.summary ?? '') ? String(row.summary).trim() : null,
    conditions: (row.conditions ?? '') ? String(row.conditions).trim() : null,
    offerType,
    paymentRequirement: (row.paymentRequirement ?? row.payment_requirement)
      ? String(row.paymentRequirement ?? row.payment_requirement).trim()
      : null,
    quotaNote: (row.quotaNote ?? row.quota_note)
      ? String(row.quotaNote ?? row.quota_note).trim()
      : null,
    destinationUrl: safeDestinationUrl,
    destinationUrlType,
    officialUrl,
    startsAt: toIsoOrNull(row.startsAt ?? row.starts_at),
    expiresAt: toIsoOrNull(row.expiresAt ?? row.expires_at),
  };
}

/**
 * Full projection for /admin/promos and /api/admin/promos (authenticated admins only).
 */
export function toAdminPromoOffer(row) {
  return {
    ...toPublicPromoOffer(row),
    status: STATUS_SET.has(row.status) ? row.status : 'draft',
    affiliateNetwork: (row.affiliateNetwork ?? row.affiliate_network) || null,
    sourceChannel: (row.sourceChannel ?? row.source_channel) || null,
    sourceMessageTs: (row.sourceMessageTs ?? row.source_message_ts) || null,
    sourcePermalink: (row.sourcePermalink ?? row.source_permalink) || null,
    sourceRawText: (row.sourceRawText ?? row.source_raw_text) || null,
    createdBy: (row.createdBy ?? row.created_by) || null,
    updatedBy: (row.updatedBy ?? row.updated_by) || null,
    createdAt: toIsoOrNull(row.createdAt ?? row.created_at),
    updatedAt: toIsoOrNull(row.updatedAt ?? row.updated_at),
  };
}

/**
 * Filters raw DB rows to active, in-window promos and projects only public fields.
 */
export function filterPublicPromos(rows, now = new Date()) {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((row) => isPromoActiveAt(row, now))
    .map(toPublicPromoOffer);
}

function optionalText(value, maxLen) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > maxLen) return undefined;
  return trimmed;
}

/**
 * Validates and normalizes admin POST/PATCH input for promo_codes.
 * Returns { value } on success or { error } on validation failure.
 */
export function validatePromoInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { error: '請求格式不正確' };
  }

  const platformId = optionalText(input.platformId, 120);
  if (platformId === undefined) return { error: '關聯平台 ID 格式不正確' };

  const merchantName = optionalText(input.merchantName, 120);
  if (!merchantName) return { error: '請填寫商戶名稱（120 字以內）' };

  const merchantSlug = normalizeMerchantSlug(input.merchantSlug || merchantName);
  if (!merchantSlug) return { error: '請填寫有效的商戶 slug' };

  const code = normalizePromoCode(input.code);
  if (code === undefined) return { error: '優惠碼格式不正確（最多 120 字，不可含控制字元）' };

  const title = optionalText(input.title, 200);
  if (!title) return { error: '請填寫優惠標題（200 字以內）' };

  const summary = optionalText(input.summary, 400);
  if (summary === undefined) return { error: '優惠摘要最多 400 字' };

  const conditions = optionalText(input.conditions, 2000);
  if (conditions === undefined) return { error: '使用條件最多 2000 字' };

  const offerType = input.offerType || 'general';
  if (!OFFER_TYPE_SET.has(offerType)) {
    return { error: '優惠類型僅允許 general、category 或 payment_card' };
  }

  const paymentRequirement = optionalText(input.paymentRequirement, 300);
  if (paymentRequirement === undefined) return { error: '付款卡限制說明最多 300 字' };

  const quotaNote = optionalText(input.quotaNote, 300);
  if (quotaNote === undefined) return { error: '限量或時段說明最多 300 字' };

  const destCheck = parseSafeHttpsUrl(input.destinationUrl);
  if (!destCheck.valid) return { error: `目標連結：${destCheck.error}` };
  const destinationUrl = destCheck.url;

  let destinationUrlType = optionalText(input.destinationUrlType, 40);
  if (destinationUrlType === undefined) return { error: '目標連結類型格式不正確' };
  if (destinationUrl) {
    if (!destinationUrlType || !URL_TYPE_SET.has(destinationUrlType)) {
      return { error: '設定目標連結時必須指定連結類型（affiliate 或 official）' };
    }
  } else {
    destinationUrlType = null;
  }

  const officialCheck = parseSafeHttpsUrl(input.officialUrl);
  if (!officialCheck.valid) return { error: `官方網址：${officialCheck.error}` };
  const officialUrl = officialCheck.url;

  const affiliateNetwork = optionalText(input.affiliateNetwork, 80);
  if (affiliateNetwork === undefined) return { error: '聯盟網名稱最多 80 字' };

  const startsAt = parseTaipeiTimestamp(input.startsAt, { mode: 'start' });
  const expiresAt = parseTaipeiTimestamp(input.expiresAt, { mode: 'end' });
  if (startsAt === undefined || expiresAt === undefined) {
    return { error: '開始或結束時間格式不正確（請使用台灣時間 +08:00 或有效 ISO 時間）' };
  }
  if (startsAt && expiresAt && Date.parse(expiresAt) <= Date.parse(startsAt)) {
    return { error: '結束時間必須晚於開始時間' };
  }

  const status = input.status || 'draft';
  if (!STATUS_SET.has(status)) {
    return { error: '狀態僅允許 draft、pending_review、active 或 inactive' };
  }

  // Optional provenance fields (admin audit only)
  const sourceChannel = optionalText(input.sourceChannel, 120);
  const sourceMessageTs = optionalText(input.sourceMessageTs, 120);
  const sourcePermalinkCheck = parseSafeHttpsUrl(input.sourcePermalink);
  if (!sourcePermalinkCheck.valid) return { error: `來源連結：${sourcePermalinkCheck.error}` };
  const sourceRawText = optionalText(input.sourceRawText, 10000);
  if (sourceChannel === undefined || sourceMessageTs === undefined || sourceRawText === undefined) {
    return { error: '來源稽核欄位格式不正確' };
  }

  return {
    value: {
      platformId,
      merchantSlug,
      merchantName,
      code,
      title,
      summary,
      conditions,
      offerType,
      paymentRequirement,
      quotaNote,
      destinationUrl,
      destinationUrlType,
      officialUrl,
      affiliateNetwork,
      startsAt,
      expiresAt,
      status,
      sourceChannel,
      sourceMessageTs,
      sourcePermalink: sourcePermalinkCheck.url,
      sourceRawText,
    },
  };
}

/** Conditional sitemap entry for /promos: included only when active promos exist. */
export function buildPromoSitemapEntries({ base, hasActivePromos }) {
  if (!hasActivePromos) return [];
  return [{ url: `${base}/promos`, changeFrequency: 'daily', priority: 0.8 }];
}

/** Robots directive for /promos: indexable when active promos exist, noindex when empty. */
export function promoRobots(hasActivePromos) {
  return hasActivePromos ? undefined : { index: false, follow: true };
}
