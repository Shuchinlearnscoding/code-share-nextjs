import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { filterPlatformsByCategory, resolveCategorySelection } from '@shared/categoryFilter';
import { findPlatformForQuery, platformPath } from '@shared/platformSearch';
import Button from '@/components/Button';
import Card from '@/components/Card';
import Chip from '@/components/Chip';
import InviteCodeCard from '@/components/InviteCodeCard';
import PlatformTile from '@/components/PlatformTile';
import Screen from '@/components/Screen';
import StatusMessage, { type Message } from '@/components/StatusMessage';
import TextLink from '@/components/TextLink';
import { fetchReferralMatch, type InviteCode, type Platform } from '@/lib/api';
import { applyInviteCode, confirmReportOnWebsite, openOnWebsite } from '@/lib/codeActions';
import { t } from '@/lib/i18n';
import { usePlatforms } from '@/lib/platforms';
import type { RootStackParamList } from '@/navigation/types';
import { colors, radius, shadows, space, touchTarget, typography } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

// Two equal columns, as the website's grid on phones; an odd last tile keeps its column width.
function pairs<T>(items: T[]): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
  return rows;
}

/** The website's home page (app/home-client.js) without the paused banner. */
export default function HomeScreen({ navigation }: Props) {
  const { status, platforms, categoryOptions, reload } = usePlatforms();
  const [searchInput, setSearchInput] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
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
    <Screen keyboardShouldPersistTaps="handled">
      <Card>
        <Text style={styles.title} accessibilityRole="header">
          {t('home.searchTitle')}
        </Text>

        <View style={styles.searchBox}>
          <TextInput
            style={[styles.input, inputFocused ? styles.inputFocused : null]}
            value={searchInput}
            onChangeText={(value) => {
              setSearchInput(value);
              setShowSuggestions(value.length > 0);
            }}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            onSubmitEditing={randomSearch}
            placeholder={t('home.searchPlaceholder')}
            placeholderTextColor={colors.placeholder}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            clearButtonMode="while-editing"
            accessibilityLabel={t('home.searchTitle')}
          />
          {showSuggestions && suggestions.length > 0 ? (
            <View style={styles.suggestions} testID="search-suggestions">
              {suggestions.map((platform, index) => (
                <Pressable
                  key={platform.id}
                  style={({ pressed }) => [
                    styles.suggestion,
                    index > 0 ? styles.suggestionDivider : null,
                    pressed ? styles.suggestionPressed : null,
                  ]}
                  onPress={() => {
                    setShowSuggestions(false);
                    openPlatform(platform.slug);
                  }}
                  accessibilityRole="link"
                >
                  <Text style={styles.suggestionName} numberOfLines={1}>
                    {platform.name}
                  </Text>
                  <Text style={styles.suggestionMeta}>
                    {platform.codeCount > 0 ? platform.categoryName : t('home.platformWanted')}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        <Button
          title={isLoading ? t('home.randomButtonLoading') : t('home.randomButton')}
          onPress={randomSearch}
          disabled={isLoading}
          size="lg"
        />
      </Card>

      {inviteCode ? null : <StatusMessage message={message} />}

      {inviteCode || noMoreCodes ? (
        <Card testID="result-card">
          {inviteCode ? (
            <InviteCodeCard
              inviteCode={inviteCode}
              variant="home"
              busy={isLoading}
              onUse={useCode}
              onNext={nextCode}
              onReport={reportCode}
            />
          ) : (
            <Text style={styles.noCodes}>
              {noOtherCode && missPlatformName
                ? t('home.noOtherCodes', { platform: missPlatformName })
                : missPlatformName
                  ? t('home.noCodesForPlatform', { platform: missPlatformName })
                  : t('home.noCodesMessage')}
            </Text>
          )}
          {inviteCode ? <StatusMessage message={message} /> : null}
        </Card>
      ) : null}

      <Card>
        {categoryOptions.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipsScroller}
            contentContainerStyle={styles.chips}
            accessibilityLabel={t('home.categoryFilterLabel')}
          >
            {[{ id: '', name: t('home.categoryAll') }, ...categoryOptions].map((option) => (
              <Chip
                key={option.id || 'all'}
                label={option.name}
                selected={activeCategoryId === option.id}
                onPress={() => {
                  setCategoryId(option.id);
                  setShowSuggestions(false);
                }}
              />
            ))}
          </ScrollView>
        ) : null}

        <Text style={styles.sectionTitle} accessibilityRole="header">
          {activeCategoryId
            ? categoryOptions.find((option) => option.id === activeCategoryId)?.name
            : t('home.platformsTitle')}
        </Text>

        {status === 'loading' ? (
          <ActivityIndicator color={colors.primaryDark} accessibilityLabel={t('app.loading')} />
        ) : null}
        {status === 'error' ? (
          <View style={styles.errorBox}>
            <Text style={styles.muted}>{t('home.messages.platformLoadError')}</Text>
            <Button title={t('app.retry')} onPress={reload} variant="brand" />
          </View>
        ) : null}
        {status === 'ready' && activeCategoryId !== '' && categoryPlatforms.length === 0 ? (
          <Text style={styles.muted}>{t('home.categoryNoMatches')}</Text>
        ) : null}

        {listed.length > 0 ? (
          <View style={styles.grid}>
            {pairs(listed).map((row) => (
              <View key={row[0].id} style={styles.gridRow}>
                {row.map((platform) => (
                  <View key={platform.id} style={styles.gridCell}>
                    <PlatformTile platform={platform} onPress={() => openPlatform(platform.slug)} />
                  </View>
                ))}
                {row.length === 1 ? <View style={styles.gridCell} /> : null}
              </View>
            ))}
          </View>
        ) : null}
      </Card>

      <View style={styles.footer}>
        <TextLink title={t('header.nav.manageCode')} onPress={() => openOnWebsite('/manageCode')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title, color: colors.heading, textAlign: 'center' },
  searchBox: { gap: space.xs },
  input: {
    minHeight: 52,
    backgroundColor: colors.inputSurface,
    borderWidth: 2,
    borderColor: colors.inputBorder,
    borderRadius: radius.pill,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
    fontSize: 16,
    color: colors.text,
  },
  inputFocused: { borderColor: colors.primary, backgroundColor: colors.surface },
  suggestions: {
    backgroundColor: colors.surface,
    borderRadius: 15,
    overflow: 'hidden',
    ...shadows.popover,
  },
  suggestion: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
  },
  suggestionDivider: { borderTopWidth: 1, borderTopColor: colors.divider },
  suggestionPressed: { backgroundColor: colors.primaryPale },
  suggestionName: { flexShrink: 1, fontSize: 15, color: colors.heading },
  suggestionMeta: { ...typography.caption, color: colors.meta },
  noCodes: { fontSize: 17, lineHeight: 26, color: colors.empty, textAlign: 'center', paddingVertical: space.sm },
  // Chips scroll edge to edge inside the card instead of wrapping onto three rows.
  chipsScroller: { marginHorizontal: -space.xl },
  chips: { gap: 10, paddingHorizontal: space.xl, paddingVertical: space.xxs },
  sectionTitle: { ...typography.section, color: colors.heading, textAlign: 'center' },
  errorBox: { alignItems: 'center', gap: space.md },
  muted: { fontSize: 15, lineHeight: 22, color: colors.meta, textAlign: 'center' },
  grid: { gap: space.md },
  gridRow: { flexDirection: 'row', gap: space.md },
  gridCell: { flex: 1 },
  footer: { alignItems: 'center', paddingVertical: space.xs },
});
