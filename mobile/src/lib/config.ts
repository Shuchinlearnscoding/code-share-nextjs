const DEFAULT_SITE_URL = 'https://www.promohorse.com';

// Optional override for local testing. Release builds use the public site.
export const SITE_URL = (process.env.PROMOHORSE_SITE_URL?.trim() || DEFAULT_SITE_URL).replace(/\/+$/, '');

export function siteUrl(path: string): string {
  return `${SITE_URL}${path}`;
}
