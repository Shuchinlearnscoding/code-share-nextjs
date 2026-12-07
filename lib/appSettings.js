import { neon } from '@neondatabase/serverless';

let sqlClient;

function getSql() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required for app settings');
  }

  if (!sqlClient) {
    sqlClient = neon(process.env.DATABASE_URL);
  }

  return sqlClient;
}

function envInt(name) {
  const raw = Number.parseInt(process.env[name] || '', 10);
  return Number.isFinite(raw) ? raw : null;
}

/**
 * Settings an admin can change at /admin/settings. The env var is only a
 * bootstrap default: once a row exists in app_settings, the row wins, so
 * changing a value no longer needs a redeploy.
 */
export const SETTING_DEFS = {
  reportSuspendThreshold: {
    key: 'reportSuspendThreshold',
    type: 'integer',
    min: 1,
    max: 100,
    get fallback() {
      return envInt('REPORT_SUSPEND_THRESHOLD') ?? 3;
    },
    label: '自動下架門檻（檢舉人數）',
    description:
      '同一組邀請碼被幾個「不同帳號」回報無法使用之後，自動暫時下架。下架後不會再被配對到，碼的擁有者可在「管理邀請碼」確認仍有效後重新上架。',
  },
};

function coerce(def, raw) {
  if (def.type === 'integer') {
    const value = Number.parseInt(raw, 10);
    if (!Number.isFinite(value)) return null;
    if (def.min != null && value < def.min) return null;
    if (def.max != null && value > def.max) return null;
    return value;
  }

  return raw;
}

export function defaultSettings() {
  return Object.fromEntries(
    Object.values(SETTING_DEFS).map((def) => [def.key, def.fallback]),
  );
}

// Settings are read on ordinary page loads, so keep a short per-instance cache
// rather than hitting the database every time. An admin edit clears it for the
// instance that served the edit; other instances pick it up within the TTL.
const CACHE_TTL_MS = 30_000;
let cache = null;

export function clearSettingsCache() {
  cache = null;
}

export async function getSettings() {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) {
    return cache.values;
  }

  const values = defaultSettings();

  try {
    const sql = getSql();
    const rows = await sql`select key, value from app_settings`;

    for (const row of rows) {
      const def = SETTING_DEFS[row.key];
      if (!def) continue;
      const coerced = coerce(def, row.value);
      if (coerced != null) values[def.key] = coerced;
    }
  } catch (error) {
    // A settings read must never take the site down: fall back to defaults.
    console.error('[appSettings] failed to read settings, using defaults', error);
    return values;
  }

  cache = { at: Date.now(), values };
  return values;
}

export async function getReportSuspendThreshold() {
  const settings = await getSettings();
  return settings.reportSuspendThreshold;
}

export async function updateSettings(patch, updatedBy) {
  const sql = getSql();
  const applied = {};

  for (const [key, raw] of Object.entries(patch || {})) {
    const def = SETTING_DEFS[key];
    if (!def) {
      return { error: 'unknown_setting', key };
    }

    const value = coerce(def, raw);
    if (value == null) {
      return { error: 'invalid_value', key };
    }

    await sql`
      insert into app_settings (key, value, updated_by, updated_at)
      values (${key}, ${JSON.stringify(value)}::jsonb, ${updatedBy ?? null}, now())
      on conflict (key) do update
        set value = excluded.value,
            updated_by = excluded.updated_by,
            updated_at = now()
    `;

    applied[key] = value;
  }

  clearSettingsCache();

  return { settings: await getSettings(), applied };
}
