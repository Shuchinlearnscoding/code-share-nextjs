import type { InviteCode, Platform, PlatformsResponse } from '@/lib/api';

function platform(overrides: Partial<Platform>): Platform {
  return {
    id: 'p-default',
    categoryId: 'food',
    categoryName: '餐飲類',
    name: 'Default',
    slug: 'default',
    activityDescription: null,
    status: 'active',
    isPopular: false,
    codeCount: 1,
    iconUrl: null,
    ...overrides,
  };
}

export const platformsResponse: PlatformsResponse = {
  categories: [
    { id: 'banking', name: '銀行類', sortOrder: 1 },
    { id: 'food', name: '餐飲類', sortOrder: 3 },
    { id: 'uncategorized', name: '未分類', sortOrder: 99 },
  ],
  platforms: [
    platform({ id: 'p-richart', categoryId: 'banking', categoryName: '銀行類', name: 'Richart', slug: 'richart-710d989e', isPopular: true, codeCount: 2, activityDescription: '開戶送 100 元' }),
    platform({ id: 'p-foodpanda', name: 'Foodpanda', slug: 'foodpanda', codeCount: 3 }),
    platform({ id: 'p-empty', name: 'Ubereats', slug: 'ubereats', codeCount: 0 }),
  ],
};

export const richartCode: InviteCode = {
  id: 'code-1',
  platformId: 'p-richart',
  platformName: 'Richart',
  categoryId: 'banking',
  categoryName: '銀行類',
  code: null,
  referralUrl: 'https://example.com/richart/ref-1',
  activityDescription: '開戶送 100 元',
  verificationStatus: 'verified',
  useLimit: null,
  possiblyClaimed: false,
};

export const foodpandaCode: InviteCode = {
  ...richartCode,
  id: 'code-2',
  platformId: 'p-foodpanda',
  platformName: 'Foodpanda',
  categoryId: 'food',
  categoryName: '餐飲類',
  code: 'PANDA123',
  referralUrl: null,
  activityDescription: null,
};

type Route = (url: URL, init?: RequestInit) => { status?: number; body: unknown } | undefined;

/** Replaces global fetch with a router over the public API paths; records calls. */
export function mockApi(route: Route) {
  const calls: { url: URL; init?: RequestInit }[] = [];
  const fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push({ url, init });
    const result = route(url, init) ?? { status: 404, body: { message: 'not mocked' } };
    const status = result.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => result.body,
    } as Response;
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return { calls, fetchMock };
}
