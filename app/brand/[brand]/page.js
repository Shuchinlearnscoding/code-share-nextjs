import { notFound } from 'next/navigation';
import Link from 'next/link';
import { brandHubUrl, getBrandHub, listBrandHubs } from '@/lib/brandHubs';
import { merchantUrl, serializeJsonLd } from '@/lib/merchantPages';
import { platformPath } from '@/lib/platformSearch';
import { getSiteUrl } from '@/lib/siteUrl';
import '../../p/[slug]/platform.css';

// Hubs come from a curated registry in code, not the database, so every page
// is known at build time and anything else is a 404.
export const dynamicParams = false;
// Content changes only with a deploy; regenerate daily so the shared footer's
// year does not stay frozen at build time.
export const revalidate = 86400;

export function generateStaticParams() {
  return listBrandHubs().map((hub) => ({ brand: hub.key }));
}

export async function generateMetadata({ params }) {
  const { brand } = await params;
  const hub = getBrandHub(brand);
  if (!hub) {
    return { title: '找不到頁面', robots: { index: false } };
  }

  const url = brandHubUrl(getSiteUrl(), hub.key);
  return {
    title: hub.title,
    description: hub.description,
    alternates: { canonical: url },
    openGraph: {
      type: 'website',
      title: `${hub.title} | PromoHorse`,
      description: hub.description,
      url,
    },
  };
}

export default async function BrandHubPage({ params }) {
  const { brand } = await params;
  const hub = getBrandHub(brand);
  if (!hub) {
    notFound();
  }

  const base = getSiteUrl();
  const pageUrl = brandHubUrl(base, hub.key);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: hub.heading,
    description: hub.description,
    url: pageUrl,
    isPartOf: { '@type': 'WebSite', name: 'PromoHorse', url: base },
    about: { '@type': 'Organization', name: hub.name },
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: hub.platforms.map((platform, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: platform.name,
        url: merchantUrl(base, platform.slug),
      })),
    },
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '首頁', item: base },
        { '@type': 'ListItem', position: 2, name: hub.name, item: pageUrl },
      ],
    },
  };

  return (
    <article className="platform-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />

      <nav className="platform-breadcrumb" aria-label="breadcrumb">
        <Link href="/">首頁</Link>
        <span aria-hidden="true"> / </span>
        <span>{hub.name}</span>
      </nav>

      <h1 className="platform-title">{hub.heading}</h1>

      <p className="platform-summary">{hub.intro}</p>

      <section className="platform-related" aria-labelledby="brand-hub-list-title">
        <h2 id="brand-hub-list-title">{hub.name}的推薦頁面</h2>
        <ul>
          {hub.platforms.map((platform) => (
            <li key={platform.slug}>
              <Link href={platformPath(platform.slug)}>{platform.name}</Link>
              <span className="platform-related-count">{platform.label}</span>
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}
