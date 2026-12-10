// Run with: node --test tests/
// No database needed: `sql` is a small in-memory stand-in that behaves like
// the record query in lib/codeInteractions.js, with the same
// (invite_code_id, actor_user_id) uniqueness the migration enforces.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifyInteraction, recordUniqueInteraction } from '../lib/codeInteractions.js';

function fakeDb(codes) {
  const rows = new Set();
  let queries = 0;

  const sql = (strings, ...values) => {
    queries += 1;
    const text = strings.join('?');
    assert.match(text, /insert into invite_code_unique_users/);
    assert.match(text, /on conflict \(invite_code_id, actor_user_id\) do nothing/);

    const [inviteCodeId, actorUserId] = values;
    const code = codes[inviteCodeId];
    if (!code || code.status === 'deleted') {
      return Promise.resolve([{ found: 0, owner_id: null, inserted: 0 }]);
    }

    let inserted = 0;
    const key = `${inviteCodeId}\u0000${actorUserId}`;
    if (code.userId && code.userId !== actorUserId && !rows.has(key)) {
      rows.add(key);
      inserted = 1;
    }
    return Promise.resolve([{ found: 1, owner_id: code.userId, inserted }]);
  };

  return {
    sql,
    countFor: (codeId) => [...rows].filter((k) => k.startsWith(`${codeId}\u0000`)).length,
    queries: () => queries,
  };
}

const CODES = {
  a: { userId: 'owner-1', status: 'active' },
  b: { userId: 'owner-1', status: 'active' },
  seed: { userId: null, status: 'active' },
  gone: { userId: 'owner-1', status: 'deleted' },
};

test('anonymous visitors are not counted and cause no write', async () => {
  const db = fakeDb(CODES);
  const result = await recordUniqueInteraction(db.sql, { inviteCodeId: 'a', actorUserId: null });
  assert.deepEqual(result, { counted: false, reason: 'anonymous' });
  assert.equal(db.queries(), 0);
  assert.equal(db.countFor('a'), 0);
});

test('a signed-in non-owner is counted once, however many times they retry', async () => {
  const db = fakeDb(CODES);
  const first = await recordUniqueInteraction(db.sql, { inviteCodeId: 'a', actorUserId: 'visitor-1' });
  assert.deepEqual(first, { counted: true, reason: 'counted' });

  // Retries, double clicks, and the same person coming back via another page
  // (home vs /p/[slug]) all hit the same (code, actor) pair.
  for (let i = 0; i < 3; i += 1) {
    const again = await recordUniqueInteraction(db.sql, { inviteCodeId: 'a', actorUserId: 'visitor-1' });
    assert.deepEqual(again, { counted: false, reason: 'already_counted' });
  }
  assert.equal(db.countFor('a'), 1);
});

test('concurrent duplicate requests still count one person once', async () => {
  const db = fakeDb(CODES);
  const results = await Promise.all(
    Array.from({ length: 5 }, () =>
      recordUniqueInteraction(db.sql, { inviteCodeId: 'a', actorUserId: 'visitor-1' }),
    ),
  );
  assert.equal(results.filter((r) => r.counted).length, 1);
  assert.equal(db.countFor('a'), 1);
});

test('different people and different codes are counted separately', async () => {
  const db = fakeDb(CODES);
  await recordUniqueInteraction(db.sql, { inviteCodeId: 'a', actorUserId: 'visitor-1' });
  await recordUniqueInteraction(db.sql, { inviteCodeId: 'a', actorUserId: 'visitor-2' });
  await recordUniqueInteraction(db.sql, { inviteCodeId: 'b', actorUserId: 'visitor-1' });
  assert.equal(db.countFor('a'), 2);
  assert.equal(db.countFor('b'), 1);
});

test('the owner using their own code is not counted', async () => {
  const db = fakeDb(CODES);
  const result = await recordUniqueInteraction(db.sql, { inviteCodeId: 'a', actorUserId: 'owner-1' });
  assert.deepEqual(result, { counted: false, reason: 'own_code' });
  assert.equal(db.countFor('a'), 0);
});

test('missing, deleted and ownerless codes are not counted', async () => {
  const db = fakeDb(CODES);
  for (const [inviteCodeId, reason] of [
    ['nope', 'not_found'],
    ['gone', 'not_found'],
    ['seed', 'no_owner'],
  ]) {
    const result = await recordUniqueInteraction(db.sql, { inviteCodeId, actorUserId: 'visitor-1' });
    assert.deepEqual(result, { counted: false, reason });
  }
});

test('outcomes never carry the owner id', () => {
  const result = classifyInteraction({ found: 1, owner_id: 'owner-1', inserted: 1 }, 'visitor-1');
  assert.ok(!JSON.stringify(result).includes('owner-1'));
});

test('migration makes (invite code, actor) unique in the database', () => {
  const migration = readFileSync(
    new URL('../db/migrations/2026-12-11-invite-code-unique-users.sql', import.meta.url),
    'utf8',
  );
  assert.match(migration, /primary key \(invite_code_id, actor_user_id\)/);
  // No backfill from the legacy raw counter.
  assert.doesNotMatch(migration, /\binsert\b|\bupdate\b/i);
});
