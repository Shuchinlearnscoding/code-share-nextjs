// Home search helpers. Kept free of other imports so they run under plain
// `node --test` and pull nothing server-only into the client bundle.

/** Site-relative merchant page path; slugs may be Chinese, so encode them. */
export function platformPath(slug) {
  return `/p/${encodeURIComponent(slug)}`;
}

function normalize(value) {
  return typeof value === 'string' ? value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase() : '';
}

/**
 * The platform a typed query clearly means, or null. Clear means the query is
 * a platform's exact name or slug (ignoring case, width and spacing), or
 * appears in exactly one platform's name. Anything vaguer returns null so the
 * caller keeps its normal search.
 */
export function findPlatformForQuery(platforms, query) {
  const term = normalize(query);
  if (!term || !Array.isArray(platforms)) return null;
  const candidates = platforms.filter((platform) => platform && typeof platform.slug === 'string' && platform.slug);

  const exact = candidates.filter(
    (platform) => normalize(platform.name) === term || normalize(platform.slug) === term,
  );
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return null;

  const partial = candidates.filter((platform) => normalize(platform.name).includes(term));
  return partial.length === 1 ? partial[0] : null;
}
