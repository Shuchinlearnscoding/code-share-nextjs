// Homepage category filter helpers (DAI-179). No imports, so they run under
// plain `node --test` and are safe in the client bundle.
//
// The filter only ever narrows `platforms`, the list the home page already
// received from listReferralPlatforms() (active merchants only). It never
// fetches anything itself, so it cannot reveal an unpublished merchant.

const SYSTEM_UNCATEGORIZED = 'uncategorized';

/**
 * Categories worth showing as filters: those that currently have at least one
 * eligible platform, in the admin-set order. The system "uncategorized" bucket
 * is not a browsing category and is never offered.
 */
export function publicCategoryOptions(categories, platforms) {
  const inUse = new Set(
    (Array.isArray(platforms) ? platforms : []).map((p) => p?.categoryId).filter(Boolean),
  );
  return (Array.isArray(categories) ? categories : [])
    .filter((c) => c && c.id !== SYSTEM_UNCATEGORIZED && inUse.has(c.id))
    .map((c) => ({ id: c.id, name: c.name }));
}

/** An unknown, stale or empty id means "all": never an empty page by accident. */
export function resolveCategorySelection(options, selectedId) {
  return Array.isArray(options) && options.some((o) => o.id === selectedId) ? selectedId : '';
}

export function filterPlatformsByCategory(platforms, categoryId) {
  const list = Array.isArray(platforms) ? platforms : [];
  return categoryId ? list.filter((p) => p.categoryId === categoryId) : list;
}
