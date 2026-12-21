import { StyleSheet, Text, View } from 'react-native';
import { Link, Stack } from 'expo-router';
import { colors } from '@/components/theme';
import { t } from '@/lib/i18n';

export default function NotFoundScreen() {
  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: '' }} />
      <Text style={styles.title}>{t('notFound.title')}</Text>
      <Link href="/" style={styles.link}>{t('app.backHome')}</Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  title: { fontSize: 18, color: colors.text, textAlign: 'center' },
  link: { color: colors.navy, textDecorationLine: 'underline', fontSize: 15 },
});
