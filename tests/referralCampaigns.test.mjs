// Run with: node --test tests/referralCampaigns.test.mjs
// PGlite integration cases skip when the optional test dependency is absent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateInviteValue } from '../lib/inviteCodeFormat.js';
import { createUserInviteCode, updateUserInviteCode } from '../lib/referralData.js';
import { filterClosedCampaignCodes, getClosedCampaignCodeCounts, hasAnyCampaign } from '../lib/campaignData.js';

const ROOT = new URL('../', import.meta.url);
const source = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const MIGRATION = 'db/migrations/2026-12-19-referral-campaigns.sql';

test('campaign input policies distinguish code-only, URL-only, and either', () => {
  const platformFor = (inputPolicy) => ({
    acceptsPlainCode: inputPolicy === 'code_only' || inputPolicy === 'either',
    acceptsReferralUrl: inputPolicy === 'url_only' || inputPolicy === 'either',
  });
  const url = 'https://example.test/invite?ref=CODE123';

  assert.equal(validateInviteValue(platformFor('code_only'), 'CODE123').code, 'CODE123');
  assert.equal(validateInviteValue(platformFor('code_only'), url).error, 'url_not_accepted');
  assert.equal(validateInviteValue(platformFor('url_only'), 'CODE123').error, 'code_not_accepted');
  assert.equal(validateInviteValue(platformFor('url_only'), url).displayType, 'url');
  assert.equal(validateInviteValue(platformFor('either'), 'CODE123').code, 'CODE123');
  assert.equal(validateInviteValue(platformFor('either'), url).displayType, 'url');
});

test('campaign admin routes use the existing verified-admin guard', () => {
  const collectionRoute = source('app/api/admin/campaigns/route.js');
  const itemRoute = source('app/api/admin/campaigns/[id]/route.js');
  assert.match(collectionRoute, /const admin = await getAdminUser\(\)/);
  assert.match(itemRoute, /const admin = await getAdminUser\(\)/);
  assert.match(collectionRoute, /if \(!admin\).*?404/s);
  assert.match(itemRoute, /if \(!admin\).*?404/s);
});

test('submission and edit routes authenticate before touching referral data', () => {
  const createRoute = source('app/api/referrals/mine/route.js');
  const editRoute = source('app/api/referrals/mine/[id]/route.js');
  const createPost = createRoute.slice(createRoute.indexOf('export async function POST'));
  const editPatch = editRoute.slice(editRoute.indexOf('export async function PATCH'));
  assert.ok(createPost.indexOf('if (!user)') < createPost.indexOf('createUserInviteCode('));
  assert.ok(editPatch.indexOf('if (!user)') < editPatch.indexOf('updateUserInviteCode('));
  assert.match(createPost, /status: 401/);
  assert.match(editPatch, /status: 401/);
  assert.match(createPost, /result\.error === 'campaign_not_found'[\s\S]*?status: 400/);
});

let PGlite = null;
try {
  ({ PGlite } = await import('@electric-sql/pglite'));
} catch {
  PGlite = null;
}
const dbTest = (name, fn) => test(name, { skip: PGlite ? false : 'PGlite not installed' }, fn);

function pgSql(db) {
  return (strings, ...values) => {
    const text = strings.reduce((acc, part, index) => acc + part + (index < values.length ? `$${index + 1}` : ''), '');
    return db.query(text, values).then((result) => result.rows);
  };
}

async function freshDb() {
  const db = new PGlite();
  await db.exec(source('db/schema.sql'));
  await db.exec(source(MIGRATION));
  const sql = pgSql(db);
  await db.exec(`
    insert into referral_categories (id, name) values ('bank', '銀行');
    insert into referral_platforms
      (id, category_id, name, slug, status, accepts_plain_code, accepts_referral_url)
    values
      ('product-a', 'bank', '測試產品 A', 'campaign-product-a', 'active', true, true),
      ('product-b', 'bank', '測試產品 B', 'campaign-product-b', 'active', true, true),
      ('product-c', 'bank', '測試產品 C', 'campaign-product-c', 'active', true, true),
      ('ubot-general', 'bank', '聯邦銀行', 'ubot-general', 'active', true, true);
    insert into invite_codes (id, platform_id, category_id, user_id, code, status)
    values
      ('old-a', 'product-a', 'bank', 'contributor', 'OLD123', 'active'),
      ('ubot-old', 'ubot-general', 'bank', 'legacy-user', 'UBOT123', 'active');
  `);
  return { db, sql };
}

async function preCampaignDb() {
  const db = new PGlite();
  await db.exec(`
    create table referral_platforms (
      id text primary key, name text not null, slug text not null, status text not null
    );
    create table invite_codes (
      id text primary key,
      platform_id text not null references referral_platforms(id),
      category_id text not null,
      user_id text,
      code text,
      referral_url text,
      display_type text not null default 'code',
      status text not null default 'active',
      expires_at timestamptz,
      activity_description text,
      use_limit integer
    );
    create unique index invite_codes_owner_platform_code_uniq
      on invite_codes(user_id, platform_id, code)
      where user_id is not null and code is not null and status <> 'deleted';
    insert into referral_platforms values ('ubot-general', '聯邦銀行', 'ubot-general', 'active');
    insert into invite_codes (id, platform_id, category_id, user_id, code)
    values ('ubot-old', 'ubot-general', 'bank', 'legacy-user', 'UBOT123');
  `);
  return db;
}

async function addCampaign(sql, {
  id,
  productId,
  limit = 2,
  endsAt = null,
  startsAt = null,
  inputPolicy = 'either',
}) {
  await sql`
    insert into referral_campaigns (
      id, product_id, name, status, input_policy, max_contributions_per_user, starts_at, ends_at
    ) values (
      ${id}, ${productId}, ${id}, 'active', ${inputPolicy}, ${limit},
      ${startsAt}::timestamptz, ${endsAt}::timestamptz
    )
  `;
}

const submit = (sql, { campaignId = null, platformId = 'product-a', value, userId = 'contributor' }) =>
  createUserInviteCode(userId, { platformId, value, campaignId }, sql);

dbTest('migration is rerunnable and leaves legacy codes campaign-null', async () => {
  const db = await preCampaignDb();
  await db.exec(source(MIGRATION));
  await db.exec(source(MIGRATION));
  const rows = await db.query(`
    select ic.id, ic.campaign_id, p.slug
    from invite_codes ic join referral_platforms p on p.id = ic.platform_id
    where ic.id = 'ubot-old'
  `);
  assert.deepEqual(rows.rows, [{ id: 'ubot-old', campaign_id: null, slug: 'ubot-general' }]);
  const campaignTables = await db.query(`
    select count(*)::int as count from information_schema.tables
    where table_name = 'referral_campaigns'
  `);
  assert.equal(campaignTables.rows[0].count, 1);
});

dbTest('public campaign filters preserve the pre-migration legacy behavior', async () => {
  const db = await preCampaignDb();
  const sql = pgSql(db);
  assert.deepEqual(await getClosedCampaignCodeCounts(sql, ['ubot-general']), new Map());
  const rows = [{ id: 'ubot-old' }];
  assert.deepEqual(await filterClosedCampaignCodes(sql, rows), rows);
});

dbTest('legacy default submissions retain the existing product quota and old records', async () => {
  const { sql } = await freshDb();
  assert.equal((await submit(sql, { value: 'NEW123' })).inviteCode.code, 'NEW123');
  assert.equal((await submit(sql, { value: 'THIRD123' })).error, 'limit_reached');
  const legacy = await sql`select campaign_id from invite_codes where id = 'old-a'`;
  assert.equal(legacy[0].campaign_id, null);
});

dbTest('campaign submissions require the effective campaign bound to the selected product', async () => {
  const { sql } = await freshDb();
  await addCampaign(sql, { id: 'campaign-a', productId: 'product-a' });
  assert.equal((await submit(sql, { value: 'NO-CAMPAIGN' })).error, 'campaign_required');
  assert.equal((await submit(sql, { campaignId: 'campaign-a', platformId: 'product-b', value: 'WRONG-PRODUCT' })).error, 'campaign_not_found');
  const inserted = await submit(sql, { campaignId: 'campaign-a', value: 'RIGHT123' });
  assert.equal(inserted.inviteCode.code, 'RIGHT123');
  const persisted = await sql`select campaign_id from invite_codes where code = 'RIGHT123'`;
  assert.deepEqual(persisted, [{ campaign_id: 'campaign-a' }]);
});

dbTest('campaign input policy remains enforced when contributors edit their submission', async () => {
  const { sql } = await freshDb();
  await addCampaign(sql, { id: 'code-policy', productId: 'product-a', inputPolicy: 'code_only' });
  const result = await submit(sql, { campaignId: 'code-policy', value: 'EDIT123' });
  const edited = await updateUserInviteCode('contributor', result.inviteCode.id, {
    value: 'https://example.test/?ref=URL123',
  }, sql);
  assert.deepEqual(edited, { error: 'invalid_value', detail: 'url_not_accepted' });
});

dbTest('edits retain the saved campaign policy rather than the current product policy', async () => {
  const { sql } = await freshDb();
  await sql`update referral_platforms set accepts_plain_code = false, accepts_referral_url = true where id = 'product-a'`;
  await addCampaign(sql, { id: 'saved-code-policy', productId: 'product-a', inputPolicy: 'code_only' });
  const created = await submit(sql, { campaignId: 'saved-code-policy', value: 'SAVED123' });

  const edited = await updateUserInviteCode('contributor', created.inviteCode.id, {
    value: 'https://example.test/?ref=URL123',
  }, sql);
  assert.deepEqual(edited, { error: 'invalid_value', detail: 'url_not_accepted' });
});

dbTest('campaign policies are enforced by the submission service', async () => {
  const { sql } = await freshDb();
  await addCampaign(sql, { id: 'code-policy', productId: 'product-a', inputPolicy: 'code_only' });
  await addCampaign(sql, { id: 'url-policy', productId: 'product-b', inputPolicy: 'url_only' });
  await addCampaign(sql, { id: 'either-policy', productId: 'product-c', inputPolicy: 'either' });

  assert.equal((await submit(sql, { campaignId: 'code-policy', value: 'CODE123' })).inviteCode.code, 'CODE123');
  assert.equal((await submit(sql, { campaignId: 'code-policy', value: 'https://example.test/?ref=URL123' })).detail, 'url_not_accepted');
  assert.equal((await submit(sql, { campaignId: 'url-policy', platformId: 'product-b', value: 'PLAIN123' })).detail, 'code_not_accepted');
  assert.equal((await submit(sql, { campaignId: 'url-policy', platformId: 'product-b', value: 'https://example.test/?ref=URL123' })).inviteCode.displayType, 'url');
  assert.equal((await submit(sql, { campaignId: 'either-policy', platformId: 'product-c', value: 'EITHER01' })).inviteCode.code, 'EITHER01');
  assert.equal((await submit(sql, { campaignId: 'either-policy', platformId: 'product-c', value: 'https://example.test/?ref=URL123' })).inviteCode.displayType, 'url');
});

dbTest('campaign quota is isolated per campaign, duplicates remain scoped, and concurrent inserts respect the cap', async () => {
  const { sql } = await freshDb();
  await addCampaign(sql, { id: 'campaign-a', productId: 'product-a', limit: 1 });
  await addCampaign(sql, { id: 'campaign-b', productId: 'product-b', limit: 1 });

  assert.equal((await submit(sql, { campaignId: 'campaign-a', value: 'SAME123' })).inviteCode.code, 'SAME123');
  assert.equal((await submit(sql, { campaignId: 'campaign-a', value: 'SAME123' })).error, 'duplicate_code');
  assert.equal((await submit(sql, { campaignId: 'campaign-b', platformId: 'product-b', value: 'SAME123' })).inviteCode.code, 'SAME123');
  const crossCampaignUrl = 'https://example.test/landing?token=cross';
  assert.equal((await submit(sql, {
    campaignId: 'campaign-a',
    value: crossCampaignUrl,
    userId: 'cross-url-user',
  })).inviteCode.displayType, 'url');
  assert.equal((await submit(sql, {
    campaignId: 'campaign-b',
    platformId: 'product-b',
    value: crossCampaignUrl,
    userId: 'cross-url-user',
  })).inviteCode.displayType, 'url');

  await addCampaign(sql, { id: 'campaign-c', productId: 'product-c', limit: 2 });
  const url = 'https://example.test/landing?token=no-code';
  assert.equal((await submit(sql, { campaignId: 'campaign-c', platformId: 'product-c', value: url })).inviteCode.displayType, 'url');
  assert.equal((await submit(sql, { campaignId: 'campaign-c', platformId: 'product-c', value: url })).error, 'duplicate_code');

  const racing = await Promise.all([
    submit(sql, { campaignId: 'campaign-a', value: 'RACE001', userId: 'racing-user' }),
    submit(sql, { campaignId: 'campaign-a', value: 'RACE002', userId: 'racing-user' }),
  ]);
  assert.deepEqual(racing.map((result) => result.error || 'created').sort(), ['created', 'limit_reached']);
});

dbTest('expired and not-yet-started campaigns cannot accept campaign submissions', async () => {
  const { sql } = await freshDb();
  await addCampaign(sql, { id: 'expired', productId: 'product-a', endsAt: '2000-01-01T00:00:00Z' });
  assert.equal((await submit(sql, { campaignId: 'expired', value: 'EXPIRED1' })).error, 'campaign_not_found');

  await sql`update referral_campaigns set status = 'inactive' where id = 'expired'`;
  assert.equal(await hasAnyCampaign(sql, 'product-a'), true);
  assert.equal((await submit(sql, { value: 'CLOSED01' })).error, 'campaign_required');
  await addCampaign(sql, { id: 'rollover', productId: 'product-a' });
  assert.equal((await submit(sql, { campaignId: 'rollover', value: 'ROLLOVER1' })).inviteCode.code, 'ROLLOVER1');
  await sql`update referral_campaigns set status = 'inactive' where id = 'rollover'`;
  await addCampaign(sql, { id: 'future', productId: 'product-a', startsAt: '2999-01-01T00:00:00Z' });
  assert.equal((await submit(sql, { campaignId: 'future', value: 'FUTURE01' })).error, 'campaign_not_found');
});

dbTest('closed campaign codes leave public availability and counts while legacy rows remain', async () => {
  const { sql } = await freshDb();
  await addCampaign(sql, { id: 'campaign-a', productId: 'product-a' });
  const closedCampaignCode = await submit(sql, { campaignId: 'campaign-a', value: 'CLOSED01' });
  await sql`update referral_campaigns set status = 'inactive' where id = 'campaign-a'`;

  const counts = await getClosedCampaignCodeCounts(sql, ['product-a']);
  assert.equal(counts.get('product-a'), 1);
  const candidates = await filterClosedCampaignCodes(sql, [
    { id: closedCampaignCode.inviteCode.id },
    { id: 'old-a' },
  ]);
  assert.deepEqual(candidates, [{ id: 'old-a' }]);
});

dbTest('concurrent URL-only POST and PATCH duplicates resolve to a duplicate response', async () => {
  const { sql } = await freshDb();
  await addCampaign(sql, { id: 'url-race', productId: 'product-a', limit: 10, inputPolicy: 'url_only' });
  const first = await submit(sql, {
    campaignId: 'url-race',
    value: 'https://example.test/first',
    userId: 'url-racer',
  });
  const second = await submit(sql, {
    campaignId: 'url-race',
    value: 'https://example.test/second',
    userId: 'url-racer',
  });
  const duplicateUrl = 'https://example.test/shared';

  const posts = await Promise.all([
    submit(sql, { campaignId: 'url-race', value: duplicateUrl, userId: 'post-racer' }),
    submit(sql, { campaignId: 'url-race', value: duplicateUrl, userId: 'post-racer' }),
  ]);
  assert.deepEqual(posts.map((result) => result.error || 'created').sort(), ['created', 'duplicate_code']);

  const patches = await Promise.all([
    updateUserInviteCode('url-racer', first.inviteCode.id, { value: duplicateUrl }, sql),
    updateUserInviteCode('url-racer', second.inviteCode.id, { value: duplicateUrl }, sql),
  ]);
  assert.deepEqual(patches.map((result) => result.error || 'updated').sort(), ['duplicate_code', 'updated']);
});

test('all public redemption and count paths apply campaign lifecycle filtering', () => {
  const referral = source('lib/referralData.js');
  const brands = source('lib/brandData.js');
  const matchQuery = referral.slice(
    referral.indexOf('function activeCampaignCondition'),
    referral.indexOf('export async function matchReferralCode'),
  );
  assert.match(matchQuery, /activeCampaignCondition\(sql, sql`ic\.campaign_id`\)/);
  assert.match(matchQuery, /campaign\.status = 'active'/);
  assert.match(matchQuery, /campaign\.ends_at > now\(\)/);
  assert.doesNotMatch(referral, /filterClosedCampaignCodes\(sql, candidates\)/);
  assert.equal((referral.match(/getClosedCampaignCodeCounts\(sql,/g) || []).length, 3);
  assert.match(brands, /getClosedCampaignCodeCounts/);
});

dbTest('closing a campaign between validation and insert returns an expected campaign conflict', async () => {
  const { db } = await freshDb();
  const sql = pgSql(db);
  await addCampaign(sql, { id: 'closing', productId: 'product-a' });
  let closed = false;
  const closeDuringInsert = (strings, ...values) => {
    const text = strings.reduce((acc, part, index) => acc + part + (index < values.length ? `$${index + 1}` : ''), '');
    if (!closed && text.includes('insert into invite_codes')) {
      closed = true;
      return db.exec(`update referral_campaigns set status = 'inactive' where id = 'closing'`)
        .then(() => db.query(text, values).then((result) => result.rows));
    }
    return db.query(text, values).then((result) => result.rows);
  };
  const result = await createUserInviteCode('contributor', {
    platformId: 'product-a',
    campaignId: 'closing',
    value: 'RACE1234',
  }, closeDuringInsert);
  assert.deepEqual(result, { error: 'campaign_not_found' });
});

dbTest('database rejects cross-product campaign assignments and enforces the active window', async () => {
  const { db, sql } = await freshDb();
  await addCampaign(sql, { id: 'campaign-a', productId: 'product-a' });
  await assert.rejects(sql`
    insert into invite_codes (id, platform_id, category_id, user_id, code, campaign_id)
    values ('wrong-product', 'product-b', 'bank', 'other-user', 'WRONG001', 'campaign-a')
  `);
  await sql`update referral_campaigns set ends_at = now() - interval '1 second' where id = 'campaign-a'`;
  await assert.rejects(db.query(`
    insert into invite_codes (id, platform_id, category_id, user_id, code, campaign_id)
    values ('expired-write', 'product-a', 'bank', 'other-user', 'EXPIRED1', 'campaign-a')
  `));
});

dbTest('soft deletion releases a campaign contribution slot', async () => {
  const { db, sql } = await freshDb();
  await addCampaign(sql, { id: 'campaign-a', productId: 'product-a', limit: 1 });
  const inserted = await submit(sql, { campaignId: 'campaign-a', value: 'FIRST123' });
  assert.equal(inserted.inviteCode.code, 'FIRST123');
  await db.query(`update invite_codes set status = 'deleted' where code = 'FIRST123'`);
  assert.equal((await submit(sql, { campaignId: 'campaign-a', value: 'SECOND1' })).inviteCode.code, 'SECOND1');
});
