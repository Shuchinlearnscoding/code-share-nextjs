import fs from 'fs';
import path from 'path';

const mobileRoot = path.resolve(__dirname, '..');

function read(relativePath: string) {
  return fs.readFileSync(path.join(mobileRoot, relativePath), 'utf8');
}

describe('native iOS project', () => {
  test('is a bare React Native CLI app with no Expo or EAS packages', () => {
    const pkg = JSON.parse(read('package.json'));
    const names = [...Object.keys(pkg.dependencies || {}), ...Object.keys(pkg.devDependencies || {})];
    expect(pkg.main).toBeUndefined();
    expect(names.some((name) => name === 'expo' || name.startsWith('expo-') || name.includes('eas'))).toBe(false);
    expect(pkg.dependencies['react-native']).toBe('0.88.2');
    expect(fs.existsSync(path.join(mobileRoot, 'app.config.ts'))).toBe(false);
    expect(fs.existsSync(path.join(mobileRoot, 'eas.json'))).toBe(false);
  });

  test('commits the Xcode workspace sources, Podfile, and bundle identifier', () => {
    expect(fs.existsSync(path.join(mobileRoot, 'ios/Podfile'))).toBe(true);
    expect(fs.existsSync(path.join(mobileRoot, 'ios/PromoHorse.xcodeproj/project.pbxproj'))).toBe(true);
    expect(fs.existsSync(path.join(mobileRoot, 'ios/PromoHorse.xcworkspace/contents.xcworkspacedata'))).toBe(true);

    const pbxproj = read('ios/PromoHorse.xcodeproj/project.pbxproj');
    expect(pbxproj).toMatch(/PRODUCT_BUNDLE_IDENTIFIER = "?com\.promohorse\.app"?/);
    expect(pbxproj).toContain('Bundle React Native code and images');
    expect(pbxproj).not.toMatch(/expo/i);

    const info = read('ios/PromoHorse/Info.plist');
    expect(info).toContain('<string>PromoHorse</string>');
    expect(info).toContain('<string>promohorse</string>');
    expect(info).toContain('<key>ITSAppUsesNonExemptEncryption</key>');
    expect(info).toContain('<false/>');
    expect(info).not.toMatch(/expo/i);

    const scene = read('ios/PromoHorse/SceneDelegate.swift');
    expect(scene).toContain('main');
    expect(scene).toContain('jsbundle');
  });

  test('targets iPhone only, in portrait', () => {
    const pbxproj = read('ios/PromoHorse.xcodeproj/project.pbxproj');
    expect(pbxproj).toMatch(/TARGETED_DEVICE_FAMILY = "?1"?;/);
    expect(pbxproj).not.toMatch(/TARGETED_DEVICE_FAMILY = "?1,2"?;/);

    const info = read('ios/PromoHorse/Info.plist');
    expect(info).not.toContain('UISupportedInterfaceOrientations~ipad');
    expect(info).toContain('<string>UIInterfaceOrientationPortrait</string>');
  });

  test('points at the public site and carries no credentials', () => {
    const config = read('src/lib/config.ts');
    expect(config).toContain('https://www.promohorse.com');
    expect(read('.env.example')).toContain('PROMOHORSE_SITE_URL=https://www.promohorse.com');
    expect(read('package.json')).not.toMatch(/appleId|ascApiKey|password|token|secret/i);
  });
});
