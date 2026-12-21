# PromoHorse iOS app

Bare React Native CLI app for PromoHorse's public flows. It is built and signed
locally with Xcode and CocoaPods. It calls the website's public API
(`/api/referrals/*`) and reuses the website's dependency-free helpers from
`../lib` (search, category filter, translations) through the `@shared/*` alias,
so behaviour stays in step with the site.

## What it covers

| Screen | Website equivalent | API |
| --- | --- | --- |
| Home: search that filters the list, category filter, popular platforms, random code | `/` (`app/home-client.js`) | `GET /api/referrals/platforms` |
| Platform page: offer, get a code, other platforms in the category | `/p/[slug]` | same list |
| Code sheet: the matched code, use, copy, share, try another, report | result card on `/` and `/p/[slug]` | `GET /api/referrals/match` |
| Use a code: open the referral link or copy the code | same | `POST /api/referrals/events` (anonymous, best effort, as on the site) |
| 會員 tab: share/manage my codes, sign in, profile, about (open the website) | header 會員專區, `/aboutUs` | none |

The bottom tab bar shows 邀請碼, 折扣碼, 信用卡優惠 and 會員. 折扣碼 (merchant
discount codes) and 信用卡優惠 (credit card offers) are empty placeholders for
now (owner decision; data work in DAI-163, DAI-165, DAI-166, DAI-202 and
DAI-206). Their flags are in `src/config/features.ts`; empty tabs are an App
Store Review risk, so fill them or switch them off before a public release.

Not in the app yet, so they open the website in Safari: sign-in, reporting a
code (reports require a signed-in account), sharing or managing your own codes,
and brand overview pages (no public API).

## Design

The app uses the website's look: colours, type, pill buttons, cards, chips,
logo and copy, with native iOS structure and interaction (navigation stack,
grouped lists, sheet, haptics, share sheet). Tokens live in `src/theme.ts`;
`DESIGN.md` summarises them and the interaction rules.

## Run locally with Xcode

```sh
cd mobile
npm install
cd ios
pod install
cd ..
open ios/PromoHorse.xcworkspace
```

In Xcode, select the PromoHorse scheme, choose a connected iPhone, and run.
Debug builds load JavaScript from Metro (`npm start`). Release builds embed
`main.jsbundle` in the `.app`, so the installed app does not need Metro.

A standalone Release install from the command line:

```sh
cd mobile
npm install
cd ios && pod install && cd ..
xcodebuild -workspace ios/PromoHorse.xcworkspace -scheme PromoHorse \
  -configuration Release -destination 'id=<DEVICE_UDID>' \
  -derivedDataPath build
```

Then install the resulting `PromoHorse.app` with `devicectl`. Use your Apple
Developer Team ID only for local signing.

## Checks

```sh
npm run typecheck    # tsc --noEmit
npm run lint         # @react-native/eslint-config
npm test             # startup, screens, API client, native iOS config
npm run check        # typecheck + lint + test
```

## Configuration

The app reads the public site at `https://www.promohorse.com`. Override it
locally with `PROMOHORSE_SITE_URL` (see `.env.example`). The iOS bundle
identifier is `com.promohorse.app`. Nothing in this folder is a secret; Apple
credentials are never stored in the repository.
