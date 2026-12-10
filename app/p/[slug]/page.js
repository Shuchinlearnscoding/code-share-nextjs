import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getPlatformBySlug, listPlatformSlugs, listReferralPlatforms } from '@/lib/referralData';
import { getSiteUrl } from '@/lib/siteUrl';
import PlatformPageClient from './PlatformPageClient';
import './platform.css';

// One indexable URL per platform: the natural search entry point for a site
// like this, and the thing the site did not have at all.
export const revalidate = 300;

export async function generateStaticParams() {
  try {
    const slugs = await listPlatformSlugs();
    return slugs.map(({ slug }) => ({ slug }));
  } catch {
    return [];
  }
}

// Slugs may be Chinese, so the URL segment arrives percent-encoded in some
// paths through the router; decode before looking it up.
function decodeSlug(slug) {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

async function loadPlatform(slug) {
  try {
    return await getPlatformBySlug(decodeSlug(slug));
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const platform = await loadPlatform(slug);

  if (!platform) {
    return { title: '找不到平台', robots: { index: false } };
  }

  const hasCodes = platform.codeCount > 0;
  const title = `${platform.name}邀請碼・推薦碼`;
  const description = hasCodes
    ? `取得可用的${platform.name}邀請碼／推薦碼，目前有 ${platform.codeCount} 組。${platform.activityDescription || ''}`.trim()
    : `我們正在徵求${platform.name}的邀請碼／推薦碼。有的話歡迎分享，讓其他人也用得到。`;

  return {
    title,
    description,
    alternates: { canonical: `/p/${platform.slug}` },
    openGraph: {
      type: 'website',
      title: `${title} | InviteBee`,
      description,
      url: `${getSiteUrl()}/p/${platform.slug}`,
    },
    // A platform with nothing to offer yet is not worth indexing.
    robots: hasCodes ? undefined : { index: false, follow: true },
  };
}

export default async function PlatformPage({ params }) {
  const { slug } = await params;
  const platform = await loadPlatform(slug);

  if (!platform) {
    notFound();
  }

  let related = [];
  try {
    const all = await listReferralPlatforms();
    related = all
      .filter((p) => p.id !== platform.id && p.categoryName === platform.categoryName && p.codeCount > 0)
      .slice(0, 6);
  } catch {
    related = [];
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: `${platform.name}邀請碼・推薦碼`,
    url: `${getSiteUrl()}/p/${platform.slug}`,
    isPartOf: { '@type': 'WebSite', name: 'InviteBee', url: getSiteUrl() },
    about: { '@type': 'Thing', name: platform.name },
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '首頁', item: getSiteUrl() },
        { '@type': 'ListItem', position: 2, name: platform.categoryName },
        { '@type': 'ListItem', position: 3, name: platform.name },
      ],
    },
  };

  return (
    <article className="platform-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <nav className="platform-breadcrumb" aria-label="breadcrumb">
        <Link href="/">首頁</Link>
        <span aria-hidden="true"> / </span>
        <span>{platform.categoryName}</span>
      </nav>

      <h1 className="platform-title">{platform.name} 邀請碼・推薦碼</h1>

      <p className="platform-summary">
        {platform.codeCount > 0
          ? `目前有 ${platform.codeCount} 組可用的${platform.name}邀請碼，下面會隨機顯示一組。用不了的話可以回報，回報的人夠多就會自動下架。`
          : `我們還沒有${platform.name}的邀請碼。如果你手上有，歡迎分享給其他人。`}
      </p>

      {platform.activityDescription && (
        <p className="platform-activity">{platform.activityDescription}</p>
      )}

      <PlatformPageClient platform={platform} />

      {related.length > 0 && (
        <section className="platform-related">
          <h2>{platform.categoryName}的其他平台</h2>
          <ul>
            {related.map((p) => (
              <li key={p.id}>
                <Link href={`/p/${p.slug}`}>{p.name}</Link>
                <span className="platform-related-count">{p.codeCount} 組</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
