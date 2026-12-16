/**
 * Per-merchant referral link rules. Pure and import-free so it runs in the
 * browser (paste review), in the API validation path
 * (lib/inviteCodeFormat.js) and under plain `node --test`.
 *
 * Every pattern below is an exact host + path shape, never "anything on the
 * merchant's domain". A merchant is identified by the *platform's* name or
 * slug (the catalog has no merchant-key column), and a link is only treated as
 * that merchant's when its host is exactly the one listed. A host that merely
 * contains the merchant's name but is not on its real domain is a lookalike
 * and is rejected, not ignored.
 *
 * Links are kept exactly as given (path, query, case). The opaque parts of
 * these links (KEY=…, /c/<id>, /<id>) are never presented as an invite code.
 *
 * lineBank has no verified host pattern in this repo, so it only gets
 * "preserve the link as given" handling: nothing here claims where a LINE Bank
 * invitation link lives.
 */

const OPAQUE_SEGMENT = /^[A-Za-z0-9_-]{1,128}$/;
const CODE_TOKEN = /^[A-Za-z0-9_-]{1,64}$/;

function singleParam(url, name) {
  const values = url.searchParams.getAll(name);
  return values.length === 1 && values[0] !== '' ? values[0] : null;
}

// check() returns null when the path is not this merchant's referral shape at
// all, { malformed: true } when it is but the query/segment is unusable, or
// { codeParam } (possibly null) for a usable link.
export const MERCHANTS = {
  unionBank: {
    aliases: ['聯邦', 'union bank', 'unionbank', 'ubot'],
    host: 'card.ubot.com.tw',
    domains: ['ubot.com.tw'],
    keywords: ['ubot'],
    check(url) {
      if (url.pathname !== '/eCard/QRCard/ApplyUrl.aspx') return null;
      // KEY is opaque: it identifies the application link, it is not a code.
      return singleParam(url, 'KEY') ? { codeParam: null } : { malformed: true };
    },
  },
  nextBank: {
    aliases: ['將來', 'next bank', 'nextbank'],
    host: 'ebank.nextbank.com.tw',
    domains: ['nextbank.com.tw'],
    keywords: ['nextbank'],
    check(url) {
      if (url.pathname !== '/open-account') return null;
      const mgm = singleParam(url, 'mgmcode');
      return mgm && CODE_TOKEN.test(mgm) ? { codeParam: mgm } : { malformed: true };
    },
  },
  klook: {
    aliases: ['klook', '客路'],
    host: 's.klook.com',
    domains: ['klook.com'],
    keywords: ['klook'],
    check(url) {
      if (!url.pathname.startsWith('/c/')) return null;
      const match = /^\/c\/([^/]*)\/?$/.exec(url.pathname);
      return match && OPAQUE_SEGMENT.test(match[1]) ? { codeParam: null } : { malformed: true };
    },
  },
  shopBack: {
    aliases: ['shopback'],
    host: 'app.shopback.com',
    domains: ['shopback.com'],
    keywords: ['shopback'],
    check(url) {
      const match = /^\/([^/]+)\/?$/.exec(url.pathname);
      return match && OPAQUE_SEGMENT.test(match[1]) ? { codeParam: null } : null;
    },
  },
  // No verified host pattern: URL-mode preservation only (see file header).
  lineBank: {
    aliases: ['linebank', 'line bank', '連線銀行', '連線商業銀行'],
    host: null,
    domains: [],
    keywords: [],
    check: null,
  },
};

export const PATTERNED_MERCHANT_IDS = Object.keys(MERCHANTS).filter((id) => MERCHANTS[id].host);

/** The merchant a catalog platform stands for, judged by its name/slug, or null. */
export function merchantIdForPlatform(platform) {
  if (!platform) return null;
  const haystack = `${platform.name || ''} ${platform.slug || ''}`.toLowerCase();
  if (!haystack.trim()) return null;
  for (const [id, rule] of Object.entries(MERCHANTS)) {
    if (rule.aliases.some((alias) => haystack.includes(alias))) return id;
  }
  return null;
}

/**
 * Classify one URL against one patterned merchant.
 *   { kind: 'match', link, codeParam }   exact pattern, link kept as given
 *   { kind: 'reject', reason }           lookalike | unsafe | malformed
 *   { kind: 'other' }                    not this merchant's referral link
 * 'other' includes unrelated URLs and pages on the merchant's real domain that
 * are not a referral link (e.g. an offer page); neither is ever followed.
 */
export function inspectMerchantUrl(merchantId, raw) {
  const rule = MERCHANTS[merchantId];
  const value = String(raw ?? '').trim();
  if (!rule || !rule.host) return { kind: 'other' };
  if (!value) return { kind: 'other' };
  if (/\s/.test(value)) return { kind: 'reject', reason: 'malformed' };

  let url;
  try {
    url = new URL(value);
  } catch {
    return { kind: 'other' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { kind: 'other' };

  // The authority as written, so "card.ubot.com.tw@evil.com" is caught by the
  // name it displays even though the real host is evil.com.
  const authority = value.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split(/[/?#]/)[0].toLowerCase();
  const host = url.hostname.toLowerCase();
  const onRealDomain = rule.domains.some((d) => host === d || host.endsWith(`.${d}`));

  if (!onRealDomain) {
    return rule.keywords.some((k) => authority.includes(k))
      ? { kind: 'reject', reason: 'lookalike' }
      : { kind: 'other' };
  }
  if (host !== rule.host) return { kind: 'other' };

  const verdict = rule.check(url);
  if (!verdict) return { kind: 'other' };
  if (url.protocol !== 'https:' || url.username || url.password || url.port) {
    return { kind: 'reject', reason: 'unsafe' };
  }
  if (verdict.malformed) return { kind: 'reject', reason: 'malformed' };
  return { kind: 'match', link: value, codeParam: verdict.codeParam ?? null };
}

/**
 * What the API does with a URL submitted for a platform that is a known
 * merchant. Called after the generic URL checks (length, scheme) have passed.
 *   { error }                 refuse (lookalike / unsafe / malformed)
 *   { referralUrl }           store exactly this link, no code
 *   { linkOnly: true }        store the generic-normalised link, no code
 * Never derives a code from the link: these merchants' links are opaque.
 */
export function resolveMerchantLink(merchantId, rawValue) {
  const rule = MERCHANTS[merchantId];
  const value = String(rawValue ?? '').trim();
  if (!rule) return { linkOnly: true };

  if (!rule.host) {
    // lineBank: keep the link as given, but not with credentials or spaces.
    let url;
    try {
      url = new URL(value);
    } catch {
      return { error: 'merchant_link_rejected' };
    }
    if (/\s/.test(value) || url.username || url.password) return { error: 'merchant_link_rejected' };
    return { referralUrl: value };
  }

  const verdict = inspectMerchantUrl(merchantId, value);
  if (verdict.kind === 'reject') return { error: 'merchant_link_rejected' };
  if (verdict.kind === 'match') return { referralUrl: verdict.link };
  // Some other page for this merchant: keep today's behaviour for existing
  // data, minus inventing a code from it.
  return { linkOnly: true };
}
