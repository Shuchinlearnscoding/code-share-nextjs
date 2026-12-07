import { listPlatformSlugs } from '@/lib/referralData';
import { getSiteUrl } from '@/lib/siteUrl';

export const revalidate = 3600;

export default async function sitemap() {
  const base = getSiteUrl();
  const now = new Date();

  const staticEntries = [
    { url: `${base}/`, lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: `${base}/platforms`, lastModified: now, changeFrequency: 'daily', priority: 0.8 },
    { url: `${base}/aboutUs`, lastModified: now, changeFrequency: 'monthly', priority: 0.3 },
  ];

  let platformEntries = [];
  try {
    const slugs = await listPlatformSlugs();
    platformEntries = slugs.map(({ slug, updatedAt }) => ({
      url: `${base}/p/${slug}`,
      lastModified: updatedAt ? new Date(updatedAt) : now,
      changeFrequency: 'weekly',
      priority: 0.7,
    }));
  } catch {
    // A database hiccup should produce a smaller sitemap, not a 500.
  }

  return [...staticEntries, ...platformEntries];
}
