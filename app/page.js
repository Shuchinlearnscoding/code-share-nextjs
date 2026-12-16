import { listReferralCategories, listReferralPlatforms } from '@/lib/referralData';
import { publicCategoryOptions } from '@/lib/categoryFilter';
import { listActiveBannerSlides } from '@/lib/homeBannerData';
import { brandHomeLinks } from '@/lib/brandPages';
import { loadPublishedBrands } from '@/lib/brandServer';
import HomeClient from './home-client';

export const dynamic = 'force-dynamic';

// The rotating banner is paused for now. While false the home page neither
// queries the slides nor renders the banner; the slides, admin page, API and
// component are untouched, so setting this back to true restores it as it was.
const SHOW_HOME_BANNER = false;

export default async function HomePage() {
  const [platforms, categories, brands] = await Promise.all([
    listReferralPlatforms(),
    listReferralCategories(),
    // Published brands that list something; the built-in First Bank page
    // until the brand migration has run.
    loadPublishedBrands(),
  ]);
  // Only categories that currently hold a public merchant, read per request so
  // an admin's rename or move shows without a deploy.
  const categoryOptions = publicCategoryOptions(categories, platforms);

  let bannerSlides = [];
  let siteStats = null;
  if (SHOW_HOME_BANNER) {
    try {
      bannerSlides = await listActiveBannerSlides();
    } catch (err) {
      console.error('[home] failed to load banner slides, falling back to defaults', err);
    }

    // Real site-wide counts for the banner, which used to show invented ones.
    siteStats = {
      codeCount: platforms.reduce((sum, platform) => sum + (platform.codeCount || 0), 0),
      platformCount: platforms.filter((platform) => (platform.codeCount || 0) > 0).length,
    };
  }

  return (
    <HomeClient
      initialPlatforms={platforms}
      categoryOptions={categoryOptions}
      showBanner={SHOW_HOME_BANNER}
      bannerSlides={bannerSlides}
      siteStats={siteStats}
      brandHubs={brandHomeLinks(brands)}
    />
  );
}
