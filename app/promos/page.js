import { cache } from 'react';
import { getPromoSql } from '@/lib/promoServer';
import { listActivePromoCodes } from '@/lib/promoData';
import { promoRobots } from '@/lib/promoValidation';
import { serializeJsonLd } from '@/lib/merchantPages';
import { getSiteUrl } from '@/lib/siteUrl';
import PromosClient from './PromosClient';
import './promos.css';

export const dynamic = 'force-dynamic';

const PAGE_TITLE = '商戶優惠碼整理';
const PAGE_DESCRIPTION =
  '整理各家商戶公開優惠碼、使用條件與台灣時間到期日，點選按鈕即可複製使用。';

const loadActivePromos = cache(async () => {
  const now = new Date();
  const promos = await listActivePromoCodes(getPromoSql(), { now });
  return { promos, nowIso: now.toISOString() };
});

export async function generateMetadata() {
  const { promos } = await loadActivePromos();
  const base = getSiteUrl();
  const url = `${base}/promos`;

  return {
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    alternates: { canonical: url },
    openGraph: {
      type: 'website',
      title: `${PAGE_TITLE} | PromoHorse`,
      description: PAGE_DESCRIPTION,
      url,
    },
    robots: promoRobots(promos.length > 0),
  };
}

export default async function PromosPage({ searchParams }) {
  const [{ promos, nowIso }, resolvedSearchParams] = await Promise.all([
    loadActivePromos(),
    Promise.resolve(searchParams),
  ]);

  const base = getSiteUrl();
  const pageUrl = `${base}/promos`;
  const initialMerchant =
    typeof resolvedSearchParams?.merchant === 'string'
      ? resolvedSearchParams.merchant.trim().toLowerCase()
      : '';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    url: pageUrl,
    isPartOf: { '@type': 'WebSite', name: 'PromoHorse', url: base },
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '首頁', item: base },
        { '@type': 'ListItem', position: 2, name: '優惠碼', item: pageUrl },
      ],
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <PromosClient
        initialPromos={promos}
        serverNowIso={nowIso}
        initialMerchant={initialMerchant}
      />
    </>
  );
}
