/**
 * Canonical origin for metadata, sitemap and Open Graph tags.
 * Set NEXT_PUBLIC_SITE_URL once the real domain is attached; until then this
 * falls back to the Vercel deployment URL so canonicals are never relative.
 */
export function getSiteUrl() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');

  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  if (vercel) return `https://${vercel.replace(/\/+$/, '')}`;

  return 'http://localhost:3000';
}
