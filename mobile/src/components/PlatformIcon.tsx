import { StyleSheet, Text, View } from 'react-native';
import { platformIcon } from '@/lib/platformDisplay';
import { colors } from '@/theme';

/** An emoji in an app-icon style rounded square, as list rows use on iOS. */
export function IconTile({ emoji, size = 40 }: { emoji: string; size?: number }) {
  return (
    <View
      style={[styles.box, { width: size, height: size, borderRadius: size * 0.26 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={{ fontSize: size * 0.52, lineHeight: size * 0.7 }} allowFontScaling={false}>
        {emoji}
      </Text>
    </View>
  );
}

/** The website's platform emoji (app/home-client.js) as an icon tile. */
export default function PlatformIcon({ name, size = 40 }: { name: string; size?: number }) {
  return <IconTile emoji={platformIcon(name)} size={size} />;
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryPale,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.tileBorder,
  },
});
