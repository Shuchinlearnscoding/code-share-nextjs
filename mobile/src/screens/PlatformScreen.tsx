import { useEffect, useLayoutEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { platformPath } from '@shared/platformSearch';
import Button from '@/components/Button';
import Card from '@/components/Card';
import EmptyState from '@/components/EmptyState';
import InviteCodeCard from '@/components/InviteCodeCard';
import Screen from '@/components/Screen';
import StatusMessage, { type Message } from '@/components/StatusMessage';
import TextLink from '@/components/TextLink';
import { fetchReferralMatch, type InviteCode } from '@/lib/api';
import { applyInviteCode, confirmReportOnWebsite, openOnWebsite } from '@/lib/codeActions';
import { t } from '@/lib/i18n';
import { usePlatforms } from '@/lib/platforms';
import type { RootStackParamList } from '@/navigation/types';
import { colors, radius, space, typography } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Platform'>;

/** The website's merchant page (app/p/[slug]) for one platform. */
export default function PlatformScreen({ navigation, route }: Props) {
  const { slug } = route.params;
  const { status, platforms, reload } = usePlatforms();
  const platform = platforms.find((p) => p.slug === slug) || null;

  const [inviteCode, setInviteCode] = useState<InviteCode | null>(null);
  // Codes already shown here; "換一組" never hands one of them back.
  const [excludeIds, setExcludeIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  useLayoutEffect(() => {
    navigation.setOptions({ title: platform?.name ?? '' });
  }, [navigation, platform]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  if (status !== 'ready') {
    return status === 'loading' ? (
      <Screen centered>
        <ActivityIndicator color={colors.primaryDark} accessibilityLabel={t('app.loading')} />
      </Screen>
    ) : (
      <Screen centered>
        <EmptyState title={t('home.messages.platformLoadError')}>
          <Button title={t('app.retry')} onPress={reload} variant="brand" />
        </EmptyState>
      </Screen>
    );
  }

  if (!platform) {
    return (
      <Screen centered>
        <EmptyState title={t('app.platformNotFound')} text={t('notFound.text')}>
          <Button title={t('app.backHome')} onPress={() => navigation.navigate('Home')} variant="brand" role="link" />
        </EmptyState>
      </Screen>
    );
  }

  const getCode = async () => {
    setIsLoading(true);
    setMessage(null);
    const ids = inviteCode ? [...excludeIds, inviteCode.id] : excludeIds;
    setExcludeIds(ids);
    try {
      setInviteCode(await fetchReferralMatch({ platformId: platform.id, excludeIds: ids }));
    } catch {
      setInviteCode(null);
      setMessage({
        text: ids.length > 0 ? t('home.noOtherCodes', { platform: platform.name }) : t('app.noCodesYet'),
        type: 'info',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const useCode = async () => {
    if (!inviteCode) return;
    try {
      setMessage({ text: t(await applyInviteCode(inviteCode)), type: 'success' });
    } catch {
      setMessage({ text: t('home.messages.actionFailed'), type: 'error' });
    }
  };

  // Same list as the website's "{category}的其他平台": same category, has codes, up to six.
  const related = platforms
    .filter((p) => p.id !== platform.id && p.categoryName === platform.categoryName && p.codeCount > 0)
    .slice(0, 6);

  return (
    <Screen>
      <Card variant="page">
        <View style={styles.breadcrumb}>
          <TextLink title={t('header.nav.home')} onPress={() => navigation.navigate('Home')} style={styles.crumbLink} />
          <Text style={styles.crumb} accessibilityElementsHidden>
            /
          </Text>
          <Text style={styles.crumb}>{platform.categoryName}</Text>
        </View>

        <Text style={styles.title} accessibilityRole="header">
          {t('app.platformTitle', { platform: platform.name })}
        </Text>
        <Text style={styles.summary}>
          {platform.codeCount > 0
            ? t('app.platformSummary', { count: platform.codeCount, platform: platform.name })
            : t('app.platformSummaryEmpty', { platform: platform.name })}
        </Text>
        {platform.activityDescription ? <Text style={styles.activity}>{platform.activityDescription}</Text> : null}

        {platform.codeCount === 0 ? (
          <Button
            title={t('app.shareOnWebsite')}
            onPress={() => openOnWebsite('/manageCode')}
            variant="brand"
            role="link"
            style={styles.cta}
          />
        ) : inviteCode ? (
          <InviteCodeCard
            inviteCode={inviteCode}
            variant="platform"
            busy={isLoading}
            onUse={useCode}
            onNext={getCode}
            onReport={() => confirmReportOnWebsite(platformPath(platform.slug))}
          />
        ) : excludeIds.length === 0 ? (
          <Button
            title={isLoading ? t('app.getCodeLoading') : t('app.getCode', { platform: platform.name })}
            onPress={getCode}
            disabled={isLoading}
            variant="brand"
            style={styles.cta}
          />
        ) : null}

        <StatusMessage message={message} />

        {related.length > 0 ? (
          <View style={styles.related}>
            <Text style={styles.relatedTitle} accessibilityRole="header">
              {t('app.relatedTitle', { category: platform.categoryName })}
            </Text>
            {related.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => navigation.push('Platform', { slug: p.slug })}
                accessibilityRole="link"
                style={({ pressed }) => [styles.relatedRow, pressed ? styles.relatedPressed : null]}
              >
                <Text style={styles.relatedName} numberOfLines={1}>
                  {p.name}
                </Text>
                <Text style={styles.relatedCount}>{t('app.relatedCount', { count: p.codeCount })}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </Card>

      <View style={styles.footer}>
        <TextLink title={t('app.openWebsite')} onPress={() => openOnWebsite(platformPath(platform.slug))} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  breadcrumb: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginBottom: -space.xs },
  crumbLink: { ...typography.small, fontWeight: '500', color: colors.primaryDark },
  crumb: { ...typography.small, color: colors.subtle },
  title: { ...typography.pageTitle, color: colors.text },
  summary: { ...typography.bodyLoose, color: colors.body },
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
  // The site's merchant button sits at its natural width, not full-bleed.
  cta: { alignSelf: 'flex-start' },
  related: {
    borderTopWidth: 1,
    borderTopColor: colors.sectionDivider,
    paddingTop: space.lg,
    marginTop: space.xs,
  },
  relatedTitle: { ...typography.subsection, color: colors.text, marginBottom: space.xs },
  relatedRow: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
  },
  relatedPressed: { opacity: 0.6 },
  relatedName: { flexShrink: 1, fontSize: 14, color: colors.primaryDark },
  relatedCount: { ...typography.small, color: colors.faint },
  footer: { alignItems: 'center', paddingVertical: space.xs },
});
