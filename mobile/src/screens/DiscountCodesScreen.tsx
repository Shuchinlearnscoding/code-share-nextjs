import { StyleSheet, View } from 'react-native';
import EmptyState from '@/components/EmptyState';
import { IconTile } from '@/components/PlatformIcon';
import { t } from '@/lib/i18n';
import { colors } from '@/theme';

/**
 * 折扣碼 tab root: merchant discount codes, a product line separate from
 * member referral codes. Hidden until FEATURES.discountCodes is on; replace
 * this screen with the real list when the data exists.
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
