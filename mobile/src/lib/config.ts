const DEFAULT_SITE_URL = 'https://www.promohorse.com';

// EXPO_PUBLIC_* values are inlined at bundle time, so this must stay a direct
// property read for Expo to replace it.
export const SITE_URL = (process.env.EXPO_PUBLIC_SITE_URL?.trim() || DEFAULT_SITE_URL).replace(/\/+$/, '');

export function siteUrl(path: string): string {
  return `${SITE_URL}${path}`;
}
