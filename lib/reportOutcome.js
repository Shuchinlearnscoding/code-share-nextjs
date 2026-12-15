// What the UI should do after POST /api/referrals/report, shared by the home
// page and merchant pages so both read the API result the same way.
// Kept free of other imports so it runs under plain `node --test`.

/**
 * Maps a reportInviteCode() result ({ ok, status, data }) to one of:
 *   { step: 'login' }                         sign-in needed, keep the modal open
 *   { reported, key, params?, text?, type }   close the modal and show a message;
 *                                             text (server copy) wins over key
 * fallbackThreshold is the value read on load, used when the response omits it.
 */
export function reportOutcome(result, fallbackThreshold) {
  const data = result?.data || {};

  if (!result?.ok) {
    if (result?.status === 401) return { step: 'login' };
    if (data.code === 'already_reported') {
      return { reported: false, key: 'home.messages.alreadyReported', type: 'info' };
    }
    return { reported: false, key: 'home.messages.actionFailed', text: data.message || '', type: 'error' };
  }

  const threshold = data.threshold ?? fallbackThreshold;
  if (data.suspended) {
    return { reported: true, key: 'home.messages.reportedSuspended', params: { threshold }, type: 'info' };
  }
  return {
    reported: true,
    key: 'home.messages.reportedCount',
    params: { count: data.reportCount, threshold },
    type: 'info',
  };
}
