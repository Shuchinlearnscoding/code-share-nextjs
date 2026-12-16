// Client-safe half of the account capabilities check. It names no admin
// destination: that only ever arrives in the server's response.
export const ACCOUNT_CAPABILITIES_URL = '/api/account/capabilities';

// A same-origin absolute path ("/x"), never "//host", "/\host" or a scheme.
export function isInternalPath(value) {
  return typeof value === 'string' && /^\/(?![/\\])[^\s\\]*$/.test(value);
}

// The admin link the server granted to this exact account, or null. A response
// evaluated for a different (or no) account is ignored.
export function adminHrefFor(capabilities, userId) {
  if (!userId || capabilities?.userId !== userId) return null;
  return isInternalPath(capabilities.adminHref) ? capabilities.adminHref : null;
}
