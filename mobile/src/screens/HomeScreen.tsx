import { useLayoutEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { filterPlatformsByCategory, resolveCategorySelection } from '@shared/categoryFilter';
import { findPlatformForQuery } from '@shared/platformSearch';
import Button from '@/components/Button';
import Chip from '@/components/Chip';
import { Chevron } from '@/components/Glyphs';
import { ListRow, ListSection } from '@/components/List';
import PlatformIcon from '@/components/PlatformIcon';
import SearchField from '@/components/SearchField';
import { SkeletonRows } from '@/components/Skeleton';
import Toast, { useToast } from '@/components/Toast';
import type { Platform } from '@/lib/api';
import { openOnWebsite } from '@/lib/codeActions';
import { haptics } from '@/lib/haptics';
import { platformSubtitle } from '@/lib/platformDisplay';
import { t } from '@/lib/i18n';
import { usePlatforms } from '@/lib/platforms';
import type { RootStackParamList } from '@/navigation/types';
import { colors, radius, space, typography } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

/**
 * The website's home page (app/home-client.js) as an iOS list: search and
 * category chips pinned under the navigation bar, the random-code action and
 * "share my codes" above the fold, then platforms as inset-grouped rows.
 * Results open in a native sheet (CodeScreen) instead of growing the page.
 */
export default function HomeScreen({ navigation }: Props) {
  const { status, platforms, categoryOptions, reload, refresh, refreshing } = usePlatforms();
  const [searchInput, setSearchInput] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const { toast, show } = useToast();

  // Native overflow menu (UIMenu with SF Symbols) for the website's links.
  useLayoutEffect(() => {
    navigation.setOptions({
      unstable_headerRightItems: () => [
        {
          type: 'menu',
          label: t('app.moreMenu'),
          icon: { type: 'sfSymbol', name: 'ellipsis.circle' },
          accessibilityLabel: t('app.moreMenu'),
          menu: {
            items: [
              {
                type: 'action',
                label: t('header.nav.manageCode'),
                icon: { type: 'sfSymbol', name: 'square.and.pencil' },
                onPress: () => openOnWebsite('/manageCode'),
              },
              {
                type: 'action',
                label: t('header.nav.aboutUs'),
                icon: { type: 'sfSymbol', name: 'info.circle' },
                onPress: () => openOnWebsite('/aboutUs'),
              },
              {
                type: 'action',
                label: t('app.websiteTitle'),
                icon: { type: 'sfSymbol', name: 'safari' },
                onPress: () => openOnWebsite('/'),
              },
            ],
          },
        },
      ],
    });
  }, [navigation]);

  const activeCategoryId: string = resolveCategorySelection(categoryOptions, categoryId);
  const query = searchInput.trim();

  // Only platforms that actually have a code, as on the website.
  const popularPlatforms = useMemo(() => platforms.filter((p) => p.codeCount > 0).slice(0, 8), [platforms]);
  const categoryPlatforms: Platform[] = useMemo(
    () => (activeCategoryId ? filterPlatformsByCategory(platforms, activeCategoryId) : []),
    [platforms, activeCategoryId],
  );
  // Typing filters the list in place (the website's suggestions), codes first.
  const matches: Platform[] = useMemo(() => {
    const term = query.toLowerCase();
    if (!term) return [];
    return filterPlatformsByCategory(platforms, activeCategoryId)
      .filter((p: Platform) => p.name.toLowerCase().includes(term))
      .sort((a: Platform, b: Platform) => (b.codeCount > 0 ? 1 : 0) - (a.codeCount > 0 ? 1 : 0));
  }, [platforms, activeCategoryId, query]);

  const openPlatform = (slug: string) => navigation.navigate('Platform', { slug });

  // Same rules as the website's "隨機獲取邀請碼" button.
  const randomSearch = () => {
    haptics.tap();
    if (activeCategoryId && query) {
      const match = findPlatformForQuery(categoryPlatforms, query);
      if (match) openPlatform(match.slug);
      else {
        haptics.warning();
        show(t('home.categoryNoMatches'), 'error');
      }
      return;
    }
    // A query that clearly names one platform goes to that platform's page.
    const match = query ? findPlatformForQuery(platforms, query) : null;
    if (match) {
      openPlatform(match.slug);
      return;
    }
    navigation.navigate('Code', query ? { query } : {});
  };

  const listed = query ? matches : activeCategoryId ? categoryPlatforms : popularPlatforms;
  const listTitle = query
    ? t('app.searchResults')
    : activeCategoryId
      ? categoryOptions.find((option) => option.id === activeCategoryId)?.name
      : t('home.platformsTitle');

  return (
    <View style={styles.page}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        stickyHeaderIndices={[0]}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primaryDark} />
        }
      >
        {/* Pinned under the navigation bar while the list scrolls. */}
        <View style={styles.pinned}>
          <View style={styles.search}>
            <SearchField
              value={searchInput}
              onChangeText={setSearchInput}
              onSubmit={randomSearch}
              placeholder={t('app.searchPlaceholder')}
              accessibilityLabel={t('home.searchTitle')}
            />
          </View>
          {categoryOptions.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
              accessibilityLabel={t('home.categoryFilterLabel')}
              keyboardShouldPersistTaps="handled"
            >
              {[{ id: '', name: t('home.categoryAll') }, ...categoryOptions].map((option) => (
                <Chip
                  key={option.id || 'all'}
                  label={option.name}
                  selected={activeCategoryId === option.id}
                  onPress={() => {
                    if (option.id !== activeCategoryId) haptics.selection();
                    setCategoryId(option.id);
                  }}
                />
              ))}
            </ScrollView>
          ) : null}
        </View>

        <View style={styles.body}>
          <View style={styles.actions}>
            <Pressable
              onPress={randomSearch}
              accessibilityRole="button"
              accessibilityLabel={t('home.randomButton')}
              accessibilityHint={query ? t('app.randomSubtitleQuery', { query }) : t('app.randomSubtitle')}
              style={({ pressed }) => [styles.hero, pressed ? styles.heroPressed : null]}
            >
              <View style={styles.heroText}>
                <Text style={styles.heroTitle}>{t('home.randomButton')}</Text>
                <Text style={styles.heroSubtitle} numberOfLines={2}>
                  {query ? t('app.randomSubtitleQuery', { query }) : t('app.randomSubtitle')}
                </Text>
              </View>
              <Chevron color={colors.onDark} />
            </Pressable>

            <ListSection>
              <ListRow
                first
                title={t('app.manageTitle')}
                subtitle={t('app.manageSubtitle')}
                left={<PlatformIcon name="分享" />}
                accessory="external"
                onPress={() => openOnWebsite('/manageCode')}
              />
            </ListSection>
          </View>

          <ListSection title={listTitle}>
            {status === 'loading' ? <SkeletonRows /> : null}
            {status === 'error' ? (
              <View style={styles.message}>
                <Text style={styles.messageText}>{t('home.messages.platformLoadError')}</Text>
                <Button title={t('app.retry')} onPress={reload} variant="brand" />
              </View>
            ) : null}
            {status === 'ready' && listed.length === 0 ? (
              <View style={styles.message}>
                <Text style={styles.messageText}>
                  {query ? t('app.searchEmpty', { query }) : t('home.categoryNoMatches')}
                </Text>
              </View>
            ) : null}
            {status === 'ready'
              ? listed.map((platform, index) => (
                  <ListRow
                    key={platform.id}
                    first={index === 0}
                    title={platform.name}
                    subtitle={platformSubtitle(platform)}
                    left={<PlatformIcon name={platform.name} />}
                    onPress={() => openPlatform(platform.slug)}
                  />
                ))
              : null}
          </ListSection>
        </View>
      </ScrollView>
      <Toast toast={toast} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.groupedBackground },
  content: { paddingBottom: space.xxxl },
  pinned: {
    backgroundColor: colors.headerGlass,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    paddingTop: space.sm,
    paddingBottom: space.sm,
    gap: space.sm,
  },
  search: { paddingHorizontal: space.lg },
  chips: { gap: space.sm, paddingHorizontal: space.lg, paddingVertical: space.xxs },
  body: { paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.xxl },
  actions: { gap: space.md },
  hero: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.group,
    backgroundColor: colors.action,
  },
  heroPressed: { backgroundColor: colors.actionPressed },
  heroText: { flex: 1, gap: 2 },
  heroTitle: { fontSize: 19, lineHeight: 25, fontWeight: '700', color: colors.onDark },
  heroSubtitle: { ...typography.rowSubtitle, color: colors.primarySoft },
  message: { alignItems: 'center', gap: space.md, padding: space.xl },
  messageText: { ...typography.body, color: colors.muted, textAlign: 'center' },
});
