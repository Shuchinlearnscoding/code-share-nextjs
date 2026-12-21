// PromoHorse design tokens, taken from the website's CSS so the app and
// www.promohorse.com look like one product. Sources: app/layout.css (:root
// --ib-* variables, header, buttons), app/page.css (search card, chips, tiles,
// result card, messages), app/p/[slug]/platform.css (merchant page) and
// app/not-found.css. See mobile/DESIGN.md for the summary.
//
// Screens and components must take colours, sizes and radii from here; no
// ad-hoc hex values elsewhere.

import { Platform, type TextStyle, type ViewStyle } from 'react-native';

export const colors = {
  // Brand (layout.css :root)
  primary: '#00B4D8', // --ib-primary: outline-button borders, focus ring
  primaryDark: '#0091AD', // --ib-primary-dark: wordmark "Promo", links, merchant-page buttons
  primaryDarkPressed: '#007A92', // .platform-button:hover
  action: '#0077A0', // search button, active chip, "use code" button
  actionPressed: '#005C7A', // hover/pressed of the action colour, outline-button text
  accent: '#FFB703', // --ib-accent: amber, register button, brand mark "P"
  accentPressed: '#E6A300',
  wordmarkAccent: '#B5720A', // .logo-accent: "Horse"
  navy: '#023047', // --ib-text and the brand-mark tile

  // Surfaces
  surface: '#FFFFFF',
  pageTop: '#EAF8FC', // body gradient ends, footer
  primarySoft: '#E3F6FA', // --ib-primary-soft: meta pills
  primaryPale: '#F7FDFE', // --ib-primary-pale: platform tiles, pressed rows
  codeSurface: '#F2F8FA', // .platform-code
  activitySurface: '#F7FBFC', // .platform-activity
  inputSurface: '#F8F9FA', // .search-input

  // Lines
  border: '#CDEEF5', // --ib-border: cards, header
  tileBorder: '#BFE9F2', // chips and platform tiles
  codeBorder: '#9FD3DE', // dashed code box
  inputBorder: '#E0E0E0',
  divider: '#F0F0F0',
  sectionDivider: '#EEF0F2', // .platform-related

  // Text
  text: '#023047', // --ib-text
  heading: '#333333', // .search-title, .platforms-title, .result-title
  body: '#4B5563', // merchant-page copy
  muted: '#4D6B74', // --ib-muted
  subtle: '#6B7280', // breadcrumb, notes
  faint: '#9CA3AF', // counts
  placeholder: '#999999',
  meta: '#666666',
  empty: '#888888', // .no-codes-message
  onDark: '#FFFFFF',
  disabled: '#CCCCCC',

  // Feedback (page.css .message.*, .possibly-claimed-notice, .btn-report)
  danger: '#DC3545',
  successBg: '#D4EDDA',
  successText: '#155724',
  successBorder: '#C3E6CB',
  errorBg: '#F8D7DA',
  errorText: '#721C24',
  errorBorder: '#F5C6CB',
  infoBg: '#D1ECF1',
  infoText: '#0C5460',
  infoBorder: '#BEE5EB',
  noticeBg: '#FFF8E6',
  noticeBorder: '#F0C36D',
  noticeText: '#7A5200',
} as const;

// body { background: linear-gradient(160deg, #EAF8FC 0%, #ffffff 40%, #EAF8FC 100%) }
export const pageGradient = `linear-gradient(160deg, ${colors.pageTop} 0%, ${colors.surface} 40%, ${colors.pageTop} 100%)`;

// The site's font stack is 'Microsoft JhengHei', 'PingFang TC', Arial; on iOS
// the system font already falls back to PingFang TC for Traditional Chinese,
// so no custom font is bundled.
export const fonts = {
  mono: Platform.select({ ios: 'Courier New', default: 'monospace' }),
};

export const typography = {
  wordmark: { fontSize: 20, fontWeight: '700' },
  display: { fontSize: 56, fontWeight: '800', lineHeight: 64 }, // 404
  title: { fontSize: 24, fontWeight: '700' }, // .search-title
  pageTitle: { fontSize: 26, fontWeight: '500', lineHeight: 34 }, // .platform-title
  section: { fontSize: 20, fontWeight: '700' }, // .platforms-title
  subsection: { fontSize: 16, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 24 },
  bodyLoose: { fontSize: 15, lineHeight: 27 }, // line-height 1.8
  button: { fontSize: 16, fontWeight: '600' },
  buttonSmall: { fontSize: 15, fontWeight: '600' },
  label: { fontSize: 14, fontWeight: '600' },
  small: { fontSize: 13 },
  caption: { fontSize: 12 },
} satisfies Record<string, TextStyle>;

export const space = {
  xxs: 4,
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

// Page gutter on a 390pt iPhone: the site's 15px main padding, rounded up.
export const gutter = space.lg;

export const radius = {
  sm: 8, // search/result cards, tiles, notices
  md: 10, // messages, activity box
  lg: 14, // dashed code box
  xl: 20, // merchant page, 404 card
  pill: 999, // every button, chip, input
} as const;

export const shadows = {
  card: { boxShadow: '0px 14px 36px rgba(2, 48, 71, 0.09)' }, // .search-section
  page: { boxShadow: '0px 20px 40px rgba(2, 48, 71, 0.08)' }, // .platform-page, .not-found
  popover: { boxShadow: '0px 10px 30px rgba(0, 0, 0, 0.15)' }, // .search-suggestions
} satisfies Record<string, ViewStyle>;

// Apple's minimum touch target; the site uses 44px chips for the same reason.
export const touchTarget = 44;
