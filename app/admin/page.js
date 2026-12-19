import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getAdminUser } from '@/lib/adminAuth';
import './admin.css';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const admin = await getAdminUser();
  if (!admin) {
    notFound();
  }

  return (
    <div className="admin-container">
      <h1 className="admin-title">管理員後台</h1>
      <p className="admin-subtitle">已登入：{admin.email}</p>

      <ul className="admin-nav-list">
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
