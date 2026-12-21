import type { ExpoConfig } from 'expo/config';
import eas from '../eas.json';

import buildConfig from '../app.config';

// app.config reads the environment when called, as Expo does on every build.
function loadConfig(env: Record<string, string> = {}): ExpoConfig {
  const saved = { ...process.env };
  Object.assign(process.env, env);
  try {
    return buildConfig({ config: {} } as Parameters<typeof buildConfig>[0]);
  } finally {
    process.env = saved;
  }
}

describe('app config', () => {
  test('identifies the iOS app and links the promohorse scheme', () => {
    const config = loadConfig();
    expect(config.name).toBe('PromoHorse');
    expect(config.slug).toBe('promohorse');
    expect(config.scheme).toBe('promohorse');
    expect(config.ios?.bundleIdentifier).toBe('com.promohorse.app');
    expect(config.ios?.config?.usesNonExemptEncryption).toBe(false);
    expect(config.plugins).toContain('expo-router');
  });

  test('takes account-specific values from the environment only', () => {
    expect(loadConfig().extra).toEqual({});
    const config = loadConfig({
      IOS_BUNDLE_IDENTIFIER: 'com.example.promohorse',
      EAS_PROJECT_ID: '00000000-0000-0000-0000-000000000000',
      EXPO_OWNER: 'example-owner',
    });
    expect(config.ios?.bundleIdentifier).toBe('com.example.promohorse');
    expect(config.owner).toBe('example-owner');
    expect(config.extra).toEqual({ eas: { projectId: '00000000-0000-0000-0000-000000000000' } });
  });
});

describe('eas.json', () => {
  test('has a simulator build that needs no Apple signing', () => {
    expect(eas.build.simulator.ios.simulator).toBe(true);
  });

  test('builds production for the store, which is what TestFlight takes', () => {
    expect(eas.build.production.distribution).toBe('store');
    expect(eas.build.production.autoIncrement).toBe(true);
    expect(eas.submit.production).toBeDefined();
  });

  test('every build points at the public site and carries no credentials', () => {
    expect(eas.build.base.env.EXPO_PUBLIC_SITE_URL).toBe('https://www.promohorse.com');
    expect(JSON.stringify(eas)).not.toMatch(/appleId|ascApiKey|password|token|secret/i);
  });
});
