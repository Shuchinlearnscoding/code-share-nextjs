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

Page background: `linear-gradient(160deg, #EAF8FC 0%, #FFFFFF 40%, #EAF8FC 100%)`,
as on the site's `body`, drawn with React Native's built-in `backgroundImage`.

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

## Components

| Component | Website pattern |
| --- | --- |
| `Logo`, `BrandMark` | header logo: navy tile with amber "P", "Promo" teal + "Horse" amber-brown |
| `Screen` | page gradient, 16pt gutter, bottom padding above the home indicator |
| `Card` | `section`: white, 1px `#CDEEF5` border, radius 8; `page`: radius 20, no border |
| `Button` | pills: `action` (#0077A0), `brand` (#0091AD), `outline`, `brandOutline`, `danger`, `accent` |
| `Chip` | category filter pill; filled `#0077A0` when selected |
| `PlatformTile` | pale-teal tile with the site's emoji and name, two columns |
| `InviteCodeCard` | `home` result card (code, category and verified pills) or `platform` result (dashed code box) |
| `StatusMessage`, `Notice` | `.message` boxes and the amber "possibly claimed" box |
| `EmptyState` | the branded 404 card: mark, headline, short copy, one pill action |

## Product lines and copy

The website and its public API carry member referral codes (邀請碼/推薦碼)
only, so the app does too. Copy is the site's Traditional Chinese (Taiwan)
text, taken from `lib/i18n/translations.js`; app-only strings in
`src/lib/i18n.ts` reuse the merchant page's wording. If merchant promo codes
(優惠碼) are added to the site, give them their own screens and labels; do not
show them in the referral-code card.

## iPhone layout

iPhone only, portrait. Checked at 390x844 pt: the native header is white with
a hairline border and the logo; there are no bottom bars or fixed docks; the
scroll content ends 24pt above the home indicator.
