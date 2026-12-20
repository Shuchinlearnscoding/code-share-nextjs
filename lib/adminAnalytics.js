import { neon } from '@neondatabase/serverless';
import { brandIndexable } from './brandPages.js';
import { getClosedCampaignCodeCounts } from './campaignData.js';
import { getVerifiedMerchantContent } from './verifiedMerchantContent.js';
import { merchantIndexDecision } from './merchantPages.js';
import { listPublishedBrands } from './brandData.js';

let sqlClient;

function getSql() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required for admin analytics');
  }
  sqlClient ??= neon(process.env.DATABASE_URL);
  return sqlClient;
}

export function countIndexableSeoPages({ platforms, brands }) {
  const platformCount = (platforms || []).filter((platform) =>
    merchantIndexDecision(platform, getVerifiedMerchantContent(platform.slug)).indexable
  ).length;
  const brandCount = (brands || []).filter(brandIndexable).length;
  return {
    platformCount,
    brandCount,
    total: 2 + platformCount + brandCount,
  };
}

export async function getAdminAnalytics(sql = getSql()) {
  const [catalog] = await sql`
    select
      count(*) filter (
        where ic.status = 'active'
          and ic.exhausted_at is null
          and (ic.expires_at is null or ic.expires_at > now())
      )::integer as available_code_count,
      count(*) filter (where ic.status = 'active')::integer as active_code_count,
      coalesce(sum(ic.report_count), 0)::integer as report_count,
      count(*) filter (where ic.status = 'reported')::integer as reported_code_count
    from invite_codes ic
    where ic.status <> 'deleted'
  `;

  const [uniqueInteractions] = await sql`
    select count(*)::integer as unique_interaction_count
    from invite_code_unique_users u
    join invite_codes ic on ic.id = u.invite_code_id
    where ic.status <> 'deleted'
  `;

  const [platformCounts] = await sql`
    select
      count(*) filter (where status = 'active')::integer as active_platform_count,
      count(*) filter (where status in ('active', 'wanted'))::integer as public_platform_count
    from referral_platforms
  `;

  const [campaignCounts] = await sql`
    select count(*)::integer as active_campaign_count
    from referral_campaigns
    where status = 'active'
      and (starts_at is null or starts_at <= now())
      and (ends_at is null or ends_at > now())
  `;

  const publicPlatforms = await sql`
    select p.id
    from referral_platforms p
    where p.status in ('active', 'wanted')
  `;
  const closedCounts = await getClosedCampaignCodeCounts(
    sql,
    publicPlatforms.map((row) => row.id),
    { liveOnly: true },
  );
  const availableCodeCount = Math.max(
    0,
    (catalog?.available_code_count ?? 0) - [...closedCounts.values()].reduce((sum, count) => sum + count, 0),
  );

  const platformRows = await sql`
    select p.id, p.slug, p.status, p.updated_at, coalesce(live.code_count, 0) as code_count
    from referral_platforms p
    left join lateral (
      select count(*)::integer as code_count
      from invite_codes ic
      where ic.platform_id = p.id and ic.status = 'active'
        and ic.exhausted_at is null
        and (ic.expires_at is null or ic.expires_at > now())
    ) live on true
    where p.status in ('active', 'wanted')
  `;
  const closedByPlatform = await getClosedCampaignCodeCounts(
    sql,
    platformRows.map((row) => row.id),
    { liveOnly: true },
  );
  const platforms = platformRows.map((row) => ({
    ...row,
    codeCount: Math.max(0, (row.code_count ?? 0) - (closedByPlatform.get(row.id) ?? 0)),
  }));

  let brands = [];
  try {
    brands = await listPublishedBrands(sql);
  } catch (error) {
    // The brand migration may not have run yet. Keep the dashboard usable and
    // count only the known static/merchant pages.
    if (error?.code !== '42P01' && error?.code !== '42703') throw error;
  }
  const seo = countIndexableSeoPages({ platforms, brands });

  return {
    availableCodeCount,
    activeCodeCount: catalog?.active_code_count ?? 0,
    reportCount: catalog?.report_count ?? 0,
    reportedCodeCount: catalog?.reported_code_count ?? 0,
    uniqueInteractionCount: uniqueInteractions?.unique_interaction_count ?? 0,
    activePlatformCount: platformCounts?.active_platform_count ?? 0,
    publicPlatformCount: platformCounts?.public_platform_count ?? 0,
    activeCampaignCount: campaignCounts?.active_campaign_count ?? 0,
    seo,
  };
}
