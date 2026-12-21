# PromoHorse app design system

The app follows www.promohorse.com. Every token below is copied from the
website's CSS and lives in one module, `src/theme.ts`. Screens and components
take colours, type, spacing, radii and shadows only from there.

Sources on the website: `app/layout.css` (`--ib-*` variables, header,
buttons), `app/page.css` (search card, chips, platform tiles, result card,
messages), `app/p/[slug]/platform.css` (merchant page), `app/not-found.css`,
and `app/components/BrandMark.js` / `app/icon.svg` (logo).

## Colour

| Token | Hex | Website use |
| --- | --- | --- |
| `primary` | `#00B4D8` | `--ib-primary`: outline-button borders, focus ring |
| `primaryDark` | `#0091AD` | `--ib-primary-dark`: "Promo" in the logo, links, merchant-page buttons, 404 |
| `action` / `actionPressed` | `#0077A0` / `#005C7A` | search button, selected chip, "use code" button |
| `accent` | `#FFB703` | `--ib-accent`: amber "P", register button |
| `wordmarkAccent` | `#B5720A` | "Horse" in the logo |
| `navy` / `text` | `#023047` | `--ib-text`, brand-mark tile, headings |
| `muted` | `#4D6B74` | `--ib-muted` |
| `heading` | `#333333` | search, section and result titles |
| `body` | `#4B5563` | merchant-page copy |
| `border` | `#CDEEF5` | `--ib-border`: cards, header line |
| `tileBorder` | `#BFE9F2` | chips, platform tiles |
| `primarySoft` / `primaryPale` | `#E3F6FA` / `#F7FDFE` | meta pills / tiles, pressed rows |
| `pageTop` | `#EAF8FC` | page gradient ends, footer |
| `danger` | `#DC3545` | "Report 無法使用" |
| notice | `#FFF8E6` / `#F0C36D` / `#7A5200` | "possibly claimed" box |
| success, error, info | `#D4EDDA`, `#F8D7DA`, `#D1ECF1` (+ text and border) | `.message.*` boxes |

Screens use `groupedBackground` (`#EAF8FC`, the site's pale teal) where iOS
uses its grey grouped background, with white inset-grouped sections on top.
`pageGradient` (the site's body gradient) stays in the theme for marketing
surfaces but is not used behind lists.

## Type

The site uses `'Microsoft JhengHei', 'PingFang TC', Arial`. On iOS the system
font falls back to PingFang TC for Traditional Chinese, so no font is bundled.
Codes use Courier New, like the site's `.invite-code`.

| Token | Size / weight | Website use |
| --- | --- | --- |
| `wordmark` | 20 / 700 | header logo |
| `display` | 56 / 800 | "404" |
| `title` | 24 / 700 | "搜尋邀請碼" |
| `pageTitle` | 26 / 500 | merchant page heading |
| `section` | 20 / 700 | "熱門平台" |
| `subsection` | 16 / 600 | "餐飲類的其他平台" |
| `body` / `bodyLoose` | 15, line height 24 / 27 | copy |
| `button` / `buttonSmall` | 16 / 15, 600 | pill buttons |
| `label` | 14 / 600 | chips |
| `small` / `caption` | 13 / 12 | breadcrumb, notes, suggestion category |

## Spacing, radius, shadow

- Spacing scale: 4, 6, 8, 12, 16, 20, 24, 32. Page gutter 16 (the site's 15px).
- Radius: 8 for home cards, tiles and notices; 10 for messages; 14 for the
  dashed code box; 20 for the merchant and 404 cards; pill (999) for every
  button, chip and the search field.
- Shadows: cards `0 14px 36px rgba(2,48,71,.09)`; merchant/404 card
  `0 20px 40px rgba(2,48,71,.08)`; suggestion list `0 10px 30px rgba(0,0,0,.15)`.
- Touch targets are at least 44pt (chips are 36pt tall with 4pt hit slop).

## Brand = website, behaviour = iOS

Colours, logo, copy, pill buttons, chips and the dashed code box come from the
website. Structure and interaction follow iOS:

- Native bottom tab bar (UITabBarController through react-native-screens and
  `@react-navigation/bottom-tabs/unstable`), brand teal tint, SF Symbol icons
  (outline when idle, `.fill` when selected), Traditional Chinese labels.
  Each tab has its own native stack; the code sheet sits on the root stack,
  above the tab bar.

  | Tab | Label | SF Symbol | Shown |
  | --- | --- | --- | --- |
  | `ReferralsTab` | 邀請碼 | `ticket` | always |
  | `DiscountsTab` | 折扣碼 | `tag` | `FEATURES.discountCodes` (on) |
  | `CardsTab` | 信用卡優惠 | `creditcard` | `FEATURES.cardOffers` (on) |
  | `MemberTab` | 會員 | `person.crop.circle` | always |

  Flags live in `src/config/features.ts`. By owner decision both are on, so
  all four tabs show; 折扣碼 and 信用卡優惠 are intentional empty placeholders
  until their data exists (DAI-163, DAI-165, DAI-166, DAI-202; DAI-206).
  Empty tabs are an App Store Review risk: fill them, or switch the flags off,
  before a public release. Merchant discount codes are a separate product
  line from member referral codes: own tab, stack, screens.
- Native stack (react-native-screens): system navigation bar, edge swipe
  back, long-press back menu. The 邀請碼 home shows the logo; tab roots such as
  會員專區 use large titles; detail screens show the platform name. Header
  buttons are native bar items with SF Symbols (`safari` on a platform).
- Lists, not web cards: platforms are inset-grouped rows (icon, name,
  "category・N 組可用", chevron), 60pt tall. Website links use an ↗ accessory.
- Search and category chips are pinned under the navigation bar; typing
  filters the list in place; the keyboard's 搜尋 key runs the website's
  random search; 取消 leaves search.
- A code opens in a native sheet (`formSheet`, 72% / full detents, grabber,
  swipe down to close) instead of growing the page.
- One tap on the code copies it; copying or opening gives a success haptic
  and a navy HUD pill above the home indicator. 分享 opens the iOS share sheet.
- Loading shows skeleton rows in the shape of the content; pull to refresh
  reloads the platform list without clearing it.
- Dynamic Type: text scales; the logo is fixed and chips/search stop at 1.4x.
- Light appearance only (the website has no dark theme).

## Components

| Component | Pattern |
| --- | --- |
| `Logo`, `BrandMark` | website header logo: navy tile with amber "P", "Promo" teal + "Horse" amber-brown |
| `List` (`ListSection`, `ListRow`) | iOS inset-grouped list in brand colours |
| `PlatformIcon` | the website's platform emoji in an app-icon square |
| `SearchField` | UISearchBar look: filled field, magnifier, clear button, 取消 |
| `Chip` | website category pill; filled `#0077A0` when selected |
| `Button` | website pills (`action`, `brand`, `outline`, `brandOutline`, `danger`, `accent`) and iOS plain buttons (`plain`, `plainDanger`) |
| `Toast` | iOS HUD pill for "copied" and errors |
| `Skeleton` | placeholder rows and blocks while loading |
| `Notice` | the website's amber "possibly claimed" box |
| `EmptyState` | ContentUnavailableView layout with the website's 404 look |

## Product lines and copy

The website and its public API carry member referral codes (邀請碼/推薦碼)
only, so the app does too. Copy is the site's Traditional Chinese (Taiwan)
text, taken from `lib/i18n/translations.js`; app-only strings in
`src/lib/i18n.ts` reuse the merchant page's wording. If merchant promo codes
(優惠碼) are added to the site, give them their own screens and labels; do not
show them in the referral-code card.

## iPhone layout

iPhone only, portrait. Checked at 390x844 pt: on the home screen the search
field, chips, the random-code action and 分享我的邀請碼 are all above the fold;
there are no bottom bars or fixed docks; scroll views use automatic content
insets for the navigation bar and home indicator.
