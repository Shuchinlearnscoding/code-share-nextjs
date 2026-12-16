import { cache } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { loadBrandPage, loadPublishedBrands } from '@/lib/brandServer';
import { brandIndexable, brandUrl, groupBrandProducts } from '@/lib/brandPages';
import { decodeSlug, merchantRobots, merchantUrl, serializeJsonLd } from '@/lib/merchantPages';
import { platformPath } from '@/lib/platformSearch';
import { getSiteUrl } from '@/lib/siteUrl';
import '../../p/[slug]/platform.css';

// Brands live in the database now, so a brand published after the build is
// rendered on first request; unknown and unpublished keys are 404s. Same
// freshness as /p pages, since this page shows their live code counts.
export const revalidate = 300;

export async function generateStaticParams() {
  try {
    const brands = await loadPublishedBrands();
    return brands.map((brand) => ({ brand: brand.key }));
  } catch {
    return [];
  }
}

// One lookup per request, shared by metadata and page. Errors are not caught:
// an outage is a 5xx, never a 404 that search engines would read as "gone".
const loadPage = cache((key) => loadBrandPage(decodeSlug(key)));

function legacyItems(brand, base) {
  return brand.platforms.map((platform) => ({ name: platform.name, url: merchantUrl(base, platform.slug) }));
}

export async function generateMetadata({ params }) {
  const { brand: key } = await params;
  const brand = await loadPage(key);
  if (!brand) {
    return { title: '找不到頁面', robots: { index: false } };
  }

  const url = brandUrl(getSiteUrl(), brand.key);
  return {
    title: brand.title,
    description: brand.description,
    alternates: { canonical: url },
    openGraph: {
      type: 'website',
      title: `${brand.title} | PromoHorse`,
      description: brand.description,
      url,
    },
    // Same rule as the sitemap: indexed only if it leads to an indexable page.
    robots: merchantRobots({ indexable: brandIndexable(brand) }),
  };
}

export default async function BrandPage({ params }) {
  const { brand: key } = await params;
  const brand = await loadPage(key);
  if (!brand) {
    notFound();
  }

  const base = getSiteUrl();
  const pageUrl = brandUrl(base, brand.key);
  const groups = brand.legacy ? [] : groupBrandProducts(brand.products);
  const items = brand.legacy
    ? legacyItems(brand, base)
    : groups.flatMap((group) => group.products.map((product) => ({
      name: product.displayName,
      url: merchantUrl(base, product.slug),
    })));

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: brand.heading,
    description: brand.description,
    url: pageUrl,
    isPartOf: { '@type': 'WebSite', name: 'PromoHorse', url: base },
    about: { '@type': 'Organization', name: brand.name },
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: items.map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: item.name,
        url: item.url,
      })),
    },
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '首頁', item: base },
        { '@type': 'ListItem', position: 2, name: brand.name, item: pageUrl },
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
        <span>{brand.name}</span>
      </nav>

      <h1 className="platform-title">{brand.heading}</h1>

      {brand.intro && <p className="platform-summary">{brand.intro}</p>}

      {brand.legacy ? (
        <section className="platform-related" aria-labelledby="brand-hub-list-title">
          <h2 id="brand-hub-list-title">{brand.name}的推薦頁面</h2>
          <ul>
            {brand.platforms.map((platform) => (
              <li key={platform.slug}>
                <Link href={platformPath(platform.slug)}>{platform.name}</Link>
                <span className="platform-related-count">{platform.label}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : groups.length === 0 ? (
        <p className="platform-summary">{brand.name}目前還沒有整理好的產品頁面。</p>
      ) : (
        groups.map((group) => (
          <section
            key={group.id}
            id={group.anchor}
            className="platform-related"
            aria-labelledby={`brand-${group.anchor}-title`}
          >
            <h2 id={`brand-${group.anchor}-title`}>{group.label}</h2>
            <ul>
              {group.products.map((product) => (
                <li key={product.slug}>
                  <Link href={platformPath(product.slug)}>{product.displayName}</Link>
                  <span className="platform-related-count">
                    {product.codeCount > 0 ? `${product.codeCount} 組可用` : '徵求中'}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </article>
  );
}
