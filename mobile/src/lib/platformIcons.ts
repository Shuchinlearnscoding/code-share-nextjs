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
