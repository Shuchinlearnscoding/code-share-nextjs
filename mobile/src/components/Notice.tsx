import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, space } from '@/theme';

/** Amber caution box (.possibly-claimed-notice). */
export default function Notice({ title, text }: { title: string; text: string }) {
  return (
    <View style={styles.box} accessible accessibilityRole="alert">
      <Text style={[styles.text, styles.title]}>{title}</Text>
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.noticeBg,
    borderWidth: 1,
    borderColor: colors.noticeBorder,
    borderRadius: radius.sm,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    gap: space.xxs,
  },
  title: { fontWeight: '700' },
  text: { fontSize: 14, lineHeight: 22, color: colors.noticeText },
});
