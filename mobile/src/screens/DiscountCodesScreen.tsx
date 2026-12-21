import { StyleSheet, View } from 'react-native';
import EmptyState from '@/components/EmptyState';
import { IconTile } from '@/components/PlatformIcon';
import { t } from '@/lib/i18n';
import { colors } from '@/theme';

/**
 * 折扣碼 tab root: merchant discount codes, a product line separate from
 * member referral codes. An intentional empty placeholder until the data
 * exists (DAI-163, DAI-165, DAI-166, DAI-202); hide it with
 * FEATURES.discountCodes. Replace this screen with the real list.
 */
export default function DiscountCodesScreen() {
  return (
    <View style={styles.page}>
      <EmptyState
        icon={<IconTile emoji="🏷️" size={56} />}
        title={t('app.discounts.emptyTitle')}
        text={t('app.discounts.emptyText')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', backgroundColor: colors.groupedBackground },
});
