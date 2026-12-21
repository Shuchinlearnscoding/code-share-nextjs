import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { publicCategoryOptions } from '@shared/categoryFilter';
import { fetchReferralPlatforms, type Category, type Platform } from './api';

type PlatformsState = {
  status: 'loading' | 'error' | 'ready';
  platforms: Platform[];
  categories: Category[];
  categoryOptions: { id: string; name: string }[];
  /** Start over after an error: shows the loading state. */
  reload: () => void;
  /** Pull to refresh: keeps the current list on screen while it reloads. */
  refresh: () => Promise<void>;
  refreshing: boolean;
};

const PlatformsContext = createContext<PlatformsState | null>(null);

/**
 * The platform list the website's home page renders, loaded once and shared by
 * every screen (the merchant screen looks its platform up here by slug).
 */
export function PlatformsProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<PlatformsState['status']>('loading');
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchReferralPlatforms()
      .then((data) => {
        if (cancelled) return;
        setPlatforms(data.platforms || []);
        setCategories(data.categories || []);
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const reload = useCallback(() => {
    setStatus('loading');
    setAttempt((n) => n + 1);
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await fetchReferralPlatforms();
      setPlatforms(data.platforms || []);
      setCategories(data.categories || []);
      setStatus('ready');
    } catch {
      // Keep what is on screen; the list was fine a moment ago.
    } finally {
      setRefreshing(false);
    }
  }, []);

  const value = useMemo<PlatformsState>(
    () => ({
      status,
      platforms,
      categories,
      // Only categories that hold a listed platform, as on the website.
      categoryOptions: publicCategoryOptions(categories, platforms),
      reload,
      refresh,
      refreshing,
    }),
    [status, platforms, categories, reload, refresh, refreshing],
  );

  return <PlatformsContext.Provider value={value}>{children}</PlatformsContext.Provider>;
}

export function usePlatforms(): PlatformsState {
  const ctx = useContext(PlatformsContext);
  if (!ctx) throw new Error('usePlatforms must be used within a PlatformsProvider');
  return ctx;
}
