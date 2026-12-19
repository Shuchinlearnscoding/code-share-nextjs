const SESSION_COOKIE_NAMES = new Set([
  '__Secure-neon-auth.session_token',
  '__Secure-neon-auth.local.session_data',
]);

export function hasNeonAuthSessionCookie(cookieStore) {
  return cookieStore.getAll().some(({ name }) => {
    return SESSION_COOKIE_NAMES.has(name) || name.startsWith('__Secure-neon-auth.local.session_data.');
  });
}
