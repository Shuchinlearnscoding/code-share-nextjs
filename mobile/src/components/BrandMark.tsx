import { StyleSheet, View } from 'react-native';
import { colors } from '@/theme';

// The website's "P" lettermark (app/components/BrandMark.js, app/icon.svg),
// drawn with views so the app needs no SVG library: a navy 32x32 tile with an
// amber 3.5-wide "P" stroke. Every number below is in that 32-unit grid.
const GRID = 32;
const STROKE = 3.5;

export default function BrandMark({ size = 32 }: { size?: number }) {
  const u = size / GRID;
  const half = (STROKE / 2) * u;
  return (
    <View
      style={[styles.tile, { width: size, height: size, borderRadius: 8 * u }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="brand-mark"
    >
      {/* Bowl: x 11..22.5 (arc radius 5), y 8..18, stroke-centred. */}
      <View
        style={[
          styles.stroke,
          {
            left: 11 * u - half,
            top: 8 * u - half,
            width: 11.5 * u + 2 * half,
            height: 10 * u + 2 * half,
            borderTopWidth: STROKE * u,
            borderRightWidth: STROKE * u,
            borderBottomWidth: STROKE * u,
            borderTopRightRadius: 5 * u + half,
            borderBottomRightRadius: 5 * u + half,
          },
        ]}
      />
      {/* Stem: x 11, y 8..24, round caps. */}
      <View
        style={[
          styles.stem,
          {
            left: 11 * u - half,
            top: 8 * u - half,
            width: STROKE * u,
            height: 16 * u + 2 * half,
            borderRadius: half,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { backgroundColor: colors.navy, overflow: 'hidden' },
  stroke: { position: 'absolute', borderLeftWidth: 0, borderColor: colors.accent },
  stem: { position: 'absolute', backgroundColor: colors.accent },
});
