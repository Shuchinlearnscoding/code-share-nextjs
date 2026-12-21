import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { platformPath } from '@shared/platformSearch';
import Button from '@/components/Button';
import EmptyState from '@/components/EmptyState';
import Notice from '@/components/Notice';
import PlatformIcon from '@/components/PlatformIcon';
import { SkeletonBlock } from '@/components/Skeleton';
import Toast, { useToast } from '@/components/Toast';
import { fetchReferralMatch, type InviteCode } from '@/lib/api';
import { applyInviteCode, confirmReportOnWebsite, copyInviteValue, shareInviteCode } from '@/lib/codeActions';
import { haptics } from '@/lib/haptics';
import { t } from '@/lib/i18n';
import { usePlatforms } from '@/lib/platforms';
import type { RootStackParamList } from '@/navigation/types';
import { buttonHeight, colors, fonts, radius, space, typography } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Code'>;

/**
 * One matched member referral code, in a native sheet over the screen that
 * asked for it. Same rules as the website's result card: use (open the link or
 * copy the code, recording the use), try another (never one already shown
 * here), report (handed to the website, which needs sign-in). Adds one-tap
 * copy on the code, haptics, a HUD confirmation and the iOS share sheet.
 */
export default function CodeScreen({ navigation, route }: Props) {
  const { platformId, platformName, query } = route.params ?? {};
  const { platforms } = usePlatforms();
  const [inviteCode, setInviteCode] = useState<InviteCode | null>(null);
  const [excludeIds, setExcludeIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [emptyText, setEmptyText] = useState<string | null>(null);
  const { toast, show } = useToast();
  const started = useRef(false);

  const draw = useCallback(
    async (args: { platformId?: string; query?: string; ids: string[] }, onEmpty: string) => {
      setIsLoading(true);
      try {
        const code = await fetchReferralMatch({ platformId: args.platformId, query: args.query, excludeIds: args.ids });
        setInviteCode(code);
        setEmptyText(null);
      } catch {
        setInviteCode(null);
        setEmptyText(onEmpty);
        haptics.warning();
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (platformId) draw({ platformId, ids: [] }, t('app.noCodesYet'));
    else if (query) draw({ query, ids: [] }, t('home.noCodesForPlatform', { platform: query }));
    else draw({ ids: [] }, t('home.noCodesMessage'));
  }, [draw, platformId, query]);

  const nextCode = () => {
    if (!inviteCode) return;
    haptics.tap();
    const ids = [...excludeIds, inviteCode.id];
    setExcludeIds(ids);
    draw({ platformId: inviteCode.platformId, ids }, t('home.noOtherCodes', { platform: inviteCode.platformName }));
  };

  const useCode = async () => {
    if (!inviteCode) return;
    try {
      const key = await applyInviteCode(inviteCode);
      haptics.success();
      show(t(key));
    } catch {
      haptics.warning();
      show(t('home.messages.actionFailed'), 'error');
    }
  };

  const copyValue = () => {
    if (!inviteCode) return;
    const key = copyInviteValue(inviteCode);
    if (!key) return;
    haptics.success();
    show(t(key));
  };

  const report = () => {
    if (!inviteCode) return;
    const slug = platforms.find((p) => p.id === inviteCode.platformId)?.slug;
    confirmReportOnWebsite(slug ? platformPath(slug) : '/');
  };

  const name = inviteCode?.platformName || platformName;
  const close = () => navigation.goBack();

  return (
    <View style={styles.sheet}>
      <View style={styles.bar}>
        {name ? <PlatformIcon name={name} size={36} /> : null}
        <View style={styles.barText}>
          <Text style={styles.barTitle} numberOfLines={1} accessibilityRole="header">
            {name ? t('app.codeSheetTitle', { platform: name }) : t('app.randomTitle')}
          </Text>
          {inviteCode ? (
            <Text style={styles.barSubtitle} numberOfLines={1}>
              {inviteCode.categoryName}・
              {inviteCode.verificationStatus === 'unverified' ? t('home.unverified') : t('home.verified')}
            </Text>
          ) : null}
        </View>
        <Button title={t('app.close')} onPress={close} variant="plain" />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {isLoading && !inviteCode ? (
          <View style={styles.loading} accessibilityLabel={t('app.codeLoading')} testID="code-loading">
            <SkeletonBlock width="80%" height={14} />
            <View style={styles.codeSkeleton} />
            <SkeletonBlock width="100%" height={buttonHeight} round />
          </View>
        ) : null}

        {!isLoading && !inviteCode && emptyText ? (
          <EmptyState title={emptyText} icon={name ? <PlatformIcon name={name} size={56} /> : undefined}>
            <Button title={t('app.close')} onPress={close} variant="brand" />
          </EmptyState>
        ) : null}

        {inviteCode ? (
          <View style={[styles.result, isLoading ? styles.busy : null]} testID="invite-code-card">
            {inviteCode.activityDescription ? (
              <Text style={styles.activity}>{inviteCode.activityDescription}</Text>
            ) : null}

            {inviteCode.possiblyClaimed ? (
              <Notice
                title={t('home.possiblyClaimedTitle')}
                text={t('home.possiblyClaimedNotice', { limit: inviteCode.useLimit })}
              />
            ) : null}

            <Pressable
              onPress={copyValue}
              accessibilityRole="button"
              accessibilityHint={inviteCode.code ? t('app.tapToCopy') : t('app.tapToCopyLink')}
              style={({ pressed }) => [styles.codeBox, pressed ? styles.codeBoxPressed : null]}
            >
              <Text
                style={[styles.code, inviteCode.code ? styles.mono : styles.link]}
                numberOfLines={3}
                testID="invite-code-value"
              >
                {inviteCode.referralUrl || inviteCode.code || t('home.referralLinkFallback')}
              </Text>
              <Text style={styles.hint}>{inviteCode.code ? t('app.tapToCopy') : t('app.tapToCopyLink')}</Text>
            </Pressable>

            <Button
              title={inviteCode.referralUrl ? t('home.useCodeLink') : t('home.useCodeCopy')}
              onPress={useCode}
              variant="brand"
              size="lg"
            />
            <View style={styles.row}>
              <Button
                title={t('app.share')}
                onPress={() => shareInviteCode(inviteCode).catch(() => {})}
                variant="brandOutline"
                style={styles.half}
              />
              <Button
                title={t('app.nextCode')}
                onPress={nextCode}
                disabled={isLoading}
                variant="brandOutline"
                style={styles.half}
              />
            </View>
            <Button title={t('app.reportCode')} onPress={report} disabled={isLoading} variant="plainDanger" />
            <Text style={styles.note}>{t('app.reportNote')}</Text>
          </View>
        ) : null}
      </ScrollView>
      <Toast toast={toast} />
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: colors.surface },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingLeft: space.xl,
    paddingRight: space.sm,
    paddingTop: space.xl,
    paddingBottom: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  barText: { flex: 1, gap: 2 },
  barTitle: { fontSize: 17, lineHeight: 22, fontWeight: '600', color: colors.text },
  barSubtitle: { ...typography.rowSubtitle, color: colors.muted },
  content: { padding: space.xl, paddingBottom: space.xxxl * 2 },
  loading: { gap: space.lg },
  codeSkeleton: { height: 104, borderRadius: radius.lg, backgroundColor: colors.skeleton },
  result: { gap: space.lg },
  busy: { opacity: 0.5 },
  activity: {
    ...typography.body,
    color: colors.body,
    backgroundColor: colors.activitySurface,
    borderLeftWidth: 4,
    borderLeftColor: colors.primaryDark,
    borderTopRightRadius: radius.md,
    borderBottomRightRadius: radius.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    overflow: 'hidden',
  },
  codeBox: {
    alignItems: 'center',
    gap: space.xs,
    backgroundColor: colors.codeSurface,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.codeBorder,
    borderRadius: radius.lg,
    paddingVertical: space.xl,
    paddingHorizontal: space.lg,
  },
  codeBoxPressed: { backgroundColor: colors.primarySoft },
  code: { ...typography.codeValue, color: colors.text, textAlign: 'center' },
  mono: { fontFamily: fonts.mono },
  // A full referral URL, not a short code: smaller, no tracking.
  link: { fontSize: 16, lineHeight: 22, letterSpacing: 0, color: colors.primaryDark },
  hint: { ...typography.caption, color: colors.muted },
  row: { flexDirection: 'row', gap: space.md },
  half: { flex: 1, paddingHorizontal: space.md },
  note: { ...typography.caption, lineHeight: 18, color: colors.subtle, textAlign: 'center' },
});
