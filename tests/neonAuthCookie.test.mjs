import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasNeonAuthSessionCookie } from '../lib/neonAuthCookie.js';

function cookieStore(...names) {
  return { getAll: () => names.map((name) => ({ name })) };
}

test('anonymous requests without a Neon Auth session cookie skip session lookup', () => {
  assert.equal(hasNeonAuthSessionCookie(cookieStore()), false);
  assert.equal(hasNeonAuthSessionCookie(cookieStore('theme', 'locale')), false);
});

test('Neon Auth token and cached session cookies preserve authenticated lookup', () => {
  assert.equal(hasNeonAuthSessionCookie(cookieStore('__Secure-neon-auth.session_token')), true);
  assert.equal(hasNeonAuthSessionCookie(cookieStore('__Secure-neon-auth.local.session_data')), true);
  assert.equal(hasNeonAuthSessionCookie(cookieStore('__Secure-neon-auth.local.session_data.0')), true);
});
