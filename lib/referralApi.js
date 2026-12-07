async function requestJson(url, options) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || 'API request failed');
  }

  return data;
}

export async function fetchReferralPlatforms({ popularOnly = false } = {}) {
  const params = new URLSearchParams();
  if (popularOnly) params.set('popularOnly', 'true');

  const suffix = params.toString() ? `?${params.toString()}` : '';
  return requestJson(`/api/referrals/platforms${suffix}`);
}

export async function fetchReferralMatch({ platformId, query, excludeIds = [] } = {}) {
  const params = new URLSearchParams();
  if (platformId) params.set('platformId', platformId);
  if (query) params.set('q', query);
  if (excludeIds.length > 0) params.set('excludeIds', excludeIds.join(','));

  const suffix = params.toString() ? `?${params.toString()}` : '';
  return requestJson(`/api/referrals/match${suffix}`);
}

export async function fetchUserReferralStats() {
  return requestJson('/api/referrals/stats');
}

export async function sendReferralEvent({ inviteCodeId, eventType }) {
  return requestJson('/api/referrals/events', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ inviteCodeId, eventType }),
  });
}

export async function fetchReportThreshold() {
  const data = await requestJson('/api/referrals/report');
  return data.threshold;
}

/**
 * Reports need the HTTP status and the error code, not just a message, so the
 * UI can tell "please sign in" apart from "you already reported this".
 * Resolves with { ok, status, data } instead of throwing.
 */
export async function reportInviteCode({ inviteCodeId, reason }) {
  const response = await fetch('/api/referrals/report', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ inviteCodeId, reason }),
  });

  const data = await response.json().catch(() => ({}));

  return { ok: response.ok, status: response.status, data };
}
