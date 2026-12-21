import { StyleSheet, Text } from 'react-native';
import { colors } from './theme';

export type Message = { text: string; type: 'success' | 'error' | 'info' } | null;

export default function StatusMessage({ message }: { message: Message }) {
  if (!message) return null;
  return (
    <Text
      style={[styles.message, message.type === 'error' ? styles.error : message.type === 'success' ? styles.success : null]}
      accessibilityLiveRegion="polite"
      testID="status-message"
    >
      {message.text}
    </Text>
  );
}

const styles = StyleSheet.create({
  message: { fontSize: 14, color: colors.text, textAlign: 'center', paddingVertical: 8 },
  success: { color: colors.success },
  error: { color: colors.error },
});
