// Admin category management (DAI-179). Free of other imports so it runs under
// plain `node --test` (see tests/categoryManagement.test.mjs): every database
// function takes the `sql` client as its first argument, and the pure helpers
// are safe to import from client components.
//
// The schema has no unique index on category names, and no migration is added,
// so uniqueness is enforced here: create and rename take a transaction-scoped
// advisory lock and then check-and-write in a second statement (a fresh
// snapshot after the lock), which serialises concurrent writers.

export const UNCATEGORIZED = 'uncategorized';
export const MAX_CATEGORY_NAME_LENGTH = 30;
export const MAX_MOVE_ITEMS = 200;

const NAME_LOCK_KEY = 'referral_categories:name';

export const CATEGORY_ERRORS = {
  name_required: [400, '請輸入分類名稱'],
  name_too_long: [400, `分類名稱不能超過 ${MAX_CATEGORY_NAME_LENGTH} 個字`],
  duplicate_name: [409, '已經有同名的分類了'],
  category_not_found: [404, '找不到這個分類'],
  protected_category: [400, '「未分類」是系統分類，不能修改'],
  invalid_request: [400, '請求內容不正確'],
  nothing_selected: [400, '請至少選擇一個商家'],
  too_many_items: [400, `一次最多移動 ${MAX_MOVE_ITEMS} 個商家`],
  destination_not_found: [400, '目標分類不存在'],
  same_category: [400, '有商家已經在目標分類了，請重新整理後再選'],
  merchant_not_found: [409, '有商家已不存在，請重新整理後再試'],
  merchant_merged: [409, '已合併的商家不能移動'],
  stale_selection: [409, '有商家的分類已經被更改，請重新整理後再試'],
  live_to_uncategorized: [400, '上架中的商家不能移到「未分類」'],
  confirm_required: [400, '請先確認再移動'],
};

// --- pure helpers -------------------------------------------------------------

export function newCategoryId() {
  return `cat-${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

/** Collapse whitespace; reject blank and over-long names. */
export function normalizeCategoryName(raw) {
  if (typeof raw !== 'string') return { error: 'name_required' };
  const name = raw.replace(/\s+/g, ' ').trim();
  if (!name) return { error: 'name_required' };
  if ([...name].length > MAX_CATEGORY_NAME_LENGTH) return { error: 'name_too_long' };
  return { name };
}

function searchKey(value) {
  return typeof value === 'string' ? value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase() : '';
}

/**
 * Admin list filter. `categoryId` is 'all' (or empty) or a category id, which
 * includes 'uncategorized'; `query` matches name or slug.
 */
export function filterMerchants(merchants, { categoryId = 'all', query = '' } = {}) {
  const term = searchKey(query);
  return (Array.isArray(merchants) ? merchants : []).filter((m) => {
    if (categoryId && categoryId !== 'all' && m.categoryId !== categoryId) return false;
    if (!term) return true;
    return searchKey(m.name).includes(term) || searchKey(m.slug).includes(term);
  });
}

/**
 * Validate a move request body. Each item names the merchant AND the category
 * the admin saw it in, so the server can refuse anything that changed since.
 */
export function parseMoveRequest(body) {
  if (!body || typeof body !== 'object') return { error: 'invalid_request' };
  const destinationId = typeof body.destinationId === 'string' ? body.destinationId.trim() : '';
  if (!destinationId || destinationId.length > 64) return { error: 'destination_not_found' };
  if (!Array.isArray(body.items)) return { error: 'invalid_request' };
  if (body.items.length === 0) return { error: 'nothing_selected' };
  if (body.items.length > MAX_MOVE_ITEMS) return { error: 'too_many_items' };

  const seen = new Set();
  const items = [];
  for (const item of body.items) {
    const id = typeof item?.id === 'string' ? item.id.trim() : '';
    const source = typeof item?.sourceCategoryId === 'string' ? item.sourceCategoryId.trim() : '';
    if (!id || !source || id.length > 64 || source.length > 64) return { error: 'invalid_request' };
    if (seen.has(id)) return { error: 'invalid_request' };
    seen.add(id);
    items.push({ id, source });
  }
  return { items, destinationId };
}

/**
 * One verdict for a move, from counts. Shared by the preview (counted in JS
 * from plain reads) and the confirmed move (counted inside the writing
 * statement), so both refuse for the same reasons in the same order.
 */
export function classifyMove(v) {
  if (!v.destFound) return 'destination_not_found';
  if (v.found < v.requested) return 'merchant_not_found';
  if (v.merged > 0) return 'merchant_merged';
  if (v.stale > 0) return 'stale_selection';
  if (v.alreadyThere > 0) return 'same_category';
  if (v.liveToUncategorized > 0) return 'live_to_uncategorized';
  return null;
}

// --- reads ----------------------------------------------------------------------

export async function listCategoriesWithCounts(sql) {
  const rows = await sql`
    select c.id, c.name, c.sort_order,
      count(p.id) filter (where p.status <> 'merged')::integer as merchant_count
    from referral_categories c
    left join referral_platforms p on p.category_id = c.id
    group by c.id
    order by c.sort_order asc, c.id asc
  `;
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    sortOrder: r.sort_order,
    merchantCount: r.merchant_count ?? 0,
    isSystem: r.id === UNCATEGORIZED,
  }));
}

/** Every movable merchant (merged ones are history, not listed). */
export async function listCategorizedMerchants(sql) {
  const rows = await sql`
    select p.id, p.name, p.slug, p.status, p.category_id, c.name as category_name
    from referral_platforms p
    join referral_categories c on c.id = p.category_id
    where p.status <> 'merged'
    order by p.name collate "zh-Hant-x-icu" asc, p.id asc
  `;
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    status: r.status,
    categoryId: r.category_id,
    categoryName: r.category_name,
  }));
}

// --- writes ---------------------------------------------------------------------

// Both writes below carry the same duplicate check inline (the Neon client
// cannot compose query fragments): case- and width-insensitive, ignoring the
// row being renamed.

export async function createCategory(sql, rawName) {
  const checked = normalizeCategoryName(rawName);
  if (checked.error) return checked;
  const id = newCategoryId();

  const results = await sql.transaction([
    sql`select pg_advisory_xact_lock(hashtext(${NAME_LOCK_KEY}))`,
    sql`
      insert into referral_categories (id, name, sort_order)
      select ${id}, ${checked.name},
        (select coalesce(max(sort_order), 0) + 1 from referral_categories where id <> ${UNCATEGORIZED})
      where not exists (
        select 1 from referral_categories o
        where lower(normalize(o.name, NFKC)) = lower(normalize(${checked.name}::text, NFKC))
      )
      returning id, name, sort_order
    `,
  ]);

  const row = results[1]?.[0];
  if (!row) return { error: 'duplicate_name' };
  return { category: { id: row.id, name: row.name, sortOrder: row.sort_order } };
}

/** Rename only: the id, order and every link to it stay as they are. */
export async function renameCategory(sql, id, rawName) {
  if (typeof id !== 'string' || !id.trim() || id.length > 64) return { error: 'category_not_found' };
  if (id === UNCATEGORIZED) return { error: 'protected_category' };
  const checked = normalizeCategoryName(rawName);
  if (checked.error) return checked;

  const results = await sql.transaction([
    sql`select pg_advisory_xact_lock(hashtext(${NAME_LOCK_KEY}))`,
    sql`
      update referral_categories set name = ${checked.name}, updated_at = now()
      where id = ${id} and id <> ${UNCATEGORIZED}
        and not exists (
          select 1 from referral_categories o
          where o.id <> ${id}
            and lower(normalize(o.name, NFKC)) = lower(normalize(${checked.name}::text, NFKC))
        )
      returning id, name, sort_order
    `,
  ]);

  const row = results[1]?.[0];
  if (row) return { category: { id: row.id, name: row.name, sortOrder: row.sort_order } };

  const [exists] = await sql`select id from referral_categories where id = ${id}`;
  return { error: exists ? 'duplicate_name' : 'category_not_found' };
}

/**
 * Read-only preview: what would move, from where, to where, and whether the
 * server would accept it right now. Nothing is written.
 */
export async function previewMove(sql, request) {
  const parsed = parseMoveRequest(request);
  if (parsed.error) return parsed;
  const { items, destinationId } = parsed;

  const [rows, destRows] = await Promise.all([
    sql`
      select p.id, p.name, p.status, p.category_id, c.name as category_name
      from referral_platforms p
      join referral_categories c on c.id = p.category_id
      where p.id = any(${items.map((i) => i.id)}::text[])
    `,
    sql`select id, name from referral_categories where id = ${destinationId}`,
  ]);

  const byId = new Map(rows.map((r) => [r.id, r]));
  const dest = destRows[0] || null;
  const verdict = {
    requested: items.length,
    found: rows.length,
    destFound: Boolean(dest),
    merged: rows.filter((r) => r.status === 'merged').length,
    stale: items.filter((i) => byId.has(i.id) && byId.get(i.id).category_id !== i.source).length,
    alreadyThere: rows.filter((r) => r.category_id === destinationId).length,
    liveToUncategorized: destinationId === UNCATEGORIZED
      ? rows.filter((r) => ['active', 'wanted'].includes(r.status)).length
      : 0,
  };

  const error = classifyMove(verdict);
  if (error) return { error };

  const fromCounts = new Map();
  for (const r of rows) {
    const entry = fromCounts.get(r.category_id) || { categoryId: r.category_id, categoryName: r.category_name, count: 0 };
    entry.count += 1;
    fromCounts.set(r.category_id, entry);
  }

  return {
    preview: {
      count: rows.length,
      destination: { id: dest.id, name: dest.name },
      from: [...fromCounts.values()],
      merchants: items.map((i) => ({ id: i.id, name: byId.get(i.id).name })),
    },
  };
}

/**
 * Confirmed move. ONE statement: it locks the selected platforms, checks every
 * item (exists, not merged, still in the category the admin saw, destination
 * exists and is acceptable) and only then updates the platforms and their
 * invite codes together. If any check fails nothing is written. Statuses are
 * never touched. A database error rejects the statement as a whole.
 */
export async function moveMerchants(sql, request) {
  const parsed = parseMoveRequest(request);
  if (parsed.error) return parsed;
  const { items, destinationId } = parsed;

  const [row] = await sql`
    with req as (
      select r.id, r.source
      from jsonb_to_recordset(${JSON.stringify(items)}::jsonb) as r(id text, source text)
    ),
    dest as (
      select id from referral_categories where id = ${destinationId}
    ),
    locked as (
      select p.id, p.category_id, p.status, req.source
      from referral_platforms p
      join req on req.id = p.id
      order by p.id
      for update of p
    ),
    verdict as (
      select
        (select count(*) from req)::integer as requested,
        (select count(*) from locked)::integer as found,
        (select count(*) from dest)::integer as dest_found,
        (select count(*) from locked where status = 'merged')::integer as merged,
        (select count(*) from locked where category_id <> source)::integer as stale,
        (select count(*) from locked where category_id = ${destinationId})::integer as already_there,
        (select count(*) from locked
          where ${destinationId} = ${UNCATEGORIZED} and status in ('active', 'wanted'))::integer as live_to_uncategorized
    ),
    gate as (
      select (
        requested > 0 and found = requested and dest_found = 1 and merged = 0
        and stale = 0 and already_there = 0 and live_to_uncategorized = 0
      ) as pass
      from verdict
    ),
    moved as (
      update referral_platforms p
      set category_id = ${destinationId}, updated_at = now()
      from locked l
      where p.id = l.id and (select pass from gate)
      returning p.id
    ),
    moved_codes as (
      update invite_codes ic
      set category_id = ${destinationId}, updated_at = now()
      where ic.platform_id in (select id from moved)
      returning ic.id
    )
    select
      v.requested, v.found, v.dest_found, v.merged, v.stale, v.already_there, v.live_to_uncategorized,
      (select pass from gate) as pass,
      (select count(*) from moved)::integer as moved,
      (select count(*) from moved_codes)::integer as moved_codes
    from verdict v
  `;

  if (!row) return { error: 'invalid_request' };

  const error = classifyMove({
    requested: row.requested,
    found: row.found,
    destFound: row.dest_found > 0,
    merged: row.merged,
    stale: row.stale,
    alreadyThere: row.already_there,
    liveToUncategorized: row.live_to_uncategorized,
  });
  if (error) return { error };
  if (!row.pass) return { error: 'invalid_request' };

  return { moved: row.moved, movedCodes: row.moved_codes, destinationId };
}
