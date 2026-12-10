/**
 * Bulk catalog import: a small list of platforms the admin has already checked
 * (JSON) becomes pending platforms in the normal review queue. Nothing is
 * published here and nothing is fetched: every entry carries the official page
 * the admin looked at, and an icon only ever arrives through the existing
 * upload, once the rights to show it are recorded.
 *
 * This file is the pure part (parsing, validation, dedupe). The admin page uses
 * it for an instant syntax check; lib/platformAdmin.js plans again on the
 * server against the database before writing anything.
 */
import { normaliseReferralUrl, validateInviteValue, VALIDATION_MESSAGES } from './inviteCodeFormat.js';

export const MAX_IMPORT_ENTRIES = 100;
const MAX_ALIASES = 20;
const MAX_NAME_LENGTH = 60;
const UNCATEGORIZED = 'uncategorized';

/** The only grounds on which a platform's logo may be shown. */
export const ICON_LICENSES = {
  'own-work': '自行製作',
  'written-permission': '平台書面授權',
  'press-kit': '平台官方品牌素材（允許使用）',
  cc0: 'CC0／公眾領域',
  'cc-by': 'CC BY（需標示出處）',
};

export const IMPORT_ACTIONS = {
  create: '將新增為待審核',
  update_provenance: '將更新來源資料',
  created: '已新增為待審核',
  updated: '已更新來源資料',
  already_imported: '已匯入過',
  exists: '已有此平台',
  duplicate: '批次內重複',
  invalid: '資料有誤',
};

const KNOWN_FIELDS = new Set([
  'name', 'aliases', 'categoryId', 'sourceUrl', 'icon', 'activityDescription',
  'acceptsPlainCode', 'acceptsReferralUrl', 'codePattern', 'codeExample', 'codeHint',
]);

// When one name matches several rows, report the one that matters most.
const STATUS_RANK = { active: 0, wanted: 1, pending: 2, inactive: 3, rejected: 4, merged: 5 };

/** Same normalisation as stored aliases and the lower(name) checks. */
export function nameKey(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Looser key for "probably the same platform" warnings (LINE Bank / linebank). */
export function looseKey(value) {
  return nameKey(value).replace(/[\s\-_.・·/]+/g, '');
}

function text(value, label, max, errors) {
  if (value == null) return null;
  if (typeof value !== 'string') {
    errors.push(`${label} 必須是文字`);
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length > max) errors.push(`${label} 太長了（上限 ${max} 字）`);
  return trimmed || null;
}

function url(value, label, errors) {
  if (value == null || (typeof value === 'string' && !value.trim())) {
    errors.push(`缺少${label}`);
    return null;
  }
  if (typeof value !== 'string') {
    errors.push(`${label}必須是文字`);
    return null;
  }
  const result = normaliseReferralUrl(value);
  if (result.error) {
    errors.push(`${label}：${VALIDATION_MESSAGES[result.error] || '網址無效'}`);
    return null;
  }
  return result.url;
}

function flag(value, label, errors) {
  if (value == null) return false;
  // Boolean("false") is true; a quoted flag is a mistake, not a yes.
  if (typeof value !== 'boolean') errors.push(`${label} 必須是 true 或 false`);
  return value === true;
}

/** Returns { entry, errors, warnings }; `entry` is missing when there are errors. */
export function validateEntry(raw, categoryIds) {
  const errors = [];
  const warnings = [];

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { errors: ['每一筆都必須是物件'], warnings };
  }

  const unknown = Object.keys(raw).filter((k) => !KNOWN_FIELDS.has(k));
  if (unknown.some((k) => /^icon.?url$/i.test(k))) {
    warnings.push('不會匯入圖示網址；審核時請用「上傳圖示」加入有授權的圖示');
  }
  const ignored = unknown.filter((k) => !/^icon.?url$/i.test(k));
  if (ignored.length) warnings.push(`未知欄位已略過：${ignored.join(', ')}`);

  const name = typeof raw.name === 'string' ? raw.name.trim().replace(/\s+/g, ' ') : '';
  if (!name) errors.push('平台名稱為必填');
  else if (name.length > MAX_NAME_LENGTH) errors.push('平台名稱太長了');

  const sourceUrl = url(raw.sourceUrl, '來源網址（sourceUrl）', errors);

  let categoryId = UNCATEGORIZED;
  if (raw.categoryId != null && String(raw.categoryId).trim()) {
    categoryId = String(raw.categoryId).trim();
    if (!categoryIds.has(categoryId)) errors.push(`分類「${categoryId}」不存在`);
  }

  let aliases = [];
  if (raw.aliases != null) {
    if (!Array.isArray(raw.aliases) || raw.aliases.some((a) => typeof a !== 'string')) {
      errors.push('aliases 必須是文字陣列');
    } else {
      aliases = [...new Set(raw.aliases.map(nameKey).filter(Boolean))].filter((a) => a !== nameKey(name));
      if (aliases.some((a) => a.length > MAX_NAME_LENGTH)) errors.push('別名太長了');
      if (aliases.length > MAX_ALIASES) errors.push(`別名最多 ${MAX_ALIASES} 個`);
    }
  }

  const acceptsPlainCode = flag(raw.acceptsPlainCode, 'acceptsPlainCode', errors);
  const acceptsReferralUrl = flag(raw.acceptsReferralUrl, 'acceptsReferralUrl', errors);

  const codePattern = text(raw.codePattern, 'codePattern', 300, errors);
  let patternOk = true;
  if (codePattern) {
    try {
      new RegExp(`^(?:${codePattern})$`);
    } catch {
      patternOk = false;
      errors.push('格式規則（正規表示式）寫法有誤');
    }
  }

  const codeExample = text(raw.codeExample, 'codeExample', 120, errors);
  if (codeExample && patternOk) {
    const check = validateInviteValue({ acceptsPlainCode, acceptsReferralUrl, codePattern }, codeExample);
    if (check.error) errors.push(`範例不符合規則：${VALIDATION_MESSAGES[check.error] || check.error}`);
  }

  let icon = null;
  if (raw.icon != null) {
    if (typeof raw.icon !== 'object' || Array.isArray(raw.icon)) {
      errors.push('icon 必須是物件');
    } else {
      const license = typeof raw.icon.license === 'string' ? raw.icon.license.trim() : '';
      if (!Object.hasOwn(ICON_LICENSES, license)) {
        errors.push(`圖示授權（icon.license）必須是 ${Object.keys(ICON_LICENSES).join(' / ')} 之一`);
      }
      const iconSourceUrl = url(raw.icon.sourceUrl, '圖示授權來源（icon.sourceUrl）', errors);
      const note = text(raw.icon.note, 'icon.note', 300, errors);
      if (license === 'written-permission' && !note) {
        errors.push('書面授權請在 icon.note 註明授權人與日期');
      }
      icon = { license, sourceUrl: iconSourceUrl, note };
    }
  }

  const entry = {
    key: nameKey(name),
    name,
    aliases,
    categoryId,
    sourceUrl,
    icon,
    activityDescription: text(raw.activityDescription, 'activityDescription', 1000, errors),
    acceptsPlainCode,
    acceptsReferralUrl,
    codePattern,
    codeExample,
    codeHint: text(raw.codeHint, 'codeHint', 200, errors),
  };

  return errors.length ? { errors, warnings } : { entry, errors, warnings };
}

function sameProvenance(platform, entry) {
  return (platform.sourceUrl || null) === entry.sourceUrl
    && (platform.iconLicense || null) === (entry.icon?.license || null)
    && (platform.iconSourceUrl || null) === (entry.icon?.sourceUrl || null)
    && (platform.iconNote || null) === (entry.icon?.note || null);
}

function summary(platform) {
  return { id: platform.id, name: platform.name, status: platform.status };
}

/**
 * Decide what happens to each entry. `context` is the current database:
 *   categoryIds: iterable of category ids
 *   platforms:   [{ id, name, status, importKey?, sourceUrl?, iconLicense?, iconSourceUrl?, iconNote? }]
 *   aliases:     [{ alias, platformId }]
 * Returns { rows, counts } or { error }. Only 'create' and 'update_provenance'
 * rows are written.
 */
export function planImport(rawEntries, context) {
  if (!Array.isArray(rawEntries)) return { error: '匯入資料必須是陣列' };
  if (!rawEntries.length) return { error: '沒有任何資料' };
  if (rawEntries.length > MAX_IMPORT_ENTRIES) return { error: `一次最多匯入 ${MAX_IMPORT_ENTRIES} 筆` };

  const categoryIds = new Set(context.categoryIds);
  const byImportKey = new Map();
  const byName = new Map();
  const byLoose = new Map();
  for (const p of context.platforms) {
    if (p.importKey) byImportKey.set(p.importKey, p);
    const key = nameKey(p.name);
    const current = byName.get(key);
    if (!current || (STATUS_RANK[p.status] ?? 9) < (STATUS_RANK[current.status] ?? 9)) byName.set(key, p);
    if (!byLoose.has(looseKey(p.name))) byLoose.set(looseKey(p.name), p);
  }
  const byId = new Map(context.platforms.map((p) => [p.id, p]));
  const byAlias = new Map();
  for (const a of context.aliases) {
    const p = byId.get(a.platformId);
    if (!p) continue;
    byAlias.set(nameKey(a.alias), p);
    if (!byLoose.has(looseKey(a.alias))) byLoose.set(looseKey(a.alias), p);
  }

  const seen = new Map();
  const rows = rawEntries.map((raw, index) => {
    const { entry, errors, warnings } = validateEntry(raw, categoryIds);
    if (!entry) {
      const name = typeof raw?.name === 'string' ? raw.name.trim() : '';
      return { index, name, action: 'invalid', errors, warnings };
    }

    const base = { index, name: entry.name, entry, errors, warnings };
    const keys = [entry.key, ...entry.aliases];
    const earlier = keys.map((k) => seen.get(k)).find((v) => v !== undefined);
    for (const k of keys) if (!seen.has(k)) seen.set(k, index);

    // First, so a second copy in the file can never overwrite the first one's
    // provenance on a repeat import.
    if (earlier !== undefined) {
      errors.push(`與第 ${earlier + 1} 筆的名稱或別名重複`);
      return { ...base, action: 'duplicate' };
    }

    // Our own earlier import, found even if the admin renamed or merged it.
    const imported = byImportKey.get(entry.key);
    if (imported) {
      if (sameProvenance(imported, entry)) return { ...base, action: 'already_imported', match: summary(imported) };
      if (imported.status === 'merged') {
        warnings.push('平台已合併到其他平台，來源與圖示授權資料不會再更新');
        return { ...base, action: 'already_imported', match: summary(imported) };
      }
      return { ...base, action: 'update_provenance', match: summary(imported) };
    }

    for (const k of keys) {
      const hit = byName.get(k) || byAlias.get(k);
      if (hit) {
        const what = k === entry.key ? '名稱' : `別名「${k}」`;
        errors.push(`${what}已屬於「${hit.name}」`);
        return { ...base, action: 'exists', match: summary(hit) };
      }
    }

    const similar = keys.map((k) => byLoose.get(looseKey(k))).find(Boolean);
    if (similar) warnings.push(`名稱與「${similar.name}」相近，審核時若是同一個平台請用「合併」`);

    return { ...base, action: 'create' };
  });

  return { rows, counts: countActions(rows) };
}

export function countActions(rows) {
  const counts = {};
  for (const r of rows) counts[r.action] = (counts[r.action] || 0) + 1;
  return counts;
}

/** Accepts `[...]` or `{ "batchLabel": "...", "entries": [...] }`. */
export function parseImportJson(input) {
  let data;
  try {
    data = JSON.parse(String(input ?? ''));
  } catch (err) {
    return { error: `JSON 格式錯誤：${err.message}` };
  }
  if (Array.isArray(data)) return { entries: data, batchLabel: '' };
  if (data && typeof data === 'object' && Array.isArray(data.entries)) {
    return { entries: data.entries, batchLabel: typeof data.batchLabel === 'string' ? data.batchLabel : '' };
  }
  return { error: '請提供陣列，或 { "batchLabel": "…", "entries": [ … ] }' };
}
