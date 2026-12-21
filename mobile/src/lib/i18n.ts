import { translations } from '@shared/i18n/translations';

// Same lookup and {var} substitution as lib/i18n/LanguageContext.js, fixed to
// the site's default language. App-only copy lives in APP_STRINGS.
const LANG = 'zh-TW';

const APP_STRINGS = {
  loading: '載入中…',
  retry: '重新載入',
  openWebsite: '在網站上查看',
  reportOnWebsite: '前往網站回報',
  shareOnWebsite: '我有這個平台的邀請碼，去分享',
  platformNotFound: '找不到這個平台',
  backHome: '回到首頁',
  getCode: '取得 {platform} 邀請碼',
  getCodeLoading: '取得中…',
  nextCode: '換一組',
  noCodesYet: '目前沒有可用的邀請碼了，稍後再來看看',
  platformSummary: '目前有 {count} 組可用的{platform}邀請碼。按下按鈕即可隨機取得一組，用不了的話可以回報，我們會自動下架。',
  platformSummaryEmpty: '我們還沒有{platform}的邀請碼。如果你手上有，歡迎分享給其他人。',
  platformTitle: '{platform} 邀請碼・推薦碼',
  // Merchant page copy, as on app/p/[slug] of the website.
  reportNote: '用不了嗎？直接回報這一組，回報的人夠多會自動下架。',
  relatedTitle: '{category}的其他平台',
  relatedCount: '{count} 組',
};

type Vars = Record<string, string | number | null | undefined>;

function resolve(dict: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>(
    (node, key) => (node == null ? undefined : (node as Record<string, unknown>)[key]),
    dict,
  );
}

export function t(path: string, vars?: Vars): string {
  const value = path.startsWith('app.')
    ? resolve(APP_STRINGS, path.slice(4))
    : resolve((translations as Record<string, unknown>)[LANG], path);
  const result = typeof value === 'string' ? value : path;
  if (!vars) return result;
  return Object.keys(vars).reduce((str, key) => str.replaceAll(`{${key}}`, String(vars[key] ?? '')), result);
}
