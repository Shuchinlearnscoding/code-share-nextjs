import { useEffect, useLayoutEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { platformPath } from '@shared/platformSearch';
import InviteCodeCard from '@/components/InviteCodeCard';
import StatusMessage, { type Message } from '@/components/StatusMessage';
import { colors } from '@/components/theme';
import { fetchReferralMatch, type InviteCode } from '@/lib/api';
import { applyInviteCode, confirmReportOnWebsite, openOnWebsite } from '@/lib/codeActions';
import { t } from '@/lib/i18n';
import { usePlatforms } from '@/lib/platforms';
import type { RootStackParamList } from '@/navigation/types';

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
    return (
      <View style={styles.center}>
        {status === 'loading' ? (
          <ActivityIndicator color={colors.navy} accessibilityLabel={t('app.loading')} />
        ) : (
          <>
            <Text style={styles.muted}>{t('home.messages.platformLoadError')}</Text>
            <Pressable style={styles.button} onPress={reload} accessibilityRole="button">
              <Text style={styles.buttonText}>{t('app.retry')}</Text>
            </Pressable>
          </>
        )}
      </View>
    );
  }

  if (!platform) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>{t('app.platformNotFound')}</Text>
        <Pressable onPress={() => navigation.navigate('Home')} accessibilityRole="link">
          <Text style={styles.link}>{t('app.backHome')}</Text>
        </Pressable>
      </View>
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

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.breadcrumb}>{platform.categoryName}</Text>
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
        <Pressable style={styles.button} onPress={() => openOnWebsite('/manageCode')} accessibilityRole="link">
          <Text style={styles.buttonText}>{t('app.shareOnWebsite')}</Text>
        </Pressable>
      ) : inviteCode ? (
        <InviteCodeCard
          inviteCode={inviteCode}
          busy={isLoading}
          onUse={useCode}
          onNext={getCode}
          onReport={() => confirmReportOnWebsite(platformPath(platform.slug))}
        />
      ) : excludeIds.length === 0 ? (
        <Pressable
          style={[styles.button, isLoading && styles.disabled]}
          onPress={getCode}
          disabled={isLoading}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>
            {isLoading ? t('app.getCodeLoading') : t('app.getCode', { platform: platform.name })}
          </Text>
        </Pressable>
      ) : null}

      <StatusMessage message={message} />

      <Pressable onPress={() => openOnWebsite(platformPath(platform.slug))} accessibilityRole="link">
        <Text style={styles.link}>{t('app.openWebsite')}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 14, paddingBottom: 48 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  breadcrumb: { fontSize: 13, color: colors.muted },
  title: { fontSize: 24, fontWeight: '800', color: colors.navy },
  summary: { fontSize: 15, color: colors.text, lineHeight: 22 },
  activity: {
    fontSize: 14,
    color: colors.text,
    backgroundColor: colors.notice,
    padding: 12,
    borderRadius: 10,
    lineHeight: 20,
  },
  muted: { fontSize: 15, color: colors.muted, textAlign: 'center' },
  button: { backgroundColor: colors.navy, borderRadius: 12, paddingVertical: 15, paddingHorizontal: 18, alignItems: 'center' },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.6 },
  link: { color: colors.navy, textAlign: 'center', textDecorationLine: 'underline', fontSize: 14 },
});
