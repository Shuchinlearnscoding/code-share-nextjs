// Run with: node --test tests/
// Synthetic samples only: every host path/key below is invented, none is a real
// referral. No database or network: sharePaste/merchantLinks are pure, and
// validateInviteValue is the exact function the API calls (createUserInviteCode
// and updateUserInviteCode in lib/referralData.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSharePaste, platformsForMerchant } from '../lib/sharePaste.js';
import { validateInviteValue, VALIDATION_MESSAGES } from '../lib/inviteCodeFormat.js';
import { merchantIdForPlatform } from '../lib/merchantLinks.js';
import { translations } from '../lib/i18n/translations.js';

const urlPlatform = (name, extra = {}) => ({
  id: `id-${name}`,
  name,
  slug: name,
  acceptsReferralUrl: true,
  acceptsPlainCode: false,
  ...extra,
});

const UNION = 'https://card.ubot.com.tw/eCard/QRCard/ApplyUrl.aspx?KEY=SynthKey%2Babc&x=1';
const NEXT = 'https://ebank.nextbank.com.tw/open-account?mgmcode=SYN123';
const KLOOK = 'https://s.klook.com/c/SynthOpaque1';
const SHOPBACK = 'https://app.shopback.com/SynthRef9';

// --- Union Bank ---------------------------------------------------------------

test('Union Bank LaiDian card: complete link kept as given, KEY is never a code', () => {
  const text = `聯邦銀行來點卡，點此申請\n${UNION}`;
  const result = parseSharePaste(text);
  assert.equal(result.status, 'ok');
  assert.equal(result.kind, 'link');
  assert.equal(result.merchantId, 'unionBank');
  assert.equal(result.value, UNION); // path, query order and %2B untouched
  assert.equal(result.codePreview, null);
  assert.equal(result.rewardPreview, '');

  const saved = validateInviteValue(urlPlatform('聯邦銀行'), result.value);
  assert.equal(saved.code, null);
  assert.equal(saved.referralUrl, UNION);
  assert.equal(saved.displayType, 'url');
});

test('Union Bank: lookalikes, http, credentials and missing KEY are rejected', () => {
  const bad = {
    'https://card.ubot.com.tw.evil.test/eCard/QRCard/ApplyUrl.aspx?KEY=a': 'lookalike',
    'https://card-ubot.com.tw/eCard/QRCard/ApplyUrl.aspx?KEY=a': 'lookalike',
    'https://card.ubot.com.tw@evil.test/eCard/QRCard/ApplyUrl.aspx?KEY=a': 'lookalike',
    'http://card.ubot.com.tw/eCard/QRCard/ApplyUrl.aspx?KEY=a': 'unsafe',
    'https://card.ubot.com.tw:8443/eCard/QRCard/ApplyUrl.aspx?KEY=a': 'unsafe',
    'https://card.ubot.com.tw/eCard/QRCard/ApplyUrl.aspx': 'malformed',
    'https://card.ubot.com.tw/eCard/QRCard/ApplyUrl.aspx?KEY=': 'malformed',
    'https://card.ubot.com.tw/eCard/QRCard/ApplyUrl.aspx?KEY=a&KEY=b': 'malformed',
  };
  for (const [link, reason] of Object.entries(bad)) {
    const pasted = parseSharePaste(`請申請\n${link}`);
    assert.deepEqual([link, pasted.status, pasted.error], [link, 'error', reason]);

    // The API refuses the same links when submitted by hand.
    const server = validateInviteValue(urlPlatform('聯邦銀行'), link);
    assert.equal(server.error, 'merchant_link_rejected', link);
  }
});

test('a lookalike next to a valid link still rejects the whole paste', () => {
  const result = parseSharePaste(`${UNION}\nhttps://card.ubot.com.tw.evil.test/x`);
  assert.equal(result.error, 'lookalike');
});

// --- NEXT Bank ----------------------------------------------------------------

test('NEXT Bank: link kept whole, explicit code line shown as preview only, offer short URL ignored', () => {
  const text = [
    '開立將來銀行帳戶',
    '邀請碼：SYN123',
    NEXT,
    '活動辦法 https://short.example.test/offer1',
  ].join('\n');
  const result = parseSharePaste(text);
  assert.equal(result.status, 'ok');
  assert.equal(result.merchantId, 'nextBank');
  assert.equal(result.value, NEXT);
  assert.equal(result.codePreview, 'SYN123');

  const saved = validateInviteValue(urlPlatform('將來銀行'), result.value);
  assert.equal(saved.code, null); // preview only: no separate code is stored
  assert.equal(saved.referralUrl, NEXT);
});

test('NEXT Bank: code line that disagrees with the link, or two code lines, is rejected', () => {
  assert.equal(parseSharePaste(`推薦碼: OTHER9\n${NEXT}`).error, 'code_mismatch');
  assert.equal(parseSharePaste(`推薦碼: syn123\n${NEXT}`).error, 'code_mismatch'); // case matters
  assert.equal(parseSharePaste(`推薦碼: SYN123\n邀請碼: SYN124\n${NEXT}`).error, 'code_conflict');
});

test('NEXT Bank: lookalike host, wrong scheme and missing mgmcode are rejected', () => {
  assert.equal(
    parseSharePaste('https://ebank.nextbank.com.tw.evil.test/open-account?mgmcode=SYN123').error,
    'lookalike',
  );
  assert.equal(parseSharePaste('http://ebank.nextbank.com.tw/open-account?mgmcode=SYN123').error, 'unsafe');
  assert.equal(parseSharePaste('https://ebank.nextbank.com.tw/open-account').error, 'malformed');
});

test('NEXT Bank without an explicit code line still gives the link and no preview', () => {
  const result = parseSharePaste(NEXT);
  assert.equal(result.status, 'ok');
  assert.equal(result.codePreview, null);
});

// --- Klook / ShopBack ---------------------------------------------------------

test('Klook: link-only, unverified reward preview copied verbatim', () => {
  const rewardLine = '新用戶首次訂購可獲得 10 點回饋，需滿 100 消費';
  const result = parseSharePaste(`朋友邀請你一起用 Klook！\n${rewardLine}\n${KLOOK}`);
  assert.equal(result.status, 'ok');
  assert.equal(result.merchantId, 'klook');
  assert.equal(result.value, KLOOK);
  assert.equal(result.rewardPreview, rewardLine);
  assert.equal(result.codePreview, null);

  const saved = validateInviteValue(urlPlatform('Klook'), result.value);
  assert.equal(saved.code, null);
  assert.equal(saved.referralUrl, KLOOK);
});

test('ShopBack: only the stated "$50" is previewed, no currency or condition is added', () => {
  const line = 'Join me on ShopBack and get $50 when you spend on your first order.';
  const result = parseSharePaste(`${line}\nSign up here:\n${SHOPBACK}`);
  assert.equal(result.status, 'ok');
  assert.equal(result.merchantId, 'shopBack');
  assert.equal(result.value, SHOPBACK);
  assert.equal(result.rewardPreview, line);
  for (const invented of ['NT', 'USD', 'TWD', 'HK', '新台幣', '元']) {
    assert.ok(!result.rewardPreview.includes(invented), invented);
  }

  const saved = validateInviteValue(urlPlatform('ShopBack'), result.value);
  assert.equal(saved.code, null);
  assert.equal(saved.referralUrl, SHOPBACK);
});

test('Klook/ShopBack without any stated reward give an empty preview, not a made-up one', () => {
  assert.equal(parseSharePaste(`Come along!\n${KLOOK}`).rewardPreview, '');
  assert.equal(parseSharePaste(`Come along!\n${SHOPBACK}`).rewardPreview, '');
});

test('Klook/ShopBack lookalikes and malformed links are rejected', () => {
  assert.equal(parseSharePaste('https://s.klook.com.evil.test/c/abc').error, 'lookalike');
  assert.equal(parseSharePaste('https://s-klook.com/c/abc').error, 'lookalike');
  assert.equal(parseSharePaste('https://s.klook.com/c/').error, 'malformed');
  assert.equal(parseSharePaste('https://app.shopback.com.evil.test/abc').error, 'lookalike');
  assert.equal(parseSharePaste('http://app.shopback.com/abc').error, 'unsafe');
  assert.equal(validateInviteValue(urlPlatform('Klook'), 'https://s.klook.com.evil.test/c/abc').error, 'merchant_link_rejected');
});

test('different candidate links in one paste conflict instead of picking one', () => {
  assert.equal(parseSharePaste(`${KLOOK}\nhttps://s.klook.com/c/Other2`).error, 'conflict');
  assert.equal(parseSharePaste(`${KLOOK}\n${SHOPBACK}`).error, 'conflict');
  // The same link twice is one candidate.
  assert.equal(parseSharePaste(`${KLOOK}\n${KLOOK}`).status, 'ok');
});

test('unrelated URLs are ignored, never followed; unknown text is unsupported', () => {
  const result = parseSharePaste(`${KLOOK}\nhttps://news.example.test/article`);
  assert.equal(result.status, 'ok');
  assert.equal(result.value, KLOOK);
  assert.equal(parseSharePaste('hello https://news.example.test/article').error, 'unsupported');
  assert.equal(parseSharePaste('   ').error, 'empty');
});

// --- platform handling --------------------------------------------------------

test('a selected platform must be the link\'s merchant; otherwise one is suggested only if unambiguous', () => {
  const klookPlatform = urlPlatform('Klook');
  assert.equal(parseSharePaste(UNION, { platform: klookPlatform }).error, 'platform_mismatch');
  assert.equal(parseSharePaste(KLOOK, { platform: klookPlatform }).status, 'ok');

  const catalog = [urlPlatform('聯邦銀行'), urlPlatform('Klook 客路'), urlPlatform('酷澎')];
  assert.equal(parseSharePaste(UNION, { platforms: catalog }).platformId, 'id-聯邦銀行');
  assert.equal(parseSharePaste(NEXT, { platforms: catalog }).platformId, null); // none in catalog
  const twice = [...catalog, urlPlatform('聯邦銀行 信用卡')];
  assert.equal(parseSharePaste(UNION, { platforms: twice }).platformId, null); // ambiguous
  assert.equal(platformsForMerchant('klook', catalog).length, 1);
});

test('merchants are recognised from the real catalog names without matching others', () => {
  assert.equal(merchantIdForPlatform({ name: '將來銀行', slug: '將來銀行' }), 'nextBank');
  assert.equal(merchantIdForPlatform({ name: '蝦皮購物', slug: '蝦皮購物' }), null);
  assert.equal(merchantIdForPlatform({ name: '酷澎', slug: '酷澎' }), null); // Coupang, not Klook
  assert.equal(merchantIdForPlatform(null), null);
});

// --- LINE Bank (no verified host pattern) ---------------------------------------

test('LINE Bank: the complete link is preserved and not flattened into an invented code', () => {
  const link = 'https://linebank.example.test/invite/ABC123?ref=Z9&utm_source=chat#top';
  const platform = urlPlatform('LINEBANK 信用卡');

  // What the old path did to this link, still true for platforms with no rule:
  // it lifted ?ref= out as if it were an independent invite code.
  const generic = validateInviteValue(urlPlatform('Plain Merchant'), link);
  assert.equal(generic.code, 'Z9');

  const saved = validateInviteValue(platform, link);
  assert.equal(saved.code, null);
  assert.equal(saved.referralUrl, link); // path, query, fragment, utm all as given
  assert.equal(saved.displayType, 'url');

  const pasted = parseSharePaste(`邀請你辦 LINE Bank\n${link}`, { platform });
  assert.equal(pasted.status, 'ok');
  assert.equal(pasted.value, link);
  assert.equal(pasted.platformId, platform.id);

  // No platform selected: nothing is claimed about which host is LINE Bank's.
  assert.equal(parseSharePaste(link).error, 'unsupported');
  assert.equal(parseSharePaste(`${link}\nhttps://other.example.test/x`, { platform }).error, 'conflict');
});

test('LINE Bank keeps the existing safe URL validation', () => {
  const platform = urlPlatform('LINEBANK 信用卡');
  assert.equal(validateInviteValue(platform, 'javascript:alert(1)').error, 'code_not_accepted');
  assert.equal(validateInviteValue(platform, 'https://user:pw@linebank.example.test/x').error, 'merchant_link_rejected');
  assert.equal(validateInviteValue(platform, `https://x.test/${'a'.repeat(2100)}`).error, 'too_long');
  assert.equal(validateInviteValue({ ...platform, acceptsReferralUrl: false, acceptsPlainCode: true }, 'https://x.test/a').error, 'url_not_accepted');
});

// --- standalone-code merchants + regressions ------------------------------------

test('configured standalone-code platform: labelled code is validated by its own pattern', () => {
  const platform = { id: 'p-code', name: 'Code Shop', acceptsPlainCode: true, acceptsReferralUrl: false, codePattern: '[A-Z0-9]{6}' };

  const ok = parseSharePaste('Use my code!\n邀請碼：ABC123', { platform });
  assert.equal(ok.status, 'ok');
  assert.equal(ok.kind, 'code');
  assert.equal(ok.value, 'ABC123');

  assert.equal(parseSharePaste('邀請碼：abc', { platform }).error, 'invalid');
  assert.equal(parseSharePaste('邀請碼：ABC123\n推薦碼：ZZZ999', { platform }).error, 'conflict');
  assert.equal(parseSharePaste('no code here', { platform }).error, 'no_code');
  // A code-only platform never turns a pasted link into a link record.
  assert.equal(parseSharePaste(`邀請碼：ABC123\n${KLOOK}`, { platform }).error, 'platform_mismatch');
});

test('manual-form regressions: plain codes and generic URLs behave as before', () => {
  const codeOnly = { name: 'Code Shop', acceptsPlainCode: true, acceptsReferralUrl: false, codePattern: '[A-Z0-9]{6}' };
  assert.deepEqual(validateInviteValue(codeOnly, 'ABC123'), { code: 'ABC123', referralUrl: null, displayType: 'code' });
  assert.equal(validateInviteValue(codeOnly, 'abc').error, 'pattern_mismatch');
  assert.equal(validateInviteValue(codeOnly, 'https://x.test/a').error, 'url_not_accepted');

  // Merchant platforms still take a plain code through the manual form.
  assert.deepEqual(validateInviteValue({ name: 'Klook', acceptsPlainCode: true }, 'KL0OK9'), {
    code: 'KL0OK9',
    referralUrl: null,
    displayType: 'code',
  });

  // Generic platform: utm stripped, code derived, exactly as before.
  const generic = validateInviteValue({ name: 'Plain Merchant' }, 'https://x.test/invite/ABC?utm_source=a&k=1');
  assert.equal(generic.code, 'ABC');
  assert.equal(generic.referralUrl, 'https://x.test/invite/ABC?k=1');

  // Existing records on a merchant platform with some other page of that
  // merchant stay editable (no new rejection), just without an invented code.
  const other = validateInviteValue(urlPlatform('聯邦銀行'), 'https://www.ubot.com.tw/promo?code=ZZZ');
  assert.equal(other.error, undefined);
  assert.equal(other.code, null);
});

// --- wiring: the real submit/display pipeline, UI and privacy -------------------

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('API pipeline: both write paths give validateInviteValue the platform name/slug and store its result', () => {
  const data = read('../lib/referralData.js');
  assert.match(data, /name: current\.platform_name,\s*slug: current\.platform_slug/);
  assert.match(data, /name: platform\.name,\s*slug: platform\.slug/);
  // referral_url and code are stored from the validated result, so code stays null for link-only.
  assert.match(data, /code = \$\{parsed\.code\},\s*referral_url = \$\{parsed\.referralUrl\}/);
  assert.match(data, /\$\{parsed\.code\},\s*\$\{parsed\.referralUrl\}, \$\{parsed\.displayType\}/);
  // link-only records have no unique-index protection, so the same link is checked explicitly.
  assert.match(data, /same\.referral_url = \$\{parsed\.referralUrl\}/);
  assert.match(data, /referral_url = \$\{parsed\.referralUrl\}\s*and id <> \$\{codeId\}/);

  // Routes surface the validator's message for the new rejection.
  assert.ok(VALIDATION_MESSAGES.merchant_link_rejected);
  assert.match(read('../app/api/referrals/mine/route.js'), /VALIDATION_MESSAGES\[result\.detail\]/);
  assert.match(read('../app/api/referrals/mine/[id]/route.js'), /VALIDATION_MESSAGES\[updated\.detail\]/);
});

test('display pipeline: a link-only record (code null) shows and opens its link', () => {
  const home = read('../app/home-client.js');
  assert.match(home, /inviteCode\.code \|\| t\('home\.referralLinkFallback'\)/);
  assert.match(home, /currentInviteCode\.referralUrl/);
  const platformPage = read('../app/p/[slug]/PlatformPageClient.js');
  assert.match(platformPage, /inviteCode\.referralUrl \|\| inviteCode\.code/);
  assert.match(platformPage, /window\.open\(inviteCode\.referralUrl/);
  assert.match(read('../app/manageCode/page.js'), /code\.referralUrl \|\| code\.code/);
});

test('paste UI: explicit buttons only, never submits, nothing stored or sent', () => {
  const page = read('../app/manageCode/page.js');
  const start = page.indexOf('data-testid="share-paste"');
  const end = page.indexOf('{editingCodeId ? (', start);
  assert.ok(start > 0 && end > start);
  const block = page.slice(start, end);

  assert.ok(!block.includes('type="submit"'));
  assert.ok(!block.includes('onPaste'));
  assert.equal((block.match(/<button/g) || []).length, (block.match(/type="button"/g) || []).length);
  assert.match(block, /htmlFor="sharePaste"/);
  assert.match(block, /autoCapitalize="none"/);

  // The parse handler is synchronous and local; the raw text has no storage.
  const handler = page.slice(page.indexOf('const handleParsePaste'), page.indexOf('const reviewPlatform'));
  assert.ok(!/fetch\(|await|localStorage|sessionStorage/.test(handler));
  assert.ok(!/localStorage|sessionStorage|navigator\.sendBeacon/.test(page));
  // Applying copies into the normal fields; only the form's own submit saves.
  assert.match(page, /const applyPasteReview[\s\S]*?resetPaste\(\);/);
});

test('parser modules make no network calls and import nothing remote', () => {
  for (const file of ['../lib/sharePaste.js', '../lib/merchantLinks.js']) {
    const source = read(file);
    assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|sessionStorage/.test(source), file);
  }
});

test('every language has every paste string, including each error', () => {
  const zh = translations['zh-TW'].manageCode.paste;
  for (const lang of ['en', 'ja']) {
    const other = translations[lang].manageCode.paste;
    assert.deepEqual(Object.keys(other).sort(), Object.keys(zh).sort(), lang);
    assert.deepEqual(Object.keys(other.errors).sort(), Object.keys(zh.errors).sort(), lang);
  }
  // Every error the parser can return has copy.
  for (const key of [
    'empty', 'too_long', 'lookalike', 'unsafe', 'malformed', 'conflict', 'code_conflict',
    'code_mismatch', 'platform_mismatch', 'unsupported', 'no_link', 'no_code', 'invalid',
  ]) {
    assert.ok(zh.errors[key], key);
  }
});

test('Klook outside the current catalog proposes pending review but never invents a platform id', () => {
  const url = 'https://s.klook.com/c/SYNTH_QA';
  const missing = parseSharePaste(url, { platforms: [] });
  assert.equal(missing.platformId, null);
  assert.equal(missing.suggestedPlatformName, 'Klook');
  const have = parseSharePaste(url, { platforms: [{ id: 'qa-klook', name: 'Klook' }] });
  assert.equal(have.platformId, 'qa-klook');
  assert.equal(have.suggestedPlatformName, undefined);
});
