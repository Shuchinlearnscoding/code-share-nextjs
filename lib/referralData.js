import { randomUUID } from 'crypto';
import { neon } from '@neondatabase/serverless';
import { validateInviteValue } from './inviteCodeFormat.js';
import { notifyUsers } from './notifications.js';
import { recordUniqueInteraction } from './codeInteractions.js';
import { pickCandidate } from './codeAvailability.js';
import {
  getClosedCampaignCodeCounts,
  getEffectiveCampaign,
  hasAnyCampaign,
  isMissingCampaignSchema,
} from './campaignData.js';

const MAX_CODES_PER_PLATFORM = 2;

// Codes taken down by reports keep status 'reported' (see the invite_codes
// status check constraint), which is excluded from matching like any non-active
// status, so suspension needs no extra filter in the match query.
const SUSPENDED_STATUS = 'reported';

let sqlClient;

function getSql() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required for referral data queries');
  }

  if (!sqlClient) {
    sqlClient = neon(process.env.DATABASE_URL);
  }

  return sqlClient;
}

function publicCategory(row) {
  return {
    id: row.id,
    name: row.name,
    sortOrder: row.sort_order,
  };
}

function publicPlatform(row) {
  return {
    id: row.id,
    categoryId: row.category_id,
    categoryName: row.category_name || '',
    name: row.name,
    slug: row.slug,
    brandName: row.brand_name || null,
    brandDisplayName: row.brand_display_name || null,
    productType: row.product_type || null,
    activityDescription: row.activity_description,
    status: row.status,
    isPopular: row.is_popular,
    codeCount: row.code_count,
    acceptsPlainCode: row.accepts_plain_code,
    acceptsReferralUrl: row.accepts_referral_url,
    codePattern: row.code_pattern || null,
    codeExample: row.code_example || null,
    codeHint: row.code_hint || null,
    iconUrl: row.icon_url || null,
  };
}

function publicInviteCode(row) {
  return {
    id: row.id,
    platformId: row.platform_id,
    platformName: row.platform_name || '',
    categoryId: row.category_id,
    categoryName: row.category_name || '',
    code: row.code,
    referralUrl: row.referral_url,
    displayType: row.display_type,
    activityDescription: row.activity_description || row.platform_activity_description || null,
    verificationStatus: row.verification_status,
    usageCount: row.usage_count,
    reportCount: row.report_count,
    // Owner-declared; see lib/codeAvailability.js.
    useLimit: row.use_limit ?? null,
  };
}

export async function getReferralMetadata() {
  const sql = getSql();
  const [counts] = await sql`
    select
      (select count(*)::integer from referral_categories) as categories,
      (select count(*)::integer from referral_platforms) as platforms,
      (select count(*)::integer from referral_platforms where status = 'active') as active_platforms,
      (select count(*)::integer from referral_platforms where status = 'wanted') as wanted_platforms,
      (select count(*)::integer from invite_codes) as invite_codes,
      (select count(*)::integer from invite_codes where referral_url is not null) as referral_url_records,
      (select count(*)::integer from invite_codes where code is not null and referral_url is null) as plain_code_records,
      (select count(*)::integer from referral_review_issues) as review_issues
  `;

  return {
    source: 'neon-postgres',
    counts: {
      categories: counts.categories,
      platforms: counts.platforms,
      activePlatforms: counts.active_platforms,
      wantedPlatforms: counts.wanted_platforms,
      inviteCodes: counts.invite_codes,
      referralUrlRecords: counts.referral_url_records,
      plainCodeRecords: counts.plain_code_records,
      reviewIssues: counts.review_issues,
    },
  };
}

export async function listReferralCategories() {
  const sql = getSql();
  const rows = await sql`
    select id, name, sort_order
    from referral_categories
    order by sort_order asc
  `;

  return rows.map(publicCategory);
}

function subtractClosedCampaignCounts(rows, counts) {
  return rows.map((row) => ({
    ...row,
    code_count: Math.max(0, row.code_count - (counts.get(row.id) || 0)),
  }));
}

export async function listReferralPlatforms({ includeWanted = false, popularOnly = false } = {}) {
  const sql = getSql();
  // code_count is a denormalised column that nothing has ever maintained — it
  // is 0 for every platform — so count live. The homepage guard
  // "only show platforms that have codes" silently did nothing because of it.
  // Sorting uses an ICU Chinese collation: the old `collate "C"` is byte
  // order, which leaves Chinese platform names in no discernible order at all.
  // The status filter is also explicit now — `includeWanted or status=active`
  // meant includeWanted=true disabled the status check entirely, so a
  // 'rejected' or 'pending' platform would have leaked to the front end.
  const rows = await sql`
    select
      p.id,
      p.category_id,
      c.name as category_name,
      p.name,
      p.slug,
      b.name as brand_name,
      p.brand_display_name,
      p.product_type,
      p.activity_description,
      p.status,
      p.accepts_plain_code,
      p.accepts_referral_url,
      p.code_pattern,
      p.code_example,
      p.code_hint,
      p.is_popular,
      p.icon_url,
      coalesce(live.code_count, 0) as code_count
    from referral_platforms p
    join referral_categories c on c.id = p.category_id
    left join referral_brands b on b.id = p.brand_id
    left join lateral (
      select count(*)::integer as code_count
      from invite_codes ic
      where ic.platform_id = p.id and ic.status = 'active'
    ) live on true
    where p.status = any(
        case when ${includeWanted}::boolean
          then array['active', 'wanted']
          else array['active']
        end
      )
      and (not ${popularOnly}::boolean or p.is_popular = true)
    order by p.is_popular desc, p.category_id asc, p.name collate "zh-Hant-x-icu" asc
  `;

  const closedCounts = await getClosedCampaignCodeCounts(sql, rows.map((row) => row.id));
  return subtractClosedCampaignCounts(rows, closedCounts).map(publicPlatform);
}

export async function getPlatformBySlug(slug) {
  const sql = getSql();
  const [row] = await sql`
    select
      p.id, p.category_id, c.name as category_name, p.name, p.slug,
      p.activity_description, p.status, p.accepts_plain_code, p.accepts_referral_url,
      p.code_pattern, p.code_example, p.code_hint, p.is_popular, p.icon_url,
      coalesce(live.code_count, 0) as code_count
    from referral_platforms p
    join referral_categories c on c.id = p.category_id
    left join lateral (
      select count(*)::integer as code_count
      from invite_codes ic
      where ic.platform_id = p.id and ic.status = 'active'
        and ic.exhausted_at is null
        and (ic.expires_at is null or ic.expires_at > now())
    ) live on true
    where p.slug = ${slug} and p.status in ('active', 'wanted')
    limit 1
  `;

  if (!row) return null;
  const closedCounts = await getClosedCampaignCodeCounts(sql, [row.id], { liveOnly: true });
  return publicPlatform(subtractClosedCampaignCounts([row], closedCounts)[0]);
}

/**
 * Every platform a visitor is allowed to open, with what the sitemap needs to
 * apply the shared index policy (lib/merchantPages.js). The code count uses
 * the same live count as getPlatformBySlug() so both decide alike.
 */
export async function listPlatformSlugs() {
  const sql = getSql();
  const rows = await sql`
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
    order by p.slug asc
  `;

  const closedCounts = await getClosedCampaignCodeCounts(sql, rows.map((row) => row.id), { liveOnly: true });
  return subtractClosedCampaignCounts(rows, closedCounts).map((row) => ({
    slug: row.slug,
    status: row.status,
    updatedAt: row.updated_at,
    codeCount: row.code_count,
  }));
}

export async function findReferralPlatform({ platformId, query, exact = false }) {
  const sql = getSql();
  const searchTerm = String(query || '').trim().toLowerCase();

  if (platformId) {
    const [platform] = await sql`
      select *
      from referral_platforms
      where id = ${platformId}
      limit 1
    `;
    return platform || null;
  }

  if (!searchTerm) {
    return null;
  }

  if (exact) {
    const [exactMatch] = await sql`
      select *
      from referral_platforms
      where lower(name) = ${searchTerm}
      limit 1
    `;
    return exactMatch || null;
  }

  const [platform] = await sql`
    select *
    from referral_platforms
    where lower(name) = ${searchTerm}
       or lower(name) like ${`%${searchTerm}%`}
    order by case when lower(name) = ${searchTerm} then 0 else 1 end, name collate "zh-Hant-x-icu" asc
    limit 1
  `;

  return platform || null;
}

function activeCampaignCondition(sql, campaignId) {
  return sql`
    (
      ${campaignId} is null
      or exists (
        select 1
        from referral_campaigns campaign
        where campaign.id = ${campaignId}
          and campaign.status = 'active'
          and (campaign.starts_at is null or campaign.starts_at <= now())
          and (campaign.ends_at is null or campaign.ends_at > now())
      )
    )
  `;
}

async function queryMatchCandidates(sql, {
  platformId,
  searchTerm,
  excludeIds,
  viewerUserId,
  includeCampaigns,
}) {
  const campaignCodeCondition = includeCampaigns
    ? activeCampaignCondition(sql, sql`ic.campaign_id`)
    : sql`true`;
  const campaignPlatformCodeCondition = includeCampaigns
    ? activeCampaignCondition(sql, sql`platform_code.campaign_id`)
    : sql`true`;

  return sql`
    with selected_platform as (
      select p.*
      from referral_platforms p
      where (
        (${platformId}::text is not null and p.id = ${platformId})
        or (
          ${platformId}::text is null
          and ${searchTerm} <> ''
          and (
            lower(p.name) = ${searchTerm}
            or lower(p.name) like ${`%${searchTerm}%`}
          )
        )
        or (
          ${platformId}::text is null
          and ${searchTerm} = ''
          and p.status = 'active'
          and exists (
            select 1
            from invite_codes platform_code
            where platform_code.platform_id = p.id
              and platform_code.status = 'active'
              and platform_code.exhausted_at is null
              and (platform_code.expires_at is null or platform_code.expires_at > now())
              and ${campaignPlatformCodeCondition}
              and (
                ${viewerUserId}::text is null
                or not exists (
                  select 1
                  from invite_code_reports r
                  where r.invite_code_id = platform_code.id
                    and r.reporter_user_id = ${viewerUserId}
                )
              )
          )
        )
      )
      order by
        case when ${searchTerm} <> '' and lower(p.name) = ${searchTerm} then 0 else 1 end,
        case when ${searchTerm} = '' then random() else 0 end,
        p.name collate "zh-Hant-x-icu" asc
      limit 1
    )
    select
      ic.id,
      ic.platform_id,
      p.name as platform_name,
      ic.category_id,
      c.name as category_name,
      ic.code,
      ic.referral_url,
      ic.display_type,
      ic.activity_description,
      p.activity_description as platform_activity_description,
      ic.verification_status,
      ic.usage_count,
      ic.report_count,
      ic.use_limit,
      ic.exhausted_at,
      ic.expires_at,
      greatest(coalesce(contribution.platforms, 1), 1) as weight,
      coalesce(tries.attempt_count, 0) as attempt_count,
      coalesce(tries.viewer_tried, false) as viewer_tried
    from invite_codes ic
    join selected_platform p on p.id = ic.platform_id
    join referral_categories c on c.id = ic.category_id
    left join lateral (
      select count(distinct owned.platform_id)::integer as platforms
      from invite_codes owned
      where ic.user_id is not null
        and owned.user_id = ic.user_id
        and owned.status = 'active'
    ) contribution on true
    left join lateral (
      select count(*)::integer as attempt_count,
             bool_or(u.actor_user_id = ${viewerUserId}::text) as viewer_tried
      from invite_code_unique_users u
      where u.invite_code_id = ic.id
    ) tries on true
    where p.status = 'active'
      and ic.status = 'active'
      and ic.exhausted_at is null
      and (ic.expires_at is null or ic.expires_at > now())
      and (cardinality(${excludeIds}::text[]) = 0 or ic.id <> all(${excludeIds}::text[]))
      and (
        ${viewerUserId}::text is null
        or not exists (
          select 1
          from invite_code_reports r
          where r.invite_code_id = ic.id
            and r.reporter_user_id = ${viewerUserId}
        )
      )
      and ${campaignCodeCondition}
  `;
}

export async function matchReferralCode({
  platformId,
  query,
  excludeIds = [],
  viewerUserId = null,
} = {}) {
  const sql = getSql();
  const excluded = Array.isArray(excludeIds) ? excludeIds : [];
  const viewer = viewerUserId || null;
  const searchTerm = String(query || '').trim().toLowerCase();

  // A non-empty exclude list means the visitor pressed "try another" (or
  // reported the last code): then codes they already copied or opened are
  // skipped as well.
  const tryAnother = excluded.length > 0;

  // Weighted pick: a code's chance rises with how many different platforms its
  // owner has contributed to. Seed codes have no owner and get weight 1. The
  // query only drops what must never be served (inactive, expired, marked used
  // up, reported by this viewer, excluded, or in a closed campaign; pickCandidate()
  // then prefers codes with no known attempt over limited ones that may already
  // be claimed.
  let candidates;
  try {
    candidates = await queryMatchCandidates(sql, {
      platformId: platformId || null,
      searchTerm,
      excludeIds: excluded,
      viewerUserId: viewer,
      includeCampaigns: true,
    });
  } catch (error) {
    if (!isMissingCampaignSchema(error)) throw error;
    candidates = await queryMatchCandidates(sql, {
      platformId: platformId || null,
      searchTerm,
      excludeIds: excluded,
      viewerUserId: viewer,
      includeCampaigns: false,
    });
  }

  const picked = pickCandidate(candidates, { excludeIds: excluded, tryAnother });
  if (!picked) return null;

  // possiblyClaimed: the owner limited this code and as many people as the
  // limit have already copied or opened it. Nobody has confirmed a
  // redemption; the UI says so rather than presenting it as a fresh code.
  return { ...publicInviteCode(picked.row), possiblyClaimed: picked.possiblyClaimed };
}

export async function getUserReferralStats(userId) {
  const sql = getSql();
  // unique_user_count sums per-code counts, so one person who used two of
  // this owner's codes counts twice — once per code, which is what the
  // per-code cards show as well.
  const [row] = await sql`
    select
      count(*)::integer as code_count,
      coalesce(sum(usage_count), 0)::integer as usage_count,
      (
        select count(*)::integer
        from invite_code_unique_users u
        join invite_codes owned on owned.id = u.invite_code_id
        where owned.user_id = ${userId} and owned.status <> 'deleted'
      ) as unique_user_count,
      coalesce(sum(report_count), 0)::integer as report_count,
      count(distinct platform_id)::integer as platform_count
    from invite_codes
    where user_id = ${userId}
      and status <> 'deleted'
  `;

  return {
    codeCount: row?.code_count ?? 0,
    // Legacy raw click counter (anonymous clicks, retries and the owner's own
    // clicks included). Kept for compatibility; owner UI shows uniqueUserCount.
    usageCount: row?.usage_count ?? 0,
    uniqueUserCount: row?.unique_user_count ?? 0,
    reportCount: row?.report_count ?? 0,
    platformCount: row?.platform_count ?? 0,
  };
}

function publicUserInviteCode(row) {
  return {
    id: row.id,
    platformId: row.platform_id,
    platform: row.platform_name,
    platformStatus: row.platform_status || 'active',
    platformReviewNote: row.platform_review_note || null,
    platformIconUrl: row.platform_icon_url || null,
    code: row.code,
    referralUrl: row.referral_url,
    displayType: row.display_type,
    activityDescription: row.activity_description || null,
    status: row.status,
    // Legacy raw click counter; see getUserReferralStats.
    usageCount: row.usage_count,
    // Distinct signed-in non-owner visitors. Only the count and the latest
    // time are exposed — never who they were.
    uniqueUserCount: row.unique_user_count ?? 0,
    lastUniqueUserAt: row.last_unique_user_at ?? null,
    reportCount: row.report_count,
    reports: Array.isArray(row.reports) ? row.reports : [],
    lastUsedAt: row.last_used_at,
    expiresAt: row.expires_at,
    useLimit: row.use_limit ?? null,
    exhaustedAt: row.exhausted_at ?? null,
    createdAt: row.created_at,
  };
}

export async function listUserInviteCodes(userId) {
  const sql = getSql();
  const rows = await sql`
    select
      ic.id, ic.platform_id, p.name as platform_name, ic.code, ic.referral_url,
      p.status as platform_status, p.review_note as platform_review_note, p.icon_url as platform_icon_url,
      ic.display_type, ic.activity_description, ic.status, ic.usage_count, ic.report_count,
      ic.last_used_at, ic.expires_at, ic.created_at, ic.use_limit, ic.exhausted_at,
      coalesce(rep.reports, '[]'::json) as reports,
      coalesce(uu.unique_user_count, 0) as unique_user_count,
      uu.last_unique_user_at
    from invite_codes ic
    join referral_platforms p on p.id = ic.platform_id
    left join lateral (
      select count(*)::integer as unique_user_count,
             max(u.first_interacted_at) as last_unique_user_at
      from invite_code_unique_users u
      where u.invite_code_id = ic.id
    ) uu on true
    left join lateral (
      select json_agg(
               json_build_object('reason', r.reason, 'reportedAt', r.created_at)
               order by r.created_at desc
             ) as reports
      from invite_code_reports r
      where r.invite_code_id = ic.id
    ) rep on true
    where ic.user_id = ${userId} and ic.status <> 'deleted'
    order by ic.created_at desc
  `;

  return rows.map(publicUserInviteCode);
}

export async function setUserInviteCodeStatus(userId, codeId, status) {
  if (!['active', 'inactive'].includes(status)) {
    throw new Error('invalid status');
  }

  const sql = getSql();
  const [row] = await sql`
    with updated as (
      update invite_codes
      set status = ${status}, updated_at = now()
      where id = ${codeId} and user_id = ${userId} and status <> 'deleted'
      returning *
    )
    select updated.*, p.name as platform_name,
      p.status as platform_status, p.review_note as platform_review_note, p.icon_url as platform_icon_url,
      coalesce(
        (select json_agg(
                  json_build_object('reason', r.reason, 'reportedAt', r.created_at)
                  order by r.created_at desc
                )
         from invite_code_reports r
         where r.invite_code_id = updated.id),
        '[]'::json
      ) as reports,
      (select count(*)::integer from invite_code_unique_users u
       where u.invite_code_id = updated.id) as unique_user_count,
      (select max(u.first_interacted_at) from invite_code_unique_users u
       where u.invite_code_id = updated.id) as last_unique_user_at
    from updated
    join referral_platforms p on p.id = updated.platform_id
  `;

  return row ? publicUserInviteCode(row) : null;
}

/**
 * Owner says the code is used up (or takes that back). This is the only thing
 * that makes a code "known exhausted"; visitors copying it never does.
 */
export async function setUserInviteCodeExhausted(userId, codeId, exhausted) {
  const sql = getSql();
  const [row] = await sql`
    with updated as (
      update invite_codes
      set exhausted_at = case when ${Boolean(exhausted)}::boolean
                              then coalesce(exhausted_at, now()) else null end,
          updated_at = now()
      where id = ${codeId} and user_id = ${userId} and status <> 'deleted'
      returning *
    )
    select updated.*, p.name as platform_name,
      p.status as platform_status, p.review_note as platform_review_note, p.icon_url as platform_icon_url,
      coalesce(
        (select json_agg(
                  json_build_object('reason', r.reason, 'reportedAt', r.created_at)
                  order by r.created_at desc
                )
         from invite_code_reports r
         where r.invite_code_id = updated.id),
        '[]'::json
      ) as reports,
      (select count(*)::integer from invite_code_unique_users u
       where u.invite_code_id = updated.id) as unique_user_count,
      (select max(u.first_interacted_at) from invite_code_unique_users u
       where u.invite_code_id = updated.id) as last_unique_user_at
    from updated
    join referral_platforms p on p.id = updated.platform_id
  `;

  return row ? publicUserInviteCode(row) : null;
}

// `useLimit` undefined leaves the stored limit alone; null clears it.
export async function updateUserInviteCode(userId, codeId, {
  value,
  expiresAt,
  activityDescription,
  useLimit,
}, sql = getSql()) {

  const [current] = await sql`
    select ic.id, ic.platform_id, p.name as platform_name, p.slug as platform_slug,
      ic.campaign_id, p.accepts_plain_code, p.accepts_referral_url, p.code_pattern
    from invite_codes ic
    join referral_platforms p on p.id = ic.platform_id
    where ic.id = ${codeId} and ic.user_id = ${userId} and ic.status <> 'deleted'
    limit 1
  `;

  if (!current) return null;

  let acceptsPlainCode = current.accepts_plain_code;
  let acceptsReferralUrl = current.accepts_referral_url;
  if (current.campaign_id) {
    const [campaign] = await sql`
      select input_policy from referral_campaigns
      where id = ${current.campaign_id} and product_id = ${current.platform_id}
    `;
    if (!campaign) return { error: 'campaign_not_found' };
    acceptsPlainCode = campaign.input_policy === 'code_only' || campaign.input_policy === 'either';
    acceptsReferralUrl = campaign.input_policy === 'url_only' || campaign.input_policy === 'either';
  }

  const parsed = validateInviteValue(
    {
      name: current.platform_name,
      slug: current.platform_slug,
      acceptsPlainCode,
      acceptsReferralUrl,
      codePattern: current.code_pattern,
    },
    value,
  );

  if (parsed.error) {
    return { error: 'invalid_value', detail: parsed.error };
  }

  // A link-only record has no code, so the unique index on code cannot catch
  // the same link being saved twice; check it here.
  if (parsed.referralUrl && !parsed.code) {
    const [same] = current.campaign_id
      ? await sql`
          select id from invite_codes
          where user_id = ${userId} and campaign_id = ${current.campaign_id}
            and referral_url = ${parsed.referralUrl} and id <> ${codeId}
            and status <> 'deleted'
          limit 1
        `
      : await sql`
          select id from invite_codes
          where user_id = ${userId} and platform_id = ${current.platform_id}
            and campaign_id is null and referral_url = ${parsed.referralUrl}
            and id <> ${codeId} and status <> 'deleted'
          limit 1
        `;
    if (same) return { error: 'duplicate_code' };
  }

  let row;
  try {
    [row] = await sql`
      with updated as (
        update invite_codes
        set code = ${parsed.code},
            referral_url = ${parsed.referralUrl},
            display_type = ${parsed.displayType},
            expires_at = ${expiresAt ?? null},
            activity_description = ${activityDescription ?? null},
            use_limit = case when ${useLimit === undefined}::boolean then use_limit
                             else ${useLimit ?? null}::integer end,
            updated_at = now()
        where id = ${codeId} and user_id = ${userId} and status <> 'deleted'
        returning *
      )
      select updated.*, p.name as platform_name,
        p.status as platform_status, p.review_note as platform_review_note, p.icon_url as platform_icon_url,
        coalesce(
          (select json_agg(
                    json_build_object('reason', r.reason, 'reportedAt', r.created_at)
                    order by r.created_at desc
                  )
           from invite_code_reports r
           where r.invite_code_id = updated.id),
          '[]'::json
        ) as reports,
        (select count(*)::integer from invite_code_unique_users u
         where u.invite_code_id = updated.id) as unique_user_count,
        (select max(u.first_interacted_at) from invite_code_unique_users u
         where u.invite_code_id = updated.id) as last_unique_user_at
      from updated
      join referral_platforms p on p.id = updated.platform_id
    `;
  } catch (error) {
    // Editing a code into one the user already has on the same platform.
    if (String(error?.message || '').includes('invite_codes_owner_platform_code_uniq')
      || String(error?.message || '').includes('invite_codes_owner_campaign_code_uniq')
      || String(error?.message || '').includes('invite_codes_owner_campaign_url_uniq')) {
      return { error: 'duplicate_code' };
    }
    if (error?.code === '23514'
      && String(error?.message || '').includes('campaign is not effective for this product')) {
      return { error: 'campaign_not_found' };
    }
    throw error;
  }

  return row ? { inviteCode: publicUserInviteCode(row) } : null;
}

export async function softDeleteUserInviteCode(userId, codeId) {
  const sql = getSql();
  const [row] = await sql`
    update invite_codes
    set status = 'deleted', updated_at = now()
    where id = ${codeId} and user_id = ${userId} and status <> 'deleted'
    returning id
  `;

  return Boolean(row);
}

/** Collapse whitespace so "Line  Bank " and "Line Bank" are one request. */
export function normalisePlatformName(name) {
  return String(name || '').trim().replace(/\s+/g, ' ');
}

/**
 * A typed-in platform name, matched exactly (the old LIKE '%name%' meant
 * typing "Line" attached the code to "LINEBANK 信用卡") against platform names
 * first and then against aliases recorded when admins merged a typo.
 */
async function resolveRequestedPlatform(sql, name) {
  const key = name.toLowerCase();

  const [byName] = await sql`
    select *
    from referral_platforms
    where lower(name) = ${key}
      and status in ('active', 'wanted', 'pending', 'rejected', 'inactive')
    order by case status
      when 'active' then 0 when 'wanted' then 1 when 'pending' then 2
      when 'inactive' then 3 else 4 end
    limit 1
  `;
  if (byName) return byName;

  const [byAlias] = await sql`
    select p.*
    from referral_platform_aliases a
    join referral_platforms p on p.id = a.platform_id
    where a.alias = ${key}
    limit 1
  `;
  return byAlias || null;
}

function newPlatformId() {
  return randomUUID().replace(/-/g, '').slice(0, 16);
}

async function createPendingPlatform(sql, name, userId) {
  const id = newPlatformId();
  await sql`
    insert into referral_platforms (id, category_id, name, slug, status, requested_by)
    values (${id}, 'uncategorized', ${name}, ${`pending-${id}`}, 'pending', ${userId})
    on conflict (lower(name)) where status = 'pending' do nothing
  `;
  // Someone else may have requested the same name a moment earlier.
  const [row] = await sql`
    select * from referral_platforms
    where lower(name) = ${name.toLowerCase()} and status = 'pending'
    limit 1
  `;
  return row || null;
}

const MAX_PENDING_REQUESTS_PER_USER = 5;
const MAX_PLATFORM_NAME_LENGTH = 60;

export async function createUserInviteCode(userId, {
  platformId,
  platformName,
  value,
  expiresAt,
  activityDescription,
  useLimit = null,
  campaignId = null,
}, sql = getSql()) {
  if (campaignId && !platformId) return { error: 'campaign_not_found' };
  let platform = null;

  if (platformId) {
    const [foundPlatform] = await sql`
      select * from referral_platforms where id = ${platformId} limit 1
    `;
    platform = foundPlatform || null;
    if (!platform || !['active', 'wanted', 'pending'].includes(platform.status)) {
      return { error: 'platform_not_found' };
    }
  } else {
    const name = normalisePlatformName(platformName);
    if (!name) return { error: 'platform_not_found' };
    if (name.length > MAX_PLATFORM_NAME_LENGTH) return { error: 'platform_name_too_long' };

    platform = await resolveRequestedPlatform(sql, name);

    if (platform?.status === 'rejected') {
      return { error: 'platform_rejected', platformName: platform.name, reason: platform.review_note || null };
    }
    if (platform?.status === 'inactive') {
      return { error: 'platform_inactive', platformName: platform.name };
    }

    if (!platform) {
      // A new name: check the value before creating anything, so a typo in the
      // code does not leave an empty pending platform behind. A pending
      // platform has no rules yet, so both codes and URLs are accepted.
      const precheck = validateInviteValue({}, value);
      if (precheck.error) {
        return { error: 'invalid_value', detail: precheck.error };
      }

      const [{ count }] = await sql`
        select count(*)::integer as count
        from referral_platforms
        where requested_by = ${userId} and status = 'pending'
      `;
      if (count >= MAX_PENDING_REQUESTS_PER_USER) {
        return { error: 'too_many_requests', limit: MAX_PENDING_REQUESTS_PER_USER };
      }

      platform = await createPendingPlatform(sql, name, userId);
      if (!platform) return { error: 'platform_not_found' };
    }
  }

  let campaign = null;
  if (campaignId) {
    if (!platformId) return { error: 'campaign_not_found' };
    campaign = await getEffectiveCampaign(sql, campaignId, platform.id);
    if (!campaign) return { error: 'campaign_not_found' };
  } else if (await hasAnyCampaign(sql, platform.id)) {
    return { error: 'campaign_required' };
  }

  const validationPlatform = campaign
    ? {
        ...platform,
        accepts_plain_code: campaign.inputPolicy === 'code_only' || campaign.inputPolicy === 'either',
        accepts_referral_url: campaign.inputPolicy === 'url_only' || campaign.inputPolicy === 'either',
      }
    : platform;
  const parsed = validateInviteValue(
    {
      name: platform.name,
      slug: platform.slug,
      acceptsPlainCode: validationPlatform.accepts_plain_code,
      acceptsReferralUrl: validationPlatform.accepts_referral_url,
      codePattern: validationPlatform.code_pattern,
    },
    value,
  );

  if (parsed.error) {
    return { error: 'invalid_value', detail: parsed.error, platform: publicPlatform(platform) };
  }

  const id = randomUUID();

  let row;
  try {
    if (campaign) {
      [row] = await sql`
        insert into invite_codes (
          id, platform_id, category_id, user_id, code, referral_url, display_type, status,
          source_type, expires_at, activity_description, use_limit, campaign_id
        )
        select
          ${id}, ${platform.id}, ${platform.category_id}, ${userId}, ${parsed.code},
          ${parsed.referralUrl}, ${parsed.displayType}, 'active',
          'user_submitted', ${expiresAt ?? null}, ${activityDescription ?? null},
          ${useLimit}::integer, ${campaign.id}
        where not exists (
          select 1
          from invite_codes same
          where same.user_id = ${userId}
            and same.campaign_id = ${campaign.id}
            and ${parsed.referralUrl}::text is not null
            and same.referral_url = ${parsed.referralUrl}
            and same.status <> 'deleted'
        )
        on conflict do nothing
        returning *
      `;
    } else {
      // The campaign trigger owns campaign quotas; legacy rows retain the
      // original product-scoped limit, excluding campaign contributions.
      [row] = await sql`
        insert into invite_codes (
          id, platform_id, category_id, user_id, code, referral_url, display_type, status,
          source_type, expires_at, activity_description, use_limit, campaign_id
        )
        select
          ${id}, ${platform.id}, ${platform.category_id}, ${userId}, ${parsed.code},
          ${parsed.referralUrl}, ${parsed.displayType}, 'active',
          'user_submitted', ${expiresAt ?? null}, ${activityDescription ?? null},
          ${useLimit}::integer, null
        where (
          select count(*)
          from invite_codes
          where user_id = ${userId}
            and platform_id = ${platform.id}
            and campaign_id is null
            and status <> 'deleted'
        ) < ${MAX_CODES_PER_PLATFORM}
        and not exists (
          select 1
          from invite_codes same
          where same.user_id = ${userId}
            and same.platform_id = ${platform.id}
            and same.campaign_id is null
            and ${parsed.referralUrl}::text is not null
            and same.referral_url = ${parsed.referralUrl}
            and same.status <> 'deleted'
        )
        on conflict do nothing
        returning *
      `;
    }
  } catch (error) {
    if (error?.constraint === 'referral_campaign_contribution_limit'
      || String(error?.message || '').includes('referral_campaign_contribution_limit')) {
      return { error: 'limit_reached', limit: campaign.maxContributionsPerUser };
    }
    if (error?.code === '23514'
      && String(error?.message || '').includes('campaign is not effective for this product')) {
      return { error: 'campaign_not_found' };
    }
    throw error;
  }

  if (!row) {
    // Nothing inserted: either the code is already there, or the limit is full.
    const [existing] = campaign
      ? await sql`
          select id from invite_codes
          where user_id = ${userId} and campaign_id = ${campaign.id}
            and (
              (${parsed.code}::text is not null and code = ${parsed.code})
              or (${parsed.referralUrl}::text is not null and referral_url = ${parsed.referralUrl})
            )
            and status <> 'deleted'
          limit 1
        `
      : await sql`
          select id from invite_codes
          where user_id = ${userId} and platform_id = ${platform.id} and campaign_id is null
            and (
              (${parsed.code}::text is not null and code = ${parsed.code})
              or (${parsed.referralUrl}::text is not null and referral_url = ${parsed.referralUrl})
            )
            and status <> 'deleted'
          limit 1
        `;

    return {
      error: existing ? 'duplicate_code' : 'limit_reached',
      limit: campaign?.maxContributionsPerUser ?? MAX_CODES_PER_PLATFORM,
    };
  }

  return {
    pendingReview: platform.status === 'pending',
    inviteCode: publicUserInviteCode({
      ...row,
      platform_name: platform.name,
      platform_status: platform.status,
      platform_review_note: platform.review_note,
      platform_icon_url: platform.icon_url,
      reports: [],
    }),
  };
}

export async function getReferralReviewSummary() {
  const sql = getSql();
  const rows = await sql`
    select issue_type, count(*)::integer as count
    from referral_review_issues
    group by issue_type
  `;

  return {
    total: rows.reduce((sum, row) => sum + row.count, 0),
    byType: rows.reduce((acc, row) => {
      acc[row.issue_type] = row.count;
      return acc;
    }, {}),
  };
}

export async function hasUserReportedCode(userId, inviteCodeId) {
  const sql = getSql();
  const [row] = await sql`
    select 1
    from invite_code_reports
    where invite_code_id = ${inviteCodeId} and reporter_user_id = ${userId}
    limit 1
  `;

  return Boolean(row);
}

/**
 * Record one report from one logged-in user against one invite code.
 *
 * The unique (invite_code_id, reporter_user_id) constraint is what makes the
 * count meaningful: `on conflict do nothing` turns a double submit into
 * 'already_reported' instead of a second vote. Once the number of distinct
 * reporters reaches `threshold` (the admin-controlled setting) the code is
 * taken down automatically (status -> 'reported'), which removes it from
 * matching.
 */
export async function reportInviteCode({ inviteCodeId, reporterUserId, reason, threshold }) {
  const sql = getSql();

  const [code] = await sql`
    select ic.id, ic.user_id, ic.status, p.name as platform_name
    from invite_codes ic
    join referral_platforms p on p.id = ic.platform_id
    where ic.id = ${inviteCodeId} and ic.status <> 'deleted'
    limit 1
  `;

  if (!code) {
    return { error: 'code_not_found' };
  }

  if (code.user_id && code.user_id === reporterUserId) {
    return { error: 'own_code' };
  }

  const suspendAt = Number.isFinite(threshold) && threshold > 0 ? threshold : 3;
  const trimmedReason = String(reason || '').trim().slice(0, 500) || null;

  const inserted = await sql`
    insert into invite_code_reports (invite_code_id, reporter_user_id, reason)
    values (${inviteCodeId}, ${reporterUserId}, ${trimmedReason})
    on conflict (invite_code_id, reporter_user_id) do nothing
    returning id
  `;

  if (inserted.length === 0) {
    return { error: 'already_reported' };
  }

  // Recount from the table rather than incrementing, so report_count can never
  // drift away from the rows it is meant to summarise.
  const [row] = await sql`
    with counted as (
      select count(*)::integer as count
      from invite_code_reports
      where invite_code_id = ${inviteCodeId}
    )
    update invite_codes ic
    set report_count = counted.count,
        status = case
          when counted.count >= ${suspendAt} and ic.status = 'active'
            then ${SUSPENDED_STATUS}
          else ic.status
        end,
        updated_at = now()
    from counted
    where ic.id = ${inviteCodeId}
    returning ic.report_count, ic.status
  `;

  const reportCount = row?.report_count ?? 1;
  const justSuspended = code.status === 'active' && row?.status === SUSPENDED_STATUS;

  if (justSuspended && code.user_id) {
    // The owner should hear about it rather than find out from the stats.
    await notifyUsers([code.user_id], {
      type: 'code_suspended',
      params: { platformName: code.platform_name, count: reportCount },
      link: '/manageCode',
    }).catch((error) => console.error('[reportInviteCode] notify failed', error));
  }

  return {
    reportCount,
    threshold: suspendAt,
    suspended: row?.status === SUSPENDED_STATUS,
  };
}

/**
 * Owner says the code still works: clear its reports and put it back up.
 * Clearing the rows is deliberate — otherwise the count stays over the
 * threshold and a single further report would take it straight back down.
 */
export async function reactivateReportedInviteCode(userId, codeId) {
  const sql = getSql();

  const [owned] = await sql`
    select id
    from invite_codes
    where id = ${codeId} and user_id = ${userId} and status <> 'deleted'
    limit 1
  `;

  if (!owned) {
    return null;
  }

  await sql`delete from invite_code_reports where invite_code_id = ${codeId}`;

  const [row] = await sql`
    with updated as (
      update invite_codes
      set status = 'active', report_count = 0, updated_at = now()
      where id = ${codeId} and user_id = ${userId}
      returning *
    )
    select updated.*, p.name as platform_name,
      p.status as platform_status, p.review_note as platform_review_note, p.icon_url as platform_icon_url,
      '[]'::json as reports,
      (select count(*)::integer from invite_code_unique_users u
       where u.invite_code_id = updated.id) as unique_user_count,
      (select max(u.first_interacted_at) from invite_code_unique_users u
       where u.invite_code_id = updated.id) as last_unique_user_at
    from updated
    join referral_platforms p on p.id = updated.platform_id
  `;

  return row ? publicUserInviteCode(row) : null;
}

/** See lib/codeInteractions.js. `actorUserId` must come from the session. */
export async function recordInviteCodeUniqueUser({ inviteCodeId, actorUserId }) {
  return recordUniqueInteraction(getSql(), { inviteCodeId, actorUserId });
}

// Legacy raw click counter: every click adds one, whoever made it. Not shown
// to owners any more; kept so existing data and any other reader of
// usage_count keep working.
export async function recordInviteCodeUsage(inviteCodeId) {
  const sql = getSql();
  const [row] = await sql`
    update invite_codes
    set usage_count = usage_count + 1,
        last_used_at = now(),
        updated_at = now()
    where id = ${inviteCodeId} and status <> 'deleted'
    returning id, usage_count
  `;

  return row ? { inviteCodeId: row.id, usageCount: row.usage_count } : null;
}
