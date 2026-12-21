import { StyleSheet, Text, View } from 'react-native';
import type { InviteCode } from '@/lib/api';
import { t } from '@/lib/i18n';
import { colors, fonts, radius, space } from '@/theme';
import Button from './Button';
import Notice from './Notice';

type Props = {
  inviteCode: InviteCode;
  /**
   * 'home' is the home page's result card (app/page.css .result-section): who
   * the code is for, the offer, the code, category and verification pills.
   * 'platform' is the merchant page's result (platform.css .platform-result):
   * the code in a dashed box, already under the merchant's own heading.
   */
  variant?: 'home' | 'platform';
  busy?: boolean;
  onUse: () => void;
  onNext: () => void;
  onReport: () => void;
};

/** One matched member referral code with the website's three actions: use, try another, report. */
export default function InviteCodeCard({ inviteCode, variant = 'home', busy = false, onUse, onNext, onReport }: Props) {
  const isHome = variant === 'home';
  const isLink = Boolean(inviteCode.referralUrl);
  const value = inviteCode.referralUrl || inviteCode.code || t('home.referralLinkFallback');

  return (
    <View style={styles.card} testID="invite-code-card">
      {isHome ? (
        <Text style={styles.heading}>
          {t('home.resultPrefix')} <Text style={styles.strong}>{inviteCode.platformName}</Text>{' '}
          {t('home.resultSuffix')}
        </Text>
      ) : null}

      {isHome && inviteCode.activityDescription ? (
        <Text style={styles.description}>{inviteCode.activityDescription}</Text>
      ) : null}

      {inviteCode.possiblyClaimed ? (
        <Notice
          title={t('home.possiblyClaimedTitle')}
          text={t('home.possiblyClaimedNotice', { limit: inviteCode.useLimit })}
        />
      ) : null}

      <Text
        style={[
          isHome ? styles.homeCode : styles.boxedCode,
          isHome && !isLink ? styles.monoCode : null,
          isLink ? styles.linkCode : null,
        ]}
        selectable
        numberOfLines={3}
        testID="invite-code-value"
      >
        {value}
      </Text>

      {isHome ? (
        <View style={styles.meta}>
          <Text style={styles.metaPill}>{inviteCode.categoryName}</Text>
          <Text style={styles.metaPill}>
            {inviteCode.verificationStatus === 'unverified' ? t('home.unverified') : t('home.verified')}
          </Text>
        </View>
      ) : null}

      <View style={styles.actions}>
        <Button
          title={isLink ? t('home.useCodeLink') : t('home.useCodeCopy')}
          onPress={onUse}
          variant={isHome ? 'action' : 'brand'}
          size="lg"
        />
        <View style={styles.row}>
          <Button
            title={isHome ? t('home.next') : t('app.nextCode')}
            onPress={onNext}
            disabled={busy}
            variant={isHome ? 'outline' : 'brandOutline'}
            style={styles.half}
          />
          <Button
            title={`${t('home.reportLine1')} ${t('home.reportLine2')}`}
            onPress={onReport}
            disabled={busy}
            variant="danger"
            style={styles.half}
          />
        </View>
      </View>

      {isHome ? null : <Text style={styles.note}>{t('app.reportNote')}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.lg },
  heading: { fontSize: 18, lineHeight: 26, color: colors.heading, textAlign: 'center' },
  strong: { fontWeight: '700' },
  description: { fontSize: 15, lineHeight: 24, color: colors.body, textAlign: 'center' },
  homeCode: {
    fontSize: 24,
    lineHeight: 32,
    fontWeight: '700',
    color: colors.primaryDark,
    textAlign: 'center',
  },
  monoCode: { fontFamily: fonts.mono, letterSpacing: 1 },
  boxedCode: {
    fontSize: 22,
    lineHeight: 30,
    fontWeight: '700',
    letterSpacing: 1,
    color: colors.text,
    textAlign: 'center',
    backgroundColor: colors.codeSurface,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.codeBorder,
    borderRadius: radius.lg,
    padding: 18,
    overflow: 'hidden',
  },
  // A full referral URL, not a short code: smaller, no tracking.
  linkCode: { fontSize: 16, lineHeight: 24, letterSpacing: 0 },
  meta: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  metaPill: {
    fontSize: 13,
    color: colors.meta,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingVertical: space.xs,
    paddingHorizontal: space.md,
    overflow: 'hidden',
  },
  actions: { gap: space.md },
  row: { flexDirection: 'row', gap: space.md },
  half: { flex: 1, paddingHorizontal: space.md },
  note: { fontSize: 13, lineHeight: 20, color: colors.subtle },
});
