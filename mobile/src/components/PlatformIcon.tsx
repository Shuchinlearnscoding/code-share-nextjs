import { StyleSheet, Text, View } from 'react-native';
import { platformIcon } from '@/lib/platformDisplay';
import { colors } from '@/theme';

/** The website's platform emoji in an app-icon style rounded square. */
export default function PlatformIcon({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <View
      style={[styles.box, { width: size, height: size, borderRadius: size * 0.26 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={{ fontSize: size * 0.52, lineHeight: size * 0.7 }} allowFontScaling={false}>
        {platformIcon(name)}
      </Text>
    </View>
  );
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
