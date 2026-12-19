import { randomUUID } from 'crypto';

const MISSING_TABLE = '42P01';
const MISSING_COLUMN = '42703';
const INPUT_POLICIES = new Set(['code_only', 'url_only', 'either']);

export function isMissingCampaignSchema(error) {
  return error?.code === MISSING_TABLE || error?.code === MISSING_COLUMN;
}

export async function getClosedCampaignCodeCounts(sql, platformIds, { liveOnly = false } = {}) {
  if (!platformIds.length) return new Map();
  try {
    const rows = await sql`
      select ic.platform_id, count(*)::integer as code_count
      from invite_codes ic
      where ic.platform_id = any(${platformIds}::text[])
        and ic.status = 'active'
        and ic.campaign_id is not null
        and not exists (
          select 1
          from referral_campaigns c
          where c.id = ic.campaign_id
            and c.status = 'active'
            and (c.starts_at is null or c.starts_at <= now())
            and (c.ends_at is null or c.ends_at > now())
        )
        and (
          not ${liveOnly}::boolean
          or (
            ic.exhausted_at is null
            and (ic.expires_at is null or ic.expires_at > now())
          )
        )
      group by ic.platform_id
    `;
    return new Map(rows.map((row) => [row.platform_id, row.code_count]));
  } catch (error) {
    if (isMissingCampaignSchema(error)) return new Map();
    throw error;
  }
}

export async function filterClosedCampaignCodes(sql, rows) {
  const codeIds = rows.map((row) => row.id);
  if (!codeIds.length) return rows;
  try {
    const closedRows = await sql`
      select ic.id
      from invite_codes ic
      where ic.id = any(${codeIds}::text[])
        and ic.campaign_id is not null
        and not exists (
          select 1
          from referral_campaigns c
          where c.id = ic.campaign_id
            and c.status = 'active'
            and (c.starts_at is null or c.starts_at <= now())
            and (c.ends_at is null or c.ends_at > now())
        )
    `;
    const closedIds = new Set(closedRows.map((row) => row.id));
    return rows.filter((row) => !closedIds.has(row.id));
  } catch (error) {
    if (isMissingCampaignSchema(error)) return rows;
    throw error;
  }
}

function publicCampaign(row) {
  return {
    id: row.id,
    productId: row.product_id,
    productName: row.product_name || '',
    brandName: row.brand_name || null,
    productType: row.product_type || null,
    name: row.name,
    reward: row.reward || '',
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    status: row.status,
    inputPolicy: row.input_policy,
    maxContributionsPerUser: row.max_contributions_per_user,
  };
}

export async function listEffectiveCampaigns(sql, productId) {
  try {
    const rows = await sql`
      select c.id, c.product_id, p.name as product_name, b.name as brand_name,
        p.product_type, p.brand_display_name, c.name, c.reward, c.starts_at,
        c.ends_at, c.status, c.input_policy, c.max_contributions_per_user
      from referral_campaigns c
      join referral_platforms p on p.id = c.product_id
      left join referral_brands b on b.id = p.brand_id
      where c.product_id = ${productId}
        and c.status = 'active'
        and (c.starts_at is null or c.starts_at <= now())
        and (c.ends_at is null or c.ends_at > now())
      order by c.created_at desc
    `;
    return rows.map(publicCampaign);
  } catch (error) {
    if (isMissingCampaignSchema(error)) return [];
    throw error;
  }
}

export async function listAdminCampaigns(sql) {
  const rows = await sql`
    select c.id, c.product_id, p.name as product_name, b.name as brand_name,
      p.product_type, p.brand_display_name, c.name, c.reward, c.starts_at,
      c.ends_at, c.status, c.input_policy, c.max_contributions_per_user
    from referral_campaigns c
    join referral_platforms p on p.id = c.product_id
    left join referral_brands b on b.id = p.brand_id
    order by c.updated_at desc, c.name
  `;
  return rows.map(publicCampaign);
}

function normalizeDate(value) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export async function saveCampaign(sql, input, campaignId = null) {
  const productId = typeof input?.productId === 'string' ? input.productId.trim() : '';
  const name = typeof input?.name === 'string' ? input.name.trim() : '';
  const reward = typeof input?.reward === 'string' ? input.reward.trim() : '';
  const status = input?.status;
  const inputPolicy = input?.inputPolicy;
  const maxContributionsPerUser = Number(input?.maxContributionsPerUser);
  const startsAt = normalizeDate(input?.startsAt);
  const endsAt = normalizeDate(input?.endsAt);

  if (!productId || !name || name.length > 120 || reward.length > 500) {
    return { error: '活動名稱、產品或獎勵內容格式不正確' };
  }
  if (!['active', 'inactive'].includes(status)) return { error: '活動狀態不正確' };
  if (!INPUT_POLICIES.has(inputPolicy)) return { error: '邀請碼／推薦網址政策不正確' };
  if (!Number.isInteger(maxContributionsPerUser) || maxContributionsPerUser < 1 || maxContributionsPerUser > 100) {
    return { error: '每位貢獻者上限需為 1 到 100 的整數' };
  }
  if (startsAt === undefined || endsAt === undefined || (startsAt && endsAt && endsAt <= startsAt)) {
    return { error: '活動日期格式不正確' };
  }

  const [product] = await sql`
    select id from referral_platforms where id = ${productId} and status in ('active', 'wanted')
  `;
  if (!product) return { error: '請選擇現有的上架產品' };

  if (campaignId) {
    const [existing] = await sql`
      select product_id from referral_campaigns where id = ${campaignId}
    `;
    if (!existing) return { error: '找不到活動' };
    if (existing.product_id !== productId) return { error: '活動建立後不能更換所屬產品' };
  }

  try {
    const rows = campaignId
      ? await sql`
          update referral_campaigns
          set name = ${name}, reward = ${reward || null}, starts_at = ${startsAt}::timestamptz,
              ends_at = ${endsAt}::timestamptz, status = ${status}, input_policy = ${inputPolicy},
              max_contributions_per_user = ${maxContributionsPerUser}, updated_at = now()
          where id = ${campaignId}
          returning id
        `
      : await sql`
          insert into referral_campaigns (
            id, product_id, name, reward, starts_at, ends_at, status, input_policy,
            max_contributions_per_user
          )
          values (
            ${randomUUID()}, ${productId}, ${name}, ${reward || null}, ${startsAt}::timestamptz,
            ${endsAt}::timestamptz, ${status}, ${inputPolicy}, ${maxContributionsPerUser}
          )
          returning id
        `;
    return rows.length ? { id: rows[0].id } : { error: '找不到活動' };
  } catch (error) {
    if (error?.code === '23505' && String(error?.message).includes('referral_campaigns_one_active_per_product')) {
      return { error: '此產品已有有效活動，請先停用該活動' };
    }
    throw error;
  }
}

export async function getEffectiveCampaign(sql, campaignId, productId) {
  try {
    const [row] = await sql`
      select c.id, c.product_id, p.name as product_name, b.name as brand_name,
        p.product_type, p.brand_display_name, c.name, c.reward, c.starts_at,
        c.ends_at, c.status, c.input_policy, c.max_contributions_per_user
      from referral_campaigns c
      join referral_platforms p on p.id = c.product_id
      left join referral_brands b on b.id = p.brand_id
      where c.id = ${campaignId}
        and c.product_id = ${productId}
        and c.status = 'active'
        and (c.starts_at is null or c.starts_at <= now())
        and (c.ends_at is null or c.ends_at > now())
      limit 1
    `;
    return row ? publicCampaign(row) : null;
  } catch (error) {
    if (isMissingCampaignSchema(error)) return null;
    throw error;
  }
}

export async function hasEffectiveCampaign(sql, productId) {
  try {
    const rows = await sql`
      select 1 from referral_campaigns
      where product_id = ${productId}
        and status = 'active'
        and (starts_at is null or starts_at <= now())
        and (ends_at is null or ends_at > now())
      limit 1
    `;
    return rows.length > 0;
  } catch (error) {
    if (isMissingCampaignSchema(error)) return false;
    throw error;
  }
}

export async function hasAnyCampaign(sql, productId) {
  try {
    const rows = await sql`
      select 1 from referral_campaigns
      where product_id = ${productId}
      limit 1
    `;
    return rows.length > 0;
  } catch (error) {
    if (isMissingCampaignSchema(error)) return false;
    throw error;
  }
}
