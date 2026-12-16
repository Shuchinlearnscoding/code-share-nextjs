// Brand overview pages (/brand/<key>): one page per brand, listing that
// brand's platforms grouped by product type (信用卡, 銀行帳戶). Brands and the
// platform → brand assignment live in the database (lib/brandData.js); this
// module is the pure part: URLs, grouping, home-search matching, the index
// decision and the sitemap. Kept free of other imports so it runs under plain
// `node --test` and is safe to import from client components.

// Product types, in page order. Adding one needs a migration (the check
// constraint on referral_platforms.product_type) as well as an entry here.
export const PRODUCT_TYPES = Object.freeze([
  Object.freeze({ id: 'credit_card', label: '信用卡', anchor: 'credit-card' }),
  Object.freeze({ id: 'bank_account', label: '銀行帳戶', anchor: 'bank-account' }),
]);

export function productTypeById(id) {
  return PRODUCT_TYPES.find((type) => type.id === id) || null;
}

// The built-in First Bank page, served exactly as before while the database
// does not have the brand tables yet (db/migrations/2026-12-17-referral-brands.sql
// moves this same content into the database). Remove once that has run.
export const LEGACY_BRANDS = Object.freeze([
  Object.freeze({
    legacy: true,
    key: 'firstbank',
    name: '第一銀行',
    searchTerms: Object.freeze(['firstbank', 'first bank', '第一銀行']),
    linkText: '第一銀行 First Bank',
    title: '第一銀行推薦活動總覽：iLEO數位帳戶、信用卡與聯名卡',
    heading: '第一銀行（First Bank）推薦活動總覽',
    description:
      '整理 PromoHorse 上與第一銀行相關的頁面：iLEO數位帳戶、iLEO信用卡、桃園市聯名卡／認同卡。點進各頁查看目前可用的推薦碼與推薦連結，或分享你自己的。',
    intro:
      '第一銀行在 PromoHorse 上有以下幾個頁面。每一頁各自整理該產品的推薦碼與推薦連結；活動內容與資格以第一銀行官方公告為準。',
    platforms: Object.freeze([
      Object.freeze({ slug: 'ileo-1f382b91', name: 'iLEO數位帳戶', label: '數位帳戶' }),
      Object.freeze({ slug: 'ileo-3f262bfd', name: 'iLEO信用卡', label: '信用卡' }),
      Object.freeze({ slug: '第一銀行-桃園市聯名卡-認同卡', name: '第一銀行 桃園市聯名卡／認同卡', label: '聯名卡／認同卡' }),
    ]),
  }),
]);

function normalize(value) {
  return typeof value === 'string' ? value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase() : '';
}

/** Site-relative path, percent-encoded the same way as merchant pages. */
export function brandPath(key) {
  return `/brand/${encodeURIComponent(key)}`;
}

/** Absolute URL used for the canonical, Open Graph, JSON-LD and sitemap alike. */
export function brandUrl(base, key) {
  return `${base}${brandPath(key)}`;
}

/** Every query that means the whole brand: its key, its name and any extras. */
export function brandSearchTerms(brand) {
  if (!brand) return [];
  return [...new Set([brand.key, brand.name, ...(brand.searchTerms || [])].map(normalize).filter(Boolean))];
}

/**
 * The brand whose name the query is, exactly (ignoring case, width and
 * spacing), or null. Partial queries such as "第一銀行 信用卡" are not a match.
 */
export function findBrandForQuery(brands, query) {
  const term = normalize(query);
  if (!term || !Array.isArray(brands)) return null;
  return brands.find((brand) => brandSearchTerms(brand).includes(term)) || null;
}

/**
 * Products split into the fixed type order; empty types are dropped. Within a
 * type, the admin's sort order first, then name.
 */
export function groupBrandProducts(products) {
  const list = Array.isArray(products) ? products : [];
  return PRODUCT_TYPES.map((type) => ({
    ...type,
    products: list
      .filter((product) => product.productType === type.id)
      .sort((a, b) => (a.sortOrder ?? Infinity) - (b.sortOrder ?? Infinity)
        || String(a.displayName).localeCompare(String(b.displayName), 'zh-Hant')),
  })).filter((group) => group.products.length > 0);
}

/**
 * A brand page is worth indexing only when it leads somewhere indexable: at
 * least one of its products is itself an indexable merchant page. The legacy
 * built-in page keeps its old behaviour (always indexed).
 */
export function brandIndexable(brand) {
  if (!brand) return false;
  if (brand.legacy) return true;
  return (brand.products || []).some((product) => product.indexable);
}

/**
 * Sitemap entries for indexable brands. No lastModified: nothing records when
 * a brand page's content last changed.
 */
export function buildBrandSitemapEntries(base, brands) {
  return (Array.isArray(brands) ? brands : []).filter(brandIndexable).map((brand) => ({
    url: brandUrl(base, brand.key),
    changeFrequency: 'weekly',
    priority: 0.6,
  }));
}

/** Home page links: the published brands, in their order. */
export function brandHomeLinks(brands) {
  return (Array.isArray(brands) ? brands : []).map((brand) => ({
    key: brand.key,
    linkText: brand.linkText || brand.name,
    path: brandPath(brand.key),
    searchTerms: brandSearchTerms(brand),
  }));
}
