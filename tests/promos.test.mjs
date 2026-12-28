// Run with: node --test tests/promos.test.mjs
// Synthetic test data only (.test domains, invented merchant names and codes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildPromoSitemapEntries,
  filterPublicPromos,
  formatTaipeiDateTimeInput,
  getTaipeiExpiryInfo,
  isPromoActiveAt,
  normalizeMerchantSlug,
  normalizePromoCode,
  parseSafeHttpsUrl,
  parseTaipeiTimestamp,
  promoCodeDedupeKey,
  promoRobots,
  relForPromoUrl,
  sanitizePromoUrl,
  toPublicPromoOffer,
  validatePromoInput,
} from '../lib/promoValidation.js';
import {
  COPY_AND_GO_STATES,
  executeCopyAndGo,
} from '../lib/copyAndGo.js';
import {
  getMerchantActivePromoSummary,
  hasActivePromoCodes,
  isMissingPromoSchema,
  listActivePromoCodes,
  listAdminPromoCodes,
  savePromoCode,
} from '../lib/promoData.js';
import { LANGUAGES, translations } from '../lib/i18n/translations.js';

const ROOT = new URL('../', import.meta.url);
const source = (path) => readFileSync(new URL(path, ROOT), 'utf8');

// --- 1. Non-ASCII / Chinese promo codes & deduplication ---------------------

test('preserves original casing and Chinese/non-ASCII promo codes without ASCII-only limits', () => {
  assert.equal(normalizePromoCode('  SynthSave2027  '), 'SynthSave2027');
  assert.equal(normalizePromoCode('  春遊折百  '), '春遊折百');
  assert.equal(normalizePromoCode('  初春限定-滿千折200!  '), '初春限定-滿千折200!');
  assert.equal(normalizePromoCode('   '), null);
  assert.equal(normalizePromoCode(null), null);
  assert.equal(normalizePromoCode('bad\ncode'), undefined);
});

test('deduplication key trims outer whitespace, lowercases merchant slug, and preserves code casing & Chinese', () => {
  assert.equal(
    promoCodeDedupeKey('SynthTravel', '  春遊折百  '),
    promoCodeDedupeKey('synthtravel', '春遊折百'),
  );
  assert.notEqual(
    promoCodeDedupeKey('synthtravel', 'Synth100'),
    promoCodeDedupeKey('synthtravel', 'SYNTH100'),
  );
  assert.equal(promoCodeDedupeKey('synthtravel', ''), null);
  assert.equal(promoCodeDedupeKey('synthtravel', null), null);
  assert.equal(normalizeMerchantSlug('  Synth Travel #1  '), 'synth-travel-1');
});

// --- 2. Code-less / claim-link offers ---------------------------------------

test('accepts code-less offers (code: null) with valid destination URL', () => {
  const result = validatePromoInput({
    merchantName: 'SynthTravel',
    merchantSlug: 'synthtravel',
    code: '',
    title: '冬季旅展免碼現折 NT$300',
    offerType: 'category',
    destinationUrl: 'https://partner.example.test/go/winter-claim',
    destinationUrlType: 'affiliate',
    status: 'active',
  });
  assert.ok(!result.error, result.error);
  assert.equal(result.value.code, null);
  assert.equal(result.value.destinationUrl, 'https://partner.example.test/go/winter-claim');
  assert.equal(result.value.destinationUrlType, 'affiliate');
});

// --- 3. URL safety validation & rel attributes ------------------------------

test('rejects unsafe URLs (non-https, credentials, whitespace, malformed) and accepts clean https', () => {
  assert.equal(parseSafeHttpsUrl('https://partner.example.test/offer?id=1').valid, true);
  assert.equal(parseSafeHttpsUrl('https://merchant.example.test/promo').valid, true);
  assert.equal(parseSafeHttpsUrl('').url, null);

  for (const bad of [
    'http://partner.example.test/offer',
    'javascript:alert(1)',
    'https://user:pass@partner.example.test/offer',
    'https://user@partner.example.test/offer',
    'https://partner.example.test/offer with space',
    'not-a-url',
  ]) {
    assert.equal(parseSafeHttpsUrl(bad).valid, false, bad);
    assert.equal(sanitizePromoUrl(bad), null, bad);
  }
});

test('outputs rel="sponsored noopener noreferrer" for affiliate links and "noopener noreferrer" for official links', () => {
  assert.equal(relForPromoUrl('affiliate'), 'sponsored noopener noreferrer');
  assert.equal(relForPromoUrl('official'), 'noopener noreferrer');
  assert.equal(relForPromoUrl(null), 'noopener noreferrer');
});

test('validatePromoInput requires destinationUrlType when destinationUrl is provided', () => {
  const missingType = validatePromoInput({
    merchantName: 'SynthTravel',
    title: '冬季活動',
    destinationUrl: 'https://partner.example.test/track',
    destinationUrlType: '',
  });
  assert.ok(missingType.error);

  const badUrl = validatePromoInput({
    merchantName: 'SynthTravel',
    title: '冬季活動',
    destinationUrl: 'http://partner.example.test/track',
    destinationUrlType: 'affiliate',
  });
  assert.ok(badUrl.error);
});

// --- 4. Taiwan time (+08:00) New Year expiry boundary -----------------------

test('enforces Taiwan time (+08:00) boundaries across New Year accurately', () => {
  const expiryIso = parseTaipeiTimestamp('2026-12-31', { mode: 'end' });
  assert.equal(expiryIso, '2026-12-31T16:00:00.000Z'); // 2027-01-01T00:00:00+08:00

  const offer = {
    status: 'active',
    startsAt: '2026-12-25T00:00:00+08:00',
    expiresAt: '2027-01-01T00:00:00+08:00',
  };

  // 1 second before Taiwan midnight New Year -> still active
  assert.equal(isPromoActiveAt(offer, '2026-12-31T23:59:59+08:00'), true);
  // Exact Taiwan midnight New Year (2026-12-31T16:00:00Z) -> expired
  assert.equal(isPromoActiveAt(offer, '2027-01-01T00:00:00+08:00'), false);
  assert.equal(isPromoActiveAt(offer, '2026-12-31T16:00:00.000Z'), false);
  // Before startsAt -> not active yet
  assert.equal(isPromoActiveAt(offer, '2026-12-24T23:59:59+08:00'), false);

  // Exclusive midnight displays as inclusive calendar day 2026/12/31 in Taiwan time
  const info = getTaipeiExpiryInfo('2027-01-01T00:00:00+08:00', '2026-12-31T10:00:00+08:00');
  assert.equal(info.dateText, '2026/12/31');
  assert.equal(info.isToday, true);
  assert.equal(info.isExpiringSoon, true);
  assert.equal(info.isExpired, false);

  // Naive datetime-local strings are interpreted as +08:00
  const localParsed = parseTaipeiTimestamp('2027-01-01T00:00');
  assert.equal(localParsed, '2026-12-31T16:00:00.000Z');
  assert.equal(formatTaipeiDateTimeInput(localParsed), '2027-01-01T00:00');

  // Non-existent calendar dates are rejected
  assert.equal(parseTaipeiTimestamp('2026-02-30', { mode: 'end' }), undefined);
  assert.equal(parseTaipeiTimestamp('2026-02-30T12:00:00+08:00'), undefined);
});

// --- 5. copyAndGo state machine ---------------------------------------------

test('copyAndGo: copied_and_opened copies code, opens tab, severs opener, returns sponsored rel', async () => {
  const copied = [];
  const fakeWindow = { opener: { fake: true } };
  const openedArgs = [];

  const result = await executeCopyAndGo(
    {
      code: '春遊折百',
      destinationUrl: 'https://partner.example.test/synth',
      destinationUrlType: 'affiliate',
      expiresAt: '2027-01-21T00:00:00+08:00',
      now: '2026-12-25T12:00:00+08:00',
    },
    {
      clipboard: { writeText: async (text) => copied.push(text) },
      openWindow: (...args) => {
        openedArgs.push(args);
        return fakeWindow;
      },
    },
  );

  assert.equal(result.state, COPY_AND_GO_STATES.COPIED_AND_OPENED);
  assert.deepEqual(copied, ['春遊折百']);
  assert.equal(openedArgs.length, 1);
  assert.equal(openedArgs[0][0], 'https://partner.example.test/synth');
  assert.equal(fakeWindow.opener, null);
  assert.equal(result.rel, 'sponsored noopener noreferrer');
});

test('copyAndGo: copied_only never calls openWindow when no approved URL exists', async () => {
  let openCalled = false;
  const result = await executeCopyAndGo(
    {
      code: 'SYNTH100',
      destinationUrl: null,
      destinationUrlType: null,
    },
    {
      clipboard: { writeText: async () => {} },
      openWindow: () => {
        openCalled = true;
        return {};
      },
    },
  );

  assert.equal(result.state, COPY_AND_GO_STATES.COPIED_ONLY);
  assert.equal(result.copied, true);
  assert.equal(result.opened, false);
  assert.equal(openCalled, false);
});

test('copyAndGo: popup_blocked retains fallback URL and rel when window.open returns null', async () => {
  const result = await executeCopyAndGo(
    {
      code: 'SYNTH100',
      destinationUrl: 'https://partner.example.test/synth',
      destinationUrlType: 'affiliate',
    },
    {
      clipboard: { writeText: async () => {} },
      openWindow: () => null,
    },
  );

  assert.equal(result.state, COPY_AND_GO_STATES.POPUP_BLOCKED);
  assert.equal(result.copied, true);
  assert.equal(result.opened, false);
  assert.equal(result.url, 'https://partner.example.test/synth');
  assert.equal(result.rel, 'sponsored noopener noreferrer');
});

test('copyAndGo: copy_failed falls back to execCommand then manual input without forced redirect', async () => {
  let openCalled = false;
  let fallbackAttempted = false;
  const result = await executeCopyAndGo(
    {
      code: 'SYNTH200',
      destinationUrl: 'https://merchant.example.test/official',
      destinationUrlType: 'official',
    },
    {
      clipboard: {
        writeText: async () => {
          throw new Error('Clipboard denied');
        },
      },
      fallbackCopy: () => {
        fallbackAttempted = true;
        return false;
      },
      openWindow: () => {
        openCalled = true;
        return {};
      },
    },
  );

  assert.equal(fallbackAttempted, true);
  assert.equal(openCalled, false);
  assert.equal(result.state, COPY_AND_GO_STATES.COPY_FAILED);
  assert.equal(result.code, 'SYNTH200');
  assert.equal(result.url, 'https://merchant.example.test/official');
  assert.equal(result.rel, 'noopener noreferrer');
});

test('copyAndGo: code-less offer never touches clipboard and opens destination URL', async () => {
  let clipboardCalled = false;
  const fakeWindow = { opener: {} };
  const result = await executeCopyAndGo(
    {
      code: null,
      destinationUrl: 'https://partner.example.test/claim',
      destinationUrlType: 'affiliate',
    },
    {
      clipboard: {
        writeText: async () => {
          clipboardCalled = true;
        },
      },
      openWindow: () => fakeWindow,
    },
  );

  assert.equal(clipboardCalled, false);
  assert.equal(result.state, COPY_AND_GO_STATES.OPENED_NO_CODE);
  assert.equal(result.opened, true);
  assert.equal(result.rel, 'sponsored noopener noreferrer');
});

test('copyAndGo: catches expired promo on click without copying or navigating', async () => {
  let clipboardCalled = false;
  let openCalled = false;
  const result = await executeCopyAndGo(
    {
      code: 'SYNTH_EXPIRED',
      destinationUrl: 'https://partner.example.test/expired',
      destinationUrlType: 'affiliate',
      expiresAt: '2026-12-26T00:00:00+08:00',
      now: '2026-12-26T00:00:00+08:00',
    },
    {
      clipboard: {
        writeText: async () => {
          clipboardCalled = true;
        },
      },
      openWindow: () => {
        openCalled = true;
        return {};
      },
    },
  );

  assert.equal(result.state, COPY_AND_GO_STATES.EXPIRED);
  assert.equal(clipboardCalled, false);
  assert.equal(openCalled, false);
});

// --- 6. Public field allowlist & status filtering ---------------------------

test('public projection strips all internal fields and filters out non-active/expired/future rows', () => {
  const now = '2026-12-25T12:00:00+08:00';
  const rows = [
    {
      id: 'p-active',
      platform_id: null,
      merchant_slug: 'synthtravel',
      merchant_name: 'SynthTravel',
      code: 'SYNTH100',
      title: '冬季旅展折百',
      summary: '滿額折 NT$100',
      conditions: '限指定行程',
      offer_type: 'general',
      payment_requirement: null,
      quota_note: '限量 500 組',
      destination_url: 'https://partner.example.test/go/1',
      destination_url_type: 'affiliate',
      official_url: 'https://merchant.example.test/promo',
      affiliate_network: 'synth_network',
      starts_at: '2026-12-01T00:00:00+08:00',
      expires_at: '2027-01-01T00:00:00+08:00',
      status: 'active',
      source_channel: '#intake-test',
      source_message_ts: '1700000000.000100',
      source_permalink: 'https://chat.example.test/archives/C1/p1',
      source_raw_text: 'INTERNAL RAW SLACK POST DO NOT LEAK',
      created_by: 'admin@example.test',
      updated_by: 'admin@example.test',
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    },
    { id: 'p-draft', merchant_slug: 'synthtravel', merchant_name: 'SynthTravel', title: 'Draft', status: 'draft' },
    { id: 'p-pending', merchant_slug: 'synthtravel', merchant_name: 'SynthTravel', title: 'Pending', status: 'pending_review' },
    { id: 'p-inactive', merchant_slug: 'synthtravel', merchant_name: 'SynthTravel', title: 'Inactive', status: 'inactive' },
    {
      id: 'p-future',
      merchant_slug: 'synthtravel',
      merchant_name: 'SynthTravel',
      title: 'Future',
      status: 'active',
      starts_at: '2026-12-26T00:00:00+08:00',
    },
    {
      id: 'p-expired',
      merchant_slug: 'synthtravel',
      merchant_name: 'SynthTravel',
      title: 'Expired',
      status: 'active',
      expires_at: '2026-12-25T12:00:00+08:00',
    },
  ];

  const publicOffers = filterPublicPromos(rows, now);
  assert.equal(publicOffers.length, 1);
  const offer = publicOffers[0];
  assert.equal(offer.id, 'p-active');
  assert.equal(offer.code, 'SYNTH100');
  assert.equal(offer.quotaNote, '限量 500 組');

  for (const internalKey of [
    'status',
    'affiliateNetwork',
    'affiliate_network',
    'sourceChannel',
    'source_channel',
    'sourceMessageTs',
    'source_message_ts',
    'sourcePermalink',
    'source_permalink',
    'sourceRawText',
    'source_raw_text',
    'createdBy',
    'created_by',
    'updatedBy',
    'updated_by',
    'createdAt',
    'updatedAt',
  ]) {
    assert.equal(Object.hasOwn(offer, internalKey), false, `leaked internal field: ${internalKey}`);
  }

  // Invalid destination URL in DB row is forced to null in public DTO
  const sanitized = toPublicPromoOffer({
    ...rows[0],
    destination_url: 'http://insecure.example.test',
    destination_url_type: 'affiliate',
  });
  assert.equal(sanitized.destinationUrl, null);
  assert.equal(sanitized.destinationUrlType, null);
});

// --- 7. PostgreSQL 42P01 / 42703 graceful degradation -----------------------

test('degrades gracefully on PostgreSQL 42P01 (missing table) and 42703 (missing column)', async () => {
  for (const pgCode of ['42P01', '42703']) {
    const failingSql = async () => {
      const err = new Error(`synthetic pg error ${pgCode}`);
      err.code = pgCode;
      throw err;
    };

    assert.equal(isMissingPromoSchema({ code: pgCode }), true);
    assert.deepEqual(await listActivePromoCodes(failingSql), []);
    assert.equal(await hasActivePromoCodes(failingSql), false);
    assert.deepEqual(
      await getMerchantActivePromoSummary(failingSql, { platformId: 'plat-1', slug: 'synthtravel' }),
      { count: 0, merchantSlug: null },
    );
    assert.deepEqual(await listAdminPromoCodes(failingSql), { promos: [], schemaMissing: true });

    const saveRes = await savePromoCode(failingSql, {
      merchantName: 'SynthTravel',
      title: '測試優惠',
    });
    assert.equal(saveRes.status, 503);
  }

  // Non-schema DB errors must still propagate
  const unexpectedSql = async () => {
    const err = new Error('connection refused');
    err.code = '08006';
    throw err;
  };
  await assert.rejects(() => listActivePromoCodes(unexpectedSql), /connection refused/);
  await assert.rejects(() => hasActivePromoCodes(unexpectedSql), /connection refused/);
});

// --- 8. Conditional sitemap & robots ----------------------------------------

test('sitemap includes /promos and robots allows indexing only when active promos exist', () => {
  const base = 'https://promohorse.example.test';
  assert.deepEqual(buildPromoSitemapEntries({ base, hasActivePromos: false }), []);
  assert.deepEqual(buildPromoSitemapEntries({ base, hasActivePromos: true }), [
    { url: `${base}/promos`, changeFrequency: 'daily', priority: 0.8 },
  ]);
  assert.deepEqual(promoRobots(false), { index: false, follow: true });
  assert.equal(promoRobots(true), undefined);
});

// --- 9. Copy, i18n, SEO, and security wiring checks -------------------------

test('all three locales define required promo UI keys without forbidden affiliate phrases', () => {
  assert.equal(translations['zh-TW'].header.nav.promos, '優惠碼');
  assert.equal(translations['zh-TW'].promos.button.clickToCopy, '點選按鈕複製');

  const forbiddenPatterns = [
    /含分潤連結/,
    /含聯盟連結/,
    /使用本站專屬連結下單更優惠/,
    /\baffiliate\b/i,
    /\bcommission\b/i,
  ];

  for (const lang of LANGUAGES) {
    const dict = translations[lang];
    assert.ok(dict.header.nav.promos, `${lang}: header.nav.promos`);
    assert.ok(dict.home.entrySwitcherLabel, `${lang}: home.entrySwitcherLabel`);
    assert.ok(dict.home.entryInviteCodes, `${lang}: home.entryInviteCodes`);
    assert.ok(dict.home.entryPromoCodes, `${lang}: home.entryPromoCodes`);
    assert.ok(dict.promos.title, `${lang}: promos.title`);
    assert.ok(dict.promos.button.clickToCopy, `${lang}: promos.button.clickToCopy`);
    assert.ok(dict.promos.button.claimOffer, `${lang}: promos.button.claimOffer`);
    assert.ok(dict.promos.fallback.popupBlockedText, `${lang}: promos.fallback.popupBlockedText`);
    assert.ok(dict.promos.fallback.copyFailedText, `${lang}: promos.fallback.copyFailedText`);
    assert.ok(dict.promos.empty.title, `${lang}: promos.empty.title`);
    assert.ok(dict.promos.diff.title, `${lang}: promos.diff.title`);

    const serialized = JSON.stringify(dict.promos);
    for (const pattern of forbiddenPatterns) {
      assert.doesNotMatch(serialized, pattern, `${lang} promos translations must not match ${pattern}`);
    }
  }
});

test('mobile i18n aligns tab and placeholder copy to 優惠碼', () => {
  const mobileI18n = source('mobile/src/lib/i18n.ts');
  assert.match(mobileI18n, /discounts:\s*'優惠碼'/);
  assert.match(mobileI18n, /title:\s*'優惠碼'/);
  assert.doesNotMatch(mobileI18n, /折扣碼/);
});

test('public /promos page sets force-dynamic, own canonical, BreadcrumbList, and no forbidden text', () => {
  const page = source('app/promos/page.js');
  const client = source('app/promos/PromosClient.js');
  const btn = source('app/components/PromoCodeButton.js');

  assert.match(page, /export const dynamic = 'force-dynamic'/);
  assert.match(page, /alternates:\s*\{\s*canonical:/);
  assert.match(page, /BreadcrumbList/);
  assert.match(page, /promoRobots/);

  for (const fileText of [page, client, btn]) {
    assert.doesNotMatch(fileText, /含分潤連結|含聯盟連結|使用本站專屬連結下單更優惠/);
    assert.doesNotMatch(fileText, /\/admin\/promos/);
  }
});

test('admin promo page and APIs fail closed with getAdminUser() and 404', () => {
  const adminPage = source('app/admin/promos/page.js');
  const collectionRoute = source('app/api/admin/promos/route.js');
  const itemRoute = source('app/api/admin/promos/[id]/route.js');

  assert.match(adminPage, /export const dynamic = 'force-dynamic'/);
  assert.match(adminPage, /await getAdminUser\(\)/);
  assert.match(adminPage, /notFound\(\)/);

  for (const route of [collectionRoute, itemRoute]) {
    const handlers = route.match(/export async function [A-Z]+/g) ?? [];
    const checks = route.match(/await getAdminUser\(\)/g) ?? [];
    assert.ok(handlers.length >= 2);
    assert.equal(checks.length, handlers.length);
    assert.match(route, /status:\s*404/);
  }
});
