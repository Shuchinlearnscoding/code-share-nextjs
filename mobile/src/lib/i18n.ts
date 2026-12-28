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
  // Native screens
  searchPlaceholder: '搜尋平台，例如 Foodpanda',
  searchCancel: '取消',
  searchResults: '搜尋結果',
  searchEmpty: '沒有名稱符合「{query}」的平台。按鍵盤上的「搜尋」，從所有邀請碼裡找找看。',
  randomTitle: '隨機獲取邀請碼',
  randomSubtitle: '不知道用哪個？幫你隨機配對一組可用的邀請碼',
  randomSubtitleQuery: '搜尋「{query}」的邀請碼',
  manageTitle: '分享我的邀請碼',
  manageSubtitle: '在網站上新增與管理你的邀請碼',
  websiteTitle: '前往 PromoHorse 網站',
  moreMenu: '更多',
  codesAvailable: '{count} 組可用',
  codeSheetTitle: '{platform} 的邀請碼',
  codeLoading: '正在配對邀請碼…',
  tapToCopy: '點一下即可複製',
  tapToCopyLink: '點一下即可複製連結',
  linkCopied: '推薦連結已複製',
  share: '分享',
  shareCodeLabel: '邀請碼',
  shareLinkLabel: '推薦連結',
  shareMore: '更多邀請碼',
  reportCode: '回報無法使用',
  close: '完成',
  closeSheet: '關閉',
  // Tabs
  tabs: {
    referrals: '邀請碼',
    discounts: '優惠碼',
    cards: '信用卡優惠',
    member: '會員',
  },
  member: {
    title: '會員專區',
    myCodes: '我的邀請碼',
    account: '會員',
    profile: '個人資料',
    profileSubtitle: '在網站上編輯個人資料',
    signIn: '登入或註冊',
    signInSubtitle: '會員功能目前在網站上使用',
    accountFooter: '會員功能之後會陸續搬進 App，現在先帶你到網站上完成。',
    about: '關於',
    aboutUs: '關於我們',
    website: '前往 PromoHorse 網站',
  },
  // Screens for product lines behind a feature flag (src/config/features.ts).
  discounts: {
    title: '優惠碼',
    emptyTitle: '商家優惠碼',
    emptyText: '這裡會列出商家提供的優惠碼，和會員分享的邀請碼分開。',
  },
  cards: {
    title: '信用卡優惠',
    emptyTitle: '信用卡優惠',
    emptyText: '這裡會整理各家信用卡的優惠活動。',
  },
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
