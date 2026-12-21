import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { colors } from '@/components/theme';
import { t } from '@/lib/i18n';
import type { RootStackParamList } from '@/navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'NotFound'>;

export default function NotFoundScreen({ navigation }: Props) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t('notFound.title')}</Text>
      <Pressable onPress={() => navigation.navigate('Home')} accessibilityRole="link">
        <Text style={styles.link}>{t('app.backHome')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  title: { fontSize: 18, color: colors.text, textAlign: 'center' },
  link: { color: colors.navy, textDecorationLine: 'underline', fontSize: 15 },
});
