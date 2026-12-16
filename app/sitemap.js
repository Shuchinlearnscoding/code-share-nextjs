import { listPlatformSlugs } from '@/lib/referralData';
import { buildMerchantSitemapEntries } from '@/lib/merchantPages';
import { buildBrandSitemapEntries } from '@/lib/brandPages';
import { loadPublishedBrands } from '@/lib/brandServer';
import { getSiteUrl } from '@/lib/siteUrl';

export const revalidate = 3600;

export default async function sitemap() {
  const base = getSiteUrl();

  // No lastModified: nothing records when these pages last changed, and
  // stamping "now" on every regeneration would claim changes that never
  // happened.
  const staticEntries = [
    { url: `${base}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${base}/aboutUs`, changeFrequency: 'monthly', priority: 0.3 },
  ];

  // Not caught: if the database is down this request fails (and a warm cache
  // keeps serving the last good sitemap) instead of publishing one that has
  // quietly dropped every merchant page.
  const [brandEntries, platformEntries] = await Promise.all([
    // Only brands that lead to at least one indexable merchant page.
    loadPublishedBrands().then((brands) => buildBrandSitemapEntries(base, brands)),
    buildMerchantSitemapEntries({ base, listPlatforms: listPlatformSlugs }),
  ]);

  return [...staticEntries, ...brandEntries, ...platformEntries];
}
