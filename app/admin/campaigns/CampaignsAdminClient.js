'use client';

import { useState } from 'react';
import Link from 'next/link';

const EMPTY_FORM = {
  productId: '',
  name: '',
  reward: '',
  startsAt: '',
  endsAt: '',
  status: 'inactive',
  inputPolicy: 'either',
  maxContributionsPerUser: '2',
};

function localDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (part) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function productLabel(product) {
  const type = product.productType === 'credit_card' ? '信用卡'
    : product.productType === 'bank_account' ? '銀行帳戶' : null;
  return [product.name, product.brandName, type, product.categoryName].filter(Boolean).join(' · ');
}

export default function CampaignsAdminClient({ initialCampaigns, products }) {
  const [campaigns, setCampaigns] = useState(initialCampaigns);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(() => ({
    ...EMPTY_FORM,
    productId: products[0]?.id || '',
  }));
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const updateForm = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const edit = (campaign) => {
    setEditingId(campaign.id);
    setForm({
      productId: campaign.productId,
      name: campaign.name,
      reward: campaign.reward || '',
      startsAt: localDateTime(campaign.startsAt),
      endsAt: localDateTime(campaign.endsAt),
      status: campaign.status,
      inputPolicy: campaign.inputPolicy,
      maxContributionsPerUser: String(campaign.maxContributionsPerUser),
    });
    setFeedback(null);
  };

  const reset = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, productId: products[0]?.id || '' });
    setFeedback(null);
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(editingId ? `/api/admin/campaigns/${editingId}` : '/api/admin/campaigns', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ error: data.message || '儲存活動失敗' });
        return;
      }
      const fresh = await fetch('/api/admin/campaigns');
      const freshData = await fresh.json().catch(() => ({}));
      if (!fresh.ok) {
        setFeedback({ error: freshData.message || '活動已儲存，但無法重新載入清單' });
        return;
      }
      setCampaigns(freshData.campaigns || []);
      reset();
      setFeedback({ success: '活動設定已儲存' });
    } catch {
      setFeedback({ error: '儲存活動失敗，請稍後再試' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-container">
      <Link href="/admin" className="admin-back-link">← 回到管理員後台</Link>
      <h1 className="admin-title">推薦活動管理</h1>
      <p className="admin-subtitle">
        活動只掛在既有產品上；每個產品同時只能有一個啟用中的活動。獎勵內容由管理員依官方資料填寫，不代表或判定任何人的兌換資格。
      </p>

      <form className="admin-settings-form admin-campaign-form" onSubmit={save}>
        <div className="admin-setting-row">
          <label className="admin-setting-label" htmlFor="campaign-product">產品</label>
          <select
            id="campaign-product"
            className="admin-setting-input"
            name="productId"
            value={form.productId}
            onChange={updateForm}
            disabled={Boolean(editingId)}
            required
          >
            <option value="">選擇既有產品</option>
            {products.map((product) => (
              <option value={product.id} key={product.id}>{productLabel(product)}</option>
            ))}
          </select>
        </div>
        <div className="admin-setting-row">
          <label className="admin-setting-label" htmlFor="campaign-name">活動名稱</label>
          <input id="campaign-name" className="admin-setting-input" name="name" value={form.name} onChange={updateForm} maxLength={120} required />
        </div>
        <div className="admin-setting-row">
          <label className="admin-setting-label" htmlFor="campaign-reward">獎勵說明（可留白）</label>
          <textarea id="campaign-reward" className="admin-setting-input" name="reward" value={form.reward} onChange={updateForm} maxLength={500} rows={3} />
        </div>
        <div className="admin-setting-row">
          <label className="admin-setting-label" htmlFor="campaign-starts">開始時間（可留白）</label>
          <input id="campaign-starts" className="admin-setting-input" type="datetime-local" name="startsAt" value={form.startsAt} onChange={updateForm} />
        </div>
        <div className="admin-setting-row">
          <label className="admin-setting-label" htmlFor="campaign-ends">結束時間（可留白）</label>
          <input id="campaign-ends" className="admin-setting-input" type="datetime-local" name="endsAt" value={form.endsAt} onChange={updateForm} />
        </div>
        <div className="admin-setting-row">
          <label className="admin-setting-label" htmlFor="campaign-policy">可提交內容</label>
          <select id="campaign-policy" className="admin-setting-input" name="inputPolicy" value={form.inputPolicy} onChange={updateForm}>
            <option value="code_only">僅邀請碼</option>
            <option value="url_only">僅推薦網址</option>
            <option value="either">邀請碼或推薦網址</option>
          </select>
        </div>
        <div className="admin-setting-row">
          <label className="admin-setting-label" htmlFor="campaign-limit">每位貢獻者上限</label>
          <input id="campaign-limit" className="admin-setting-input" type="number" min="1" max="100" step="1" name="maxContributionsPerUser" value={form.maxContributionsPerUser} onChange={updateForm} required />
        </div>
        <div className="admin-setting-row">
          <label className="admin-setting-label" htmlFor="campaign-status">狀態</label>
          <select id="campaign-status" className="admin-setting-input" name="status" value={form.status} onChange={updateForm}>
            <option value="inactive">停用</option>
            <option value="active">啟用</option>
          </select>
        </div>

        {feedback && (
          <div className={feedback.error ? 'admin-error' : 'admin-success'}>
            {feedback.error || feedback.success}
          </div>
        )}

        <div>
          <button className="admin-save-btn" type="submit" disabled={saving || !products.length}>
            {saving ? '儲存中…' : editingId ? '更新活動' : '新增活動'}
          </button>
          {editingId && <button className="admin-save-btn" type="button" onClick={reset}>取消編輯</button>}
        </div>
      </form>

      <h2 className="admin-title" style={{ marginTop: 36 }}>已設定活動</h2>
      {campaigns.length === 0 && <p className="admin-subtitle">目前沒有活動。</p>}
      <ul className="admin-nav-list">
        {campaigns.map((campaign) => (
          <li key={campaign.id}>
            <div className="admin-nav-card">
              <strong>{campaign.productName} · {campaign.name}</strong>
              <span>{campaign.status === 'active' ? '啟用' : '停用'} · {campaign.inputPolicy} · 每人上限 {campaign.maxContributionsPerUser}</span>
              {campaign.reward && <span>{campaign.reward}</span>}
              <button type="button" className="admin-save-btn" onClick={() => edit(campaign)}>編輯</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
