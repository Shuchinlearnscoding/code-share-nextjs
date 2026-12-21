import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { buttonHeight, colors, radius, space, touchTarget, typography } from '@/theme';

// The website's pill buttons:
//   action        .search-button / .btn-use           (#0077A0, home page)
//   brand         .platform-button / .not-found-home  (#0091AD, merchant page)
//   outline       .btn-next                           (teal outline, home page)
//   brandOutline  .platform-button.secondary          (merchant page)
//   danger        .btn-report                         (red outline)
//   accent        .btn-register                       (amber)
// plus iOS plain (borderless, tinted) buttons for secondary actions:
//   plain, plainDanger
export type ButtonVariant =
  | 'action'
  | 'brand'
  | 'outline'
  | 'brandOutline'
  | 'danger'
  | 'accent'
  | 'plain'
  | 'plainDanger';

type Props = {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: 'md' | 'lg';
  disabled?: boolean;
  /** Links open a page (in the app or on the website) rather than act. */
  role?: 'button' | 'link';
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export default function Button({
  title,
  onPress,
  variant = 'action',
  size = 'md',
  disabled = false,
  role = 'button',
  style,
  testID,
}: Props) {
  const look = looks[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityState={{ disabled }}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        size === 'lg' ? styles.lg : styles.md,
        look.container,
        pressed && !disabled ? look.pressed : null,
        disabled ? look.disabled : null,
        style,
      ]}
    >
      {({ pressed }) => (
        <Text
          style={[
            size === 'lg' ? typography.button : typography.buttonSmall,
            look.label,
            pressed && !disabled ? look.pressedLabel : null,
            disabled && variant === 'action' ? styles.disabledLabel : null,
          ]}
          numberOfLines={2}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: touchTarget,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xxl,
  },
  md: { paddingVertical: space.md },
  lg: { minHeight: buttonHeight, paddingVertical: space.md },
  disabledLabel: { color: colors.onDark },
});

const looks = {
  action: StyleSheet.create({
    container: { backgroundColor: colors.action },
    pressed: { backgroundColor: colors.actionPressed },
    disabled: { backgroundColor: colors.disabled },
    label: { color: colors.onDark },
    pressedLabel: {},
  }),
  brand: StyleSheet.create({
    container: { backgroundColor: colors.primaryDark },
    pressed: { backgroundColor: colors.primaryDarkPressed },
    disabled: { opacity: 0.6 },
    label: { color: colors.onDark },
    pressedLabel: {},
  }),
  outline: StyleSheet.create({
    container: { borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.surface },
    pressed: { backgroundColor: colors.action, borderColor: colors.action },
    disabled: { opacity: 0.6 },
    label: { color: colors.actionPressed },
    pressedLabel: { color: colors.onDark },
  }),
  brandOutline: StyleSheet.create({
    container: { borderWidth: 1.5, borderColor: colors.primaryDark, backgroundColor: colors.surface },
    pressed: { backgroundColor: colors.primaryPale },
    disabled: { opacity: 0.6 },
    label: { color: colors.primaryDark },
    pressedLabel: {},
  }),
  danger: StyleSheet.create({
    container: { borderWidth: 2, borderColor: colors.danger, backgroundColor: colors.surface },
    pressed: { backgroundColor: colors.danger },
    disabled: { opacity: 0.6 },
    label: { color: colors.danger },
    pressedLabel: { color: colors.onDark },
  }),
  plain: StyleSheet.create({
    container: { paddingHorizontal: space.md },
    pressed: { opacity: 0.5 },
    disabled: { opacity: 0.4 },
    label: { color: colors.primaryDark },
    pressedLabel: {},
  }),
  plainDanger: StyleSheet.create({
    container: { paddingHorizontal: space.md },
    pressed: { opacity: 0.5 },
    disabled: { opacity: 0.4 },
    label: { color: colors.danger },
    pressedLabel: {},
  }),
  accent: StyleSheet.create({
    container: { backgroundColor: colors.accent },
    pressed: { backgroundColor: colors.accentPressed },
    disabled: { opacity: 0.6 },
    label: { color: colors.text },
    pressedLabel: {},
  }),
};
