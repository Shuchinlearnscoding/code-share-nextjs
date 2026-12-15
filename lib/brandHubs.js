// Brand overview pages (/brand/<key>): one hand-curated page per brand that
// links to that brand's existing merchant pages. Each platform is listed by
// its explicit slug, so a renamed or guessed slug can never appear here; add
// a platform only after confirming its /p/<slug> page exists.
// Copy here describes what the page lists, never a programme's rewards: those
// belong to the merchant page and its verified source.
// Kept free of other imports so it runs under plain `node --test` and is safe
// to import from client components.

function normalize(value) {
  return typeof value === 'string' ? value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase() : '';
}

function freezeHub(hub) {
  return Object.freeze({
    ...hub,
    searchTerms: Object.freeze([...hub.searchTerms]),
    platforms: Object.freeze(hub.platforms.map((platform) => Object.freeze({ ...platform }))),
  });
}

const HUBS = Object.freeze({
  firstbank: freezeHub({
    key: 'firstbank',
    name: '第一銀行',
    // Exact home-search queries that mean the whole brand (see findBrandHubForQuery).
    searchTerms: ['firstbank', 'first bank', '第一銀行'],
    linkText: '第一銀行 First Bank',
    title: '第一銀行推薦活動總覽：iLEO數位帳戶、信用卡與聯名卡',
    heading: '第一銀行（First Bank）推薦活動總覽',
    description:
      '整理 PromoHorse 上與第一銀行相關的頁面：iLEO數位帳戶、iLEO信用卡、桃園市聯名卡／認同卡。點進各頁查看目前可用的推薦碼與推薦連結，或分享你自己的。',
    intro:
      '第一銀行在 PromoHorse 上有以下幾個頁面。每一頁各自整理該產品的推薦碼與推薦連結；活動內容與資格以第一銀行官方公告為準。',
    platforms: [
      { slug: 'ileo-1f382b91', name: 'iLEO數位帳戶', label: '數位帳戶' },
      { slug: 'ileo-3f262bfd', name: 'iLEO信用卡', label: '信用卡' },
      { slug: '第一銀行-桃園市聯名卡-認同卡', name: '第一銀行 桃園市聯名卡／認同卡', label: '聯名卡／認同卡' },
    ],
  }),
});

/** The hub for a key, or null. Prototype keys and non-strings count as none. */
export function getBrandHub(key, hubs = HUBS) {
  if (typeof key !== 'string' || !Object.hasOwn(hubs, key)) return null;
  return hubs[key];
}

export function listBrandHubs(hubs = HUBS) {
  return Object.values(hubs);
}

/**
 * The hub whose brand name the query is, exactly (ignoring case, width and
 * spacing), or null. Partial queries such as "第一銀行 信用卡" are not a match.
 */
export function findBrandHubForQuery(query, hubs = HUBS) {
  const term = normalize(query);
  if (!term) return null;
  return listBrandHubs(hubs).find((hub) => hub.searchTerms.some((searchTerm) => normalize(searchTerm) === term)) || null;
}

/** Site-relative path, percent-encoded the same way as merchant pages. */
export function brandHubPath(key) {
  return `/brand/${encodeURIComponent(key)}`;
}

/** Absolute URL used for the canonical and the sitemap alike. */
export function brandHubUrl(base, key) {
  return `${base}${brandHubPath(key)}`;
}

/** Hubs that list a given merchant slug, for linking back from /p/<slug>. */
export function brandHubsForPlatform(slug, hubs = HUBS) {
  if (typeof slug !== 'string') return [];
  return listBrandHubs(hubs).filter((hub) => hub.platforms.some((platform) => platform.slug === slug));
}

/**
 * Sitemap entries for every hub. No lastModified: nothing records when a hub
 * last changed, and "now" would claim changes that never happened.
 */
export function buildBrandHubSitemapEntries(base, hubs = HUBS) {
  return listBrandHubs(hubs).map((hub) => ({
    url: brandHubUrl(base, hub.key),
    changeFrequency: 'weekly',
    priority: 0.6,
  }));
}
