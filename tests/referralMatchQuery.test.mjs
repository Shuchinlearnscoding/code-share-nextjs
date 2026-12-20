import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.DATABASE_URL = 'postgresql://test:test@localhost/neon-test';

const requests = [];
const responses = [];

globalThis.fetch = async (_url, options) => {
  requests.push(JSON.parse(options.body));
  const { status = 200, payload = { fields: [], rows: [] } } = responses.shift() || {};
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
};

const { matchReferralCode } = await import('../lib/referralData.js');

test('match selects its platform and candidates in one Neon request', async () => {
  requests.length = 0;
  assert.equal(await matchReferralCode({ platformId: 'test-platform' }), null);

  assert.equal(requests.length, 1);
  assert.match(requests[0].query, /with selected_platform as/);
  assert.match(requests[0].query, /join selected_platform p on p\.id = ic\.platform_id/);
});

test('match retries without campaign lookups when the campaign schema is absent', async () => {
  requests.length = 0;
  responses.push({
    status: 400,
    payload: { code: '42P01', message: 'missing campaign table' },
  });

  assert.equal(await matchReferralCode({ platformId: 'test-platform' }), null);

  assert.equal(requests.length, 2);
  assert.match(requests[0].query, /referral_campaigns/);
  assert.doesNotMatch(requests[1].query, /referral_campaigns/);
});
