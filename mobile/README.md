# PromoHorse iOS app

Bare React Native CLI app for PromoHorse's public flows. It is built and signed
locally with Xcode and CocoaPods. It calls the website's public API
(`/api/referrals/*`) and reuses the website's dependency-free helpers from
`../lib` (search, category filter, translations) through the `@shared/*` alias,
so behaviour stays in step with the site.

## What it covers

| Screen | Website equivalent | API |
| --- | --- | --- |
| Home: search with suggestions, category filter, popular platforms, random code | `/` (`app/home-client.js`) | `GET /api/referrals/platforms`, `GET /api/referrals/match` |
| Platform page: get a code, try another | `/p/[slug]` | `GET /api/referrals/match` |
| Use a code: open the referral link or copy the code | same | `POST /api/referrals/events` (anonymous, best effort, as on the site) |

Not in the app yet, so they open the website in Safari: sign-in, reporting a
code (reports require a signed-in account), sharing or managing your own codes,
and brand overview pages (no public API).

## Design

The app uses the website's look: colours, type, pill buttons, cards, chips,
tiles and logo. Tokens live in `src/theme.ts`; `DESIGN.md` summarises them
and maps each component to its website counterpart.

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
