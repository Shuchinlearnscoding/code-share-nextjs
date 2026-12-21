import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { filterPlatformsByCategory, resolveCategorySelection } from '@shared/categoryFilter';
import { findPlatformForQuery, platformPath } from '@shared/platformSearch';
import InviteCodeCard from '@/components/InviteCodeCard';
import StatusMessage, { type Message } from '@/components/StatusMessage';
import { colors } from '@/components/theme';
import { fetchReferralMatch, type InviteCode, type Platform } from '@/lib/api';
import { applyInviteCode, confirmReportOnWebsite, openOnWebsite } from '@/lib/codeActions';
import { t } from '@/lib/i18n';
import { usePlatforms } from '@/lib/platforms';
import type { RootStackParamList } from '@/navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

/** The website's home page (app/home-client.js) without the paused banner. */
export default function HomeScreen({ navigation }: Props) {
  const { status, platforms, categoryOptions, reload } = usePlatforms();
  const [searchInput, setSearchInput] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [inviteCode, setInviteCode] = useState<InviteCode | null>(null);
  const [excludeIds, setExcludeIds] = useState<string[]>([]);
  const [noMoreCodes, setNoMoreCodes] = useState(false);
  const [noOtherCode, setNoOtherCode] = useState(false);
  const [missPlatformName, setMissPlatformName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  const openPlatform = (slug: string) => {
    navigation.navigate('Platform', { slug });
  };

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  const activeCategoryId: string = resolveCategorySelection(categoryOptions, categoryId);

  // Only platforms that actually have a code, as on the website.
  const popularPlatforms = useMemo(() => platforms.filter((p) => p.codeCount > 0).slice(0, 8), [platforms]);
  const categoryPlatforms: Platform[] = useMemo(
    () => (activeCategoryId ? filterPlatformsByCategory(platforms, activeCategoryId) : []),
    [platforms, activeCategoryId],
  );

  const suggestions: Platform[] = useMemo(() => {
    const term = searchInput.toLowerCase();
    if (!term) return [];
    return filterPlatformsByCategory(platforms, activeCategoryId)
      .filter((p: Platform) => p.name.toLowerCase().includes(term))
      .sort((a: Platform, b: Platform) => (b.codeCount > 0 ? 1 : 0) - (a.codeCount > 0 ? 1 : 0))
      .slice(0, 8);
  }, [platforms, activeCategoryId, searchInput]);

  const searchCodes = async ({ platformId, query, ids }: { platformId?: string; query?: string; ids: string[] }) => {
    setIsLoading(true);
    setNoMoreCodes(false);
    try {
      setInviteCode(await fetchReferralMatch({ platformId, query, excludeIds: ids }));
    } catch {
      setInviteCode(null);
      setNoMoreCodes(true);
      setNoOtherCode(ids.length > 0);
    } finally {
      setIsLoading(false);
    }
  };

  const randomSearch = () => {
    const query = searchInput.trim();
    setShowSuggestions(false);

    if (activeCategoryId && query) {
      const match = findPlatformForQuery(categoryPlatforms, query);
      if (match) openPlatform(match.slug);
      else setMessage({ text: t('home.categoryNoMatches'), type: 'error' });
      return;
    }
    // A query that clearly names one platform goes to that platform's page.
    const match = query ? findPlatformForQuery(platforms, query) : null;
    if (match) {
      openPlatform(match.slug);
      return;
    }
    setExcludeIds([]);
    setMissPlatformName(query);
    searchCodes(query ? { query, ids: [] } : { ids: [] });
  };

  const useCode = async () => {
    if (!inviteCode) return;
    try {
      setMessage({ text: t(await applyInviteCode(inviteCode)), type: 'success' });
    } catch {
      setMessage({ text: t('home.messages.actionFailed'), type: 'error' });
    }
  };

  const nextCode = () => {
    if (!inviteCode?.platformId) return;
    const ids = [...excludeIds, inviteCode.id];
    setExcludeIds(ids);
    setMissPlatformName(inviteCode.platformName);
    searchCodes({ platformId: inviteCode.platformId, ids });
  };

  const reportCode = () => {
    if (!inviteCode) return;
    const slug = platforms.find((p) => p.id === inviteCode.platformId)?.slug;
    confirmReportOnWebsite(slug ? platformPath(slug) : '/');
  };

  const listed = activeCategoryId ? categoryPlatforms : popularPlatforms;

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.title} accessibilityRole="header">{t('home.searchTitle')}</Text>
      <Text style={styles.tagline}>{t('header.tagline')}</Text>

      <View>
        <TextInput
          style={styles.input}
          value={searchInput}
          onChangeText={(value) => {
            setSearchInput(value);
            setShowSuggestions(value.length > 0);
          }}
          onSubmitEditing={randomSearch}
          placeholder={t('home.searchPlaceholder')}
          placeholderTextColor={colors.muted}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          accessibilityLabel={t('home.searchTitle')}
        />
        {showSuggestions && suggestions.length > 0 ? (
          <View style={styles.suggestions} testID="search-suggestions">
            {suggestions.map((platform) => (
              <Pressable
                key={platform.id}
                style={styles.suggestion}
                onPress={() => {
                  setShowSuggestions(false);
                  openPlatform(platform.slug);
                }}
                accessibilityRole="link"
              >
                <Text style={styles.suggestionName}>{platform.name}</Text>
                <Text style={styles.suggestionMeta}>
                  {platform.codeCount > 0 ? platform.categoryName : t('home.platformWanted')}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>

      <Pressable
        style={[styles.searchButton, isLoading && styles.disabled]}
        onPress={randomSearch}
        disabled={isLoading}
        accessibilityRole="button"
      >
        <Text style={styles.searchButtonText}>
          {isLoading ? t('home.randomButtonLoading') : t('home.randomButton')}
        </Text>
      </Pressable>

      {inviteCode ? null : <StatusMessage message={message} />}

      {inviteCode || noMoreCodes ? (
        <View style={styles.result}>
          {inviteCode ? (
            <InviteCodeCard
              inviteCode={inviteCode}
              showHeading
              busy={isLoading}
              onUse={useCode}
              onNext={nextCode}
              onReport={reportCode}
            />
          ) : (
            <Text style={styles.empty}>
              {noOtherCode && missPlatformName
                ? t('home.noOtherCodes', { platform: missPlatformName })
                : missPlatformName
                  ? t('home.noCodesForPlatform', { platform: missPlatformName })
                  : t('home.noCodesMessage')}
            </Text>
          )}
          {inviteCode ? <StatusMessage message={message} /> : null}
        </View>
      ) : null}

      {categoryOptions.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          accessibilityLabel={t('home.categoryFilterLabel')}
        >
          {[{ id: '', name: t('home.categoryAll') }, ...categoryOptions].map((option) => {
            const active = activeCategoryId === option.id;
            return (
              <Pressable
                key={option.id || 'all'}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => {
                  setCategoryId(option.id);
                  setShowSuggestions(false);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{option.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <Text style={styles.sectionTitle}>
        {activeCategoryId
          ? categoryOptions.find((option) => option.id === activeCategoryId)?.name
          : t('home.platformsTitle')}
      </Text>

      {status === 'loading' && <ActivityIndicator color={colors.navy} accessibilityLabel={t('app.loading')} />}
      {status === 'error' && (
        <View style={styles.errorBox}>
          <Text style={styles.empty}>{t('home.messages.platformLoadError')}</Text>
          <Pressable style={styles.retry} onPress={reload} accessibilityRole="button">
            <Text style={styles.retryText}>{t('app.retry')}</Text>
          </Pressable>
        </View>
      )}
      {status === 'ready' && activeCategoryId !== '' && categoryPlatforms.length === 0 && (
        <Text style={styles.empty}>{t('home.categoryNoMatches')}</Text>
      )}

      <View style={styles.grid}>
        {listed.map((platform) => (
          <Pressable
            key={platform.id}
            style={styles.tile}
            onPress={() => openPlatform(platform.slug)}
            accessibilityRole="link"
          >
            <Text style={styles.tileName} numberOfLines={2}>{platform.name}</Text>
            <Text style={styles.tileMeta}>
              {platform.codeCount > 0 ? platform.categoryName : t('home.platformWanted')}
            </Text>
          </Pressable>
        ))}
      </View>

      <Pressable onPress={() => openOnWebsite('/manageCode')} accessibilityRole="link">
        <Text style={styles.link}>{t('header.nav.manageCode')}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16, paddingBottom: 48 },
  title: { fontSize: 26, fontWeight: '800', color: colors.navy, textAlign: 'center' },
  tagline: { fontSize: 14, color: colors.muted, textAlign: 'center' },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.text,
  },
  suggestions: {
    marginTop: 6,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  suggestion: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  suggestionName: { fontSize: 15, color: colors.text },
  suggestionMeta: { fontSize: 13, color: colors.muted },
  searchButton: { backgroundColor: colors.amber, borderRadius: 12, paddingVertical: 15, alignItems: 'center' },
  searchButtonText: { color: colors.navy, fontSize: 17, fontWeight: '800' },
  disabled: { opacity: 0.6 },
  result: { gap: 8 },
  empty: { fontSize: 15, color: colors.muted, textAlign: 'center' },
  chips: { gap: 8, paddingVertical: 4 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { color: colors.text, fontSize: 14 },
  chipTextActive: { color: '#FFFFFF', fontWeight: '700' },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.navy },
  errorBox: { alignItems: 'center', gap: 10 },
  retry: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.navy },
  retryText: { color: '#FFFFFF', fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 4,
  },
  tileName: { fontSize: 15, fontWeight: '700', color: colors.text },
  tileMeta: { fontSize: 12, color: colors.muted },
  link: { color: colors.navy, textAlign: 'center', textDecorationLine: 'underline', fontSize: 14, marginTop: 8 },
});
