import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, space } from '@/theme';

export type Message = { text: string; type: 'success' | 'error' | 'info' } | null;

/** The website's .message box: green, red or blue, centred, medium weight. */
export default function StatusMessage({ message }: { message: Message }) {
  if (!message) return null;
  const tone = tones[message.type];
  return (
    <View style={[styles.box, tone.box]} testID="status-message">
      <Text style={[styles.text, tone.text]} accessibilityLiveRegion="polite" accessibilityRole="alert">
        {message.text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.md, borderWidth: 1, paddingVertical: space.md, paddingHorizontal: space.lg },
  text: { fontSize: 15, lineHeight: 22, fontWeight: '500', textAlign: 'center' },
});

const tones = {
  success: StyleSheet.create({
    box: { backgroundColor: colors.successBg, borderColor: colors.successBorder },
    text: { color: colors.successText },
  }),
  error: StyleSheet.create({
    box: { backgroundColor: colors.errorBg, borderColor: colors.errorBorder },
    text: { color: colors.errorText },
  }),
  info: StyleSheet.create({
    box: { backgroundColor: colors.infoBg, borderColor: colors.infoBorder },
    text: { color: colors.infoText },
  }),
};
