// Run with: node --test tests/
// No database needed: pickCandidate() works on the rows the match query in
// lib/referralData.js returns, so plain objects stand in for them here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { availabilityOf, parseUseLimit, pickCandidate } from '../lib/codeAvailability.js';
import { translations } from '../lib/i18n/translations.js';

const NOW = new Date('2026-12-11T12:00:00Z');

function code(id, extra = {}) {
  return {
    id,
    use_limit: null,
    exhausted_at: null,
    expires_at: null,
    attempt_count: 0,
    viewer_tried: false,
    weight: 1,
    ...extra,
  };
}

// Deterministic "random": returns the values in turn, then repeats the last.
function sequence(...values) {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
}

test('owners can declare 1 or N uses, or leave the limit blank', () => {
  assert.deepEqual(parseUseLimit(''), { value: null });
  assert.deepEqual(parseUseLimit(null), { value: null });
  assert.deepEqual(parseUseLimit(undefined), { value: null });
  assert.deepEqual(parseUseLimit('1'), { value: 1 });
  assert.deepEqual(parseUseLimit(' 5 '), { value: 5 });
  assert.deepEqual(parseUseLimit(1000), { value: 1000 });
  for (const bad of ['0', '-1', '1.5', 'abc', 1001, 2.5]) {
    assert.deepEqual(parseUseLimit(bad), { error: 'invalid_use_limit' }, `input ${bad}`);
  }
});

test('availability follows owner-declared facts only', () => {
  assert.equal(availabilityOf(code('a', { exhausted_at: '2026-12-01' }), NOW), 'exhausted');
  assert.equal(availabilityOf(code('a', { expires_at: '2026-12-10T00:00:00Z' }), NOW), 'expired');
  assert.equal(availabilityOf(code('a', { expires_at: '2026-12-31T00:00:00Z' }), NOW), 'open');
  assert.equal(availabilityOf(code('a', { attempt_count: 50 }), NOW), 'open');
  assert.equal(availabilityOf(code('a', { use_limit: 1 }), NOW), 'untried');
  assert.equal(availabilityOf(code('a', { use_limit: 3, attempt_count: 2 }), NOW), 'partly_tried');
  assert.equal(availabilityOf(code('a', { use_limit: 1, attempt_count: 1 }), NOW), 'possibly_claimed');
});

test('copies alone never make a code exhausted', () => {
  // However many people copied it, only the owner's mark exhausts a code.
  const row = code('a', { use_limit: 1, attempt_count: 999 });
  assert.equal(availabilityOf(row, NOW), 'possibly_claimed');
  const picked = pickCandidate([row], { now: NOW });
  assert.equal(picked.row.id, 'a');
});

test('try another skips the current code and codes this visitor already tried', () => {
  const rows = [
    code('current'),
    code('tried-earlier', { viewer_tried: true }),
    code('fresh'),
  ];
  const picked = pickCandidate(rows, { excludeIds: ['current'], tryAnother: true, now: NOW });
  assert.equal(picked.row.id, 'fresh');
  assert.equal(picked.possiblyClaimed, false);
});

test('a first search does not hide codes the visitor tried before', () => {
  const picked = pickCandidate([code('mine', { viewer_tried: true })], { now: NOW });
  assert.equal(picked.row.id, 'mine');
});

test('eligible codes with no known attempt beat ones that may be claimed, whatever the weights', () => {
  const rows = [
    code('claimed', { use_limit: 1, attempt_count: 1, weight: 100 }),
    code('untried', { use_limit: 1, weight: 1 }),
  ];
  // The claimed code draws the higher random key and has the higher weight.
  const picked = pickCandidate(rows, { now: NOW, random: sequence(0.99, 0.01) });
  assert.equal(picked.row.id, 'untried');
  assert.equal(picked.possiblyClaimed, false);
});

test('an untried limited code is preferred over a partly tried one', () => {
  const rows = [
    code('partly', { use_limit: 3, attempt_count: 1 }),
    code('untried', { use_limit: 3 }),
  ];
  const picked = pickCandidate(rows, { now: NOW, random: sequence(0.99, 0.01) });
  assert.equal(picked.row.id, 'untried');
});

test('when only attempted limited codes remain, a different one is offered and flagged', () => {
  const rows = [
    code('current', { use_limit: 1, attempt_count: 1 }),
    code('other', { use_limit: 1, attempt_count: 2 }),
  ];
  const picked = pickCandidate(rows, { excludeIds: ['current'], tryAnother: true, now: NOW });
  assert.equal(picked.row.id, 'other');
  assert.equal(picked.possiblyClaimed, true);
});

test('no alternate means no match at all', () => {
  const rows = [
    code('current', { use_limit: 1, attempt_count: 1 }),
    code('tried', { use_limit: 1, attempt_count: 1, viewer_tried: true }),
  ];
  assert.equal(pickCandidate(rows, { excludeIds: ['current'], tryAnother: true, now: NOW }), null);
  assert.equal(pickCandidate([], { now: NOW }), null);
});

test('known exhausted and expired codes are never returned, even as a last resort', () => {
  const rows = [
    code('exhausted', { use_limit: 1, exhausted_at: '2026-12-01T00:00:00Z' }),
    code('expired', { expires_at: '2026-12-11T11:59:59Z' }),
  ];
  assert.equal(pickCandidate(rows, { now: NOW }), null);
  assert.equal(pickCandidate(rows, { tryAnother: true, now: NOW }), null);
});

test('within a tier the pick stays weighted by owner contribution', () => {
  const rows = [code('light', { weight: 1 }), code('heavy', { weight: 4 })];
  // Same raw draw for both: 0.5^(1/4) > 0.5^1, so the heavier code wins.
  const picked = pickCandidate(rows, { now: NOW, random: sequence(0.5, 0.5) });
  assert.equal(picked.row.id, 'heavy');
});

test('the match query also filters exhausted and expired codes in SQL', () => {
  const source = readFileSync(new URL('../lib/referralData.js', import.meta.url), 'utf8');
  const query = source.slice(
    source.indexOf('async function queryMatchCandidates'),
    source.indexOf('export async function matchReferralCode'),
  );
  assert.match(query, /ic\.exhausted_at is null/);
  assert.match(query, /ic\.expires_at is null or ic\.expires_at > now\(\)/);
  const match = source.slice(source.indexOf('export async function matchReferralCode'));
  assert.match(match, /pickCandidate\(/);
});

test('the match query selects the platform and filters campaigns in one round trip', () => {
  const source = readFileSync(new URL('../lib/referralData.js', import.meta.url), 'utf8');
  const query = source.slice(
    source.indexOf('function activeCampaignCondition'),
    source.indexOf('export async function matchReferralCode'),
  );
  const match = source.slice(source.indexOf('export async function matchReferralCode'));

  assert.match(query, /with selected_platform as/);
  assert.match(query, /referral_campaigns campaign/);
  assert.match(query, /join selected_platform p on p\.id = ic\.platform_id/);
  assert.match(match, /queryMatchCandidates\(sql/);
  assert.match(match, /isMissingCampaignSchema\(error\)/);
  assert.doesNotMatch(match, /findReferralPlatform|filterClosedCampaignCodes/);
});

test('migration adds the owner-declared columns without backfilling anything', () => {
  const migration = readFileSync(
    new URL('../db/migrations/2026-12-11-invite-code-use-limit.sql', import.meta.url),
    'utf8',
  );
  assert.match(migration, /add column if not exists use_limit integer/);
  assert.match(migration, /add column if not exists exhausted_at timestamptz/);
  assert.match(migration, /use_limit is null or use_limit between 1 and 1000/);
  assert.doesNotMatch(migration, /\binsert\b|\bupdate\b/i);
});

test('the notice says copied, unconfirmed and maybe claimed, in Chinese and English, with no verification claim', () => {
  const zh = translations['zh-TW'].home.possiblyClaimedNotice;
  const en = translations.en.home.possiblyClaimedNotice;

  assert.match(zh, /複製/);
  assert.match(zh, /無法確認/);
  assert.match(zh, /可能已經被領取/);
  assert.match(en, /copied/);
  assert.match(en, /cannot confirm/);
  assert.match(en, /might already be claimed/);

  for (const text of [zh, en, translations['zh-TW'].home.possiblyClaimedTitle, translations.en.home.possiblyClaimedTitle]) {
    assert.doesNotMatch(text, /驗證|verif/i);
  }
  assert.ok(zh.includes('{limit}') && en.includes('{limit}'));
});


test('a fallback with any known attempt warns, including an anonymous action on an N-use code', () => {
  const fallback = code('anon', { use_limit: 3, usage_count: 1 });
  const fresh = code('fresh', { use_limit: 3 });
  assert.equal(pickCandidate([fallback, fresh], { now: NOW }).row.id, 'fresh');
  assert.equal(pickCandidate([fallback], { now: NOW }).possiblyClaimed, true);
});
