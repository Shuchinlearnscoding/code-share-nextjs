import { StyleSheet, Text, View } from 'react-native';
import { colors, typography } from '@/theme';
import BrandMark from './BrandMark';

/** Header logo as on the website: lettermark, then "Promo" in teal and "Horse" in amber-brown. */
export default function Logo({ size = 24 }: { size?: number }) {
  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel="PromoHorse">
      <BrandMark size={size} />
      <Text style={styles.wordmark} maxFontSizeMultiplier={1}>
        Promo<Text style={styles.accent}>Horse</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  wordmark: { ...typography.wordmark, color: colors.primaryDark },
  accent: { color: colors.wordmarkAccent },
});
