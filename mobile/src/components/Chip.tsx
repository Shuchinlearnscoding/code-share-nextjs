import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, maxFontScale, radius, space, typography } from '@/theme';

/** Category filter pill (.category-chip); filled teal when selected. */
export default function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      hitSlop={{ top: 4, bottom: 4 }}
      style={({ pressed }) => [styles.chip, selected ? styles.selected : pressed ? styles.pressed : null]}
    >
      <Text style={[styles.label, selected ? styles.selectedLabel : null]} maxFontSizeMultiplier={maxFontScale}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // 36pt tall plus 4pt hit slop each side keeps the 44pt touch target.
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.tileBorder,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.primaryPale },
  selected: { backgroundColor: colors.action, borderColor: colors.action },
  label: { ...typography.label, color: colors.text },
  selectedLabel: { color: colors.onDark },
});
