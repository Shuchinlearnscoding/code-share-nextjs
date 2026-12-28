import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getAdminUser } from '@/lib/adminAuth';
import { getAdminAnalytics } from '@/lib/adminAnalytics';
import './admin.css';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const admin = await getAdminUser();
  if (!admin) {
    notFound();
  }
  const analytics = await getAdminAnalytics();

  return (
    <div className="admin-container">
      <h1 className="admin-title">管理員後台</h1>
      <p className="admin-subtitle">已登入：{admin.email}</p>

      <section className="admin-metrics-section" aria-labelledby="admin-metrics-title">
        <div className="admin-metrics-heading">
          <h2 id="admin-metrics-title" className="admin-title">網站與推薦成效</h2>
          <p className="admin-subtitle">僅顯示可以由現有資料可靠計算的指標。</p>
        </div>

        <div className="admin-metrics-grid">
          <article className="admin-metric-card">
            <span className="admin-metric-label">可用邀請碼</span>
            <strong className="admin-metric-value">{analytics.availableCodeCount}</strong>
            <span className="admin-metric-desc">啟用中且未用盡、未過期、不屬於已結束活動的邀請碼。</span>
          </article>
          <article className="admin-metric-card">
            <span className="admin-metric-label">已登入推薦互動數</span>
            <strong className="admin-metric-value">{analytics.uniqueInteractionCount}</strong>
            <span className="admin-metric-desc">signed-in referral interactions：不同登入者與邀請碼配對數，不是網站訪客或兌換確認。</span>
          </article>
          <article className="admin-metric-card">
            <span className="admin-metric-label">公開平台</span>
            <strong className="admin-metric-value">{analytics.publicPlatformCount}</strong>
            <span className="admin-metric-desc">狀態為 active 或 wanted 的平台；其中 {analytics.activePlatformCount} 個為 active。</span>
          </article>
          <article className="admin-metric-card">
            <span className="admin-metric-label">有效活動</span>
            <strong className="admin-metric-value">{analytics.activeCampaignCount}</strong>
            <span className="admin-metric-desc">目前啟用且在開始／結束時間內的推薦活動。</span>
          </article>
          <article className="admin-metric-card">
            <span className="admin-metric-label">異常回報</span>
            <strong className="admin-metric-value">{analytics.reportCount}</strong>
            <span className="admin-metric-desc">{analytics.reportedCodeCount} 組邀請碼已達門檻並暫停；回報數來自不同登入帳戶的唯一配對。</span>
          </article>
          <article className="admin-metric-card">
            <span className="admin-metric-label">可索引 SEO 頁面</span>
            <strong className="admin-metric-value">{analytics.seo.total}</strong>
            <span className="admin-metric-desc">Sitemap 內的網址：首頁與 About Us、{analytics.seo.brandCount} 個品牌頁、{analytics.seo.platformCount} 個平台頁。</span>
          </article>
        </div>
      </section>

      <section className="admin-metrics-section" aria-labelledby="admin-integrations-title">
        <div className="admin-metrics-heading">
          <h2 id="admin-integrations-title" className="admin-title">需另接資料來源的指標</h2>
          <p className="admin-subtitle">以下卡片不提供估算或假資料。</p>
        </div>
        <div className="admin-metrics-grid">
          <article className="admin-metric-card admin-metric-card-pending">
            <span className="admin-metric-label">網站訪客／頁面瀏覽</span>
            <strong className="admin-metric-value">待串接</strong>
            <span className="admin-metric-desc">Google Analytics 4；需要核准的資料串接、量測 ID 與瀏覽／工作階段定義。</span>
          </article>
          <article className="admin-metric-card admin-metric-card-pending">
            <span className="admin-metric-label">自然搜尋曝光／點擊</span>
            <strong className="admin-metric-value">待串接</strong>
            <span className="admin-metric-desc">Google Search Console；需要站點驗證、API 權限及日期／查詢維度決策。</span>
          </article>
          <article className="admin-metric-card admin-metric-card-pending">
            <span className="admin-metric-label">實際索引數／搜尋排名</span>
            <strong className="admin-metric-value">待串接</strong>
            <span className="admin-metric-desc">Google Search Console 或核准的索引服務；「可索引頁面」不是 Google 已收錄數量或排名。</span>
          </article>
        </div>
      </section>

      <ul className="admin-nav-list">
        <li>
          <Link href="/admin/promos" className="admin-nav-card">
            <span className="admin-nav-card-title">商戶優惠碼管理</span>
            <span className="admin-nav-card-desc">新增、編輯、預覽待審與上下架 `/promos` 公開商戶優惠碼（與會員邀請碼隔離）</span>
          </Link>
        </li>
        <li>
          <Link href="/admin/platforms" className="admin-nav-card">
            <span className="admin-nav-card-title">平台管理與審核</span>
            <span className="admin-nav-card-desc">審核使用者新增的平台、合併打錯字的申請、上傳平台圖示、查看所有平台</span>
          </Link>
        </li>
        <li>
          <Link href="/admin/campaigns" className="admin-nav-card">
            <span className="admin-nav-card-title">推薦活動管理</span>
            <span className="admin-nav-card-desc">在既有產品下設定單一有效活動、獎勵說明、日期、提交政策與貢獻者上限</span>
          </Link>
        </li>
        <li>
          <Link href="/admin/categories" className="admin-nav-card">
            <span className="admin-nav-card-title">商家分類管理</span>
            <span className="admin-nav-card-desc">新增與重新命名分類、依分類篩選商家，並確認後批次移動商家的分類</span>
          </Link>
        </li>
        <li>
          <Link href="/admin/banner" className="admin-nav-card">
            <span className="admin-nav-card-title">首頁輪播圖片管理</span>
            <span className="admin-nav-card-desc">新增、編輯、排序、預覽首頁輪播圖片</span>
          </Link>
        </li>
        <li>
          <Link href="/admin/settings" className="admin-nav-card">
            <span className="admin-nav-card-title">網站設定</span>
            <span className="admin-nav-card-desc">檢舉自動下架門檻等營運參數，改完立即生效</span>
          </Link>
        </li>
        <li>
          <Link href="/admin/admins" className="admin-nav-card">
            <span className="admin-nav-card-title">管理員</span>
            <span className="admin-nav-card-desc">新增或移除可以進入後台的 Email</span>
          </Link>
        </li>
      </ul>
    </div>
  )
}
