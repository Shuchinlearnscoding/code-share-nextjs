// Run with: node --test tests/
// Brand hubs, home search navigation and the footer year. Pure functions plus
// a few source checks for wiring that only exists in React components.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  LEGACY_BRANDS,
  brandHomeLinks,
  brandPath,
  brandUrl,
  buildBrandSitemapEntries,
  findBrandForQuery,
} from '../lib/brandPages.js';
import { findPlatformForQuery, platformPath } from '../lib/platformSearch.js';
import { reportOutcome } from '../lib/reportOutcome.js';
import { siteYear } from '../lib/siteYear.js';
import { translations, LANGUAGES } from '../lib/i18n/translations.js';

const BASE = 'https://promohorse.example';
const FIRST_BANK_SLUGS = ['ileo-1f382b91', 'ileo-3f262bfd', '第一銀行-桃園市聯名卡-認同卡'];

function source(path) {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

// --- built-in First Bank page (used until the brand migration runs) ---------

const LEGACY = LEGACY_BRANDS[0];
const HOME_BRANDS = brandHomeLinks(LEGACY_BRANDS);

test('the only built-in brand is First Bank, listing exactly the three verified slugs', () => {
  assert.deepEqual(LEGACY_BRANDS.map((brand) => brand.key), ['firstbank']);
  assert.equal(LEGACY.legacy, true);
  assert.deepEqual(LEGACY.platforms.map((p) => p.slug), FIRST_BANK_SLUGS);
  for (const platform of LEGACY.platforms) {
    assert.ok(platform.name.trim(), platform.slug);
    assert.ok(platform.label.trim(), platform.slug);
  }
});

test('the brand has its own title, heading and description', () => {
  for (const field of ['title', 'heading', 'description', 'intro']) {
    assert.ok(LEGACY[field].trim(), field);
  }
  assert.notEqual(LEGACY.title, LEGACY.heading);
  assert.notEqual(LEGACY.title, LEGACY.description);
  // Not the merchant page title pattern, so it does not compete with /p pages.
  assert.doesNotMatch(LEGACY.title, /邀請碼・推薦碼$/);
});

test('brand copy makes no reward claims', () => {
  const text = [LEGACY.title, LEGACY.heading, LEGACY.description, LEGACY.intro, ...LEGACY.platforms.map((p) => p.name + p.label)].join('\n');
  assert.doesNotMatch(text, /NT\$|新臺幣|新台幣|\d+\s*元|回饋|現金|%/);
});

test('the built-in copy cannot be mutated at runtime', () => {
  assert.ok(Object.isFrozen(LEGACY_BRANDS));
  assert.ok(Object.isFrozen(LEGACY));
  assert.ok(Object.isFrozen(LEGACY.platforms));
  assert.ok(Object.isFrozen(LEGACY.platforms[0]));
});

test('brand URLs: self canonical and sitemap use the same string', () => {
  assert.equal(brandPath('firstbank'), '/brand/firstbank');
  assert.equal(brandUrl(BASE, 'firstbank'), `${BASE}/brand/firstbank`);
  assert.deepEqual(buildBrandSitemapEntries(BASE, LEGACY_BRANDS), [
    { url: `${BASE}/brand/firstbank`, changeFrequency: 'weekly', priority: 0.6 },
  ]);
  assert.equal('lastModified' in buildBrandSitemapEntries(BASE, LEGACY_BRANDS)[0], false);
});

test('the built-in home link keeps its text and path', () => {
  assert.deepEqual(HOME_BRANDS.map(({ key, linkText, path }) => ({ key, linkText, path })), [
    { key: 'firstbank', linkText: '第一銀行 First Bank', path: '/brand/firstbank' },
  ]);
});

// --- platform paths and search ----------------------------------------------

test('platform paths percent-encode slugs the way merchant URLs do', () => {
  assert.equal(platformPath('ileo-1f382b91'), '/p/ileo-1f382b91');
  const chinese = '第一銀行-桃園市聯名卡-認同卡';
  assert.equal(platformPath(chinese), `/p/${encodeURIComponent(chinese)}`);
  assert.equal(new URL(platformPath(chinese), BASE).href, new URL(`/p/${chinese}`, BASE).href);
  assert.equal(platformPath('a/b?c#d'), '/p/a%2Fb%3Fc%23d');
});

const PLATFORMS = [
  { id: 1, name: 'Uber', slug: 'uber' },
  { id: 2, name: 'Ubereats', slug: 'ubereats' },
  { id: 3, name: 'iLEO數位帳戶', slug: 'ileo-1f382b91' },
  { id: 4, name: 'iLEO信用卡', slug: 'ileo-3f262bfd' },
  { id: 5, name: 'Foodpanda', slug: 'foodpanda' },
];

test('an exact name or slug match finds the platform', () => {
  assert.equal(findPlatformForQuery(PLATFORMS, 'uber').id, 1);
  assert.equal(findPlatformForQuery(PLATFORMS, '  UBER ').id, 1);
  assert.equal(findPlatformForQuery(PLATFORMS, 'Ｕｂｅｒ').id, 1);
  assert.equal(findPlatformForQuery(PLATFORMS, 'ileo-3f262bfd').id, 4);
  assert.equal(findPlatformForQuery(PLATFORMS, 'iLEO數位帳戶').id, 3);
});

test('a query inside exactly one name is a clear match; ambiguous ones are not', () => {
  assert.equal(findPlatformForQuery(PLATFORMS, 'panda').id, 5);
  assert.equal(findPlatformForQuery(PLATFORMS, '信用卡').id, 4);
  assert.equal(findPlatformForQuery(PLATFORMS, 'ileo'), null);
  assert.equal(findPlatformForQuery(PLATFORMS, 'ube'), null);
});

test('empty, unknown and malformed input falls back (null)', () => {
  for (const query of ['', '   ', 'nothing-like-this', undefined, null, 42]) {
    assert.equal(findPlatformForQuery(PLATFORMS, query), null, String(query));
  }
  assert.equal(findPlatformForQuery(null, 'uber'), null);
  assert.equal(findPlatformForQuery([{ id: 9, name: 'NoSlug' }], 'NoSlug'), null);
});

test('an exact First Bank brand name finds the brand; anything else does not', () => {
  for (const query of ['firstbank', 'FirstBank', 'first bank', '  First   Bank ', 'ＦＩＲＳＴ ＢＡＮＫ', '第一銀行']) {
    assert.equal(findBrandForQuery(HOME_BRANDS, query)?.key, 'firstbank', query);
  }
  for (const query of ['first', 'bank', '第一', '第一銀行 信用卡', 'iLEO信用卡', '', '   ', undefined, null, 42]) {
    assert.equal(findBrandForQuery(HOME_BRANDS, query), null, String(query));
  }
  assert.equal(findBrandForQuery(null, 'firstbank'), null);
});

test('home search checks the brand before platform matching and the random code', () => {
  const home = source('../app/home-client.js');
  const hub = home.indexOf('findBrandForQuery(brandHubs, query)');
  const platform = home.indexOf('findPlatformForQuery(platforms, query)');
  const fallback = home.indexOf('searchPlatform(query ? { query, excludeIds: [] } : { excludeIds: [] })');
  assert.ok(hub > -1 && hub < platform && platform < fallback);
  assert.match(home, /router\.push\(hub\.path\)/);
  // The empty query never reaches either lookup.
  assert.match(home, /const hub = query \? findBrandForQuery\(brandHubs, query\) : null;/);
});

// --- reporting from merchant pages ------------------------------------------

test('report outcomes match the home flow: sign-in, duplicate, error, threshold copy', () => {
  assert.deepEqual(reportOutcome({ ok: false, status: 401, data: {} }, 5), { step: 'login' });
  assert.deepEqual(reportOutcome({ ok: false, status: 409, data: { code: 'already_reported' } }, 5), {
    reported: false,
    key: 'home.messages.alreadyReported',
    type: 'info',
  });
  assert.equal(reportOutcome({ ok: false, status: 400, data: { message: '無效' } }, 5).text, '無效');
  assert.deepEqual(reportOutcome({ ok: false, status: 500, data: {} }, 5), {
    reported: false,
    key: 'home.messages.actionFailed',
    text: '',
    type: 'error',
  });
  assert.deepEqual(reportOutcome({ ok: true, status: 200, data: { reportCount: 2 } }, 5), {
    reported: true,
    key: 'home.messages.reportedCount',
    params: { count: 2, threshold: 5 },
    type: 'info',
  });
  assert.deepEqual(reportOutcome({ ok: true, status: 200, data: { suspended: true, threshold: 3 } }, 5), {
    reported: true,
    key: 'home.messages.reportedSuspended',
    params: { threshold: 3 },
    type: 'info',
  });
});

test('merchant pages report the code they showed instead of sending visitors home', () => {
  const merchant = source('../app/p/[slug]/PlatformPageClient.js');
  // Home search now redirects known merchants back here, so that advice looped.
  assert.doesNotMatch(merchant, /首頁/);
  assert.match(merchant, /reportInviteCode\(\{ inviteCodeId: inviteCode\.id, reason: reportReason\.trim\(\) \}\)/);
  assert.match(merchant, /setReportStep\(isSignedIn \? 'confirm' : 'login'\)/);
  assert.match(merchant, /reportOutcome\(result, reportThreshold\)/);
  assert.match(merchant, /<ReportModal/);
  assert.match(merchant, /onClick=\{openReportModal\}/);

  const home = source('../app/home-client.js');
  assert.match(home, /reportOutcome\(result, reportThreshold\)/);
  assert.match(home, /<ReportModal/);
});

// --- footer year ------------------------------------------------------------

test('the footer year follows Taiwan time across New Year', () => {
  assert.equal(siteYear(new Date('2026-12-31T15:59:59Z')), 2026);
  assert.equal(siteYear(new Date('2026-12-31T16:00:00Z')), 2027);
  assert.equal(siteYear(new Date('2026-12-31T16:00:00Z'), 'UTC'), 2026);
});

test('every language interpolates the year instead of hardcoding it', () => {
  for (const lang of LANGUAGES) {
    const copyright = translations[lang].footer.copyright;
    assert.match(copyright, /\{year\}/, lang);
    assert.doesNotMatch(copyright, /20\d\d/, lang);
    assert.ok(translations[lang].home.brandHubsTitle, lang);
  }
});

// --- wiring -----------------------------------------------------------------

test('the server passes the year down; the footer never reads the client clock', () => {
  const layout = source('../app/layout.js');
  assert.match(layout, /<Footer year=\{siteYear\(\)\} \/>/);
  const footer = source('../app/components/footer.js');
  assert.match(footer, /t\('footer\.copyright', \{ year \}\)/);
  assert.doesNotMatch(footer, /new Date|getFullYear/);
});

test('home cards and suggestions are real links; search navigates on a clear match', () => {
  const home = source('../app/home-client.js');
  assert.doesNotMatch(home, /preventDefault/);
  assert.doesNotMatch(home, /selectPlatform/);
  assert.match(home, /href=\{platformPath\(platform\.slug\)\}\s+key=\{platform\.id\}\s+className="suggestion-item"/);
  assert.match(home, /href=\{platformPath\(platform\.slug\)\}\s+key=\{platform\.id\}\s+className="platform-item"/);
  assert.match(home, /findPlatformForQuery\(platforms, query\)/);
  assert.match(home, /router\.push\(platformPath\(match\.slug\)\)/);
  // Empty query still gets a random code; unknown queries keep the API search.
  assert.match(home, /searchPlatform\(query \? \{ query, excludeIds: \[\] \} : \{ excludeIds: \[\] \}\)/);
  assert.match(home, /className="brand-hub-links"/);
});

test('brand page, platform pages and sitemap read brands through the shared helpers', () => {
  const hubPage = source('../app/brand/[brand]/page.js');
  assert.match(hubPage, /canonical: url/);
  assert.match(hubPage, /href=\{platformPath\(platform\.slug\)\}/);
  assert.match(hubPage, /href=\{platformPath\(product\.slug\)\}/);
  assert.match(hubPage, /robots: merchantRobots\(\{ indexable: brandIndexable\(brand\) \}\)/);
  assert.doesNotMatch(hubPage, /'use client'|FAQPage/);

  const platformPage = source('../app/p/[slug]/page.js');
  assert.match(platformPage, /loadPlatformBrand\(platform\.slug\)/);
  assert.match(platformPage, /href=\{brandPath\(brand\.key\)\}/);
  assert.match(platformPage, /href=\{brandPath\(crumbBrand\.key\)\}/);

  const sitemap = source('../app/sitemap.js');
  assert.match(sitemap, /buildBrandSitemapEntries\(base, brands\)/);
});

test('the verified registry stays out of client components', () => {
  for (const path of ['../app/home-client.js', '../app/p/[slug]/PlatformPageClient.js', '../app/components/footer.js']) {
    assert.doesNotMatch(source(path), /verifiedMerchantContent|merchantPages/, path);
  }
});
