import type { ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';
import { colors, space, typography } from '@/theme';
import BrandMark from './BrandMark';
import Card from './Card';

type Props = {
  title: string;
  text?: string;
  /** Large teal headline above the title, e.g. "404". */
  code?: string;
  children?: ReactNode;
};

/** The website's 404 card (app/not-found.js): mark, headline, short copy, one pill action. */
export default function EmptyState({ title, text, code, children }: Props) {
  return (
    <Card variant="page" style={styles.card}>
      <BrandMark size={code ? 80 : 56} />
      {code ? <Text style={styles.code}>{code}</Text> : null}
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {text ? <Text style={styles.text}>{text}</Text> : null}
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: space.md, paddingVertical: space.xxxl },
  code: { ...typography.display, color: colors.primaryDark },
  title: { fontSize: 20, lineHeight: 28, color: colors.text, textAlign: 'center' },
  text: { ...typography.body, color: colors.muted, textAlign: 'center' },
});
