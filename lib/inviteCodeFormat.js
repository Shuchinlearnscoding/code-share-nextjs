/**
 * Shared rules for what a platform will accept as an invite code.
 * Used by the browser for immediate feedback and by the API as the real check:
 * client-side validation is a convenience, never the validation.
 */

import { merchantIdForPlatform, resolveMerchantLink } from './merchantLinks.js';

const MAX_CODE_LENGTH = 120;
const MAX_URL_LENGTH = 2048;

export function looksLikeUrl(value) {
  return /^https?:\/\//i.test(String(value || '').trim());
}

export function normaliseReferralUrl(rawValue) {
  const value = String(rawValue || '').trim();

  if (!value) return { error: 'empty' };
  if (value.length > MAX_URL_LENGTH) return { error: 'too_long' };

  let url;
  try {
    url = new URL(value);
  } catch {
    return { error: 'invalid_url' };
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { error: 'invalid_scheme' };
  }

  // Drop the analytics parameters people paste along with a referral link.
  // They identify the copier's session, not the referral, and they are the
  // part most likely to carry something personal.
  const stripped = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid'];
  for (const key of stripped) url.searchParams.delete(key);

  return { url: url.toString() };
}

/**
 * Pull an invite code out of a referral URL, for the common shapes:
 * ?code=ABC123 / ?invite=ABC123 / /invite/ABC123 / /r/ABC123 / /i/ABC123.
 * Returns null when nothing looks like a code, rather than guessing.
 */
export function extractCodeFromUrl(rawValue) {
  let url;
  try {
    url = new URL(String(rawValue || '').trim());
  } catch {
    return null;
  }

  const paramKeys = ['code', 'invite', 'invitecode', 'invite_code', 'referral', 'referralcode', 'referral_code', 'ref', 'rcode', 'promo'];
  for (const [key, value] of url.searchParams.entries()) {
    if (paramKeys.includes(key.toLowerCase()) && value.trim()) {
      return value.trim();
    }
  }

  const segments = url.pathname.split('/').filter(Boolean);
  const markers = ['invite', 'invitation', 'r', 'i', 'ref', 'referral', 'join'];
  for (let i = 0; i < segments.length - 1; i++) {
    if (markers.includes(segments[i].toLowerCase()) && segments[i + 1]) {
      return decodeURIComponent(segments[i + 1]);
    }
  }

  return null;
}

/**
 * platform: { acceptsPlainCode, acceptsReferralUrl, codePattern, name, slug }
 * (name/slug only identify a known merchant; see lib/merchantLinks.js)
 * Returns { code, referralUrl, displayType } or { error, detail }.
 */
export function validateInviteValue(platform, rawValue) {
  const value = String(rawValue || '').trim();

  if (!value) return { error: 'empty' };

  // A platform with neither flag set simply has no rule recorded yet; accept
  // both rather than blocking the user on missing seed data.
  const acceptsCode = platform.acceptsPlainCode || !platform.acceptsReferralUrl;
  const acceptsUrl = platform.acceptsReferralUrl || !platform.acceptsPlainCode;

  if (looksLikeUrl(value)) {
    if (!acceptsUrl) return { error: 'url_not_accepted' };

    const result = normaliseReferralUrl(value);
    if (result.error) return { error: result.error };

    // Known merchants (lib/merchantLinks.js): the link is kept as given and is
    // never flattened into an invented independent code.
    const merchantId = merchantIdForPlatform(platform);
    if (merchantId) {
      const merchant = resolveMerchantLink(merchantId, value);
      if (merchant.error) return { error: merchant.error };
      return {
        code: null,
        referralUrl: merchant.referralUrl ?? result.url,
        displayType: 'url',
      };
    }

    return {
      code: extractCodeFromUrl(result.url),
      referralUrl: result.url,
      displayType: 'url',
    };
  }

  if (!acceptsCode) return { error: 'code_not_accepted' };
  if (value.length > MAX_CODE_LENGTH) return { error: 'too_long' };

  if (platform.codePattern) {
    let pattern;
    try {
      pattern = new RegExp(`^(?:${platform.codePattern})$`);
    } catch {
      // A broken pattern in the database must not block submissions.
      pattern = null;
    }

    if (pattern && !pattern.test(value)) {
      return { error: 'pattern_mismatch' };
    }
  }

  return { code: value, referralUrl: null, displayType: 'code' };
}

export const VALIDATION_MESSAGES = {
  empty: '請輸入邀請碼或推薦網址',
  too_long: '內容太長了',
  invalid_url: '這不是有效的網址',
  invalid_scheme: '網址只支援 http 或 https',
  url_not_accepted: '此平台只接受邀請碼，不接受網址',
  code_not_accepted: '此平台只接受推薦網址，請貼上完整連結',
  pattern_mismatch: '格式不符合此平台的規則',
  merchant_link_rejected: '這個連結不像是此平台的官方推薦連結（網域或格式不符），請確認後再貼上',
};
