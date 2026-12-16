import { randomUUID } from 'crypto';
import { neon } from '@neondatabase/serverless';
import { validateInviteValue } from './inviteCodeFormat';
import { notifyUsers } from './notifications';
import { countActions, planImport } from './catalogImport';
import { brandAssignmentQuery, checkBrandAssignment } from './brandData';

let sqlClient;

function getSql() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required for platform admin queries');
  }

  sqlClient ??= neon(process.env.DATABASE_URL);
  return sqlClient;
}

export const UNCATEGORIZED = 'uncategorized';

function adminPlatform(row) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    status: row.status,
    categoryId: row.category_id,
    categoryName: row.category_name || '',
    activityDescription: row.activity_description || '',
    acceptsPlainCode: row.accepts_plain_code,
    acceptsReferralUrl: row.accepts_referral_url,
    codePattern: row.code_pattern || '',
    codeExample: row.code_example || '',
    codeHint: row.code_hint || '',
    isPopular: row.is_popular,
    iconUrl: row.icon_url || null,
    reviewNote: row.review_note || null,
    reviewedBy: row.reviewed_by || null,
    reviewedAt: row.reviewed_at || null,
    mergedInto: row.merged_into || null,
    mergedIntoName: row.merged_into_name || null,
    // Not on the row at all before the brand migration has run.
    brandId: row.brand_id ?? null,
    productType: row.product_type ?? null,
    brandDisplayName: row.brand_display_name ?? null,
    brandSortOrder: row.brand_sort_order ?? null,
    aliases: row.aliases || [],
    activeCodes: row.active_codes ?? 0,
    totalCodes: row.total_codes ?? 0,
    requesterCount: row.requester_count ?? 0,
    createdAt: row.created_at,
    importSource: row.import_source_url
      ? {
          sourceUrl: row.import_source_url,
          iconLicense: row.import_icon_license || null,
          iconSourceUrl: row.import_icon_source_url || null,
          iconNote: row.import_icon_note || null,
          batchLabel: row.import_batch_label || null,
          importedBy: row.import_imported_by,
          importedAt: row.import_imported_at,
        }
      : null,
  };
}

export async function listAdminPlatforms() {
  const sql = getSql();
  const rows = await sql`
    select
      p.*,
      c.name as category_name,
      m.name as merged_into_name,
      coalesce(codes.active_codes, 0) as active_codes,
      coalesce(codes.total_codes, 0) as total_codes,
      coalesce(codes.requester_count, 0) as requester_count,
      coalesce(al.aliases, '[]'::json) as aliases,
      imp.source_url as import_source_url,
      imp.icon_license as import_icon_license,
      imp.icon_source_url as import_icon_source_url,
      imp.icon_note as import_icon_note,
      imp.batch_label as import_batch_label,
      imp.imported_by as import_imported_by,
      imp.imported_at as import_imported_at
    from referral_platforms p
    join referral_categories c on c.id = p.category_id
    left join referral_platforms m on m.id = p.merged_into
    left join referral_platform_imports imp on imp.platform_id = p.id
    left join lateral (
      select
        count(*) filter (where ic.status = 'active')::integer as active_codes,
        count(*)::integer as total_codes,
        count(distinct ic.user_id)::integer as requester_count
      from invite_codes ic
      where ic.platform_id = p.id and ic.status <> 'deleted'
    ) codes on true
    left join lateral (
      select json_agg(a.alias order by a.alias) as aliases
      from referral_platform_aliases a
      where a.platform_id = p.id
    ) al on true
    order by
      case p.status when 'pending' then 0 when 'active' then 1 when 'wanted' then 2
        when 'inactive' then 3 when 'rejected' then 4 else 5 end,
      p.created_at desc,
      p.name collate "zh-Hant-x-icu" asc
  `;

  return rows.map(adminPlatform);
}

async function getPlatformRow(sql, id) {
  const [row] = await sql`select * from referral_platforms where id = ${id} limit 1`;
  return row || null;
}

async function reloadAdminPlatform(id) {
  const all = await listAdminPlatforms();
  return all.find((p) => p.id === id) || null;
}

/** Everyone who should hear about a decision on this platform. */
async function platformAudience(sql, platform) {
  const rows = await sql`
    select distinct user_id
    from invite_codes
    where platform_id = ${platform.id} and status <> 'deleted' and user_id is not null
  `;
  return [...rows.map((r) => r.user_id), platform.requested_by].filter(Boolean);
}

export function defaultSlug(name) {
  return String(name || '')
    .trim()
    .replace(/[\s/\\?#%&]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function cleanText(value, max = 500) {
  const text = String(value ?? '').trim();
  return text ? text.slice(0, max) : null;
}

/**
 * Validate and normalise the editable fields. Returns { fields } or { error }.
 * `requireReady` is for approval: a live platform needs a real category and
 * a real slug.
 */
async function checkFields(sql, id, input, { requireReady = false } = {}) {
  const name = String(input.name ?? '').trim().replace(/\s+/g, ' ');
  if (!name) return { error: '平台名稱為必填' };
  if (name.length > 60) return { error: '平台名稱太長了' };

  const slug = String(input.slug ?? '').trim() || defaultSlug(name);
  if (!slug || slug.length > 80 || /[\s/\\?#%]/.test(slug)) {
    return { error: '網址代稱不能有空白或 / ? # % 等符號' };
  }
  if (requireReady && slug.startsWith('pending-')) {
    return { error: '請替平台設定正式的網址代稱' };
  }

  const categoryId = String(input.categoryId ?? '').trim();
  if (!categoryId) return { error: '請選擇分類' };
  if (requireReady && categoryId === UNCATEGORIZED) return { error: '上架前請選擇分類' };

  const [category] = await sql`select id from referral_categories where id = ${categoryId}`;
  if (!category) return { error: '分類不存在' };

  const [slugTaken] = await sql`
    select id from referral_platforms where slug = ${slug} and id <> ${id} limit 1
  `;
  if (slugTaken) return { error: '這個網址代稱已經有平台在用了' };

  const [nameTaken] = await sql`
    select id from referral_platforms
    where lower(name) = ${name.toLowerCase()} and id <> ${id}
      and status in ('active', 'wanted', 'pending', 'inactive')
    limit 1
  `;
  if (nameTaken) return { error: '已經有同名的平台，請改用「合併」' };

  const codePattern = cleanText(input.codePattern, 300);
  if (codePattern) {
    try {
      new RegExp(`^(?:${codePattern})$`);
    } catch {
      return { error: '格式規則（正規表示式）寫法有誤' };
    }
  }

  return {
    fields: {
      name,
      slug,
      categoryId,
      activityDescription: cleanText(input.activityDescription, 1000),
      acceptsPlainCode: Boolean(input.acceptsPlainCode),
      acceptsReferralUrl: Boolean(input.acceptsReferralUrl),
      codePattern,
      codeExample: cleanText(input.codeExample, 120),
      codeHint: cleanText(input.codeHint, 200),
      isPopular: Boolean(input.isPopular),
    },
  };
}

function updateFieldsQuery(sql, id, f) {
  return sql`
    update referral_platforms set
      name = ${f.name},
      slug = ${f.slug},
      category_id = ${f.categoryId},
      activity_description = ${f.activityDescription},
      accepts_plain_code = ${f.acceptsPlainCode},
      accepts_referral_url = ${f.acceptsReferralUrl},
      code_pattern = ${f.codePattern},
      code_example = ${f.codeExample},
      code_hint = ${f.codeHint},
      is_popular = ${f.isPopular},
      updated_at = now()
    where id = ${id}
  `;
}

/**
 * Replace a platform's aliases. An alias already pointing at another platform
 * is moved here: one spelling can only resolve to one platform.
 */
function aliasQueries(sql, platformId, aliases, adminEmail) {
  const list = [...new Set(
    (aliases || [])
      .map((a) => String(a).trim().replace(/\s+/g, ' ').toLowerCase())
      .filter((a) => a && a.length <= 60),
  )];

  return [
    sql`delete from referral_platform_aliases where platform_id = ${platformId} and not (alias = any(${list}::text[]))`,
    sql`
      insert into referral_platform_aliases (alias, platform_id, created_by)
      select a, ${platformId}, ${adminEmail} from unnest(${list}::text[]) as a
      on conflict (alias) do update set platform_id = excluded.platform_id
    `,
  ];
}

/**
 * Codes that do not fit the platform's (new) rules are taken offline rather
 * than served broken. Returns the queries and the owners to tell.
 */
function revalidateCodes(sql, codes, platform) {
  const rules = {
    acceptsPlainCode: platform.accepts_plain_code ?? platform.acceptsPlainCode,
    acceptsReferralUrl: platform.accepts_referral_url ?? platform.acceptsReferralUrl,
    codePattern: platform.code_pattern ?? platform.codePattern,
  };

  const invalid = codes.filter((c) => {
    if (c.status !== 'active') return false;
    const value = c.referral_url || c.code || '';
    return Boolean(validateInviteValue(rules, value).error);
  });

  return {
    invalidOwners: invalid.map((c) => c.user_id).filter(Boolean),
    queries: invalid.length
      ? [sql`
          update invite_codes set status = 'inactive', updated_at = now()
          where id = any(${invalid.map((c) => c.id)}::text[])
        `]
      : [],
  };
}

async function liveCodes(sql, platformId) {
  return sql`
    select id, user_id, code, referral_url, status
    from invite_codes
    where platform_id = ${platformId} and status <> 'deleted'
  `;
}

export async function savePlatform(id, input, adminEmail) {
  const sql = getSql();
  const platform = await getPlatformRow(sql, id);
  if (!platform) return { error: '找不到平台' };
  if (platform.status === 'merged') return { error: '已合併的平台不能再編輯' };

  const checked = await checkFields(sql, id, input, { requireReady: platform.status === 'active' });
  if (checked.error) return checked;
  const brand = await checkBrandAssignment(sql, input);
  if (brand.error) return brand;

  const queries = [
    updateFieldsQuery(sql, id, checked.fields),
    // Codes keep the platform's category (as approve and merge already do);
    // saving a new category used to leave them behind in the old one.
    sql`
      update invite_codes set category_id = ${checked.fields.categoryId}, updated_at = now()
      where platform_id = ${id} and category_id <> ${checked.fields.categoryId}
    `,
  ];
  if (Array.isArray(input.aliases)) queries.push(...aliasQueries(sql, id, input.aliases, adminEmail));
  if (brand.assignment) queries.push(brandAssignmentQuery(sql, id, brand.assignment));

  let invalidOwners = [];
  if (platform.status === 'active') {
    const result = revalidateCodes(sql, await liveCodes(sql, id), {
      accepts_plain_code: checked.fields.acceptsPlainCode,
      accepts_referral_url: checked.fields.acceptsReferralUrl,
      code_pattern: checked.fields.codePattern,
    });
    queries.push(...result.queries);
    invalidOwners = result.invalidOwners;
  }

  await sql.transaction(queries);

  if (invalidOwners.length) {
    await notifyUsers(invalidOwners, {
      type: 'code_format_invalid',
      params: { platformName: checked.fields.name },
      link: '/manageCode',
    });
  }

  return { platform: await reloadAdminPlatform(id) };
}

export async function approvePlatform(id, input, adminEmail) {
  const sql = getSql();
  const platform = await getPlatformRow(sql, id);
  if (!platform) return { error: '找不到平台' };
  if (!['pending', 'rejected'].includes(platform.status)) return { error: '只有待審核或已拒絕的平台可以核准' };

  const checked = await checkFields(sql, id, input, { requireReady: true });
  if (checked.error) return checked;
  const f = checked.fields;
  // Optional: approving without a brand works exactly as before.
  const brand = await checkBrandAssignment(sql, input);
  if (brand.error) return brand;

  const codes = await liveCodes(sql, id);
  const { queries: invalidQueries, invalidOwners } = revalidateCodes(sql, codes, {
    accepts_plain_code: f.acceptsPlainCode,
    accepts_referral_url: f.acceptsReferralUrl,
    code_pattern: f.codePattern,
  });

  await sql.transaction([
    updateFieldsQuery(sql, id, f),
    sql`
      update referral_platforms set
        status = 'active', review_note = null,
        reviewed_by = ${adminEmail}, reviewed_at = now(), updated_at = now()
      where id = ${id}
    `,
    // Codes keep the platform's category.
    sql`update invite_codes set category_id = ${f.categoryId}, updated_at = now() where platform_id = ${id}`,
    ...(Array.isArray(input.aliases) ? aliasQueries(sql, id, input.aliases, adminEmail) : []),
    ...(brand.assignment ? [brandAssignmentQuery(sql, id, brand.assignment)] : []),
    ...invalidQueries,
  ]);

  const audience = await platformAudience(sql, { ...platform, id });
  await notifyUsers(audience, {
    type: 'platform_approved',
    params: { platformName: f.name, slug: f.slug },
    link: '/manageCode',
  });
  if (invalidOwners.length) {
    await notifyUsers(invalidOwners, {
      type: 'code_format_invalid',
      params: { platformName: f.name },
      link: '/manageCode',
    });
  }

  return { platform: await reloadAdminPlatform(id), slug: f.slug };
}

export async function rejectPlatform(id, reason, adminEmail) {
  const sql = getSql();
  const platform = await getPlatformRow(sql, id);
  if (!platform) return { error: '找不到平台' };
  if (platform.status !== 'pending') return { error: '只有待審核的平台可以拒絕' };

  const note = cleanText(reason, 300);
  if (!note) return { error: '請填寫不通過的原因，會顯示給使用者' };

  await sql`
    update referral_platforms set
      status = 'rejected', review_note = ${note},
      reviewed_by = ${adminEmail}, reviewed_at = now(), updated_at = now()
    where id = ${id}
  `;

  await notifyUsers(await platformAudience(sql, platform), {
    type: 'platform_rejected',
    params: { platformName: platform.name, reason: note },
    link: '/manageCode',
  });

  return { platform: await reloadAdminPlatform(id) };
}

/**
 * Fold a requested platform (usually a typo or a duplicate) into a live one:
 * its codes move to the target, its name becomes an alias of the target so
 * the next person typing it lands there, and its requesters are told.
 */
export async function mergePlatform(sourceId, targetId, adminEmail) {
  const sql = getSql();
  if (sourceId === targetId) return { error: '不能合併到自己' };

  const [source, target] = await Promise.all([getPlatformRow(sql, sourceId), getPlatformRow(sql, targetId)]);
  if (!source || !target) return { error: '找不到平台' };
  if (!['pending', 'rejected'].includes(source.status)) return { error: '只有待審核或已拒絕的平台可以合併' };
  if (!['active', 'wanted'].includes(target.status)) return { error: '只能合併到已上架的平台' };

  const audience = await platformAudience(sql, source);
  const codes = await liveCodes(sql, sourceId);

  // A user who already has the same code on the target would break the
  // one-code-per-owner rule; their copy from the request is dropped.
  const targetCodes = await sql`
    select user_id, code, referral_url
    from invite_codes
    where platform_id = ${targetId} and status <> 'deleted' and user_id is not null
  `;
  const taken = new Set(targetCodes.flatMap((c) => [
    c.code ? `${c.user_id}|c|${c.code}` : null,
    c.referral_url ? `${c.user_id}|u|${c.referral_url}` : null,
  ]).filter(Boolean));

  const duplicates = codes.filter((c) =>
    c.user_id && ((c.code && taken.has(`${c.user_id}|c|${c.code}`))
      || (c.referral_url && taken.has(`${c.user_id}|u|${c.referral_url}`))));
  const duplicateIds = new Set(duplicates.map((c) => c.id));
  const moving = codes.filter((c) => !duplicateIds.has(c.id));

  const { queries: invalidQueries, invalidOwners } = revalidateCodes(sql, moving, target);

  await sql.transaction([
    ...(duplicates.length
      ? [sql`
          update invite_codes set status = 'deleted', updated_at = now()
          where id = any(${[...duplicateIds]}::text[])
        `]
      : []),
    sql`
      update invite_codes
      set platform_id = ${targetId}, category_id = ${target.category_id}, updated_at = now()
      where platform_id = ${sourceId} and status <> 'deleted'
    `,
    ...invalidQueries,
    sql`update referral_platform_aliases set platform_id = ${targetId} where platform_id = ${sourceId}`,
    sql`
      insert into referral_platform_aliases (alias, platform_id, created_by)
      values (${source.name.toLowerCase()}, ${targetId}, ${adminEmail})
      on conflict (alias) do update set platform_id = excluded.platform_id
    `,
    sql`
      update referral_platforms set
        status = 'merged', merged_into = ${targetId},
        reviewed_by = ${adminEmail}, reviewed_at = now(), updated_at = now()
      where id = ${sourceId}
    `,
  ]);

  await notifyUsers(audience, {
    type: 'platform_merged',
    params: { requestedName: source.name, platformName: target.name, slug: target.slug },
    link: '/manageCode',
  });
  if (invalidOwners.length) {
    await notifyUsers(invalidOwners, {
      type: 'code_format_invalid',
      params: { platformName: target.name },
      link: '/manageCode',
    });
  }

  return { platform: await reloadAdminPlatform(sourceId), slug: target.slug, moved: moving.length };
}

/** Take a live platform down or put it back up. */
export async function setPlatformLive(id, live, adminEmail) {
  const sql = getSql();
  const platform = await getPlatformRow(sql, id);
  if (!platform) return { error: '找不到平台' };

  if (live) {
    if (platform.status !== 'inactive') return { error: '只有已下架的平台可以重新上架' };
    if (platform.category_id === UNCATEGORIZED || platform.slug.startsWith('pending-')) {
      return { error: '請先設定分類與網址代稱' };
    }
  } else if (!['active', 'wanted'].includes(platform.status)) {
    return { error: '只有上架中的平台可以下架' };
  }

  await sql`
    update referral_platforms set
      status = ${live ? 'active' : 'inactive'},
      reviewed_by = ${adminEmail}, reviewed_at = now(), updated_at = now()
    where id = ${id}
  `;

  if (!live) {
    await notifyUsers(await platformAudience(sql, platform), {
      type: 'platform_deactivated',
      params: { platformName: platform.name },
      link: '/manageCode',
    });
  }

  return { platform: await reloadAdminPlatform(id) };
}

export async function setPlatformIcon(id, iconUrl) {
  const sql = getSql();
  const [row] = await sql`
    update referral_platforms set icon_url = ${iconUrl}, updated_at = now()
    where id = ${id}
    returning id, icon_url
  `;
  return row ? { iconUrl: row.icon_url } : null;
}

/**
 * `imported` / `icon_license` let the upload route refuse an icon for an
 * imported platform whose rights were never recorded.
 */
export async function getPlatformIconUrl(id) {
  const sql = getSql();
  const [row] = await sql`
    select p.icon_url, p.slug, (imp.platform_id is not null) as imported, imp.icon_license
    from referral_platforms p
    left join referral_platform_imports imp on imp.platform_id = p.id
    where p.id = ${id}
  `;
  return row || null;
}

async function loadImportContext(sql) {
  const [categories, platforms, aliases] = await Promise.all([
    sql`select id from referral_categories`,
    sql`
      select p.id, p.name, p.status, imp.import_key, imp.source_url,
        imp.icon_license, imp.icon_source_url, imp.icon_note
      from referral_platforms p
      left join referral_platform_imports imp on imp.platform_id = p.id
    `,
    sql`select alias, platform_id from referral_platform_aliases`,
  ]);

  return {
    categoryIds: categories.map((c) => c.id),
    platforms: platforms.map((p) => ({
      id: p.id,
      name: p.name,
      status: p.status,
      importKey: p.import_key,
      sourceUrl: p.source_url,
      iconLicense: p.icon_license,
      iconSourceUrl: p.icon_source_url,
      iconNote: p.icon_note,
    })),
    aliases: aliases.map((a) => ({ alias: a.alias, platformId: a.platform_id })),
  };
}

export async function previewCatalogImport(entries) {
  const sql = getSql();
  const plan = planImport(entries, await loadImportContext(sql));
  return plan.error ? plan : { mode: 'preview', ...plan };
}

/**
 * One statement per new platform, so the platform, its provenance and its
 * aliases land together. `on conflict do nothing` covers a pending platform of
 * the same name created since the plan was made: that row comes back empty
 * and is reported as existing instead of being doubled.
 */
function createImportedQuery(sql, e, batchLabel, adminEmail) {
  const id = randomUUID().replace(/-/g, '').slice(0, 16);
  return sql`
    with created as (
      insert into referral_platforms (
        id, category_id, name, slug, status, activity_description,
        accepts_plain_code, accepts_referral_url, code_pattern, code_example, code_hint
      ) values (
        ${id}, ${e.categoryId}, ${e.name}, ${`pending-${id}`}, 'pending', ${e.activityDescription},
        ${e.acceptsPlainCode}, ${e.acceptsReferralUrl}, ${e.codePattern}, ${e.codeExample}, ${e.codeHint}
      )
      on conflict do nothing
      returning id
    ),
    provenance as (
      insert into referral_platform_imports (
        platform_id, import_key, source_url, icon_license, icon_source_url, icon_note, batch_label, imported_by
      )
      select id, ${e.key}, ${e.sourceUrl}, ${e.icon?.license || null}, ${e.icon?.sourceUrl || null},
        ${e.icon?.note || null}, ${batchLabel}, ${adminEmail}
      from created
    ),
    new_aliases as (
      insert into referral_platform_aliases (alias, platform_id, created_by)
      select a, created.id, ${adminEmail} from created, unnest(${e.aliases}::text[]) as a
      on conflict (alias) do nothing
    )
    select id from created
  `;
}

function updateProvenanceQuery(sql, platformId, e, batchLabel) {
  return sql`
    update referral_platform_imports imp set
      source_url = ${e.sourceUrl},
      icon_license = ${e.icon?.license || null},
      icon_source_url = ${e.icon?.sourceUrl || null},
      icon_note = ${e.icon?.note || null},
      batch_label = coalesce(${batchLabel}, imp.batch_label),
      updated_at = now()
    from referral_platforms p
    where imp.platform_id = ${platformId} and p.id = imp.platform_id and p.status <> 'merged'
    returning imp.platform_id as id
  `;
}

/**
 * Plan again against the database (the preview the admin saw may be stale),
 * then write the whole batch in one transaction. Running the same file twice
 * creates nothing the second time.
 */
export async function runCatalogImport(entries, batchLabel, adminEmail) {
  const sql = getSql();
  const plan = planImport(entries, await loadImportContext(sql));
  if (plan.error) return plan;

  const label = cleanText(batchLabel, 120);
  const writes = plan.rows.filter((r) => r.action === 'create' || r.action === 'update_provenance');
  const results = writes.length
    ? await sql.transaction(writes.map((r) => (r.action === 'create'
      ? createImportedQuery(sql, r.entry, label, adminEmail)
      : updateProvenanceQuery(sql, r.match.id, r.entry, label))))
    : [];

  writes.forEach((row, i) => {
    const written = results[i]?.length > 0;
    if (row.action === 'create') {
      row.action = written ? 'created' : 'exists';
      if (!written) row.errors.push('匯入時已有同名的待審核平台');
    } else {
      row.action = written ? 'updated' : 'already_imported';
    }
  });

  return {
    mode: 'import',
    rows: plan.rows,
    counts: countActions(plan.rows),
    platforms: await listAdminPlatforms(),
  };
}
