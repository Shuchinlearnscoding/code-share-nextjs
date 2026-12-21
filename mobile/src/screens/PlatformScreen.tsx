import { useLayoutEffect } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { platformPath } from '@shared/platformSearch';
import Button from '@/components/Button';
import EmptyState from '@/components/EmptyState';
import { ListRow, ListSection } from '@/components/List';
import PlatformIcon from '@/components/PlatformIcon';
import { SkeletonBlock } from '@/components/Skeleton';
import { openOnWebsite } from '@/lib/codeActions';
import { haptics } from '@/lib/haptics';
import { t } from '@/lib/i18n';
import { platformSubtitle } from '@/lib/platformDisplay';
import { usePlatforms } from '@/lib/platforms';
import type { RootStackParamList } from '@/navigation/types';
import { colors, radius, space, typography } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Platform'>;

/**
 * The website's merchant page (app/p/[slug]) as an iOS detail screen: a header
 * with the platform's icon, the offer, one main action that opens the code
 * sheet, and the "other platforms" list as native rows. The back swipe and
 * navigation bar replace the website's breadcrumb.
 */
export default function PlatformScreen({ navigation, route }: Props) {
  const { slug } = route.params;
  const { status, platforms, reload, refresh, refreshing } = usePlatforms();
  const platform = platforms.find((p) => p.slug === slug) || null;

  useLayoutEffect(() => {
    navigation.setOptions({
      title: platform?.name ?? '',
      unstable_headerRightItems: platform
        ? () => [
            {
              type: 'button',
              label: t('app.openWebsite'),
              icon: { type: 'sfSymbol', name: 'safari' },
              accessibilityLabel: t('app.openWebsite'),
              onPress: () => openOnWebsite(platformPath(platform.slug)),
            },
          ]
        : undefined,
    });
  }, [navigation, platform]);

  if (status === 'loading') {
    return (
      <View style={styles.page} testID="platform-loading">
        <View style={[styles.content, styles.card]}>
          <View style={styles.heading}>
            <View style={styles.iconSkeleton} />
            <View style={styles.headingText}>
              <SkeletonBlock width="60%" height={22} />
              <SkeletonBlock width="40%" height={14} />
            </View>
          </View>
          <SkeletonBlock width="100%" height={14} />
          <SkeletonBlock width="85%" height={14} />
          <SkeletonBlock width="100%" height={50} round />
        </View>
      </View>
    );
  }

  if (status === 'error') {
    return (
      <View style={[styles.page, styles.center]}>
        <EmptyState title={t('home.messages.platformLoadError')}>
          <Button title={t('app.retry')} onPress={reload} variant="brand" />
        </EmptyState>
      </View>
    );
  }

  if (!platform) {
    return (
      <View style={[styles.page, styles.center]}>
        <EmptyState title={t('app.platformNotFound')} text={t('notFound.text')}>
          <Button title={t('app.backHome')} onPress={() => navigation.navigate('Home')} variant="brand" role="link" />
        </EmptyState>
      </View>
    );
  }

  // Same list as the website's "{category}的其他平台": same category, has codes, up to six.
  const related = platforms
    .filter((p) => p.id !== platform.id && p.categoryName === platform.categoryName && p.codeCount > 0)
    .slice(0, 6);

  return (
    <ScrollView
      style={styles.page}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primaryDark} />}
    >
      <View style={styles.card}>
        <View style={styles.heading}>
          <PlatformIcon name={platform.name} size={60} />
          <View style={styles.headingText}>
            <Text style={styles.title} accessibilityRole="header">
              {t('app.platformTitle', { platform: platform.name })}
            </Text>
            <Text style={styles.subtitle}>{platformSubtitle(platform)}</Text>
          </View>
        </View>

        {platform.activityDescription ? <Text style={styles.activity}>{platform.activityDescription}</Text> : null}

        <Text style={styles.summary}>
          {platform.codeCount > 0
            ? t('app.platformSummary', { count: platform.codeCount, platform: platform.name })
            : t('app.platformSummaryEmpty', { platform: platform.name })}
        </Text>

        {platform.codeCount > 0 ? (
          <Button
            title={t('app.getCode', { platform: platform.name })}
            onPress={() => {
              haptics.tap();
              navigation.navigate('Code', { platformId: platform.id, platformName: platform.name });
            }}
            variant="brand"
            size="lg"
          />
        ) : (
          <Button
            title={t('app.shareOnWebsite')}
            onPress={() => openOnWebsite('/manageCode')}
            variant="brand"
            size="lg"
            role="link"
          />
        )}
      </View>

      {related.length > 0 ? (
        <ListSection title={t('app.relatedTitle', { category: platform.categoryName })}>
          {related.map((p, index) => (
            <ListRow
              key={p.id}
              first={index === 0}
              title={p.name}
              subtitle={t('app.relatedCount', { count: p.codeCount })}
              left={<PlatformIcon name={p.name} size={36} />}
              onPress={() => navigation.push('Platform', { slug: p.slug })}
            />
          ))}
        </ListSection>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.groupedBackground },
  center: { justifyContent: 'center' },
  content: { padding: space.lg, paddingBottom: space.xxxl, gap: space.xxl },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: space.xl,
    gap: space.lg,
  },
  heading: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  headingText: { flex: 1, gap: space.xxs },
  iconSkeleton: { width: 60, height: 60, borderRadius: 16, backgroundColor: colors.skeleton },
  title: { ...typography.heroTitle, color: colors.text },
  subtitle: { ...typography.rowSubtitle, color: colors.muted },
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
  summary: { ...typography.body, color: colors.body },
});
