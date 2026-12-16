/**
 * Reads a pasted referral share text into a *proposal* for the add-code form.
 *
 * Runs in the browser only; the raw text is never sent anywhere or stored. Only
 * what the member applies and submits from the review step reaches the API,
 * where lib/inviteCodeFormat.js validates it again. No URL is ever fetched or
 * followed, short links included.
 *
 * parseSharePaste() returns
 *   { status: 'ok', kind: 'link' | 'code', merchantId, value, codePreview,
 *     rewardPreview, platformId }
 * or { status: 'error', error, detail? }. It never guesses: a lookalike link,
 * two different candidates, or a code line that disagrees with the link makes
 * the whole paste an error and the member falls back to the manual form.
 */
import { MERCHANTS, PATTERNED_MERCHANT_IDS, inspectMerchantUrl, merchantIdForPlatform } from './merchantLinks.js';
import { validateInviteValue } from './inviteCodeFormat.js';

export const MAX_PASTE_LENGTH = 5000;
const MAX_REWARD_LINE = 200;
const MAX_REWARD_PREVIEW = 500;

// ASCII only, so a CJK character right after a link ends the link.
const URL_PATTERN = /https?:\/\/[^\s\u0080-￿<>"'`]+/gi;
const TRAILING_PUNCTUATION = /[.,;:!?)\]}]+$/;

const REFERRAL_CODE_LABEL =
  '(?:推薦碼|邀請碼|推薦代碼|邀請代碼|MGM\\s*碼|MGM\\s*code|referral\\s*code|invite\\s*code|invitation\\s*code)';
const NEXT_CODE_LINE = new RegExp(`${REFERRAL_CODE_LABEL}\\s*[:：]\\s*([A-Za-z0-9_-]+)`, 'gi');
// Standalone-code merchants may also label a code as a promo code / serial.
const STANDALONE_CODE_LINE = new RegExp(
  `(?:${REFERRAL_CODE_LABEL}|優惠碼|序號|promo\\s*code|code)\\s*[:：]\\s*([A-Za-z0-9_-]+)`,
  'gi',
);

// Lines that state a reward or a condition. They are copied verbatim, never
// reworded, so no currency or condition can be added that the text lacks.
const REWARD_LINE =
  /[$＄%％]|\d\s*元|折|回饋|獎勵|優惠|現金|點數|紅利|新用戶|新戶|首次|首筆|首單|滿|消費|限|期間|有效|到期|reward|bonus|credit|cash\s?back|discount|\bfree\b|\boff\b|first|new (?:user|customer|member)|minimum|spend|valid|until|expires?|conditions?/i;

function extractUrls(text) {
  const found = [];
  for (const match of text.matchAll(URL_PATTERN)) {
    const url = match[0].replace(TRAILING_PUNCTUATION, '');
    if (url) found.push(url);
  }
  return [...new Set(found)];
}

function distinctLabelled(text, pattern) {
  const values = new Set();
  for (const match of text.matchAll(pattern)) values.add(match[1]);
  return [...values];
}

function rewardPreview(text) {
  const lines = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(URL_PATTERN, '').replace(/\s+/g, ' ').trim();
    if (!line || !REWARD_LINE.test(line)) continue;
    lines.push(line.length > MAX_REWARD_LINE ? `${line.slice(0, MAX_REWARD_LINE)}…` : line);
  }
  return [...new Set(lines)].join('\n').slice(0, MAX_REWARD_PREVIEW);
}

/** Platforms (from the catalog list) that stand for a merchant. */
export function platformsForMerchant(merchantId, platforms = []) {
  return platforms.filter((p) => merchantIdForPlatform(p) === merchantId);
}

function fail(error, detail) {
  return detail ? { status: 'error', error, detail } : { status: 'error', error };
}

/**
 * platform: the platform currently selected in the form (or null)
 * platforms: the catalog list, used only to suggest a platform when none is chosen
 */
export function parseSharePaste(text, { platform = null, platforms = [] } = {}) {
  const input = String(text ?? '');
  if (!input.trim()) return fail('empty');
  if (input.length > MAX_PASTE_LENGTH) return fail('too_long');

  const urls = extractUrls(input);
  const matches = [];
  for (const url of urls) {
    for (const merchantId of PATTERNED_MERCHANT_IDS) {
      const verdict = inspectMerchantUrl(merchantId, url);
      if (verdict.kind === 'reject') return fail(verdict.reason);
      if (verdict.kind === 'match') matches.push({ merchantId, ...verdict });
    }
  }

  const selectedMerchant = merchantIdForPlatform(platform);

  if (matches.length > 0) {
    if (new Set(matches.map((m) => m.merchantId)).size > 1) return fail('conflict');
    if (new Set(matches.map((m) => m.link)).size > 1) return fail('conflict');

    const { merchantId, link, codeParam } = matches[0];
    if (platform && selectedMerchant !== merchantId) return fail('platform_mismatch');

    // NEXT Bank: the share text states the code on its own line. It has to
    // agree with the link; it is shown as a preview and not stored separately.
    let codePreview = null;
    if (merchantId === 'nextBank') {
      const stated = distinctLabelled(input, NEXT_CODE_LINE);
      if (stated.length > 1) return fail('code_conflict');
      if (stated.length === 1) {
        if (stated[0] !== codeParam) return fail('code_mismatch');
        codePreview = stated[0];
      }
    }

    // The same check the API applies on submit.
    const checked = validateInviteValue(
      { ...(platform || {}), name: platform?.name || MERCHANTS[merchantId].aliases[0] },
      link,
    );
    if (checked.error) return fail('invalid', checked.error);

    let platformId = platform?.id ?? null;
    let suggestedPlatformName = null;
    if (!platformId) {
      const candidates = platformsForMerchant(merchantId, platforms);
      platformId = candidates.length === 1 ? candidates[0].id : null;
      // Klook is recognised even when it is not yet in the public catalog.
      // Use the existing pending-review flow, never create a live merchant.
      if (merchantId === 'klook' && candidates.length === 0) suggestedPlatformName = 'Klook';
    }

    return {
      status: 'ok',
      kind: 'link',
      merchantId,
      value: checked.referralUrl,
      codePreview,
      rewardPreview: merchantId === 'klook' || merchantId === 'shopBack' ? rewardPreview(input) : '',
      platformId,
      ...(suggestedPlatformName ? { suggestedPlatformName } : {}),
    };
  }

  // No patterned merchant link. Only merchants/platforms that are configured
  // for it get a fallback; everything else goes to the manual form.
  const urlAccepted = platform && (platform.acceptsReferralUrl || !platform.acceptsPlainCode);
  if (urlAccepted && selectedMerchant === 'lineBank') {
    // No verified LINE Bank pattern: one web link, kept exactly as given.
    if (urls.length === 0) return fail('no_link');
    if (urls.length > 1) return fail('conflict');
    const checked = validateInviteValue(platform, urls[0]);
    if (checked.error) return fail('invalid', checked.error);
    return {
      status: 'ok',
      kind: 'link',
      merchantId: 'lineBank',
      value: checked.referralUrl,
      codePreview: null,
      rewardPreview: '',
      platformId: platform.id,
    };
  }

  if (platform && platform.acceptsPlainCode && !platform.acceptsReferralUrl) {
    const stated = distinctLabelled(input, STANDALONE_CODE_LINE);
    if (stated.length === 0) return fail('no_code');
    if (stated.length > 1) return fail('conflict');
    const checked = validateInviteValue(platform, stated[0]);
    if (checked.error) return fail('invalid', checked.error);
    return {
      status: 'ok',
      kind: 'code',
      merchantId: selectedMerchant,
      value: checked.code,
      codePreview: null,
      rewardPreview: '',
      platformId: platform.id,
    };
  }

  return fail('unsupported');
}
