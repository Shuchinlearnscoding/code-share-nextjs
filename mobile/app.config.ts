import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => {
  // Account-specific values come from the environment (see .env.example), so
  // the repository holds no Expo or Apple account identifiers or credentials.
  const bundleIdentifier = process.env.IOS_BUNDLE_IDENTIFIER?.trim() || 'com.promohorse.app';
  const easProjectId = process.env.EAS_PROJECT_ID?.trim();
  const owner = process.env.EXPO_OWNER?.trim();

  return {
    ...config,
    name: 'PromoHorse',
    slug: 'promohorse',
    ...(owner ? { owner } : {}),
    version: '1.0.0',
    scheme: 'promohorse',
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'light',
    ios: {
      bundleIdentifier,
      supportsTablet: true,
      config: {
        // HTTPS only, no custom cryptography: answers the TestFlight export
        // compliance question up front.
        usesNonExemptEncryption: false,
      },
    },
    android: {
      package: bundleIdentifier,
      adaptiveIcon: {
        backgroundColor: '#023047',
        foregroundImage: './assets/android-icon-foreground.png',
        backgroundImage: './assets/android-icon-background.png',
        monochromeImage: './assets/android-icon-monochrome.png',
      },
      predictiveBackGestureEnabled: false,
    },
    web: {
      favicon: './assets/favicon.png',
    },
    plugins: ['expo-router', 'expo-web-browser'],
    experiments: {
      typedRoutes: true,
    },
    extra: {
      ...(easProjectId ? { eas: { projectId: easProjectId } } : {}),
    },
  };
};
