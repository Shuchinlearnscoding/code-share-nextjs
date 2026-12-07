import { randomUUID } from 'crypto';
import { neon } from '@neondatabase/serverless';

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
    activityDescription: row.activity_description,
    status: row.status,
    isPopular: row.is_popular,
    codeCount: row.code_count,
    acceptsPlainCode: row.accepts_plain_code,
    acceptsReferralUrl: row.accepts_referral_url,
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

export async function listReferralPlatforms({ includeWanted = false, popularOnly = false } = {}) {
  const sql = getSql();
  const rows = await sql`
    select
      p.id,
      p.category_id,
      c.name as category_name,
      p.name,
      p.slug,
      p.activity_description,
      p.status,
      p.accepts_plain_code,
      p.accepts_referral_url,
      p.is_popular,
      p.code_count
    from referral_platforms p
    join referral_categories c on c.id = p.category_id
    where (${includeWanted}::boolean or p.status = 'active')
      and (not ${popularOnly}::boolean or p.is_popular = true)
    order by p.is_popular desc, p.category_id asc, p.name collate "C" asc
  `;

  return rows.map(publicPlatform);
}

export async function findReferralPlatform({ platformId, query }) {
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

  const [platform] = await sql`
    select *
    from referral_platforms
    where lower(name) = ${searchTerm}
       or lower(name) like ${`%${searchTerm}%`}
    order by case when lower(name) = ${searchTerm} then 0 else 1 end, name collate "C" asc
    limit 1
  `;

  return platform || null;
}

async function randomActivePlatform({ viewerUserId = null } = {}) {
  const sql = getSql();
  const [platform] = await sql`
    select p.*
    from referral_platforms p
    where p.status = 'active'
      and exists (
        select 1
        from invite_codes ic
        where ic.platform_id = p.id
          and ic.status = 'active'
          and (
            ${viewerUserId}::text is null
            or not exists (
              select 1
              from invite_code_reports r
              where r.invite_code_id = ic.id
                and r.reporter_user_id = ${viewerUserId}
            )
          )
      )
    order by random()
    limit 1
  `;

  return platform || null;
}

export async function matchReferralCode({ platformId, query, excludeIds = [], viewerUserId = null } = {}) {
  const sql = getSql();
  const excluded = Array.isArray(excludeIds) ? excludeIds : [];
  const viewer = viewerUserId || null;
  let platform = await findReferralPlatform({ platformId, query });

  if (!platform) {
    platform = await randomActivePlatform({ viewerUserId: viewer });
  }

  if (!platform || platform.status !== 'active') {
    return null;
  }

  const [inviteCode] = await sql`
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
      ic.report_count
    from invite_codes ic
    join referral_platforms p on p.id = ic.platform_id
    join referral_categories c on c.id = ic.category_id
    where ic.platform_id = ${platform.id}
      and ic.status = 'active'
      and (cardinality(${excluded}::text[]) = 0 or ic.id <> all(${excluded}::text[]))
      and (
        ${viewer}::text is null
        or not exists (
          select 1
          from invite_code_reports r
          where r.invite_code_id = ic.id
            and r.reporter_user_id = ${viewer}
        )
      )
    order by random()
    limit 1
  `;

  return inviteCode ? publicInviteCode(inviteCode) : null;
}

export async function getUserReferralStats(userId) {
  const sql = getSql();
  const [row] = await sql`
    select
      count(*)::integer as code_count,
      coalesce(sum(usage_count), 0)::integer as usage_count,
      coalesce(sum(report_count), 0)::integer as report_count,
      count(distinct platform_id)::integer as platform_count
    from invite_codes
    where user_id = ${userId}
      and status <> 'deleted'
  `;

  return {
    codeCount: row?.code_count ?? 0,
    usageCount: row?.usage_count ?? 0,
    reportCount: row?.report_count ?? 0,
    platformCount: row?.platform_count ?? 0,
  };
}

function publicUserInviteCode(row) {
  return {
    id: row.id,
    platformId: row.platform_id,
    platform: row.platform_name,
    code: row.code,
    referralUrl: row.referral_url,
    displayType: row.display_type,
    activityDescription: row.activity_description || null,
    status: row.status,
    usageCount: row.usage_count,
    reportCount: row.report_count,
    reports: Array.isArray(row.reports) ? row.reports : [],
    lastUsedAt: row.last_used_at,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
  };
}

export async function listUserInviteCodes(userId) {
  const sql = getSql();
  const rows = await sql`
    select
      ic.id, ic.platform_id, p.name as platform_name, ic.code, ic.referral_url,
      ic.display_type, ic.activity_description, ic.status, ic.usage_count, ic.report_count,
      ic.last_used_at, ic.expires_at, ic.created_at,
      coalesce(rep.reports, '[]'::json) as reports
    from invite_codes ic
    join referral_platforms p on p.id = ic.platform_id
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
      coalesce(
        (select json_agg(
                  json_build_object('reason', r.reason, 'reportedAt', r.created_at)
                  order by r.created_at desc
                )
         from invite_code_reports r
         where r.invite_code_id = updated.id),
        '[]'::json
      ) as reports
    from updated
    join referral_platforms p on p.id = updated.platform_id
  `;

  return row ? publicUserInviteCode(row) : null;
}

export async function updateUserInviteCode(userId, codeId, { code, expiresAt, activityDescription }) {
  const sql = getSql();

  let row;
  try {
    [row] = await sql`
      with updated as (
        update invite_codes
        set code = ${code},
            expires_at = ${expiresAt ?? null},
            activity_description = ${activityDescription ?? null},
            updated_at = now()
        where id = ${codeId} and user_id = ${userId} and status <> 'deleted'
        returning *
      )
      select updated.*, p.name as platform_name,
        coalesce(
          (select json_agg(
                    json_build_object('reason', r.reason, 'reportedAt', r.created_at)
                    order by r.created_at desc
                  )
           from invite_code_reports r
           where r.invite_code_id = updated.id),
          '[]'::json
        ) as reports
      from updated
      join referral_platforms p on p.id = updated.platform_id
    `;
  } catch (error) {
    // Editing a code into one the user already has on the same platform.
    if (String(error?.message || '').includes('invite_codes_owner_platform_code_uniq')) {
      return { error: 'duplicate_code' };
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

export async function createUserInviteCode(userId, { platformId, platformName, code, expiresAt, activityDescription }) {
  const sql = getSql();
  const platform = await findReferralPlatform({ platformId, query: platformName });

  if (!platform) {
    return { error: 'platform_not_found' };
  }

  const id = randomUUID();

  // One statement, so the per-platform limit cannot be beaten by two requests
  // racing between a count and an insert (which is how a double-click used to
  // get past it). `on conflict do nothing` covers the exact-duplicate case via
  // invite_codes_owner_platform_code_uniq.
  const [row] = await sql`
    insert into invite_codes (
      id, platform_id, category_id, user_id, code, display_type, status,
      source_type, expires_at, activity_description
    )
    select
      ${id}, ${platform.id}, ${platform.category_id}, ${userId}, ${code}, 'code', 'active',
      'user_submitted', ${expiresAt ?? null}, ${activityDescription ?? null}
    where (
      select count(*)
      from invite_codes
      where user_id = ${userId}
        and platform_id = ${platform.id}
        and status <> 'deleted'
    ) < ${MAX_CODES_PER_PLATFORM}
    on conflict do nothing
    returning *
  `;

  if (!row) {
    // Nothing inserted: either the code is already there, or the limit is full.
    const [existing] = await sql`
      select id
      from invite_codes
      where user_id = ${userId}
        and platform_id = ${platform.id}
        and code = ${code}
        and status <> 'deleted'
      limit 1
    `;

    return { error: existing ? 'duplicate_code' : 'limit_reached' };
  }

  return {
    inviteCode: publicUserInviteCode({ ...row, platform_name: platform.name, reports: [] }),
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
    select id, user_id, status
    from invite_codes
    where id = ${inviteCodeId} and status <> 'deleted'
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
    select updated.*, p.name as platform_name, '[]'::json as reports
    from updated
    join referral_platforms p on p.id = updated.platform_id
  `;

  return row ? publicUserInviteCode(row) : null;
}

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
