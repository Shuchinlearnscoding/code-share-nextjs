// Run with: node --test tests/
// DAI-179: category management and the homepage category filter. No database,
// network or real accounts: `sql` is a recording stand-in and all ids and names
// are invented. Source checks cover wiring that only exists in Next routes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CATEGORY_ERRORS,
  MAX_CATEGORY_NAME_LENGTH,
  MAX_MOVE_ITEMS,
  UNCATEGORIZED,
  classifyMove,
  createCategory,
  filterMerchants,
  listCategoriesWithCounts,
  moveMerchants,
  newCategoryId,
  normalizeCategoryName,
  parseMoveRequest,
  previewMove,
  renameCategory,
} from '../lib/categoryManagement.js';
import {
  filterPlatformsByCategory,
  publicCategoryOptions,
  resolveCategorySelection,
} from '../lib/categoryFilter.js';
import { translations, LANGUAGES } from '../lib/i18n/translations.js';

const ROOT = new URL('../', import.meta.url);
const source = (path) => readFileSync(new URL(path, ROOT), 'utf8');

// A recording `sql` whose answers are scripted per call.
function fakeSql(answers) {
  const calls = [];
  const next = () => (answers.length ? answers.shift() : []);
  const sql = (strings, ...values) => {
    calls.push({ text: strings.join('?'), values });
    const answer = next();
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  };
  sql.transaction = (queries) => Promise.all(queries);
  sql.calls = calls;
  return sql;
}

// --- names --------------------------------------------------------------------

test('names are trimmed and collapsed; blank and over-long are refused', () => {
  assert.deepEqual(normalizeCategoryName('  美食   外送 '), { name: '美食 外送' });
  for (const blank of ['', '   ', '\n\t', null, undefined, 42, {}]) {
    assert.deepEqual(normalizeCategoryName(blank), { error: 'name_required' });
  }
  assert.deepEqual(normalizeCategoryName('x'.repeat(MAX_CATEGORY_NAME_LENGTH + 1)), { error: 'name_too_long' });
  assert.ok(normalizeCategoryName('x'.repeat(MAX_CATEGORY_NAME_LENGTH)).name);
});

test('generated ids are stable-format, unique and never the system id', () => {
  const ids = new Set(Array.from({ length: 50 }, newCategoryId));
  assert.equal(ids.size, 50);
  for (const id of ids) {
    assert.match(id, /^cat-[0-9a-f]{16}$/);
    assert.notEqual(id, UNCATEGORIZED);
  }
});

test('every error code the lib can return has a status and message', () => {
  for (const code of [
    'name_required', 'name_too_long', 'duplicate_name', 'category_not_found', 'protected_category',
    'invalid_request', 'nothing_selected', 'too_many_items', 'destination_not_found', 'same_category',
    'merchant_not_found', 'merchant_merged', 'stale_selection', 'live_to_uncategorized', 'confirm_required',
  ]) {
    const [status, message] = CATEGORY_ERRORS[code];
    assert.ok(status >= 400 && message, code);
  }
});

// --- create / rename -----------------------------------------------------------

test('create takes the name lock, then inserts with a duplicate check in the second statement', async () => {
  const sql = fakeSql([[], [{ id: 'cat-1', name: '旅遊', sort_order: 3 }]]);
  const result = await createCategory(sql, ' 旅遊 ');
  assert.deepEqual(result, { category: { id: 'cat-1', name: '旅遊', sortOrder: 3 } });
  assert.match(sql.calls[0].text, /pg_advisory_xact_lock/);
  assert.match(sql.calls[1].text, /insert into referral_categories/);
  assert.match(sql.calls[1].text, /not exists/);
  assert.doesNotMatch(sql.calls[1].text, /update |delete /);
  assert.match(sql.calls[1].values[0], /^cat-[0-9a-f]{16}$/);
  assert.equal(sql.calls[1].values[1], '旅遊');
});

test('create refuses blank names without touching the database, and reports a duplicate', async () => {
  const untouched = fakeSql([]);
  assert.deepEqual(await createCategory(untouched, '   '), { error: 'name_required' });
  assert.equal(untouched.calls.length, 0);

  // The insert returned no row: a same-named category already exists.
  const dup = fakeSql([[], []]);
  assert.deepEqual(await createCategory(dup, '旅遊'), { error: 'duplicate_name' });
});

test('two creates of one name: only the one the database accepts wins', async () => {
  // Models the serialised outcome of the advisory lock: first insert returns a
  // row, the second sees it and returns nothing.
  const names = new Set();
  const sql = (strings, ...values) => {
    const text = strings.join('?');
    if (/pg_advisory_xact_lock/.test(text)) return Promise.resolve([]);
    const name = values[1];
    if (names.has(name.toLowerCase())) return Promise.resolve([]);
    names.add(name.toLowerCase());
    return Promise.resolve([{ id: values[0], name, sort_order: 1 }]);
  };
  sql.transaction = async (queries) => {
    const out = [];
    for (const q of queries) out.push(await q);
    return out;
  };
  const results = await Promise.all([createCategory(sql, 'Travel'), createCategory(sql, 'travel')]);
  assert.equal(results.filter((r) => r.category).length, 1);
  assert.equal(results.filter((r) => r.error === 'duplicate_name').length, 1);
});

test('rename keeps the id, only sets the name, and protects the system category', async () => {
  const sql = fakeSql([[], [{ id: 'cat-1', name: '新名', sort_order: 2 }]]);
  const result = await renameCategory(sql, 'cat-1', ' 新名 ');
  assert.deepEqual(result, { category: { id: 'cat-1', name: '新名', sortOrder: 2 } });
  const update = sql.calls[1].text;
  assert.match(update, /update referral_categories set name = \?, updated_at = now\(\)/);
  // The set clause is the name and timestamp only: id and sort_order stay.
  assert.match(update, /set name = \?, updated_at = now\(\)\s+where/);
  assert.match(update, /id <> \?/); // the placeholder id is excluded in SQL too
  assert.match(update, /o\.id <> \?/); // renaming to its own name is not a duplicate

  const untouched = fakeSql([]);
  assert.deepEqual(await renameCategory(untouched, UNCATEGORIZED, '別的名字'), { error: 'protected_category' });
  assert.deepEqual(await renameCategory(untouched, 'cat-1', ''), { error: 'name_required' });
  assert.equal(untouched.calls.length, 0);
});

test('rename tells a duplicate from a missing category', async () => {
  const dup = fakeSql([[], [], [{ id: 'cat-1' }]]);
  assert.deepEqual(await renameCategory(dup, 'cat-1', '旅遊'), { error: 'duplicate_name' });
  const missing = fakeSql([[], [], []]);
  assert.deepEqual(await renameCategory(missing, 'cat-nope', '旅遊'), { error: 'category_not_found' });
});

test('a database failure on create or rename rejects instead of reporting success', async () => {
  const sql = fakeSql([]);
  sql.transaction = () => Promise.reject(new Error('synthetic outage'));
  await assert.rejects(createCategory(sql, '旅遊'), /synthetic outage/);
  await assert.rejects(renameCategory(sql, 'cat-1', '旅遊'), /synthetic outage/);
});

// --- listing and filtering -------------------------------------------------------

test('category listing maps counts and marks the system category', async () => {
  const sql = fakeSql([[
    { id: 'cat-1', name: '旅遊', sort_order: 1, merchant_count: 2 },
    { id: UNCATEGORIZED, name: '未分類', sort_order: 9999, merchant_count: 1 },
  ]]);
  const list = await listCategoriesWithCounts(sql);
  assert.deepEqual(list.map((c) => [c.id, c.merchantCount, c.isSystem]), [
    ['cat-1', 2, false],
    [UNCATEGORIZED, 1, true],
  ]);
  assert.match(sql.calls[0].text, /status <> 'merged'/);
});

test('admin filter: by category (including uncategorized), by search, and both', () => {
  const merchants = [
    { id: 'a', name: 'Alpha Pay', slug: 'alpha-pay', categoryId: 'cat-1' },
    { id: 'b', name: '貝塔外送', slug: 'beta', categoryId: 'cat-2' },
    { id: 'c', name: 'Gamma', slug: 'gamma-pay', categoryId: UNCATEGORIZED },
  ];
  assert.equal(filterMerchants(merchants).length, 3);
  assert.equal(filterMerchants(merchants, { categoryId: 'all' }).length, 3);
  assert.deepEqual(filterMerchants(merchants, { categoryId: UNCATEGORIZED }).map((m) => m.id), ['c']);
  assert.deepEqual(filterMerchants(merchants, { query: ' PAY ' }).map((m) => m.id), ['a', 'c']);
  assert.deepEqual(filterMerchants(merchants, { categoryId: 'cat-1', query: 'pay' }).map((m) => m.id), ['a']);
  assert.deepEqual(filterMerchants(merchants, { categoryId: 'cat-2', query: 'pay' }), []);
  assert.deepEqual(filterMerchants(null), []);
});

// --- move request validation -------------------------------------------------------

const item = (id, source = 'cat-1') => ({ id, sourceCategoryId: source });

test('move request: requires explicit items, expected sources and a destination', () => {
  assert.deepEqual(parseMoveRequest({ destinationId: 'cat-2', items: [item('p1'), item('p2', 'cat-3')] }), {
    destinationId: 'cat-2',
    items: [{ id: 'p1', source: 'cat-1' }, { id: 'p2', source: 'cat-3' }],
  });

  const bad = (body, error) => assert.deepEqual(parseMoveRequest(body), { error }, JSON.stringify(body));
  bad(null, 'invalid_request');
  bad('x', 'invalid_request');
  bad({ items: [item('p1')] }, 'destination_not_found');
  bad({ destinationId: ' ', items: [item('p1')] }, 'destination_not_found');
  bad({ destinationId: 'cat-2' }, 'invalid_request');
  bad({ destinationId: 'cat-2', items: [] }, 'nothing_selected');
  bad({ destinationId: 'cat-2', items: [{ id: 'p1' }] }, 'invalid_request'); // no expected source
  bad({ destinationId: 'cat-2', items: [{ sourceCategoryId: 'cat-1' }] }, 'invalid_request');
  bad({ destinationId: 'cat-2', items: [item('p1'), item('p1')] }, 'invalid_request'); // duplicate
  bad({ destinationId: 'cat-2', items: ['p1'] }, 'invalid_request');
  bad({ destinationId: 'cat-2', items: Array.from({ length: MAX_MOVE_ITEMS + 1 }, (_, i) => item(`p${i}`)) }, 'too_many_items');
});

test('classifyMove refuses stale, missing, merged and invalid destinations', () => {
  const ok = { requested: 2, found: 2, destFound: true, merged: 0, stale: 0, alreadyThere: 0, liveToUncategorized: 0 };
  assert.equal(classifyMove(ok), null);
  assert.equal(classifyMove({ ...ok, destFound: false }), 'destination_not_found');
  assert.equal(classifyMove({ ...ok, found: 1 }), 'merchant_not_found');
  assert.equal(classifyMove({ ...ok, merged: 1 }), 'merchant_merged');
  assert.equal(classifyMove({ ...ok, stale: 1 }), 'stale_selection');
  assert.equal(classifyMove({ ...ok, alreadyThere: 1 }), 'same_category');
  assert.equal(classifyMove({ ...ok, liveToUncategorized: 1 }), 'live_to_uncategorized');
});

// --- preview ------------------------------------------------------------------------

test('preview reports count and destination and writes nothing', async () => {
  const rows = [
    { id: 'p1', name: 'One', status: 'active', category_id: 'cat-1', category_name: '旅遊' },
    { id: 'p2', name: 'Two', status: 'pending', category_id: UNCATEGORIZED, category_name: '未分類' },
  ];
  const sql = fakeSql([rows, [{ id: 'cat-2', name: '美食' }]]);
  const result = await previewMove(sql, {
    destinationId: 'cat-2',
    items: [item('p1', 'cat-1'), item('p2', UNCATEGORIZED)],
  });
  assert.equal(result.preview.count, 2);
  assert.deepEqual(result.preview.destination, { id: 'cat-2', name: '美食' });
  assert.equal(result.preview.from.length, 2);
  for (const call of sql.calls) assert.doesNotMatch(call.text, /\b(update|insert|delete)\b/i);
});

test('preview refuses a selection whose category changed since it was shown', async () => {
  const rows = [{ id: 'p1', name: 'One', status: 'active', category_id: 'cat-9', category_name: 'X' }];
  const sql = fakeSql([rows, [{ id: 'cat-2', name: '美食' }]]);
  assert.deepEqual(
    await previewMove(sql, { destinationId: 'cat-2', items: [item('p1', 'cat-1')] }),
    { error: 'stale_selection' },
  );
});

test('preview refuses nonexistent, merged and nonexistent-destination cases', async () => {
  const req = { destinationId: 'cat-2', items: [item('p1'), item('p2')] };
  const one = [{ id: 'p1', name: 'One', status: 'active', category_id: 'cat-1', category_name: 'A' }];
  assert.deepEqual(await previewMove(fakeSql([one, [{ id: 'cat-2', name: 'B' }]]), req), { error: 'merchant_not_found' });

  const merged = [
    { id: 'p1', name: 'One', status: 'merged', category_id: 'cat-1', category_name: 'A' },
    { id: 'p2', name: 'Two', status: 'active', category_id: 'cat-1', category_name: 'A' },
  ];
  assert.deepEqual(await previewMove(fakeSql([merged, [{ id: 'cat-2', name: 'B' }]]), req), { error: 'merchant_merged' });
  assert.deepEqual(await previewMove(fakeSql([merged, []]), req), { error: 'destination_not_found' });
});

test('preview refuses taking live merchants to the placeholder category', async () => {
  const rows = [{ id: 'p1', name: 'One', status: 'active', category_id: 'cat-1', category_name: 'A' }];
  const sql = fakeSql([rows, [{ id: UNCATEGORIZED, name: '未分類' }]]);
  assert.deepEqual(
    await previewMove(sql, { destinationId: UNCATEGORIZED, items: [item('p1')] }),
    { error: 'live_to_uncategorized' },
  );
});

// --- confirmed move -----------------------------------------------------------------

const verdictRow = (over = {}) => ({
  requested: 2, found: 2, dest_found: 1, merged: 0, stale: 0, already_there: 0,
  live_to_uncategorized: 0, pass: true, moved: 2, moved_codes: 5, ...over,
});

test('move is one statement that gates platforms and codes on the same check', async () => {
  const sql = fakeSql([[verdictRow()]]);
  const result = await moveMerchants(sql, { destinationId: 'cat-2', items: [item('p1'), item('p2')] });
  assert.deepEqual(result, { moved: 2, movedCodes: 5, destinationId: 'cat-2' });

  assert.equal(sql.calls.length, 1, 'one statement = atomic');
  const text = sql.calls[0].text;
  assert.match(text, /for update of p/);
  assert.match(text, /category_id <> source/); // expected source per item
  assert.match(text, /update referral_platforms p\s+set category_id = \?, updated_at = now\(\)[^]*\(select pass from gate\)/);
  assert.match(text, /update invite_codes ic\s+set category_id = \?, updated_at = now\(\)[^]*platform_id in \(select id from moved\)/);
  // No status change anywhere, and codes are only moved with their platform.
  assert.doesNotMatch(text, /set[^,]*status\s*=/);
  assert.doesNotMatch(text, /\bdelete\b|\binsert\b/i);
  assert.deepEqual(JSON.parse(sql.calls[0].values[0]), [
    { id: 'p1', source: 'cat-1' }, { id: 'p2', source: 'cat-1' },
  ]);
});

test('move reports why nothing moved when any item fails the check', async () => {
  const cases = [
    [{ stale: 1, pass: false, moved: 0, moved_codes: 0 }, 'stale_selection'],
    [{ found: 1, pass: false, moved: 0, moved_codes: 0 }, 'merchant_not_found'],
    [{ merged: 1, pass: false, moved: 0, moved_codes: 0 }, 'merchant_merged'],
    [{ dest_found: 0, pass: false, moved: 0, moved_codes: 0 }, 'destination_not_found'],
    [{ live_to_uncategorized: 1, pass: false, moved: 0, moved_codes: 0 }, 'live_to_uncategorized'],
  ];
  for (const [over, error] of cases) {
    const sql = fakeSql([[verdictRow(over)]]);
    assert.deepEqual(await moveMerchants(sql, { destinationId: 'cat-2', items: [item('p1'), item('p2')] }), { error }, error);
  }
});

test('invalid move requests never reach the database', async () => {
  const sql = fakeSql([]);
  assert.deepEqual(await moveMerchants(sql, { destinationId: 'cat-2', items: [] }), { error: 'nothing_selected' });
  assert.deepEqual(await moveMerchants(sql, { destinationId: 'cat-2', items: [{ id: 'p1' }] }), { error: 'invalid_request' });
  assert.equal(sql.calls.length, 0);
});

test('a failing statement rejects the whole move: no partial success is reported', async () => {
  const sql = fakeSql([new Error('synthetic transaction failure')]);
  await assert.rejects(
    moveMerchants(sql, { destinationId: 'cat-2', items: [item('p1'), item('p2')] }),
    /synthetic transaction failure/,
  );
  assert.equal(sql.calls.length, 1); // nothing was retried piecemeal
});

// --- homepage filter ----------------------------------------------------------------

const platforms = [
  { id: 'p1', categoryId: 'cat-1', name: 'One' },
  { id: 'p2', categoryId: 'cat-1', name: 'Two' },
  { id: 'p3', categoryId: 'cat-2', name: 'Three' },
];
const categories = [
  { id: 'cat-1', name: '旅遊', sortOrder: 1 },
  { id: 'cat-2', name: '美食', sortOrder: 2 },
  { id: 'cat-3', name: '空分類', sortOrder: 3 },
  { id: UNCATEGORIZED, name: '未分類', sortOrder: 9999 },
];

test('public options: only categories with eligible platforms, never the placeholder', () => {
  assert.deepEqual(publicCategoryOptions(categories, platforms).map((c) => c.id), ['cat-1', 'cat-2']);
  // Even if a platform somehow sits in the placeholder, it is not offered.
  assert.deepEqual(
    publicCategoryOptions(categories, [...platforms, { id: 'p4', categoryId: UNCATEGORIZED }]).map((c) => c.id),
    ['cat-1', 'cat-2'],
  );
  assert.deepEqual(publicCategoryOptions(categories, []), []);
  assert.deepEqual(publicCategoryOptions(null, null), []);
  // Options carry only id and name.
  assert.deepEqual(Object.keys(publicCategoryOptions(categories, platforms)[0]), ['id', 'name']);
});

test('public filter narrows by stable id; empty selection resets to all', () => {
  assert.deepEqual(filterPlatformsByCategory(platforms, 'cat-1').map((p) => p.id), ['p1', 'p2']);
  assert.equal(filterPlatformsByCategory(platforms, '').length, 3);
  assert.deepEqual(filterPlatformsByCategory(platforms, 'cat-3'), []);
  // The filter can only narrow what it was given.
  for (const id of ['cat-1', 'cat-2', 'nope']) {
    for (const p of filterPlatformsByCategory(platforms, id)) assert.ok(platforms.includes(p));
  }
});

test('a stale or renamed selection falls back to all instead of an empty page', () => {
  const options = publicCategoryOptions(categories, platforms);
  assert.equal(resolveCategorySelection(options, 'cat-2'), 'cat-2');
  assert.equal(resolveCategorySelection(options, 'cat-3'), '');
  assert.equal(resolveCategorySelection(options, UNCATEGORIZED), '');
  assert.equal(resolveCategorySelection(options, ''), '');
  assert.equal(resolveCategorySelection(undefined, 'cat-1'), '');
});

// --- wiring ----------------------------------------------------------------------------

test('every locale labels the homepage filter', () => {
  for (const lang of LANGUAGES) {
    for (const key of ['categoryFilterLabel', 'categoryAll', 'categoryNoMatches']) {
      assert.ok(translations[lang].home[key], `${lang}.home.${key}`);
    }
  }
});

test('home page filters client-side without fetching or claiming, and random search is untouched', () => {
  const home = source('app/home-client.js');
  assert.match(home, /aria-pressed=\{activeCategoryId === ''\}/);
  assert.match(home, /onClick=\{\(\) => \{ setCategoryId\(option\.id\); setShowSuggestions\(false\); \}\}/);
  assert.match(home, /if \(activeCategoryId && query\)[\s\S]+?findPlatformForQuery\(categoryPlatforms, query\)/);
  // The filter state block only derives lists: no match call, event or navigation.
  const block = home.slice(home.indexOf('// Category filter: narrows'), home.indexOf('const handleSearchInput'));
  assert.ok(block.includes('useState'));
  assert.doesNotMatch(block, /searchPlatform|fetchReferralMatch|sendReferralEvent|router\.push/);
  assert.match(home, /searchPlatform\(query \? \{ query, excludeIds: \[\] \} : \{ excludeIds: \[\] \}\)/);
  assert.doesNotMatch(source('lib/categoryFilter.js'), /fetch\(|^import /m);

  const page = source('app/page.js');
  assert.match(page, /listReferralCategories\(\)/);
  assert.match(page, /publicCategoryOptions\(categories, platforms\)/);
  assert.match(page, /force-dynamic/);
  assert.doesNotMatch(page, /\/platforms/);
});

test('category admin routes: server guard first, 404 for non-admins, own error handling', () => {
  for (const path of [
    'app/api/admin/categories/route.js',
    'app/api/admin/categories/[id]/route.js',
    'app/api/admin/categories/move/route.js',
  ]) {
    const code = source(path);
    const handlers = code.match(/export async function [A-Z]+/g) ?? [];
    const checks = code.match(/await getAdminUser\(\)/g) ?? [];
    assert.ok(handlers.length >= 1 && checks.length === handlers.length, path);
    const notFoundReplies = code.match(/if \(!admin\) \{\s*return NextResponse\.json\(\{ message: 'Not Found' \}, \{ status: 404 \}\);/g) ?? [];
    assert.equal(notFoundReplies.length, handlers.length, path);
    // The guard comes before the body is read or anything is queried.
    assert.ok(code.indexOf('getAdminUser()') < code.indexOf('request.json'), path);
    assert.doesNotMatch(code, /export async function (DELETE|PUT)/, path);
  }
});

test('move route: preview never writes, and a move needs explicit confirmation', () => {
  const code = source('app/api/admin/categories/move/route.js');
  assert.match(code, /mode !== 'preview' && mode !== 'move'/);
  assert.match(code, /body\.confirm !== true/);
  assert.ok(code.indexOf('confirm_required') < code.indexOf('moveMerchantsToCategory(body)'));
});

test('category page: real 404 before loading data, and reachable from the admin menu', () => {
  const page = source('app/admin/categories/page.js');
  assert.match(page, /force-dynamic/);
  const check = page.indexOf('await getAdminUser()');
  const guard = page.indexOf('notFound()', check);
  assert.ok(check > 0 && guard > check);
  assert.equal(page.indexOf('await ', check + 1), page.indexOf('await ', guard));
  assert.doesNotMatch(page, /redirect\(/);
  assert.match(source('app/admin/page.js'), /href="\/admin\/categories"/);
});

test('single-merchant saves keep invite_codes categories consistent', () => {
  const lib = source('lib/platformAdmin.js');
  const save = lib.slice(lib.indexOf('export async function savePlatform'), lib.indexOf('export async function approvePlatform'));
  assert.match(save, /update invite_codes set category_id = \$\{checked\.fields\.categoryId\}/);
});
