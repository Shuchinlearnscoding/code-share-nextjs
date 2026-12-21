import { ApiError, fetchReferralMatch, fetchReferralPlatforms, sendReferralEvent } from '@/lib/api';
import { SITE_URL } from '@/lib/config';
import { foodpandaCode, mockApi, platformsResponse } from './fixtures';

describe('public referral API client', () => {
  test('defaults to the live public site', () => {
    expect(SITE_URL).toBe('https://www.promohorse.com');
  });

  test('loads platforms from /api/referrals/platforms', async () => {
    const { calls } = mockApi(() => ({ body: platformsResponse }));
    const data = await fetchReferralPlatforms();
    expect(data.platforms).toHaveLength(3);
    expect(calls[0].url.href).toBe('https://www.promohorse.com/api/referrals/platforms');
  });

  test('passes platform, query and excluded ids to /api/referrals/match', async () => {
    const { calls } = mockApi(() => ({ body: { inviteCode: foodpandaCode } }));
    const code = await fetchReferralMatch({ platformId: 'p-foodpanda', query: 'panda', excludeIds: ['a', 'b'] });
    expect(code.code).toBe('PANDA123');
    expect(calls[0].url.pathname).toBe('/api/referrals/match');
    expect(Object.fromEntries(calls[0].url.searchParams)).toEqual({
      platformId: 'p-foodpanda',
      q: 'panda',
      excludeIds: 'a,b',
    });
  });

  test('surfaces the server message and status on failure', async () => {
    mockApi(() => ({ status: 404, body: { message: '找不到可用的邀請碼' } }));
    const error = await fetchReferralMatch({ platformId: 'x' }).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(404);
    expect(error.message).toBe('找不到可用的邀請碼');
  });

  test('records a use with the only event type the server accepts', async () => {
    const { calls } = mockApi(() => ({ body: { ok: true } }));
    await sendReferralEvent({ inviteCodeId: 'code-2' });
    expect(calls[0].url.pathname).toBe('/api/referrals/events');
    expect(calls[0].init?.method).toBe('POST');
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ inviteCodeId: 'code-2', eventType: 'used' });
  });
});
