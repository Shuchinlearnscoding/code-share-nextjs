import { StyleSheet, View, type DimensionValue } from 'react-native';
import { colors, radius, rowHeight, space } from '@/theme';

/** A grey placeholder bar in the shape of the content that is loading. */
export function SkeletonBlock({ width, height = 14, round = false }: { width: DimensionValue; height?: number; round?: boolean }) {
  return <View style={[styles.block, { width, height, borderRadius: round ? height / 2 : radius.sm / 2 }]} />;
}

/** Placeholder rows shaped like the platform list. */
export function SkeletonRows({ count = 6 }: { count?: number }) {
  return (
    <View style={styles.group} accessibilityLabel="載入中" accessibilityRole="progressbar" testID="skeleton">
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.row}>
          <View style={styles.icon} />
          <View style={[styles.lines, i > 0 ? styles.separator : null]}>
            <SkeletonBlock width={i % 2 ? '46%' : '58%'} height={16} />
            <SkeletonBlock width="30%" height={12} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { backgroundColor: colors.skeleton },
  group: { backgroundColor: colors.surface, borderRadius: radius.group, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: space.lg, gap: space.md },
  icon: { width: 40, height: 40, borderRadius: 10, backgroundColor: colors.skeleton },
  lines: { flex: 1, minHeight: rowHeight, justifyContent: 'center', gap: space.sm },
  separator: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator },
});
