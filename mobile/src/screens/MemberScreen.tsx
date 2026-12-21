import { ScrollView, StyleSheet, Text, View } from 'react-native';
import BrandMark from '@/components/BrandMark';
import { ListRow, ListSection } from '@/components/List';
import { IconTile } from '@/components/PlatformIcon';
import { openOnWebsite } from '@/lib/codeActions';
import { t } from '@/lib/i18n';
import { colors, space, typography } from '@/theme';

/**
 * 會員 tab: what the member area has today. Sharing and managing codes,
 * profile and sign-in still live on the website (the app has no session yet),
 * so these rows open it; they move in here as the features do.
 */
export default function MemberScreen() {
  return (
    <ScrollView
      style={styles.page}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
    >
      <View style={styles.brand}>
        <BrandMark size={56} />
        <View style={styles.brandText}>
          <Text style={styles.brandName}>
            Promo<Text style={styles.brandAccent}>Horse</Text>
          </Text>
          <Text style={styles.tagline}>{t('header.tagline')}</Text>
        </View>
      </View>

      <ListSection title={t('app.member.myCodes')}>
        <ListRow
          first
          title={t('app.manageTitle')}
          subtitle={t('app.manageSubtitle')}
          left={<IconTile emoji="🎁" />}
          accessory="external"
          onPress={() => openOnWebsite('/manageCode')}
        />
      </ListSection>

      <ListSection title={t('app.member.account')} footer={t('app.member.accountFooter')}>
        <ListRow
          first
          title={t('app.member.signIn')}
          subtitle={t('app.member.signInSubtitle')}
          left={<IconTile emoji="🔑" />}
          accessory="external"
          onPress={() => openOnWebsite('/auth/login')}
        />
        <ListRow
          title={t('app.member.profile')}
          subtitle={t('app.member.profileSubtitle')}
          left={<IconTile emoji="👤" />}
          accessory="external"
          onPress={() => openOnWebsite('/profile')}
        />
      </ListSection>

      <ListSection title={t('app.member.about')}>
        <ListRow
          first
          title={t('app.member.aboutUs')}
          left={<IconTile emoji="🐴" />}
          accessory="external"
          onPress={() => openOnWebsite('/aboutUs')}
        />
        <ListRow
          title={t('app.member.website')}
          left={<IconTile emoji="🌐" />}
          accessory="external"
          onPress={() => openOnWebsite('/')}
        />
      </ListSection>

      <Text style={styles.copyright}>{t('footer.copyright', { year: new Date().getFullYear() })}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.groupedBackground },
  content: { padding: space.lg, paddingBottom: space.xxxl, gap: space.xxl },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.xs },
  brandText: { flex: 1, gap: space.xxs },
  brandName: { ...typography.wordmark, color: colors.primaryDark },
  brandAccent: { color: colors.wordmarkAccent },
  tagline: { ...typography.rowSubtitle, color: colors.muted },
  copyright: { ...typography.caption, color: colors.muted, textAlign: 'center' },
});
