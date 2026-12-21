# PromoHorse iOS app

Expo (SDK 58) / React Native app for PromoHorse's public flows. It calls the
website's public API (`/api/referrals/*`) and reuses the website's
dependency-free helpers from `../lib` (search, category filter, translations)
through the `@shared/*` alias, so behaviour stays in step with the site.

## What it covers

| Screen | Website equivalent | API |
| --- | --- | --- |
| Home: search with suggestions, category filter, popular platforms, random code | `/` (`app/home-client.js`) | `GET /api/referrals/platforms`, `GET /api/referrals/match` |
| Platform page: get a code, try another | `/p/[slug]` | `GET /api/referrals/match` |
| Use a code: open the referral link or copy the code | same | `POST /api/referrals/events` (anonymous, best effort, as on the site) |

Not in the app yet, so they open the website in an in-app browser:
sign-in, reporting a code (reports require a signed-in account), sharing or
managing your own codes, and brand overview pages (no public API).

## Run

```sh
cd mobile
npm install
npm start            # Expo dev server; press i for the iOS Simulator (macOS only)
npm run web          # browser preview (the site API sends no CORS headers, so live data needs a proxy)
```

On Windows or Linux there is no iOS Simulator; use Expo Go on a device or a
cloud simulator build (below).

## Checks

```sh
npm run typecheck    # tsc --noEmit
npm run lint         # eslint-config-expo, plus react/jsx-no-leaked-render
npm test             # jest-expo: startup, routes, API client, app/EAS config
npm run export:ios   # bundles the iOS JS (Hermes) exactly as a release build does
npm run doctor       # expo-doctor
npm run check        # typecheck + lint + test + export:ios
```

## Configuration

Set in the environment or `.env.local` (see `.env.example`). Nothing here is a
secret; Apple and Expo credentials are never stored in the repository.

| Variable | Default | Purpose |
| --- | --- | --- |
| `EXPO_PUBLIC_SITE_URL` | `https://www.promohorse.com` | Site the app reads from |
| `IOS_BUNDLE_IDENTIFIER` | `com.promohorse.app` | Must match the App Store Connect app |
| `EAS_PROJECT_ID`, `EXPO_OWNER` | unset | Written after `eas init` links an Expo account |

## iOS builds and TestFlight (EAS)

Build profiles are in `eas.json`:

- `simulator`: unsigned `.app` for the iOS Simulator. Needs an Expo account only.
- `preview`: ad hoc build for registered devices. Needs Apple Developer signing.
- `production`: App Store build (`distribution: store`, build number auto-increments), the one TestFlight takes.

First-time setup (needs an Expo account; production also needs a paid Apple
Developer account with App Store Connect access):

```sh
npx eas-cli@latest login
npx eas-cli@latest init        # then set EAS_PROJECT_ID / EXPO_OWNER as printed
npm run build:ios:simulator    # no Apple credentials needed
npm run build:ios:testflight   # EAS prompts for Apple sign-in and manages certificates
npx eas-cli@latest submit --platform ios --profile production   # uploads to TestFlight
```

For CI, use `EXPO_TOKEN` and an App Store Connect API key
(`EXPO_ASC_API_KEY_PATH`, `EXPO_ASC_KEY_ID`, `EXPO_ASC_ISSUER_ID`) from the CI
secret store, never from this repository. `eas submit` uploads to TestFlight
only; releasing to the App Store is a separate manual step in App Store Connect.
