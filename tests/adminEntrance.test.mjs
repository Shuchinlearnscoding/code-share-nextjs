// Run with: node --test tests/
// DAI-177: the header's admin link and the /admin 404 guarantees. Pure
// functions plus source checks for wiring that only exists in Next routes and
// React components. No database, network or real accounts: user ids are invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { adminHrefFor, isInternalPath, ACCOUNT_CAPABILITIES_URL } from '../lib/accountCapabilities.js';
import { capabilitiesFor } from '../lib/adminEntry.js';
import { translations, LANGUAGES } from '../lib/i18n/translations.js';

const ROOT = new URL('../', import.meta.url);

function source(path) {
  return readFileSync(new URL(path, ROOT), 'utf8');
}

function filesUnder(dir, name) {
  return readdirSync(new URL(dir, ROOT), { recursive: true })
    .map((entry) => String(entry).replaceAll('\\', '/'))
    .filter((entry) => entry.split('/').pop() === name)
    .map((entry) => `${dir}/${entry}`);
}

// --- capabilities response --------------------------------------------------

test('a non-admin (or nobody) gets no admin destination and no user id', () => {
  for (const admin of [null, undefined, {}, { email: 'synthetic@example.test' }]) {
    assert.deepEqual(capabilitiesFor(admin), { userId: null, adminHref: null });
  }
});

test('a verified admin gets the platforms page, which carries the pending review queue', () => {
  assert.deepEqual(capabilitiesFor({ id: 'synthetic-admin-1', email: 'a@example.test' }), {
    userId: 'synthetic-admin-1',
    adminHref: '/admin/platforms',
  });
});

// --- client side handling ---------------------------------------------------

test('the link only shows for the account the answer was computed for', () => {
  const granted = { userId: 'synthetic-admin-1', adminHref: '/admin/platforms' };
  assert.equal(adminHrefFor(granted, 'synthetic-admin-1'), '/admin/platforms');
  // Signed out, or switched accounts before the reply landed.
  assert.equal(adminHrefFor(granted, null), null);
  assert.equal(adminHrefFor(granted, undefined), null);
  assert.equal(adminHrefFor(granted, 'synthetic-member-2'), null);
});

test('failures and odd replies fail closed', () => {
  const id = 'synthetic-admin-1';
  for (const data of [null, undefined, {}, 'x', { userId: id }, { userId: null, adminHref: '/admin' }]) {
    assert.equal(adminHrefFor(data, id), null);
  }
  for (const href of ['//evil.example/x', '/\\evil.example', 'https://evil.example/', 'javascript:alert(1)', '', ' /admin', 42]) {
    assert.equal(adminHrefFor({ userId: id, adminHref: href }, id), null, String(href));
  }
});

test('isInternalPath accepts plain same-origin paths only', () => {
  assert.ok(isInternalPath('/admin/platforms'));
  assert.ok(!isInternalPath('admin/platforms'));
  assert.ok(!isInternalPath('//x'));
});

// --- wiring ------------------------------------------------------------------

test('capabilities route: no-store, uses getAdminUser, fails closed, names no path itself', () => {
  const route = source(`app${ACCOUNT_CAPABILITIES_URL}/route.js`);
  assert.match(route, /getAdminUser\(\)/);
  assert.match(route, /no-store/);
  assert.match(route, /force-dynamic/);
  assert.match(route, /catch \(error\)/);
  assert.doesNotMatch(route, /\/admin\//);
  assert.doesNotMatch(route, /export async function (POST|PUT|PATCH|DELETE)/);
});

test('client code never hardcodes the admin destination or imports server auth', () => {
  for (const path of ['app/components/header.js', 'lib/accountCapabilities.js']) {
    const code = source(path);
    assert.doesNotMatch(code, /\/admin\/platforms/, path);
    assert.doesNotMatch(code, /adminEntry|adminAuth/, path);
  }
});

test('header renders the server-given href as a plain anchor in both menus', () => {
  const header = source('app/components/header.js');
  const anchors = header.match(/<a href=\{adminHref\}/g) ?? [];
  assert.equal(anchors.length, 2); // desktop dropdown + mobile drawer
  assert.doesNotMatch(header, /<Link[^>]*href=\{adminHref\}/);
  assert.match(header, /useAdminHref\(user\?\.id\)/);
});

test('every locale labels the admin link', () => {
  assert.equal(translations['zh-TW'].header.nav.admin, '後台管理');
  for (const lang of LANGUAGES) {
    assert.ok(translations[lang].header.nav.admin, lang);
  }
});

// --- /admin answers a real 404 ---------------------------------------------

test('every admin page checks getAdminUser and calls notFound before loading data', () => {
  const pages = filesUnder('app/admin', 'page.js');
  assert.ok(pages.length >= 5, pages.join(', '));
  for (const path of pages) {
    const code = source(path);
    assert.match(code, /force-dynamic/, path);
    const check = code.indexOf('await getAdminUser()');
    const guard = code.indexOf('notFound()', check);
    assert.ok(check > 0 && guard > check, path);
    // No other await may run before the guard.
    assert.equal(code.indexOf('await ', check + 1), code.indexOf('await ', guard), path);
    assert.doesNotMatch(code, /redirect\(|forbidden\(|unauthorized\(/, path);
  }
});

test('nothing lets /admin stream a 200 shell or redirect before the page guard', () => {
  // A loading.js (or Suspense) above the page commits a 200 before notFound().
  for (const dir of ['app', 'app/admin']) {
    for (const ext of ['js', 'jsx', 'tsx', 'ts']) {
      assert.ok(!existsSync(new URL(`${dir}/loading.${ext}`, ROOT)), `${dir}/loading.${ext}`);
    }
  }
  assert.deepEqual(filesUnder('app/admin', 'loading.js'), []);
  for (const name of ['middleware', 'proxy']) {
    for (const ext of ['js', 'mjs', 'ts']) {
      assert.ok(!existsSync(new URL(`${name}.${ext}`, ROOT)), `${name}.${ext}`);
    }
  }
  assert.doesNotMatch(source('next.config.mjs'), /cacheComponents|ppr|redirects|rewrites/);
  assert.doesNotMatch(source('app/admin/layout.js'), /Suspense|await /);
  assert.doesNotMatch(source('app/layout.js'), /Suspense/);
});

test('admin APIs keep their own authorization', () => {
  const routes = filesUnder('app/api/admin', 'route.js');
  assert.ok(routes.length >= 8);
  for (const path of routes) {
    const code = source(path);
    // Handlers either check directly or share a helper that does (admins).
    const direct = code.match(/export async function [A-Z]+/g) ?? [];
    const checks = code.match(/await getAdminUser\(\)/g) ?? [];
    assert.ok(checks.length >= Math.max(direct.length, 1), path);
    assert.match(code, /if \(!admin\)/, path);
  }
});
