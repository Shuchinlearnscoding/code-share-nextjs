// The website's public referral API (app/api/referrals/*), called the same way
// lib/referralApi.js does in the browser, against an absolute origin.
import { siteUrl } from './config';

export type Category = {
  id: string;
  name: string;
  sortOrder: number;
};

export type Platform = {
  id: string;
  categoryId: string;
  categoryName: string;
  name: string;
  slug: string;
  activityDescription: string | null;
  status: string;
  isPopular: boolean;
  codeCount: number;
  iconUrl: string | null;
};

export type InviteCode = {
  id: string;
  platformId: string;
  platformName: string;
  categoryId: string;
  categoryName: string;
  code: string | null;
  referralUrl: string | null;
  activityDescription: string | null;
  verificationStatus: string;
  useLimit: number | null;
  possiblyClaimed?: boolean;
};

export type PlatformsResponse = {
  categories: Category[];
  platforms: Platform[];
};

const REQUEST_TIMEOUT_MS = 15000;

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(siteUrl(path), {
      ...init,
      headers: { Accept: 'application/json', ...init?.headers },
      signal: controller.signal,
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new ApiError(data.message || 'API request failed', response.status);
    }

    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

export function fetchReferralPlatforms(): Promise<PlatformsResponse> {
  return requestJson<PlatformsResponse>('/api/referrals/platforms');
}

export async function fetchReferralMatch({
  platformId,
  query,
  excludeIds = [],
}: { platformId?: string; query?: string; excludeIds?: string[] } = {}): Promise<InviteCode> {
  const params = new URLSearchParams();
  if (platformId) params.set('platformId', platformId);
  if (query) params.set('q', query);
  if (excludeIds.length > 0) params.set('excludeIds', excludeIds.join(','));

  const suffix = params.toString() ? `?${params.toString()}` : '';
  const data = await requestJson<{ inviteCode: InviteCode }>(`/api/referrals/match${suffix}`);
  return data.inviteCode;
}

export function sendReferralEvent({ inviteCodeId }: { inviteCodeId: string }) {
  return requestJson('/api/referrals/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ inviteCodeId, eventType: 'used' }),
  });
}
