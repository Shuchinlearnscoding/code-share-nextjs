This is a bare React Native CLI iOS application. Build, sign, and install it
with Xcode and CocoaPods. Do not add Expo, Expo Router, Expo Go, EAS, or other
Expo modules.

## Commands

```bash
npm install
cd ios && pod install && cd ..
npm start                 # Metro, for Debug only
npm run typecheck
npm run lint
npm test
open ios/PromoHorse.xcworkspace
```

Release builds must embed `main.jsbundle` so the installed app does not depend
on a Metro process. Prefix Xcode and CocoaPods commands with
`DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer` on this Mac.

## Navigation

Use React Navigation. Screens live in `src/screens/`. Keep shared helpers,
API client, and components outside the screens.

## Rules

- Commit the native `ios/` project, including `Podfile` and
  `PromoHorse.xcworkspace`. Do not commit `Pods/`, `build/`, or signing secrets.
- Keep website behaviour unchanged. The app may call only the public
  `/api/referrals/*` routes.
- Match the website's look. Take colours, type, spacing, radii and shadows
  from `src/theme.ts` only (see `DESIGN.md`); no ad-hoc hex values in screens
  or components.
- Run lint and typecheck before declaring any task done.
