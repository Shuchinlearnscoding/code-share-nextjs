import { listPlatformSlugs } from '@/lib/referralData';
import { buildMerchantSitemapEntries } from '@/lib/merchantPages';
import { buildBrandSitemapEntries } from '@/lib/brandPages';
import { loadPublishedBrands } from '@/lib/brandServer';
import { getPromoSql } from '@/lib/promoServer';
import { hasActivePromoCodes } from '@/lib/promoData';
import { buildPromoSitemapEntries } from '@/lib/promoValidation';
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
  // hasActivePromoCodes degrades to false only on 42P01/42703 (pre-migration).
  const [promoEntries, brandEntries, platformEntries] = await Promise.all([
    hasActivePromoCodes(getPromoSql()).then((hasActivePromos) =>
      buildPromoSitemapEntries({ base, hasActivePromos }),
    ),
    // Only brands that lead to at least one indexable merchant page.
    loadPublishedBrands().then((brands) => buildBrandSitemapEntries(base, brands)),
    buildMerchantSitemapEntries({ base, listPlatforms: listPlatformSlugs }),
  ]);

  return [...staticEntries, ...promoEntries, ...brandEntries, ...platformEntries];
}
