// Run with: node --test tests/adminAnalytics.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { countIndexableSeoPages } from '../lib/adminAnalytics.js';

test('indexable SEO pages counts only sitemap-quality URLs', () => {
  const counts = countIndexableSeoPages({
    platforms: [
      { slug: 'with-codes', status: 'active', codeCount: 2 },
      { slug: 'no-codes', status: 'active', codeCount: 0 },
    ],
    brands: [
      { legacy: true, platforms: [] },
      { legacy: false, products: [{ indexable: true }] },
      { legacy: false, products: [{ indexable: false }] },
    ],
  });

  assert.deepEqual(counts, { platformCount: 1, brandCount: 2, total: 5 });
});

test('admin dashboard does not label session interactions as website visits', () => {
  const page = readFileSync(new URL('../app/admin/page.js', import.meta.url), 'utf8');
  assert.match(page, /signed-in referral interactions/i);
  assert.match(page, /Google Analytics 4/i);
  assert.match(page, /Google Search Console/i);
});
