// Run with: node --test tests/
// No database needed: the page and sitemap take their database calls as
// arguments, so plain functions stand in for them here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildMerchantSitemapEntries,
  decodeSlug,
  loadMerchantPage,
  merchantIndexDecision,
  merchantRobots,
  merchantUrl,
  serializeJsonLd,
} from '../lib/merchantPages.js';
import { getVerifiedMerchantContent, isCompleteVerifiedContent } from '../lib/verifiedMerchantContent.js';

const BASE = 'https://promohorse.example';
const NOW = new Date('2026-12-13T00:00:00Z');

// Synthetic, not a real merchant's programme.
function verified(extra = {}) {
  return {
    rewards: ['Example reward for both sides'],
    eligibility: ['Example new account holders'],
    steps: ['Sign up', 'Enter the code'],
    sourceUrl: 'https://merchant.example/referral',
    checkedAt: '2026-12-01',
    ...extra,
  };
}

function platform(extra = {}) {
  return { id: 'p1', slug: 'example', name: 'Example', status: 'active', codeCount: 0, ...extra };
}

const noContent = () => null;

class OutageError extends Error {}
const outage = async () => {
  throw new OutageError('connection refused');
};

// --- index policy -----------------------------------------------------------

test('pages with codes are indexable, empty ones are not', () => {
  assert.deepEqual(merchantIndexDecision(platform({ codeCount: 3 })), { indexable: true, reason: 'has_codes' });
  assert.deepEqual(merchantIndexDecision(platform({ status: 'wanted', codeCount: 1 })).indexable, true);
  assert.deepEqual(merchantIndexDecision(platform()), { indexable: false, reason: 'no_codes' });
  assert.deepEqual(merchantIndexDecision(platform({ status: 'wanted' })), { indexable: false, reason: 'no_codes' });
  assert.deepEqual(merchantRobots(merchantIndexDecision(platform())), { index: false, follow: true });
  assert.equal(merchantRobots(merchantIndexDecision(platform({ codeCount: 1 }))), undefined);
});

test('no-code pages stay indexable only with complete verified official content', () => {
  assert.deepEqual(merchantIndexDecision(platform(), verified()), { indexable: true, reason: 'verified_content' });
  for (const broken of [
    { rewards: [] },
    { eligibility: [''] },
    { steps: 'sign up' },
    { sourceUrl: 'http://merchant.example/referral' },
    { sourceUrl: 'https://user:pw@merchant.example/' },
    { sourceUrl: 'not a url' },
    { checkedAt: '' },
    { checkedAt: '2026-02-30' },
    { checkedAt: '2099-01-01' },
  ]) {
    assert.equal(merchantIndexDecision(platform(), verified(broken)).indexable, false, JSON.stringify(broken));
  }
});

test('activity_description alone never makes an empty page indexable', () => {
  const p = platform({ activityDescription: 'Sign up and get NT$100 each!' });
  assert.equal(merchantIndexDecision(p).indexable, false);
});

test('non-public statuses are never indexable, whatever else they have', () => {
  for (const status of ['pending', 'rejected', 'inactive', 'merged', undefined]) {
    assert.equal(merchantIndexDecision(platform({ status, codeCount: 5 }), verified()).indexable, false, status);
  }
  assert.equal(merchantIndexDecision(null).indexable, false);
});

// --- verified content registry ---------------------------------------------

test('only checked merchants are presented as verified', () => {
  for (const slug of ['全家行動購', 'familymart', 'example', 'ileo-3f262bfd', '第一銀行-桃園市聯名卡-認同卡']) {
    assert.equal(getVerifiedMerchantContent(slug, undefined, NOW), null, slug);
  }
});

// --- First Bank iLEO entry --------------------------------------------------

const ILEO = 'ileo-1f382b91';

test('the iLEO entry is shown from its check date until the end of 2026/12/31 Taiwan time', () => {
  const during = getVerifiedMerchantContent(ILEO, undefined, new Date('2026-12-15T12:00:00Z'));
  assert.ok(during);
  assert.equal(during.sourceUrl, 'https://www.firstbank.com.tw/sites/fcb/zh_TW/1565714066268');
  assert.equal(during.checkedAt, '2026-12-15');
  assert.equal(during.expiresAt, '2027-01-01T00:00:00+08:00');
  assert.equal('redemptionWindow' in during, false);

  // Last millisecond of 2026/12/31 in Taiwan, then the first of 2027.
  assert.ok(getVerifiedMerchantContent(ILEO, undefined, new Date('2026-12-31T15:59:59.999Z')));
  assert.equal(getVerifiedMerchantContent(ILEO, undefined, new Date('2026-12-31T16:00:00Z')), null);
  assert.equal(getVerifiedMerchantContent(ILEO, undefined, new Date('2027-02-01T00:00:00Z')), null);
});

test('the iLEO copy states what was verified and nothing it should not', () => {
  const entry = getVerifiedMerchantContent(ILEO, undefined, new Date('2026-12-20T00:00:00Z'));
  const text = [...entry.rewards, ...entry.eligibility, ...entry.steps].join('\n');
  for (const fact of ['200', '100', '20,000', '2026/10/1', '2026/12/31', '2027/1/31', '2026iLEO MGM', '本國自然人', '推薦連結']) {
    assert.match(text, new RegExp(fact), fact);
  }
  // The bank issues a link; nothing promises a typed-in code.
  assert.doesNotMatch(text, /輸入/);
});

// --- expiresAt --------------------------------------------------------------

test('expiresAt is optional and exclusive', () => {
  const registry = { open: verified(), ending: verified({ expiresAt: '2026-12-14T00:00:00+08:00' }) };
  assert.deepEqual(getVerifiedMerchantContent('open', registry, NOW), verified());
  assert.equal('expiresAt' in getVerifiedMerchantContent('open', registry, NOW), false);
  assert.deepEqual(
    getVerifiedMerchantContent('ending', registry, new Date('2026-12-13T15:59:59Z')),
    verified({ expiresAt: '2026-12-14T00:00:00+08:00' }),
  );
  assert.equal(getVerifiedMerchantContent('ending', registry, new Date('2026-12-13T16:00:00Z')), null);
});

test('malformed or offset-less expiresAt values are rejected', () => {
  for (const expiresAt of ['', '2027-01-01', '2027-01-01T00:00:00', 'soon', null, 0, {}]) {
    assert.equal(isCompleteVerifiedContent(verified({ expiresAt }), NOW), false, JSON.stringify(expiresAt));
  }
  assert.equal(isCompleteVerifiedContent(verified({ expiresAt: '2027-01-01T00:00:00Z' }), NOW), true);
});

test('expired content no longer makes an empty page indexable, and leaves code pages alone', () => {
  const expired = verified({ checkedAt: '2019-12-01', expiresAt: '2020-01-01T00:00:00+08:00' });
  assert.deepEqual(merchantIndexDecision(platform(), expired), { indexable: false, reason: 'no_codes' });
  assert.deepEqual(merchantIndexDecision(platform({ codeCount: 2 }), expired), { indexable: true, reason: 'has_codes' });
});

test('the sitemap drops a verified-only page once its content expires', async () => {
  // Far-future expiry: merchantIndexDecision re-checks against the real clock,
  // so a near date would turn the "before" half into a time bomb.
  const registry = { verified: verified({ expiresAt: '2099-01-01T00:00:00+08:00' }) };
  const listPlatforms = async () => [
    platform({ slug: 'verified', codeCount: 0 }),
    platform({ slug: 'has-codes', codeCount: 1 }),
  ];
  const at = (iso) => (slug) => getVerifiedMerchantContent(slug, registry, new Date(iso));

  const before = await buildMerchantSitemapEntries({ base: BASE, listPlatforms, getVerifiedContent: at('2026-12-20T00:00:00Z') });
  assert.deepEqual(before.map((e) => e.url), [`${BASE}/p/verified`, `${BASE}/p/has-codes`]);

  const after = await buildMerchantSitemapEntries({ base: BASE, listPlatforms, getVerifiedContent: at('2099-01-02T00:00:00Z') });
  assert.deepEqual(after.map((e) => e.url), [`${BASE}/p/has-codes`]);
});

test('registry lookups ignore incomplete entries and prototype keys', () => {
  const registry = { good: verified(), half: verified({ steps: [] }) };
  assert.deepEqual(getVerifiedMerchantContent('good', registry, NOW), verified());
  assert.equal(getVerifiedMerchantContent('half', registry, NOW), null);
  for (const slug of ['__proto__', 'constructor', 'toString', undefined, null]) {
    assert.equal(getVerifiedMerchantContent(slug, registry, NOW), null, String(slug));
  }
  assert.equal(isCompleteVerifiedContent(verified({ checkedAt: '2026-12-14' }), NOW), false);
  assert.equal(isCompleteVerifiedContent(verified({ checkedAt: '2026-12-13' }), NOW), true);
});

test('redemptionWindow is optional: read out when present, absent when missing, rejected when malformed', () => {
  const registry = { without: verified(), with: verified({ redemptionWindow: 'Example redemption window' }) };
  assert.deepEqual(getVerifiedMerchantContent('without', registry, NOW), verified());
  assert.equal('redemptionWindow' in getVerifiedMerchantContent('without', registry, NOW), false);
  assert.deepEqual(
    getVerifiedMerchantContent('with', registry, NOW),
    verified({ redemptionWindow: 'Example redemption window' }),
  );
  for (const redemptionWindow of ['', '   ', null, 42, ['Example'], {}]) {
    const label = JSON.stringify(redemptionWindow);
    assert.equal(isCompleteVerifiedContent(verified({ redemptionWindow }), NOW), false, label);
    assert.equal(getVerifiedMerchantContent('bad', { bad: verified({ redemptionWindow }) }, NOW), null, label);
  }
});

// --- page loading -----------------------------------------------------------

test('a database outage rejects instead of looking like a missing page', async () => {
  await assert.rejects(loadMerchantPage('example', { getPlatformBySlug: outage }), OutageError);
});

test('a slug with no public platform is a real 404 (null)', async () => {
  const page = await loadMerchantPage('gone', { getPlatformBySlug: async () => null });
  assert.equal(page, null);
});

test('the page gets the same decision the sitemap would make', async () => {
  const seen = [];
  const page = await loadMerchantPage(encodeURIComponent('全家行動購'), {
    getPlatformBySlug: async (slug) => {
      seen.push(slug);
      return platform({ slug, codeCount: 0 });
    },
    getVerifiedContent: (slug) => (slug === '全家行動購' ? verified() : null),
  });
  assert.deepEqual(seen, ['全家行動購']);
  assert.equal(page.index.reason, 'verified_content');
  assert.deepEqual(page.verifiedContent, verified());
});

test('slugs decode once and malformed escapes are left alone', () => {
  assert.equal(decodeSlug('%E5%85%A8%E5%AE%B6'), '全家');
  assert.equal(decodeSlug('%E0%A4%A'), '%E0%A4%A');
  assert.equal(decodeSlug('plain-slug'), 'plain-slug');
});

// --- sitemap ----------------------------------------------------------------

test('sitemap lists exactly the indexable merchant pages', async () => {
  const entries = await buildMerchantSitemapEntries({
    base: BASE,
    listPlatforms: async () => [
      platform({ slug: 'has-codes', codeCount: 2, updatedAt: '2026-12-10T08:00:00Z' }),
      platform({ slug: 'empty', codeCount: 0, updatedAt: '2026-12-10T08:00:00Z' }),
      platform({ slug: 'wanted-empty', status: 'wanted', codeCount: 0 }),
      platform({ slug: 'verified', codeCount: 0, updatedAt: '2026-11-01T00:00:00Z' }),
    ],
    getVerifiedContent: (slug) => (slug === 'verified' ? verified() : null),
  });
  assert.deepEqual(entries.map((e) => e.url), [`${BASE}/p/has-codes`, `${BASE}/p/verified`]);
});

test('sitemap rejects on a database outage rather than shrinking', async () => {
  await assert.rejects(
    buildMerchantSitemapEntries({ base: BASE, listPlatforms: outage, getVerifiedContent: noContent }),
    OutageError,
  );
});

test('sitemap lastmod uses recorded dates only and never invents one', async () => {
  const [withDate, withCheck, without] = await buildMerchantSitemapEntries({
    base: BASE,
    listPlatforms: async () => [
      platform({ slug: 'a', codeCount: 1, updatedAt: '2026-12-10T08:00:00Z' }),
      platform({ slug: 'b', codeCount: 0, updatedAt: '2026-11-01T00:00:00Z' }),
      platform({ slug: 'c', codeCount: 1, updatedAt: null }),
    ],
    getVerifiedContent: (slug) => (slug === 'b' ? verified({ checkedAt: '2026-12-01' }) : null),
  });
  assert.equal(withDate.lastModified.toISOString(), '2026-12-10T08:00:00.000Z');
  assert.equal(withCheck.lastModified.toISOString(), '2026-12-01T00:00:00.000Z');
  assert.equal('lastModified' in without, false);
});

test('canonical and sitemap URLs are the same percent-encoded string', async () => {
  const slug = '全家行動購';
  const [entry] = await buildMerchantSitemapEntries({
    base: BASE,
    listPlatforms: async () => [platform({ slug, codeCount: 1 })],
    getVerifiedContent: noContent,
  });
  assert.equal(entry.url, merchantUrl(BASE, slug));
  // What Next produces from a relative canonical and metadataBase.
  assert.equal(entry.url, new URL(`/p/${slug}`, BASE).href);
});

// --- JSON-LD ----------------------------------------------------------------

test('JSON-LD cannot close its script element and still parses to the same value', () => {
  const data = { name: '</script><script>alert(1)</script> & co \u2028' };
  const out = serializeJsonLd(data);
  assert.doesNotMatch(out, /<|>|&|\u2028/);
  assert.deepEqual(JSON.parse(out), data);
});

// --- wiring -----------------------------------------------------------------

test('page and sitemap use the shared policy and do not swallow lookup errors', () => {
  const page = readFileSync(new URL('../app/p/[slug]/page.js', import.meta.url), 'utf8');
  assert.match(page, /cache\(\(slug\) => loadMerchantPage\(/);
  assert.match(page, /robots: merchantRobots\(index\)/);
  assert.match(page, /serializeJsonLd\(jsonLd\)/);
  assert.doesNotMatch(page, /JSON\.stringify\(jsonLd\)/);
  // The old catch-all mapped every database error to null and so to a 404.
  assert.doesNotMatch(page, /getPlatformBySlug\([^)]*\)[\s\S]{0,40}catch/);

  const sitemap = readFileSync(new URL('../app/sitemap.js', import.meta.url), 'utf8');
  assert.match(sitemap, /buildMerchantSitemapEntries\(/);
  assert.doesNotMatch(sitemap, /catch/);
  assert.doesNotMatch(sitemap, /new Date\(\)/);

  const robots = readFileSync(new URL('../app/robots.js', import.meta.url), 'utf8');
  assert.match(robots, /userAgent: '\*',\s*allow: '\/'/);
});
