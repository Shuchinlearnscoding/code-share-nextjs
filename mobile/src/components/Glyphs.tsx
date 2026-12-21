import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/theme';

// Small system-style glyphs drawn with views, so the app needs no icon font.

/** UITableView disclosure chevron. */
export function Chevron({ color = colors.faint }: { color?: string }) {
  return (
    <View style={styles.chevronBox} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.chevron, { borderColor: color }]} />
    </View>
  );
}

/** Opens outside the app (Safari). */
export function ExternalArrow({ color = colors.faint }: { color?: string }) {
  return (
    <Text style={[styles.external, { color }]} allowFontScaling={false} accessibilityElementsHidden>
      ↗
    </Text>
  );
}

/** Search field magnifier. */
export function Magnifier({ color = colors.muted }: { color?: string }) {
  return (
    <View style={styles.magnifier} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.lens, { borderColor: color }]} />
      <View style={[styles.handle, { backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  chevronBox: { width: 10, height: 16, justifyContent: 'center' },
  chevron: {
    width: 9,
    height: 9,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderRadius: 1,
    transform: [{ rotate: '45deg' }],
    marginLeft: -3,
  },
  external: { fontSize: 15, fontWeight: '600' },
  magnifier: { width: 16, height: 16 },
  lens: { position: 'absolute', left: 0, top: 0, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  handle: {
    position: 'absolute',
    left: 10,
    top: 11,
    width: 6,
    height: 2,
    borderRadius: 1,
    transform: [{ rotate: '45deg' }],
  },
});
