import { getSiteUrl } from '@/lib/siteUrl';

export default function robots() {
  const base = getSiteUrl();

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // Member areas have nothing to index and need a session.
        disallow: ['/api/', '/manageCode', '/profile', '/auth/', '/handler/'],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
