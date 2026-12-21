import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, space } from '@/theme';

export type ToastMessage = { text: string; tone: 'success' | 'error' | 'info' } | null;

/** A short-lived message, cleared after a few seconds. */
export function useToast(duration = 2600) {
  const [toast, setToast] = useState<ToastMessage>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback(
    (text: string, tone: NonNullable<ToastMessage>['tone'] = 'success') => {
      if (timer.current) clearTimeout(timer.current);
      setToast({ text, tone });
      timer.current = setTimeout(() => setToast(null), duration);
    },
    [duration],
  );
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return { toast, show };
}

/**
 * iOS-style HUD pill ("已複製"), above the home indicator or at the top, instead of the
 * website's coloured message boxes that push content around.
 */
export default function Toast({ toast, placement = 'bottom' }: { toast: ToastMessage; placement?: 'top' | 'bottom' }) {
  const insets = useSafeAreaInsets();
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(opacity, { toValue: toast ? 1 : 0, duration: 180, useNativeDriver: true }).start();
  }, [toast, opacity]);
  if (!toast) return null;
  return (
    <Animated.View
      pointerEvents="none"
      // Screens inside the tab bar show it at the top so the bar never hides it.
      style={[styles.wrap, placement === 'top' ? { top: space.md } : { bottom: insets.bottom + space.lg }, { opacity }]}
      testID="toast"
    >
      <View style={styles.pill}>
        {toast.tone === 'success' ? (
          <Text style={[styles.text, styles.check]} accessibilityElementsHidden>
            ✓
          </Text>
        ) : null}
        <Text style={styles.text} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {toast.text}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: space.xxl,
    right: space.xxl,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.toast,
    paddingVertical: space.md,
    paddingHorizontal: space.xl,
    borderRadius: radius.pill,
  },
  text: { flexShrink: 1, color: colors.onDark, fontSize: 15, lineHeight: 21, fontWeight: '600', textAlign: 'center' },
  check: { color: colors.accent },
});
