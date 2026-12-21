import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Button from '@/components/Button';
import EmptyState from '@/components/EmptyState';
import Screen from '@/components/Screen';
import { t } from '@/lib/i18n';
import type { RootStackParamList } from '@/navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'NotFound'>;

/** The website's branded 404 (app/not-found.js). */
export default function NotFoundScreen({ navigation }: Props) {
  return (
    <Screen centered>
      <EmptyState code="404" title={t('notFound.title')} text={t('notFound.text')}>
        <Button title={t('notFound.home')} onPress={() => navigation.navigate('Home')} variant="brand" role="link" />
      </EmptyState>
    </Screen>
  );
}
