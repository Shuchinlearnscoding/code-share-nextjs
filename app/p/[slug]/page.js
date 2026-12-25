import { cache } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getPlatformBySlug, listPlatformSlugs, listReferralPlatforms } from '@/lib/referralData';
import { loadMerchantPage, merchantRobots, merchantUrl, serializeJsonLd } from '@/lib/merchantPages';
import { brandPath, brandUrl, productTypeById } from '@/lib/brandPages';
import { loadPlatformBrand } from '@/lib/brandServer';
import { getPromoSql } from '@/lib/promoServer';
import { getMerchantActivePromoSummary } from '@/lib/promoData';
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

// One lookup per request, shared by generateMetadata and the page, so the
// robots tag and the rendered content always come from the same row. Errors
// are not caught (see loadMerchantPage): an outage is a 5xx, not a 404.
const loadPage = cache((slug) => loadMerchantPage(slug, { getPlatformBySlug }));

function describe(platform, verifiedContent) {
  if (platform.codeCount > 0) {
    return `取得可用的${platform.name}邀請碼／推薦碼，目前有 ${platform.codeCount} 組。${platform.activityDescription || ''}`.trim();
  }
  if (verifiedContent) {
    return `${platform.name}官方推薦活動：${verifiedContent.rewards.join('；')}（${verifiedContent.checkedAt} 確認）`;
  }
  return `我們正在徵求${platform.name}的邀請碼／推薦碼。有的話歡迎分享，讓其他人也用得到。`;
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const page = await loadPage(slug);

  if (!page) {
    return { title: '找不到平台', robots: { index: false } };
  }

  const { platform, verifiedContent, index } = page;
  const title = `${platform.name}邀請碼・推薦碼`;
  const description = describe(platform, verifiedContent);
  const url = merchantUrl(getSiteUrl(), platform.slug);

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: 'website',
      title: `${title} | PromoHorse`,
      description,
      url,
    },
    // Same decision the sitemap makes: codes, or verified official details.
    robots: merchantRobots(index),
  };
}

export default async function PlatformPage({ params }) {
  const { slug } = await params;
  const page = await loadPage(slug);

  if (!page) {
    notFound();
  }

  const { platform, verifiedContent } = page;
  const pageUrl = merchantUrl(getSiteUrl(), platform.slug);
  const base = getSiteUrl();
  // The published brand this page belongs to, if any. The built-in First Bank
  // page (before the brand migration) keeps its old back link only; brands
  // from the database also go into the breadcrumb.
  const brand = await loadPlatformBrand(platform.slug);
  const crumbBrand = brand && !brand.legacy ? brand : null;
  const crumbType = crumbBrand ? productTypeById(crumbBrand.productType) : null;

  let related = [];
  try {
    const all = await listReferralPlatforms();
    related = all
      .filter((p) => p.id !== platform.id && p.categoryName === platform.categoryName && p.codeCount > 0)
      .slice(0, 6);
  } catch {
    related = [];
  }

  let promoSummary = { count: 0, merchantSlug: null };
  try {
    promoSummary = await getMerchantActivePromoSummary(getPromoSql(), {
      platformId: platform.id,
      slug: platform.slug,
    });
  } catch {
    promoSummary = { count: 0, merchantSlug: null };
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: `${platform.name}邀請碼・推薦碼`,
    url: pageUrl,
    isPartOf: { '@type': 'WebSite', name: 'PromoHorse', url: getSiteUrl() },
    about: { '@type': 'Thing', name: platform.name },
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: crumbBrand
        ? [
          { '@type': 'ListItem', position: 1, name: '首頁', item: base },
          { '@type': 'ListItem', position: 2, name: crumbBrand.name, item: brandUrl(base, crumbBrand.key) },
          ...(crumbType
            ? [{ '@type': 'ListItem', position: 3, name: crumbType.label, item: `${brandUrl(base, crumbBrand.key)}#${crumbType.anchor}` }]
            : []),
          { '@type': 'ListItem', position: crumbType ? 4 : 3, name: platform.name },
        ]
        : [
          { '@type': 'ListItem', position: 1, name: '首頁', item: base },
          { '@type': 'ListItem', position: 2, name: platform.categoryName },
          { '@type': 'ListItem', position: 3, name: platform.name },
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
        {crumbBrand ? (
          <>
            <Link href={brandPath(crumbBrand.key)}>{crumbBrand.name}</Link>
            {crumbType && (
              <>
                <span aria-hidden="true"> / </span>
                <Link href={`${brandPath(crumbBrand.key)}#${crumbType.anchor}`}>{crumbType.label}</Link>
              </>
            )}
          </>
        ) : (
          <span>{platform.categoryName}</span>
        )}
      </nav>

      <h1 className="platform-title">{platform.name} 邀請碼・推薦碼</h1>

      <p className="platform-summary">
        {platform.codeCount > 0
          ? `目前有 ${platform.codeCount} 組可用的${platform.name}邀請碼。按下按鈕即可隨機取得一組，用不了的話可以回報，我們會自動下架。`
          : `我們還沒有${platform.name}的邀請碼。如果你手上有，歡迎分享給其他人。`}
      </p>

      {platform.activityDescription && (
        <p className="platform-activity">{platform.activityDescription}</p>
      )}

      {verifiedContent && (
        <section className="platform-official">
          <h2>{platform.name}官方推薦活動</h2>
          <h3>獎勵</h3>
          <ul>
            {verifiedContent.rewards.map((item) => <li key={item}>{item}</li>)}
          </ul>
          <h3>參加資格</h3>
          <ul>
            {verifiedContent.eligibility.map((item) => <li key={item}>{item}</li>)}
          </ul>
          <h3>參加步驟</h3>
          <ol>
            {verifiedContent.steps.map((item) => <li key={item}>{item}</li>)}
          </ol>
          {verifiedContent.redemptionWindow && (
            <>
              <h3>兌換期間</h3>
              <p>{verifiedContent.redemptionWindow}</p>
            </>
          )}
          <p className="platform-official-source">
            資料來源：
            <a href={verifiedContent.sourceUrl} target="_blank" rel="noopener noreferrer">
              {platform.name}官方說明
            </a>
            ，最後確認於 <time dateTime={verifiedContent.checkedAt}>{verifiedContent.checkedAt}</time>。
            活動內容以官方公告為準。
          </p>
        </section>
      )}

      <PlatformPageClient platform={platform} />

      {promoSummary.count > 0 && promoSummary.merchantSlug && (
        <p className="platform-promo-entry">
          {platform.name} 另有 {promoSummary.count} 筆商戶優惠碼，
          <Link href={`/promos#${encodeURIComponent(promoSummary.merchantSlug)}`}>
            查看優惠碼與條件 →
          </Link>
        </p>
      )}

      {brand && (
        <nav className="platform-related" aria-label="品牌總覽">
          <h2>更多{brand.name}推薦頁面</h2>
          <ul>
            <li>
              <Link href={brandPath(brand.key)}>{brand.heading}</Link>
            </li>
          </ul>
        </nav>
      )}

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
