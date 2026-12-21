import { StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Button from '@/components/Button';
import EmptyState from '@/components/EmptyState';
import { t } from '@/lib/i18n';
import type { RootStackParamList } from '@/navigation/types';
import { colors } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'NotFound'>;

/** The website's branded 404 (app/not-found.js), centred like an iOS empty state. */
export default function NotFoundScreen({ navigation }: Props) {
  return (
    <View style={styles.page}>
      <EmptyState code="404" title={t('notFound.title')} text={t('notFound.text')}>
        <Button title={t('notFound.home')} onPress={() => navigation.navigate('Home')} variant="brand" role="link" />
      </EmptyState>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', backgroundColor: colors.groupedBackground },
});
