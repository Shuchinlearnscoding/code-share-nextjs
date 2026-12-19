// Brand pages and brand assignment, read from the database (DAI-181). Every
// function takes the `sql` client first so this runs under plain `node --test`
// against PGlite; lib/brandServer.js binds the real client for routes.
//
// Deploy order: this code may run before db/migrations/2026-12-17-referral-brands.sql
// has been applied. Until then the public readers fall back to the built-in
// First Bank page (LEGACY_BRANDS) and the admin brand fields stay disabled, so
// nothing changes for visitors. Only "table/column does not exist" triggers
// the fallback; any other database error is thrown, so an outage is a 5xx and
// never a 404 or a page that quietly lost its products.
import { merchantIndexDecision } from './merchantPages.js';
import { getVerifiedMerchantContent } from './verifiedMerchantContent.js';
import { LEGACY_BRANDS, PRODUCT_TYPES, productTypeById } from './brandPages.js';
import { getClosedCampaignCodeCounts } from './campaignData.js';

const UNDEFINED_TABLE = '42P01';
const UNDEFINED_COLUMN = '42703';

export const MAX_BRAND_DISPLAY_NAME_LENGTH = 40;
export const MAX_BRAND_SORT_ORDER = 9999;

export function isMissingBrandSchema(err) {
  return Boolean(err) && (err.code === UNDEFINED_TABLE || err.code === UNDEFINED_COLUMN);
}

function product(row, getVerifiedContent) {
  const platform = { status: row.status, codeCount: Number(row.code_count) || 0 };
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    status: row.status,
    productType: row.product_type,
    displayName: row.brand_display_name || row.name,
    sortOrder: row.brand_sort_order ?? null,
    codeCount: platform.codeCount,
    indexable: merchantIndexDecision(platform, getVerifiedContent(row.slug)).indexable,
  };
}

function brand(row, products) {
  return {
    legacy: false,
    id: row.id,
    key: row.key,
    name: row.name,
    title: row.title || row.heading,
    heading: row.heading,
    description: row.description,
    intro: row.intro || '',
    linkText: row.link_text || row.name,
    searchTerms: row.search_terms || [],
    products,
  };
}

/**
 * Published brands (all, or the one with `key`) with their public products.
 * Code counts are live, the same count /p/<slug> shows: active, not used up,
 * not expired. Returns the built-in legacy brands while the schema is missing.
 */
async function loadPublishedBrands(sql, { key = null, getVerifiedContent = getVerifiedMerchantContent } = {}) {
  let brandRows;
  try {
    brandRows = await sql`
      select id, key, name, title, heading, description, intro, link_text, search_terms
      from referral_brands
      where is_published = true and (${key}::text is null or key = ${key})
      order by sort_order asc, key asc
    `;
  } catch (err) {
    if (!isMissingBrandSchema(err)) throw err;
    return LEGACY_BRANDS.filter((legacy) => key === null || legacy.key === key);
  }
  if (brandRows.length === 0) return [];

  const productRows = await sql`
    select
      p.id, p.brand_id, p.name, p.slug, p.status, p.product_type,
      p.brand_display_name, p.brand_sort_order,
      coalesce(live.code_count, 0) as code_count
    from referral_platforms p
    left join lateral (
      select count(*)::integer as code_count
      from invite_codes ic
      where ic.platform_id = p.id and ic.status = 'active'
        and ic.exhausted_at is null
        and (ic.expires_at is null or ic.expires_at > now())
    ) live on true
    where p.brand_id = any(${brandRows.map((row) => row.id)}::text[])
      and p.status in ('active', 'wanted')
      and p.product_type is not null
  `;
  const closedCounts = await getClosedCampaignCodeCounts(
    sql,
    productRows.map((row) => row.id),
    { liveOnly: true },
  );
  const publicProductRows = productRows.map((row) => ({
    ...row,
    code_count: Math.max(0, row.code_count - (closedCounts.get(row.id) || 0)),
  }));

  return brandRows.map((row) => brand(
    row,
    publicProductRows.filter((p) => p.brand_id === row.id).map((p) => product(p, getVerifiedContent)),
  ));
}

/** Brands for the home page, sitemap and static params: published ones that list something. */
export async function listPublishedBrands(sql, options) {
  const brands = await loadPublishedBrands(sql, options);
  return brands.filter((b) => b.legacy || b.products.length > 0);
}

/**
 * One brand page, or null (unknown or unpublished key: a real 404). A
 * published brand with no public products still renders, as an empty,
 * noindex page.
 */
export async function getBrandPage(sql, key, options = {}) {
  if (typeof key !== 'string' || !key) return null;
  const [found] = await loadPublishedBrands(sql, { ...options, key });
  return found || null;
}

/**
 * The published brand a merchant page belongs to, for its breadcrumb and
 * back link, or null.
 */
export async function getPlatformBrand(sql, slug) {
  if (typeof slug !== 'string') return null;
  let rows;
  try {
    rows = await sql`
      select b.key, b.name, b.heading, p.product_type, p.brand_display_name
      from referral_platforms p
      join referral_brands b on b.id = p.brand_id
      where p.slug = ${slug} and b.is_published = true
      limit 1
    `;
  } catch (err) {
    if (!isMissingBrandSchema(err)) throw err;
    const legacy = LEGACY_BRANDS.find((b) => b.platforms.some((p) => p.slug === slug));
    return legacy ? { legacy: true, key: legacy.key, name: legacy.name, heading: legacy.heading, productType: null } : null;
  }
  const [row] = rows;
  if (!row) return null;
  return {
    legacy: false,
    key: row.key,
    name: row.name,
    heading: row.heading,
    productType: row.product_type,
    displayName: row.brand_display_name || null,
  };
}

/**
 * Brands an admin can assign (published or not). `ready` is false until the
 * migration has run; the admin form then hides the brand fields.
 */
export async function listBrandOptions(sql) {
  try {
    const rows = await sql`
      select id, key, name, is_published from referral_brands
      order by sort_order asc, key asc
    `;
    return {
      ready: true,
      brands: rows.map((row) => ({ id: row.id, key: row.key, name: row.name, isPublished: row.is_published })),
    };
  } catch (err) {
    if (!isMissingBrandSchema(err)) throw err;
    return { ready: false, brands: [] };
  }
}

/**
 * Validate the brand part of a platform form. `input.brand` absent means the
 * form did not send brand fields (older client, or the schema is not there
 * yet): nothing to write. An empty brandId clears all four fields.
 * Returns { assignment } (possibly null = leave as is) or { error }.
 */
export async function checkBrandAssignment(sql, input) {
  const raw = input?.brand;
  if (raw === undefined) return { assignment: null };
  if (!raw || typeof raw !== 'object') return { error: '品牌欄位格式不正確' };

  const brandId = typeof raw.brandId === 'string' ? raw.brandId.trim() : '';
  if (!brandId) {
    return { assignment: { brandId: null, productType: null, displayName: null, sortOrder: null } };
  }

  const { ready, brands } = await listBrandOptions(sql);
  if (!ready) return { error: '品牌功能尚未啟用（資料庫還沒有品牌表）' };
  if (!brands.some((b) => b.id === brandId)) return { error: '品牌不存在' };

  if (!productTypeById(raw.productType)) {
    return { error: `請選擇產品類型（${PRODUCT_TYPES.map((t) => t.label).join('／')}）` };
  }

  const displayName = String(raw.displayName ?? '').trim().replace(/\s+/g, ' ');
  if ([...displayName].length > MAX_BRAND_DISPLAY_NAME_LENGTH) {
    return { error: `品牌頁短名不能超過 ${MAX_BRAND_DISPLAY_NAME_LENGTH} 個字` };
  }

  let sortOrder = null;
  const rawSort = raw.sortOrder;
  if (rawSort !== undefined && rawSort !== null && String(rawSort).trim() !== '') {
    sortOrder = Number(rawSort);
    if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > MAX_BRAND_SORT_ORDER) {
      return { error: `品牌頁排序要是 0 到 ${MAX_BRAND_SORT_ORDER} 的整數` };
    }
  }

  return {
    assignment: { brandId, productType: raw.productType, displayName: displayName || null, sortOrder },
  };
}

/** The update for a checked assignment, for the caller's transaction. */
export function brandAssignmentQuery(sql, platformId, a) {
  return sql`
    update referral_platforms set
      brand_id = ${a.brandId},
      product_type = ${a.productType},
      brand_display_name = ${a.displayName},
      brand_sort_order = ${a.sortOrder},
      updated_at = now()
    where id = ${platformId}
  `;
}
