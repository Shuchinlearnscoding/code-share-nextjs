import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, gutter, pageGradient, space } from '@/theme';

type Props = {
  children: ReactNode;
  /** Centre short content (empty and error states) instead of scrolling. */
  centered?: boolean;
} & Pick<ScrollViewProps, 'keyboardShouldPersistTaps'>;

/**
 * The website's page: the pale-teal diagonal gradient behind white cards, with
 * the site's 15px gutter. The bottom padding clears the home indicator, since
 * nothing is docked at the bottom.
 */
export default function Screen({ children, centered = false, keyboardShouldPersistTaps }: Props) {
  const insets = useSafeAreaInsets();
  const padding = {
    paddingBottom: insets.bottom + space.xxl,
    paddingLeft: insets.left + gutter,
    paddingRight: insets.right + gutter,
  };
  return (
    <View style={styles.page}>
      {centered ? (
        <View style={[styles.content, styles.centered, padding]}>{children}</View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, padding]}
          keyboardShouldPersistTaps={keyboardShouldPersistTaps}
          keyboardDismissMode="on-drag"
        >
          {children}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.pageTop, backgroundImage: pageGradient },
  content: { paddingTop: space.lg, gap: space.lg },
  centered: { flex: 1, justifyContent: 'center' },
});
