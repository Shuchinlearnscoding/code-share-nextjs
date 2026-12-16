// Run with: node --test tests/
// DAI-181: brand pages from the database, brand assignment and the single-code
// move. Pure helpers run everywhere; the database tests run against an
// in-memory PGlite (real PostgreSQL semantics) when @electric-sql/pglite is
// installed (`npm i --no-save @electric-sql/pglite`) and are skipped otherwise.
// Every platform, code and user below is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  LEGACY_BRANDS,
  PRODUCT_TYPES,
  brandHomeLinks,
  brandIndexable,
  buildBrandSitemapEntries,
  findBrandForQuery,
  groupBrandProducts,
} from '../lib/brandPages.js';
import {
  checkBrandAssignment,
  getBrandPage,
  getPlatformBrand,
  isMissingBrandSchema,
  listBrandOptions,
  listPublishedBrands,
} from '../lib/brandData.js';
import { MOVE_OUTCOMES, listPlatformCodes, moveInviteCode, parseMoveCodeRequest } from '../lib/codeMove.js';

const BASE = 'https://promohorse.example';
const ROOT = new URL('../', import.meta.url);
const source = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const MIGRATION = 'db/migrations/2026-12-17-referral-brands.sql';

// --- pure helpers -------------------------------------------------------------

test('product types are exactly credit card then bank account', () => {
  assert.deepEqual(PRODUCT_TYPES.map((t) => [t.id, t.label]), [['credit_card', '信用卡'], ['bank_account', '銀行帳戶']]);
  // The migration's check constraint allows the same two values.
  assert.match(source(MIGRATION), /product_type in \('credit_card', 'bank_account'\)/);
});

test('products group by type in fixed order, sorted, empty types dropped', () => {
  const groups = groupBrandProducts([
    { productType: 'bank_account', displayName: 'New New Bank', sortOrder: null },
    { productType: 'credit_card', displayName: '賴點卡', sortOrder: 30 },
    { productType: 'credit_card', displayName: '吉鶴卡', sortOrder: 10 },
    { productType: 'credit_card', displayName: 'M卡', sortOrder: 20 },
  ]);
  assert.deepEqual(groups.map((g) => [g.label, g.products.map((p) => p.displayName)]), [
    ['信用卡', ['吉鶴卡', 'M卡', '賴點卡']],
    ['銀行帳戶', ['New New Bank']],
  ]);
  assert.deepEqual(groupBrandProducts([{ productType: 'credit_card', displayName: 'x' }]).map((g) => g.id), ['credit_card']);
  assert.deepEqual(groupBrandProducts(null), []);
});

test('a brand is indexed and listed only when one of its products is indexable', () => {
  const brand = (products) => ({ key: 'ubot', products });
  assert.equal(brandIndexable(brand([])), false);
  assert.equal(brandIndexable(brand([{ indexable: false }])), false);
  assert.equal(brandIndexable(brand([{ indexable: false }, { indexable: true }])), true);
  assert.equal(brandIndexable(LEGACY_BRANDS[0]), true);
  assert.deepEqual(
    buildBrandSitemapEntries(BASE, [brand([{ indexable: false }]), { key: 'firstbank', products: [{ indexable: true }] }]).map((e) => e.url),
    [`${BASE}/brand/firstbank`],
  );
});

test('home search matches a brand by key, name or extra term only', () => {
  const links = brandHomeLinks([{ key: 'ubot', name: '聯邦銀行', searchTerms: ['union bank'] }]);
  for (const query of ['ubot', 'UBOT', '聯邦銀行', ' Union  Bank ']) {
    assert.equal(findBrandForQuery(links, query)?.path, '/brand/ubot', query);
  }
  for (const query of ['聯邦', '聯邦銀行 信用卡', '吉鶴卡', '']) {
    assert.equal(findBrandForQuery(links, query), null, query);
  }
});

test('code move requests name one code, its current platform and a different target', () => {
  assert.deepEqual(parseMoveCodeRequest({ codeId: 'c1', fromPlatformId: 'a', targetPlatformId: 'b' }), {
    codeId: 'c1', fromPlatformId: 'a', targetPlatformId: 'b',
  });
  assert.deepEqual(parseMoveCodeRequest({ codeId: ['c1', 'c2'], fromPlatformId: 'a', targetPlatformId: 'b' }), { error: 'invalid_request' });
  assert.deepEqual(parseMoveCodeRequest({ codeId: 'c1', fromPlatformId: 'a', targetPlatformId: 'a' }), { error: 'same_platform' });
  assert.deepEqual(parseMoveCodeRequest(null), { error: 'invalid_request' });
});

test('only "missing table/column" counts as a missing brand schema', () => {
  assert.equal(isMissingBrandSchema({ code: '42P01' }), true);
  assert.equal(isMissingBrandSchema({ code: '42703' }), true);
  for (const err of [{ code: '57P01' }, new Error('fetch failed'), null]) {
    assert.equal(isMissingBrandSchema(err), false);
  }
});

test('the move route is admin-only, one code per request, and needs confirm', () => {
  const route = source('app/api/admin/codes/move/route.js');
  assert.match(route, /const admin = await getAdminUser\(\);\s+if \(!admin\)/);
  assert.match(route, /body\?\.confirm !== true \|\| Array\.isArray\(body\?\.codeId\)/);
  const codes = source('app/api/admin/platforms/[id]/codes/route.js');
  assert.match(codes, /const admin = await getAdminUser\(\);\s+if \(!admin\)/);
});

test('lib/brandHubs.js is gone; nothing imports it', () => {
  for (const path of ['app/page.js', 'app/home-client.js', 'app/sitemap.js', 'app/p/[slug]/page.js', 'app/brand/[brand]/page.js']) {
    assert.doesNotMatch(source(path), /brandHubs'/, path);
  }
});

// --- database (PGlite) --------------------------------------------------------

let PGlite = null;
try {
  ({ PGlite } = await import('@electric-sql/pglite'));
} catch {
  PGlite = null;
}
const dbTest = (name, fn) => test(name, { skip: PGlite ? false : 'PGlite not installed' }, fn);

// A neon-style tagged-template client over PGlite.
function pgSql(db) {
  const sql = (strings, ...values) => {
    const text = strings.reduce((acc, part, i) => acc + part + (i < values.length ? `$${i + 1}` : ''), '');
    return db.query(text, values).then((result) => result.rows);
  };
  return sql;
}

const NO_VERIFIED = () => null;

async function freshDb({ migrate = true } = {}) {
  const db = new PGlite();
  await db.exec(source('db/schema.sql'));
  await db.exec(source('db/migrations/2026-12-11-invite-code-use-limit.sql'));
  // db/schema.sql already has the brand schema; take it out again so the
  // database looks like production before the migration.
  await db.exec(`
    alter table referral_platforms drop column brand_id, drop column product_type,
      drop column brand_display_name, drop column brand_sort_order;
    drop table referral_brands;
  `);
  await db.exec(`
    insert into referral_categories (id, name, sort_order) values ('bank', '銀行', 1);
    insert into referral_platforms (id, category_id, name, slug, status) values
      ('fb-acct', 'bank', 'iLEO數位帳戶', 'ileo-1f382b91', 'active'),
      ('fb-card', 'bank', 'iLEO信用卡', 'ileo-3f262bfd', 'active'),
      ('fb-ty', 'bank', '第一銀行 桃園市聯名卡/認同卡', '第一銀行-桃園市聯名卡-認同卡', 'wanted'),
      ('ubot', 'bank', '聯邦銀行', '聯邦銀行', 'active'),
      ('other', 'bank', '測試商家', 'test-merchant', 'active');
    insert into invite_codes (id, platform_id, category_id, user_id, code, status) values
      ('fb1', 'fb-acct', 'bank', 'user-a', 'FBA111', 'active'),
      ('u1', 'ubot', 'bank', 'user-b', 'UBOT11', 'active');
  `);
  if (migrate) await db.exec(source(MIGRATION));
  return { db, sql: pgSql(db) };
}

async function addUbotProducts(db) {
  await db.exec(`
    update referral_brands set is_published = true where key = 'ubot';
    insert into referral_platforms (id, category_id, name, slug, status, accepts_plain_code, code_pattern,
        brand_id, product_type, brand_display_name, brand_sort_order) values
      ('jh', 'bank', '聯邦銀行 吉鶴卡', 'test-ubot-jihe', 'active', true, '[A-Z0-9]{6}', 'brand-ubot', 'credit_card', '吉鶴卡', 10),
      ('m', 'bank', '聯邦銀行 M卡', 'test-ubot-m', 'active', false, null, 'brand-ubot', 'credit_card', 'M卡', 20),
      ('ld', 'bank', '聯邦銀行 賴點卡', 'test-ubot-laidian', 'wanted', false, null, 'brand-ubot', 'credit_card', '賴點卡', 30),
      ('nn', 'bank', '聯邦銀行 New New Bank', 'test-ubot-newnew', 'active', false, null, 'brand-ubot', 'bank_account', 'New New Bank', 10),
      ('hidden', 'bank', '聯邦銀行 下架卡', 'test-ubot-hidden', 'inactive', false, null, 'brand-ubot', 'credit_card', '下架卡', 40);
    insert into invite_codes (id, platform_id, category_id, user_id, code, status, exhausted_at, expires_at) values
      ('jh1', 'jh', 'bank', 'user-c', 'AAA111', 'active', null, null),
      ('jh2', 'jh', 'bank', 'user-d', 'BBB222', 'active', null, null),
      ('jh3', 'jh', 'bank', 'user-e', 'CCC333', 'active', now(), null),
      ('jh4', 'jh', 'bank', 'user-f', 'DDD444', 'active', null, now() - interval '1 day'),
      ('jh5', 'jh', 'bank', 'user-g', 'EEE555', 'reported', null, null),
      ('nn1', 'nn', 'bank', null, 'NN0001', 'active', null, null);
  `);
}

dbTest('migration: runs twice, leaves other platforms null, constrains product_type', async () => {
  const { db } = await freshDb();
  await db.exec(source(MIGRATION));

  const { rows } = await db.query(`select slug, brand_id, product_type, brand_display_name, brand_sort_order from referral_platforms order by slug`);
  const bySlug = Object.fromEntries(rows.map((r) => [r.slug, r]));
  for (const slug of ['聯邦銀行', 'test-merchant']) {
    assert.deepEqual(
      [bySlug[slug].brand_id, bySlug[slug].product_type, bySlug[slug].brand_display_name, bySlug[slug].brand_sort_order],
      [null, null, null, null],
      slug,
    );
  }
  assert.deepEqual(
    ['ileo-1f382b91', 'ileo-3f262bfd', '第一銀行-桃園市聯名卡-認同卡'].map((s) => [bySlug[s].brand_id, bySlug[s].product_type]),
    [['brand-firstbank', 'bank_account'], ['brand-firstbank', 'credit_card'], ['brand-firstbank', 'credit_card']],
  );

  const brands = (await db.query(`select key, is_published from referral_brands order by key`)).rows;
  assert.deepEqual(brands, [{ key: 'firstbank', is_published: true }, { key: 'ubot', is_published: false }]);

  await assert.rejects(db.query(`update referral_platforms set brand_id = 'brand-ubot', product_type = 'travel' where id = 'other'`));
  await assert.rejects(db.query(`update referral_platforms set product_type = 'credit_card' where id = 'other'`));
  await assert.rejects(db.query(`update referral_platforms set brand_id = 'brand-nope', product_type = 'credit_card' where id = 'other'`));
  await db.query(`update referral_platforms set brand_id = 'brand-ubot', product_type = 'bank_account' where id = 'other'`);
  await db.query(`update referral_platforms set brand_id = null, product_type = null where id = 'other'`);
});

dbTest('db/schema.sql plus the migration, on an empty database, also runs twice', async () => {
  const db = new PGlite();
  await db.exec(source('db/schema.sql'));
  await db.exec(source('db/schema.sql'));
  await db.exec(source(MIGRATION));
  await db.exec(source(MIGRATION));
  const { rows } = await db.query(`select count(*)::int as n from referral_brands`);
  assert.equal(rows[0].n, 2);
});

dbTest('before the migration: built-in First Bank page, admin brand fields disabled', async () => {
  const { sql } = await freshDb({ migrate: false });
  const brands = await listPublishedBrands(sql);
  assert.deepEqual(brands, LEGACY_BRANDS);
  assert.equal((await getBrandPage(sql, 'firstbank')).legacy, true);
  assert.equal(await getBrandPage(sql, 'ubot'), null);
  assert.deepEqual(await getPlatformBrand(sql, 'ileo-3f262bfd'), {
    legacy: true, key: 'firstbank', name: '第一銀行', heading: LEGACY_BRANDS[0].heading, productType: null,
  });
  assert.equal(await getPlatformBrand(sql, '聯邦銀行'), null);
  assert.deepEqual(await listBrandOptions(sql), { ready: false, brands: [] });
  assert.deepEqual(await checkBrandAssignment(sql, { name: 'x' }), { assignment: null });
  assert.match((await checkBrandAssignment(sql, { brand: { brandId: 'brand-ubot', productType: 'credit_card' } })).error, /尚未啟用/);
});

dbTest('a database error other than a missing schema is thrown, not a 404', async () => {
  const failing = () => Promise.reject(Object.assign(new Error('connection lost'), { code: '57P01' }));
  await assert.rejects(getBrandPage(failing, 'ubot'), /connection lost/);
  await assert.rejects(listPublishedBrands(failing), /connection lost/);
  await assert.rejects(getPlatformBrand(failing, 'x'), /connection lost/);
});

dbTest('after the migration First Bank lists the same pages and copy', async () => {
  const { sql } = await freshDb();
  const brand = await getBrandPage(sql, 'firstbank', { getVerifiedContent: NO_VERIFIED });
  const legacy = LEGACY_BRANDS[0];
  for (const field of ['name', 'title', 'heading', 'description', 'intro', 'linkText']) {
    assert.equal(brand[field], legacy[field], field);
  }
  assert.deepEqual(
    groupBrandProducts(brand.products).flatMap((g) => g.products.map((p) => [g.label, p.displayName, p.slug])),
    [
      ['信用卡', 'iLEO信用卡', 'ileo-3f262bfd'],
      ['信用卡', '第一銀行 桃園市聯名卡／認同卡', '第一銀行-桃園市聯名卡-認同卡'],
      ['銀行帳戶', 'iLEO數位帳戶', 'ileo-1f382b91'],
    ],
  );
  // Same home-search terms and link as before.
  const [link] = brandHomeLinks(await listPublishedBrands(sql));
  assert.deepEqual([link.linkText, link.path], ['第一銀行 First Bank', '/brand/firstbank']);
  for (const query of ['firstbank', 'first bank', '第一銀行']) {
    assert.equal(findBrandForQuery([link], query)?.key, 'firstbank', query);
  }
  // Indexable: iLEO數位帳戶 has a live code, so the sitemap still lists it.
  assert.deepEqual(buildBrandSitemapEntries(BASE, await listPublishedBrands(sql, { getVerifiedContent: NO_VERIFIED })),
    [{ url: `${BASE}/brand/firstbank`, changeFrequency: 'weekly', priority: 0.6 }]);
});

dbTest('/brand/ubot: 404 while unpublished; grouped short names, live counts once published', async () => {
  const { db, sql } = await freshDb();
  assert.equal(await getBrandPage(sql, 'ubot'), null);
  assert.equal(await getBrandPage(sql, 'nope'), null);
  assert.deepEqual((await listPublishedBrands(sql)).map((b) => b.key), ['firstbank']);

  await addUbotProducts(db);
  const brand = await getBrandPage(sql, 'ubot', { getVerifiedContent: NO_VERIFIED });
  const groups = groupBrandProducts(brand.products);
  assert.deepEqual(groups.map((g) => [g.label, g.products.map((p) => [p.displayName, p.slug, p.codeCount])]), [
    ['信用卡', [['吉鶴卡', 'test-ubot-jihe', 2], ['M卡', 'test-ubot-m', 0], ['賴點卡', 'test-ubot-laidian', 0]]],
    ['銀行帳戶', [['New New Bank', 'test-ubot-newnew', 1]]],
  ]);
  for (const product of brand.products) assert.doesNotMatch(product.displayName, /聯邦/);
  assert.equal(brandIndexable(brand), true);
  // The old general page is untouched: no brand, not listed under ubot.
  assert.equal(await getPlatformBrand(sql, '聯邦銀行'), null);
  assert.ok(!brand.products.some((p) => p.slug === '聯邦銀行'));

  assert.deepEqual(await getPlatformBrand(sql, 'test-ubot-jihe'), {
    legacy: false, key: 'ubot', name: '聯邦銀行', heading: brand.heading, productType: 'credit_card', displayName: '吉鶴卡',
  });

  // Once nothing under it is indexable, the brand is neither indexed nor listed.
  await db.exec(`update invite_codes set status = 'inactive' where platform_id in ('jh', 'nn')`);
  const empty = await getBrandPage(sql, 'ubot', { getVerifiedContent: NO_VERIFIED });
  assert.equal(brandIndexable(empty), false);
  assert.deepEqual(buildBrandSitemapEntries(BASE, await listPublishedBrands(sql, { getVerifiedContent: NO_VERIFIED })).map((e) => e.url),
    [`${BASE}/brand/firstbank`]);
});

dbTest('brand assignment: set, clear, refuse unknown brand and off-menu type', async () => {
  const { sql } = await freshDb();
  assert.deepEqual(await checkBrandAssignment(sql, {}), { assignment: null });
  assert.deepEqual(
    await checkBrandAssignment(sql, { brand: { brandId: 'brand-ubot', productType: 'credit_card', displayName: '  賴點卡 ', sortOrder: '30' } }),
    { assignment: { brandId: 'brand-ubot', productType: 'credit_card', displayName: '賴點卡', sortOrder: 30 } },
  );
  assert.deepEqual(await checkBrandAssignment(sql, { brand: { brandId: '' } }), {
    assignment: { brandId: null, productType: null, displayName: null, sortOrder: null },
  });
  assert.deepEqual(await checkBrandAssignment(sql, { brand: { brandId: 'brand-nope', productType: 'credit_card' } }), { error: '品牌不存在' });
  for (const productType of ['', 'travel', 'CREDIT_CARD', null]) {
    assert.match((await checkBrandAssignment(sql, { brand: { brandId: 'brand-ubot', productType } })).error, /產品類型/, String(productType));
  }
  assert.match((await checkBrandAssignment(sql, { brand: { brandId: 'brand-ubot', productType: 'credit_card', sortOrder: '-1' } })).error, /排序/);
  assert.match((await checkBrandAssignment(sql, { brand: { brandId: 'brand-ubot', productType: 'credit_card', displayName: 'x'.repeat(41) } })).error, /短名/);
  assert.match((await checkBrandAssignment(sql, { brand: 'brand-ubot' })).error, /格式/);
});

dbTest('code move: one code, target rules, duplicates, owner notified', async () => {
  const { db, sql } = await freshDb();
  await addUbotProducts(db);
  await db.exec(`
    insert into invite_codes (id, platform_id, category_id, user_id, code, status) values
      ('u2', 'ubot', 'bank', 'user-c', 'AAA111', 'active'),
      ('u3', 'ubot', 'bank', 'user-h', 'bad code!', 'active');
  `);
  const sent = [];
  const notify = async (ids, message) => { sent.push({ ids, ...message }); };

  // Fits 吉鶴卡's [A-Z0-9]{6} rule: moves and stays live.
  const ok = await moveInviteCode(sql, notify, { codeId: 'u1', fromPlatformId: 'ubot', targetPlatformId: 'jh' });
  assert.equal(ok.outcome, MOVE_OUTCOMES.moved);
  let row = (await db.query(`select platform_id, status from invite_codes where id = 'u1'`)).rows[0];
  assert.deepEqual(row, { platform_id: 'jh', status: 'active' });
  assert.deepEqual(sent.at(-1), {
    ids: ['user-b'], type: 'code_moved', link: '/manageCode',
    params: { fromPlatformName: '聯邦銀行', platformName: '聯邦銀行 吉鶴卡', slug: 'test-ubot-jihe', outcome: 'moved' },
  });

  // Breaks the rule: moves, goes offline, owner told why.
  const bad = await moveInviteCode(sql, notify, { codeId: 'u3', fromPlatformId: 'ubot', targetPlatformId: 'jh' });
  assert.equal(bad.outcome, MOVE_OUTCOMES.movedInactive);
  row = (await db.query(`select platform_id, status from invite_codes where id = 'u3'`)).rows[0];
  assert.deepEqual(row, { platform_id: 'jh', status: 'inactive' });
  assert.equal(sent.at(-1).params.outcome, 'moved_inactive');

  // Same owner already has AAA111 on 吉鶴卡: no second copy.
  const dup = await moveInviteCode(sql, notify, { codeId: 'u2', fromPlatformId: 'ubot', targetPlatformId: 'jh' });
  assert.equal(dup.outcome, MOVE_OUTCOMES.duplicateRemoved);
  const owned = (await db.query(`select id, status from invite_codes where user_id = 'user-c' and code = 'AAA111' order by id`)).rows;
  assert.deepEqual(owned, [{ id: 'jh1', status: 'active' }, { id: 'u2', status: 'deleted' }]);
  assert.deepEqual(sent.at(-1).ids, ['user-c']);

  // Stale or invalid requests change nothing.
  assert.deepEqual(await moveInviteCode(sql, notify, { codeId: 'u1', fromPlatformId: 'ubot', targetPlatformId: 'm' }), { error: 'stale_source' });
  assert.deepEqual(await moveInviteCode(sql, notify, { codeId: 'u2', fromPlatformId: 'ubot', targetPlatformId: 'm' }), { error: 'code_not_found' });
  assert.deepEqual(await moveInviteCode(sql, notify, { codeId: 'jh2', fromPlatformId: 'jh', targetPlatformId: 'hidden' }), { error: 'target_not_live' });
  assert.deepEqual(await moveInviteCode(sql, notify, { codeId: 'jh2', fromPlatformId: 'jh', targetPlatformId: 'nope' }), { error: 'target_not_found' });

  // An unowned (imported) code moves without notifying anyone.
  const before = sent.length;
  assert.equal((await moveInviteCode(sql, notify, { codeId: 'nn1', fromPlatformId: 'nn', targetPlatformId: 'm' })).outcome, 'moved');
  assert.equal(sent.length, before);

  // The admin list shows what is left, never deleted codes.
  assert.deepEqual((await listPlatformCodes(sql, 'ubot')).map((c) => c.id), []);
  assert.ok(!(await listPlatformCodes(sql, 'jh')).some((c) => c.id === 'u2'));
});
