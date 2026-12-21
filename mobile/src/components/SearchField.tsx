import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native';
import { t } from '@/lib/i18n';
import { colors, maxFontScale, radius, space, touchTarget } from '@/theme';
import { Magnifier } from './Glyphs';

type Props = {
  value: string;
  onChangeText: (value: string) => void;
  onSubmit: () => void;
  placeholder: string;
  accessibilityLabel: string;
};

/**
 * UISearchBar look and behaviour: filled rounded field with a magnifier, a
 * clear button while editing, and "取消" to leave search.
 */
export default function SearchField({ value, onChangeText, onSubmit, placeholder, accessibilityLabel }: Props) {
  const input = useRef<TextInputInstance>(null);
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.row}>
      <View style={styles.field}>
        <Magnifier />
        <TextInput
          ref={input}
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmit}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          enablesReturnKeyAutomatically={false}
          clearButtonMode="while-editing"
          maxFontSizeMultiplier={maxFontScale}
          accessibilityLabel={accessibilityLabel}
        />
      </View>
      {focused || value ? (
        <Pressable
          onPress={() => {
            onChangeText('');
            input.current?.blur();
          }}
          hitSlop={8}
          accessibilityRole="button"
          style={styles.cancel}
        >
          <Text style={styles.cancelText} maxFontSizeMultiplier={maxFontScale}>
            {t('app.searchCancel')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  field: {
    flex: 1,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingLeft: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.searchField,
  },
  input: { flex: 1, minHeight: 40, fontSize: 17, color: colors.text, paddingVertical: space.sm, paddingRight: space.sm },
  cancel: { minHeight: touchTarget, justifyContent: 'center' },
  cancelText: { fontSize: 17, color: colors.primaryDark },
});
