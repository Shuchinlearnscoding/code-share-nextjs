import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, rowHeight, space, typography } from '@/theme';
import { Chevron, ExternalArrow } from './Glyphs';

/** iOS inset-grouped section: small header, white rounded group, optional footer. */
export function ListSection({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      {title ? (
        <Text style={styles.header} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      <View style={styles.group}>{children}</View>
      {footer ? <Text style={styles.footer}>{footer}</Text> : null}
    </View>
  );
}

type RowProps = {
  title: string;
  subtitle?: string;
  left?: ReactNode;
  /** chevron: opens a screen in the app; external: opens the website. */
  accessory?: 'chevron' | 'external' | 'none';
  onPress?: () => void;
  first?: boolean;
  testID?: string;
};

/** One UITableView-style row. Separators are inset to the text, as on iOS. */
export function ListRow({ title, subtitle, left, accessory = 'chevron', onPress, first = false, testID }: RowProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={accessory === 'none' ? undefined : 'link'}
      accessibilityLabel={subtitle ? `${title}，${subtitle}` : title}
      testID={testID}
      style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}
    >
      {left ? <View style={styles.left}>{left}</View> : null}
      <View style={[styles.body, first ? null : styles.separator]}>
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {accessory === 'chevron' ? <Chevron /> : accessory === 'external' ? <ExternalArrow /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.xs },
  header: {
    ...typography.sectionHeader,
    color: colors.muted,
    paddingHorizontal: space.lg,
  },
  group: {
    backgroundColor: colors.surface,
    borderRadius: radius.group,
    overflow: 'hidden',
  },
  footer: { ...typography.rowSubtitle, color: colors.muted, paddingHorizontal: space.lg },
  row: { flexDirection: 'row', alignItems: 'stretch', paddingLeft: space.lg, backgroundColor: colors.surface },
  pressed: { backgroundColor: colors.primaryPale },
  left: { justifyContent: 'center', paddingRight: space.md },
  body: {
    flex: 1,
    minHeight: rowHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingRight: space.lg,
    paddingVertical: space.sm,
  },
  separator: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator },
  text: { flex: 1, gap: 2 },
  title: { ...typography.rowTitle, color: colors.text },
  subtitle: { ...typography.rowSubtitle, color: colors.muted },
});
