import { Pressable, StyleSheet, Text } from 'react-native';
import type { Platform } from '@/lib/api';
import { platformIcon } from '@/lib/platformIcons';
import { colors, radius, space } from '@/theme';

/** Home-page platform tile (.platform-item): emoji over the name; turns teal when pressed. */
export default function PlatformTile({ platform, onPress }: { platform: Platform; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={platform.name}
      style={({ pressed }) => [styles.tile, pressed ? styles.pressed : null]}
    >
      {({ pressed }) => (
        <>
          <Text style={styles.icon} accessibilityElementsHidden importantForAccessibility="no">
            {platformIcon(platform.name)}
          </Text>
          <Text style={[styles.name, pressed ? styles.pressedName : null]} numberOfLines={2}>
            {platform.name}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    minHeight: 84,
    paddingVertical: space.md,
    paddingHorizontal: space.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.tileBorder,
    backgroundColor: colors.primaryPale,
  },
  pressed: { backgroundColor: colors.action, borderColor: colors.action },
  icon: { fontSize: 22, lineHeight: 28 },
  name: { fontSize: 14, fontWeight: '500', color: colors.heading, textAlign: 'center' },
  pressedName: { color: colors.onDark },
});
