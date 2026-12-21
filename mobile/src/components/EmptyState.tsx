import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, space, typography } from '@/theme';
import BrandMark from './BrandMark';

type Props = {
  title: string;
  text?: string;
  /** Large teal headline above the title, e.g. "404". */
  code?: string;
  /** Replaces the brand mark, e.g. a platform icon. */
  icon?: ReactNode;
  children?: ReactNode;
};

/**
 * Centred like iOS's ContentUnavailableView, in the website's 404 style: mark,
 * headline, one line of help, one action.
 */
export default function EmptyState({ title, text, code, icon, children }: Props) {
  return (
    <View style={styles.wrap}>
      {icon ?? <BrandMark size={code ? 72 : 56} />}
      {code ? <Text style={styles.code}>{code}</Text> : null}
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {text ? <Text style={styles.text}>{text}</Text> : null}
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.md, paddingHorizontal: space.xxl, paddingVertical: space.xxxl },
  code: { ...typography.display, color: colors.primaryDark },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '600', color: colors.text, textAlign: 'center' },
  text: { ...typography.body, color: colors.muted, textAlign: 'center' },
  actions: { alignSelf: 'stretch', alignItems: 'center', gap: space.sm, marginTop: space.sm },
});
