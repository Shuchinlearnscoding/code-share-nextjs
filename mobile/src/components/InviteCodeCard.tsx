import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { InviteCode } from '@/lib/api';
import { t } from '@/lib/i18n';
import { colors } from './theme';

type Props = {
  inviteCode: InviteCode;
  showHeading?: boolean;
  busy?: boolean;
  onUse: () => void;
  onNext: () => void;
  onReport: () => void;
};

/** One matched code with the website's three actions: use, try another, report. */
export default function InviteCodeCard({ inviteCode, showHeading = false, busy = false, onUse, onNext, onReport }: Props) {
  return (
    <View style={styles.card} testID="invite-code-card">
      {showHeading ? (
        <Text style={styles.heading}>
          {t('home.resultPrefix')} <Text style={styles.bold}>{inviteCode.platformName}</Text> {t('home.resultSuffix')}
        </Text>
      ) : null}

      {inviteCode.activityDescription ? (
        <Text style={styles.description}>{inviteCode.activityDescription}</Text>
      ) : null}

      {inviteCode.possiblyClaimed ? (
        <View style={styles.notice} accessibilityRole="alert">
          <Text style={styles.bold}>{t('home.possiblyClaimedTitle')}</Text>
          <Text style={styles.noticeText}>{t('home.possiblyClaimedNotice', { limit: inviteCode.useLimit })}</Text>
        </View>
      ) : null}

      <Text style={styles.code} selectable numberOfLines={3} testID="invite-code-value">
        {inviteCode.referralUrl || inviteCode.code || t('home.referralLinkFallback')}
      </Text>

      <View style={styles.meta}>
        <Text style={styles.metaText}>{inviteCode.categoryName}</Text>
        <Text style={styles.metaText}>
          {inviteCode.verificationStatus === 'unverified' ? t('home.unverified') : t('home.verified')}
        </Text>
      </View>

      <Pressable style={[styles.button, styles.primary]} onPress={onUse} accessibilityRole="button">
        <Text style={styles.primaryText}>
          {inviteCode.referralUrl ? t('home.useCodeLink') : t('home.useCodeCopy')}
        </Text>
      </Pressable>
      <View style={styles.row}>
        <Pressable
          style={[styles.button, styles.secondary, styles.flex]}
          onPress={onNext}
          disabled={busy}
          accessibilityRole="button"
        >
          <Text style={styles.secondaryText}>{t('home.next')}</Text>
        </Pressable>
        <Pressable
          style={[styles.button, styles.secondary, styles.flex]}
          onPress={onReport}
          disabled={busy}
          accessibilityRole="button"
        >
          <Text style={styles.secondaryText}>{t('home.reportLine2')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 20,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  heading: { fontSize: 16, color: colors.text, textAlign: 'center' },
  bold: { fontWeight: '700', color: colors.text },
  description: { fontSize: 14, color: colors.muted, textAlign: 'center' },
  notice: { backgroundColor: colors.notice, borderRadius: 10, padding: 12, gap: 4 },
  noticeText: { fontSize: 13, color: colors.text },
  code: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.navy,
    textAlign: 'center',
    paddingVertical: 16,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.amber,
  },
  meta: { flexDirection: 'row', justifyContent: 'center', gap: 16 },
  metaText: { fontSize: 13, color: colors.muted },
  row: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1 },
  button: { borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  primary: { backgroundColor: colors.navy },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  secondary: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border },
  secondaryText: { color: colors.navy, fontSize: 15, fontWeight: '600' },
});
