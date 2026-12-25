// Database access for merchant promo codes (promo_codes table).
// Mirrors lib/campaignData.js: accepts an injected `sql` tagged template so it
// can be unit tested cleanly, and degrades gracefully on PostgreSQL 42P01/42703
// when the migration has not been applied yet.

import { randomUUID } from 'crypto';
import {
  PROMO_STATUSES,
  filterPublicPromos,
  normalizeMerchantSlug,
  toAdminPromoOffer,
  validatePromoInput,
} from './promoValidation.js';

const MISSING_TABLE = '42P01';
const MISSING_COLUMN = '42703';
const STATUS_SET = new Set(PROMO_STATUSES);

export function isMissingPromoSchema(error) {
  return error?.code === MISSING_TABLE || error?.code === MISSING_COLUMN;
}

/**
 * Lists currently active, in-window public promo codes.
 * Degrades to [] if promo_codes table/columns have not been migrated yet.
 */
export async function listActivePromoCodes(sql, { now = new Date(), merchantSlug = null } = {}) {
  const nowIso = now instanceof Date ? now.toISOString() : new Date(now).toISOString();
  const slugFilter = merchantSlug ? normalizeMerchantSlug(merchantSlug) : null;

  try {
    const rows = slugFilter
      ? await sql`
          select
            id, platform_id, merchant_slug, merchant_name, code, title, summary,
            conditions, offer_type, payment_requirement, quota_note,
            destination_url, destination_url_type, official_url,
            starts_at, expires_at, status
          from promo_codes
          where status = 'active'
            and lower(merchant_slug) = ${slugFilter}
            and (starts_at is null or starts_at <= ${nowIso}::timestamptz)
            and (expires_at is null or expires_at > ${nowIso}::timestamptz)
          order by expires_at asc nulls last, updated_at desc, id asc
        `
      : await sql`
          select
            id, platform_id, merchant_slug, merchant_name, code, title, summary,
            conditions, offer_type, payment_requirement, quota_note,
            destination_url, destination_url_type, official_url,
            starts_at, expires_at, status
          from promo_codes
          where status = 'active'
            and (starts_at is null or starts_at <= ${nowIso}::timestamptz)
            and (expires_at is null or expires_at > ${nowIso}::timestamptz)
          order by expires_at asc nulls last, updated_at desc, id asc
        `;
    return filterPublicPromos(rows, now);
  } catch (error) {
    if (isMissingPromoSchema(error)) return [];
    throw error;
  }
}

/**
 * Returns true if at least one active, in-window promo code exists.
 * Degrades to false if promo_codes has not been migrated yet.
 */
export async function hasActivePromoCodes(sql, { now = new Date() } = {}) {
  const nowIso = now instanceof Date ? now.toISOString() : new Date(now).toISOString();
  try {
    const rows = await sql`
      select 1
      from promo_codes
      where status = 'active'
        and (starts_at is null or starts_at <= ${nowIso}::timestamptz)
        and (expires_at is null or expires_at > ${nowIso}::timestamptz)
      limit 1
    `;
    return rows.length > 0;
  } catch (error) {
    if (isMissingPromoSchema(error)) return false;
    throw error;
  }
}

/**
 * Returns active promo count and anchor slug for a merchant /p/[slug] page.
 * Matches by platform_id or lower(merchant_slug). Degrades gracefully on 42P01/42703.
 */
export async function getMerchantActivePromoSummary(sql, { platformId = null, slug = null, now = new Date() } = {}) {
  const normalizedSlug = slug ? normalizeMerchantSlug(slug) : null;
  if (!platformId && !normalizedSlug) {
    return { count: 0, merchantSlug: null };
  }
  const nowIso = now instanceof Date ? now.toISOString() : new Date(now).toISOString();

  try {
    const rows = await sql`
      select
        count(*)::integer as promo_count,
        min(merchant_slug) as merchant_slug
      from promo_codes
      where status = 'active'
        and (starts_at is null or starts_at <= ${nowIso}::timestamptz)
        and (expires_at is null or expires_at > ${nowIso}::timestamptz)
        and (
          (${platformId}::text is not null and platform_id = ${platformId})
          or (${normalizedSlug}::text is not null and lower(merchant_slug) = ${normalizedSlug})
        )
    `;
    const row = rows[0];
    const count = Number(row?.promo_count ?? 0);
    return {
      count,
      merchantSlug: count > 0 ? (row.merchant_slug || normalizedSlug) : null,
    };
  } catch (error) {
    if (isMissingPromoSchema(error)) return { count: 0, merchantSlug: null };
    throw error;
  }
}

/**
 * Lists all promo codes (including draft, pending_review, inactive, expired)
 * for authenticated admins. Returns { promos, schemaMissing }.
 */
export async function listAdminPromoCodes(sql, { status = null } = {}) {
  const validStatus = status && STATUS_SET.has(status) ? status : null;
  try {
    const rows = validStatus
      ? await sql`
          select *
          from promo_codes
          where status = ${validStatus}
          order by updated_at desc, created_at desc
        `
      : await sql`
          select *
          from promo_codes
          order by
            case status
              when 'pending_review' then 0
              when 'active' then 1
              when 'draft' then 2
              else 3
            end,
            updated_at desc,
            created_at desc
        `;
    return { promos: rows.map(toAdminPromoOffer), schemaMissing: false };
  } catch (error) {
    if (isMissingPromoSchema(error)) {
      return { promos: [], schemaMissing: true };
    }
    throw error;
  }
}

/**
 * Creates or updates a promo_codes row after strict validation.
 */
export async function savePromoCode(sql, input, { id = null, actorEmail = null } = {}) {
  const validated = validatePromoInput(input);
  if (validated.error) return { error: validated.error };

  const v = validated.value;
  const actor = actorEmail ? String(actorEmail).trim().toLowerCase() : null;

  try {
    if (v.platformId) {
      const platforms = await sql`
        select id from referral_platforms where id = ${v.platformId}
      `;
      if (!platforms.length) {
        return { error: '找不到指定的關聯平台' };
      }
    }

    const rows = id
      ? await sql`
          update promo_codes
          set
            platform_id = ${v.platformId},
            merchant_slug = ${v.merchantSlug},
            merchant_name = ${v.merchantName},
            code = ${v.code},
            title = ${v.title},
            summary = ${v.summary},
            conditions = ${v.conditions},
            offer_type = ${v.offerType},
            payment_requirement = ${v.paymentRequirement},
            quota_note = ${v.quotaNote},
            destination_url = ${v.destinationUrl},
            destination_url_type = ${v.destinationUrlType},
            official_url = ${v.officialUrl},
            affiliate_network = ${v.affiliateNetwork},
            starts_at = ${v.startsAt}::timestamptz,
            expires_at = ${v.expiresAt}::timestamptz,
            status = ${v.status},
            source_channel = ${v.sourceChannel},
            source_message_ts = ${v.sourceMessageTs},
            source_permalink = ${v.sourcePermalink},
            source_raw_text = ${v.sourceRawText},
            updated_by = ${actor},
            updated_at = now()
          where id = ${id}
          returning *
        `
      : await sql`
          insert into promo_codes (
            id, platform_id, merchant_slug, merchant_name, code, title, summary,
            conditions, offer_type, payment_requirement, quota_note,
            destination_url, destination_url_type, official_url, affiliate_network,
            starts_at, expires_at, status,
            source_channel, source_message_ts, source_permalink, source_raw_text,
            created_by, updated_by
          )
          values (
            ${randomUUID()}, ${v.platformId}, ${v.merchantSlug}, ${v.merchantName},
            ${v.code}, ${v.title}, ${v.summary}, ${v.conditions},
            ${v.offerType}, ${v.paymentRequirement}, ${v.quotaNote},
            ${v.destinationUrl}, ${v.destinationUrlType}, ${v.officialUrl}, ${v.affiliateNetwork},
            ${v.startsAt}::timestamptz, ${v.expiresAt}::timestamptz, ${v.status},
            ${v.sourceChannel}, ${v.sourceMessageTs}, ${v.sourcePermalink}, ${v.sourceRawText},
            ${actor}, ${actor}
          )
          returning *
        `;

    if (!rows.length) {
      return { error: '找不到指定的優惠碼', status: 404 };
    }
    return { promo: toAdminPromoOffer(rows[0]) };
  } catch (error) {
    if (isMissingPromoSchema(error)) {
      return { error: '資料庫尚未建立 promo_codes 資料表，請先手動執行 migration', status: 503 };
    }
    if (error?.code === '23505' && String(error?.message).includes('promo_codes_merchant_code_uniq')) {
      return { error: '此商戶已有相同的有效／待審／草稿優惠碼，請先檢查或下架重複項目', status: 409 };
    }
    throw error;
  }
}

/**
 * Quick status update (draft | pending_review | active | inactive).
 */
export async function updatePromoStatus(sql, id, status, { actorEmail = null } = {}) {
  if (!id || !STATUS_SET.has(status)) {
    return { error: '狀態不正確', status: 400 };
  }
  const actor = actorEmail ? String(actorEmail).trim().toLowerCase() : null;
  try {
    const rows = await sql`
      update promo_codes
      set status = ${status}, updated_by = ${actor}, updated_at = now()
      where id = ${id}
      returning *
    `;
    if (!rows.length) return { error: '找不到指定的優惠碼', status: 404 };
    return { promo: toAdminPromoOffer(rows[0]) };
  } catch (error) {
    if (isMissingPromoSchema(error)) {
      return { error: '資料庫尚未建立 promo_codes 資料表，請先手動執行 migration', status: 503 };
    }
    if (error?.code === '23505' && String(error?.message).includes('promo_codes_merchant_code_uniq')) {
      return { error: '此商戶已有相同的有效／待審／草稿優惠碼，無法切換狀態', status: 409 };
    }
    throw error;
  }
}

/**
 * Deletes a promo_codes row by id.
 */
export async function deletePromoCode(sql, id) {
  if (!id) return { error: '缺少優惠碼 ID', status: 400 };
  try {
    const rows = await sql`
      delete from promo_codes where id = ${id} returning id
    `;
    if (!rows.length) return { error: '找不到指定的優惠碼', status: 404 };
    return { deletedId: rows[0].id };
  } catch (error) {
    if (isMissingPromoSchema(error)) {
      return { error: '資料庫尚未建立 promo_codes 資料表，請先手動執行 migration', status: 503 };
    }
    throw error;
  }
}
