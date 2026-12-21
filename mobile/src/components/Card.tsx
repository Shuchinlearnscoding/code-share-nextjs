import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, shadows, space } from '@/theme';

type Props = {
  children: ReactNode;
  /** 'section' is the home page's search/result card; 'page' the rounder merchant/404 card. */
  variant?: 'section' | 'page';
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export default function Card({ children, variant = 'section', style, testID }: Props) {
  return (
    <View style={[styles.base, variant === 'page' ? styles.page : styles.section, style]} testID={testID}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { backgroundColor: colors.surface, gap: space.lg },
  section: {
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space.xl,
    paddingVertical: space.xxl,
    ...shadows.card,
  },
  page: {
    borderRadius: radius.xl,
    paddingHorizontal: space.xl,
    paddingVertical: space.xxl,
    ...shadows.page,
  },
});
