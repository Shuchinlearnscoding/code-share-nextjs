import Link from 'next/link';
import { listReferralPlatforms } from '@/lib/referralData';
import './platforms.css';

export const revalidate = 300;

export const metadata = {
  title: '所有平台的邀請碼',
  description: '依類別瀏覽 PromoHorse 收錄的所有平台：外送、電商、銀行數位帳戶、支付、旅遊等的邀請碼與推薦碼。',
  alternates: { canonical: '/platforms' },
};

export default async function PlatformsIndexPage() {
  let platforms = [];
  try {
    platforms = await listReferralPlatforms({ includeWanted: true });
  } catch {
    platforms = [];
  }

  const byCategory = platforms.reduce((groups, platform) => {
    (groups[platform.categoryName] ||= []).push(platform);
    return groups;
  }, {});

  const withCodes = platforms.filter((p) => p.codeCount > 0).length;

  return (
    <div className="platforms-page">
      <h1>所有平台</h1>
      <p className="platforms-intro">
        目前收錄 {platforms.length} 個平台，其中 {withCodes} 個有可用的邀請碼。
        沒有碼的平台也列在這裡，歡迎分享你手上的。
      </p>

      {Object.entries(byCategory).map(([categoryName, items]) => (
        <section key={categoryName} className="platforms-category">
          <h2>{categoryName}</h2>
          <ul>
            {items.map((platform) => (
              <li key={platform.id}>
                <Link href={`/p/${platform.slug}`}>{platform.name}</Link>
                <span className={platform.codeCount > 0 ? 'platforms-count' : 'platforms-wanted'}>
                  {platform.codeCount > 0 ? `${platform.codeCount} 組` : '徵求中'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
