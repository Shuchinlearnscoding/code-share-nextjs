import { listReferralPlatforms } from '@/lib/referralData';
import { listActiveBannerSlides } from '@/lib/homeBannerData';
import HomeClient from './home-client';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const platforms = await listReferralPlatforms();

  let bannerSlides = [];
  try {
    bannerSlides = await listActiveBannerSlides();
  } catch (err) {
    console.error('[home] failed to load banner slides, falling back to defaults', err);
  }

  // Real site-wide counts for the banner, which used to show invented ones.
  const siteStats = {
    codeCount: platforms.reduce((sum, platform) => sum + (platform.codeCount || 0), 0),
    platformCount: platforms.filter((platform) => (platform.codeCount || 0) > 0).length,
  };

  return (
    <HomeClient
      initialPlatforms={platforms}
      bannerSlides={bannerSlides}
      siteStats={siteStats}
    />
  );
}
