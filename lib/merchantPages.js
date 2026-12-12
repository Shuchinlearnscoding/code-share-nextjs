// Which merchant pages (/p/<slug>) search engines may index, and how they are
// addressed. The page's metadata and the sitemap both decide through here, so
// a page can never be noindex while listed in the sitemap or the reverse.
// Database access is passed in so this runs under plain `node --test`.
import { getVerifiedMerchantContent, isCompleteVerifiedContent } from './verifiedMerchantContent.js';

// The statuses getPlatformBySlug() and listPlatformSlugs() already filter to;
// repeated here so a row from anywhere else cannot slip into the index.
export const PUBLIC_MERCHANT_STATUSES = Object.freeze(['active', 'wanted']);

/**
 * - has_codes: there is something to hand out, the page's whole point.
 * - verified_content: no codes, but checked official programme details that
 *   are worth reading on their own (lib/verifiedMerchantContent.js).
 * - no_codes: an empty "wanted" shell; reachable, but not indexed or listed.
 */
export function merchantIndexDecision(platform, verifiedContent = null) {
  if (!platform || !PUBLIC_MERCHANT_STATUSES.includes(platform.status)) {
    return { indexable: false, reason: 'not_public' };
  }
  if (Number(platform.codeCount) > 0) {
    return { indexable: true, reason: 'has_codes' };
  }
  if (verifiedContent && isCompleteVerifiedContent(verifiedContent)) {
    return { indexable: true, reason: 'verified_content' };
  }
  return { indexable: false, reason: 'no_codes' };
}

/** Metadata `robots` value: inherit the site default when indexable. */
export function merchantRobots(decision) {
  return decision.indexable ? undefined : { index: false, follow: true };
}

/**
 * Absolute URL used for the canonical, Open Graph, JSON-LD and sitemap alike.
 * Slugs may be Chinese; percent-encode the way the browser and Next's
 * metadataBase resolution do, so every copy is the same string.
 */
export function merchantUrl(base, slug) {
  return `${base}/p/${encodeURIComponent(slug)}`;
}

// Slugs may be Chinese, so the URL segment arrives percent-encoded in some
// paths through the router; decode before looking it up.
export function decodeSlug(slug) {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

/**
 * Everything the page and its metadata need, or null when no public platform
 * has this slug (missing, rejected, merged...), which is a real 404.
 * Database errors are deliberately not caught: an outage must surface as a
 * retryable server error (or a stale cached page), never as a 404 or noindex
 * that search engines would treat as the page being gone.
 */
export async function loadMerchantPage(rawSlug, {
  getPlatformBySlug,
  getVerifiedContent = getVerifiedMerchantContent,
}) {
  const platform = await getPlatformBySlug(decodeSlug(rawSlug));
  if (!platform) return null;
  const verifiedContent = getVerifiedContent(platform.slug);
  return {
    platform,
    verifiedContent,
    index: merchantIndexDecision(platform, verifiedContent),
  };
}

function latestDate(values) {
  let latest = null;
  for (const value of values) {
    if (!value) continue;
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) continue;
    if (!latest || date > latest) latest = date;
  }
  return latest;
}

/**
 * Sitemap entries for indexable merchant pages only. lastModified comes from
 * dates we actually recorded (the platform row's updated_at, the verified
 * content's checkedAt) and is left out when there are none, rather than
 * claiming the page changed "now". A failed listPlatforms() rejects: a
 * database hiccup must not publish a sitemap that silently drops pages.
 */
export async function buildMerchantSitemapEntries({
  base,
  listPlatforms,
  getVerifiedContent = getVerifiedMerchantContent,
}) {
  const platforms = await listPlatforms();
  const entries = [];
  for (const platform of platforms) {
    const verifiedContent = getVerifiedContent(platform.slug);
    if (!merchantIndexDecision(platform, verifiedContent).indexable) continue;
    const entry = { url: merchantUrl(base, platform.slug), changeFrequency: 'weekly', priority: 0.7 };
    const lastModified = latestDate([platform.updatedAt, verifiedContent?.checkedAt]);
    if (lastModified) entry.lastModified = lastModified;
    entries.push(entry);
  }
  return entries;
}

// U+2028 and U+2029 are valid in JSON but end a line in older JS parsers.
const LINE_SEPARATORS = new RegExp(`[${String.fromCharCode(0x2028, 0x2029)}]`, 'g');

/**
 * JSON for a <script type="application/ld+json"> body. Platform names come
 * from user requests, so escape anything that could close the script element
 * or be read as HTML; the JSON value itself is unchanged.
 */
export function serializeJsonLd(data) {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(LINE_SEPARATORS, (c) => `\\u${c.charCodeAt(0).toString(16)}`);
}
