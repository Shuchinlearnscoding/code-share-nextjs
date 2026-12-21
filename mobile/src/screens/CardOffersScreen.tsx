import { StyleSheet, View } from 'react-native';
import EmptyState from '@/components/EmptyState';
import { IconTile } from '@/components/PlatformIcon';
import { t } from '@/lib/i18n';
import { colors } from '@/theme';

/**
 * 信用卡優惠 tab root. An intentional empty placeholder until the data exists
 * (DAI-206); hide it with FEATURES.cardOffers. Replace this screen with the
 * real list.
 */
export default function CardOffersScreen() {
  return (
    <View style={styles.page}>
      <EmptyState icon={<IconTile emoji="💳" size={56} />} title={t('app.cards.emptyTitle')} text={t('app.cards.emptyText')} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', backgroundColor: colors.groupedBackground },
});
