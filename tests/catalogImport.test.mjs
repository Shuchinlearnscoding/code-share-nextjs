// Run with: node --test tests/catalogImport.test.mjs   (Node 22.12+, no database needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAX_IMPORT_ENTRIES, parseImportJson, planImport, validateEntry } from '../lib/catalogImport.js';

const fixture = parseImportJson(
  readFileSync(new URL('./fixtures/catalog-import.synthetic.json', import.meta.url), 'utf8'),
);

function baseContext() {
  return {
    categoryIds: ['finance', 'travel', 'uncategorized'],
    platforms: [
      { id: 'p-bank', name: 'Existing Bank', status: 'active' },
      { id: 'p-shop', name: 'Shop-Mart', status: 'active' },
    ],
    aliases: [{ alias: 'typo bnk', platformId: 'p-bank' }],
  };
}

/** What the database looks like after runCatalogImport wrote `plan`. */
function applyPlan(context, plan) {
  const next = structuredClone(context);
  plan.rows.filter((r) => r.action === 'create').forEach((r) => {
    const id = `imported-${r.index}`;
    next.platforms.push({
      id,
      name: r.entry.name,
      status: 'pending',
      importKey: r.entry.key,
      sourceUrl: r.entry.sourceUrl,
      iconLicense: r.entry.icon?.license || null,
      iconSourceUrl: r.entry.icon?.sourceUrl || null,
      iconNote: r.entry.icon?.note || null,
    });
    r.entry.aliases.forEach((alias) => next.aliases.push({ alias, platformId: id }));
  });
  return next;
}

const actions = (plan) => plan.rows.map((r) => r.action);

test('the synthetic fixture parses', () => {
  assert.equal(fixture.error, undefined);
  assert.match(fixture.batchLabel, /SYNTHETIC/);
  assert.equal(fixture.entries.length, 9);
});

test('preview plans each row: create, dedupe within batch and against existing, invalid', () => {
  const plan = planImport(fixture.entries, baseContext());
  assert.deepEqual(actions(plan), [
    'create', // Example Pay
    'create', // Sample Travel
    'duplicate', // "  example   PAY " = row 1 after normalising
    'duplicate', // alias "SAMPLE travel" = row 2
    'exists', // Existing Bank by name
    'exists', // Typo Bnk by an existing alias
    'invalid', // no sourceUrl, quoted boolean
    'invalid', // icon licence not on the list
    'create', // Shopmart, with warnings
  ]);
  assert.deepEqual(plan.counts, { create: 3, duplicate: 2, exists: 2, invalid: 2 });

  const [pay, travel, dupe, aliasDupe, bank, typo, noSource, badIcon, shopmart] = plan.rows;
  assert.deepEqual(pay.entry.aliases, ['examplepay', '例子支付']);
  assert.equal(pay.entry.categoryId, 'finance');
  assert.deepEqual(pay.entry.icon, { license: 'press-kit', sourceUrl: 'https://example.com/press', note: null });
  assert.equal(travel.entry.sourceUrl, 'https://example.org/invite', 'tracking parameters are stripped');
  assert.match(dupe.errors[0], /第 1 筆/);
  assert.match(aliasDupe.errors[0], /第 2 筆/);
  assert.equal(bank.match.id, 'p-bank');
  assert.equal(typo.match.id, 'p-bank');
  assert.equal(noSource.errors.length, 2);
  assert.match(badIcon.errors[0], /icon\.license/);
  assert.equal(shopmart.entry.icon, null);
  assert.ok(shopmart.warnings.some((w) => w.includes('Shop-Mart')), 'near-identical name is flagged');
  assert.ok(shopmart.warnings.some((w) => w.includes('圖示網址')), 'an icon URL is never imported');
});

test('every created platform is pending-bound: no status or icon URL is taken from input', () => {
  const plan = planImport(fixture.entries, baseContext());
  for (const row of plan.rows.filter((r) => r.action === 'create')) {
    assert.equal('status' in row.entry, false);
    assert.equal('iconUrl' in row.entry, false);
    assert.equal('isPopular' in row.entry, false);
  }
});

test('importing the same file again creates nothing', () => {
  const first = planImport(fixture.entries, baseContext());
  const after = applyPlan(baseContext(), first);
  const second = planImport(fixture.entries, after);

  assert.equal(second.counts.create, undefined);
  assert.equal(second.counts.update_provenance, undefined);
  assert.equal(second.rows[0].action, 'already_imported');
  assert.equal(second.rows[1].action, 'already_imported');
  assert.equal(second.rows[8].action, 'already_imported');
  // The in-file copy with another sourceUrl must not overwrite row 1's provenance.
  assert.equal(second.rows[2].action, 'duplicate');
});

test('a repeat import still recognises a row the admin renamed, merged or rejected', () => {
  const first = planImport(fixture.entries, baseContext());
  const after = applyPlan(baseContext(), first);
  const pay = after.platforms.find((p) => p.importKey === 'example pay');
  pay.name = 'Example Pay Card';

  for (const status of ['pending', 'active', 'rejected', 'merged']) {
    pay.status = status;
    const again = planImport([fixture.entries[0]], after);
    assert.equal(again.rows[0].action, 'already_imported', status);
  }
});

test('changed provenance updates the existing row instead of adding one', () => {
  const first = planImport(fixture.entries, baseContext());
  const after = applyPlan(baseContext(), first);
  const changed = {
    ...fixture.entries[0],
    icon: { license: 'written-permission', sourceUrl: 'https://example.com/mail', note: 'Example Pay 行銷部，2026-12-01 email' },
  };

  const pending = planImport([changed], after);
  assert.equal(pending.rows[0].action, 'update_provenance');
  assert.equal(pending.rows[0].match.name, 'Example Pay');

  after.platforms.find((p) => p.importKey === 'example pay').status = 'merged';
  const merged = planImport([changed], after);
  assert.equal(merged.rows[0].action, 'already_imported');
  assert.equal(merged.rows[0].warnings.length, 1);
});

test('icon rights must name an allowed licence and where it came from', () => {
  const categories = new Set(['uncategorized']);
  const entry = (icon) => validateEntry({ name: 'X', sourceUrl: 'https://example.com/', icon }, categories);

  assert.ok(entry({ license: 'cc0', sourceUrl: 'https://example.com/logo' }).entry);
  assert.ok(entry({ license: 'cc0' }).errors.some((e) => e.includes('icon.sourceUrl')));
  assert.ok(entry({ license: 'constructor', sourceUrl: 'https://example.com/' }).errors.length, 'no prototype keys');
  assert.ok(entry({ license: 'written-permission', sourceUrl: 'https://example.com/' }).errors.some((e) => e.includes('icon.note')));
  assert.ok(entry('cc0').errors.length);
});

test('reuses the platform rules: category, regex, example, URL scheme', () => {
  const categories = new Set(['uncategorized']);
  const check = (extra) => validateEntry({ name: 'X', sourceUrl: 'https://example.com/', ...extra }, categories);

  assert.ok(check({ categoryId: 'nope' }).errors.some((e) => e.includes('nope')));
  assert.ok(check({ codePattern: '([' }).errors.some((e) => e.includes('正規表示式')));
  assert.ok(check({ acceptsPlainCode: true, codePattern: '[0-9]{4}', codeExample: 'ABCD' }).errors.some((e) => e.includes('範例')));
  assert.ok(check({ sourceUrl: 'javascript:alert(1)' }).errors.some((e) => e.includes('http')));
  assert.ok(check({ name: 'x'.repeat(61) }).errors.some((e) => e.includes('太長')));
  assert.equal(check({}).entry.categoryId, 'uncategorized');
});

test('rejects batches that are not a small list', () => {
  assert.ok(planImport({}, baseContext()).error);
  assert.ok(planImport([], baseContext()).error);
  const tooMany = Array.from({ length: MAX_IMPORT_ENTRIES + 1 }, (_, i) => ({ name: `P${i}`, sourceUrl: 'https://example.com/' }));
  assert.ok(planImport(tooMany, baseContext()).error);
});

test('parseImportJson accepts an array or { entries } and reports bad JSON', () => {
  assert.deepEqual(parseImportJson('[]'), { entries: [], batchLabel: '' });
  assert.match(parseImportJson('{').error, /JSON/);
  assert.ok(parseImportJson('{"foo": 1}').error);
});
