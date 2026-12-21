import { Pressable, StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';
import { colors, typography } from '@/theme';

/** Plain teal link text (.brand-hub-links a, .platform-breadcrumb a). */
export default function TextLink({
  title,
  onPress,
  style,
}: {
  title: string;
  onPress: () => void;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" hitSlop={10}>
      {({ pressed }) => <Text style={[styles.link, pressed ? styles.pressed : null, style]}>{title}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { ...typography.label, fontWeight: '500', color: colors.action },
  pressed: { color: colors.actionPressed, textDecorationLine: 'underline' },
});
