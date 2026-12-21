import type { Platform } from './api';
import { t } from './i18n';

// Same emoji the website's home tiles use (app/home-client.js platformIcons),
// with the same gift fallback, so the two grids look alike.
const PLATFORM_ICONS: Record<string, string> = {
  Foodpanda: '🍔',
  Ubereats: '🛵',
  Uber: '🚗',
  Richart: '🏦',
  MOMO: '🛍️',
  環保集點: '🌱',
  街口支付: '🏪',
  蝦皮購物: '🛒',
  Agoda: '🏨',
  悠遊付: '🚇',
};

export function platformIcon(name: string): string {
  return PLATFORM_ICONS[name] || '🎁';
}

/** Row subtitle: category, then how many codes there are or that one is wanted. */
export function platformSubtitle(platform: Platform): string {
  const availability =
    platform.codeCount > 0 ? t('app.codesAvailable', { count: platform.codeCount }) : t('home.platformWanted');
  return `${platform.categoryName}・${availability}`;
}
