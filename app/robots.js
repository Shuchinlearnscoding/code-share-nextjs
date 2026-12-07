import { getSiteUrl } from '@/lib/siteUrl';

export default function robots() {
  const base = getSiteUrl();

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // Member and admin areas have nothing to index and need a session.
        disallow: ['/api/', '/admin', '/admin/', '/manageCode', '/profile', '/auth/', '/handler/'],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
