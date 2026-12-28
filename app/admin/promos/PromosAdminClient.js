'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  formatTaipeiDateTimeInput,
  getTaipeiExpiryInfo,
  isPromoActiveAt,
  normalizeMerchantSlug,
  relForPromoUrl,
} from '@/lib/promoValidation';

const EMPTY_FORM = {
  platformId: '',
  merchantName: '',
  merchantSlug: '',
  code: '',
  title: '',
  summary: '',
  conditions: '',
  offerType: 'general',
  paymentRequirement: '',
  quotaNote: '',
  destinationUrl: '',
  destinationUrlType: '',
  officialUrl: '',
  affiliateNetwork: '',
  startsAt: '',
  expiresAt: '',
  status: 'draft',
  sourceChannel: '',
  sourceMessageTs: '',
  sourcePermalink: '',
  sourceRawText: '',
};

const STATUS_LABELS = {
  draft: '草稿',
  pending_review: '待審',
  active: '已上架',
  inactive: '已下架',
};

const OFFER_TYPE_LABELS = {
  general: '一般優惠',
  category: '分類限定',
  payment_card: '付款卡優惠',
};

function scheduleStateLabel(promo) {
  if (promo.status !== 'active') return null;
  const now = new Date();
  if (promo.startsAt && Date.parse(promo.startsAt) > now.getTime()) return '排程尚未開始';
  if (promo.expiresAt && Date.parse(promo.expiresAt) <= now.getTime()) return '已過期（前台自動隱藏）';
  if (isPromoActiveAt(promo, now)) return '前台顯示中';
  return null;
}

export default function PromosAdminClient({
  initialPromos = [],
  initialSchemaMissing = false,
  platforms = [],
}) {
  const [promos, setPromos] = useState(initialPromos);
  const [schemaMissing, setSchemaMissing] = useState(initialSchemaMissing);
  const [statusFilter, setStatusFilter] = useState('all');
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [previewPromo, setPreviewPromo] = useState(null);

  const counts = useMemo(() => {
    const result = { all: promos.length, pending_review: 0, draft: 0, active: 0, inactive: 0 };
    for (const promo of promos) {
      if (promo.status in result) result[promo.status] += 1;
    }
    return result;
  }, [promos]);

  const visiblePromos = useMemo(() => {
    if (statusFilter === 'all') return promos;
    return promos.filter((promo) => promo.status === statusFilter);
  }, [promos, statusFilter]);

  const updateField = (event) => {
    const { name, value } = event.target;
    setForm((current) => {
      const next = { ...current, [name]: value };
      if (name === 'platformId' && value) {
        const matched = platforms.find((p) => p.id === value);
        if (matched) {
          if (!current.merchantName) next.merchantName = matched.name;
          if (!current.merchantSlug) next.merchantSlug = normalizeMerchantSlug(matched.slug || matched.name);
        }
      }
      if (name === 'merchantName' && !current.merchantSlug && !editingId) {
        next.merchantSlug = normalizeMerchantSlug(value);
      }
      if (name === 'destinationUrl' && !value.trim()) {
        next.destinationUrlType = '';
      }
      if (name === 'destinationUrl' && value.trim() && !current.destinationUrlType) {
        next.destinationUrlType = 'affiliate';
      }
      return next;
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFeedback(null);
  };

  const startEdit = (promo) => {
    setEditingId(promo.id);
    setForm({
      platformId: promo.platformId || '',
      merchantName: promo.merchantName || '',
      merchantSlug: promo.merchantSlug || '',
      code: promo.code || '',
      title: promo.title || '',
      summary: promo.summary || '',
      conditions: promo.conditions || '',
      offerType: promo.offerType || 'general',
      paymentRequirement: promo.paymentRequirement || '',
      quotaNote: promo.quotaNote || '',
      destinationUrl: promo.destinationUrl || '',
      destinationUrlType: promo.destinationUrlType || '',
      officialUrl: promo.officialUrl || '',
      affiliateNetwork: promo.affiliateNetwork || '',
      startsAt: formatTaipeiDateTimeInput(promo.startsAt),
      expiresAt: formatTaipeiDateTimeInput(promo.expiresAt),
      status: promo.status || 'draft',
      sourceChannel: promo.sourceChannel || '',
      sourceMessageTs: promo.sourceMessageTs || '',
      sourcePermalink: promo.sourcePermalink || '',
      sourceRawText: promo.sourceRawText || '',
    });
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const reloadPromos = async () => {
    const res = await fetch('/api/admin/promos', { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || '無法重新載入優惠碼清單');
    }
    setPromos(data.promos || []);
    setSchemaMissing(Boolean(data.schemaMissing));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const payload = {
        ...form,
        merchantSlug: form.merchantSlug || normalizeMerchantSlug(form.merchantName),
      };
      const res = await fetch(editingId ? `/api/admin/promos/${editingId}` : '/api/admin/promos', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ error: data.message || '儲存優惠碼失敗' });
        return;
      }
      await reloadPromos();
      resetForm();
      setFeedback({ success: editingId ? '優惠碼已更新' : '優惠碼已新增' });
    } catch (error) {
      setFeedback({ error: error?.message || '儲存優惠碼失敗，請稍後再試' });
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (promo, nextStatus) => {
    setBusyId(promo.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/promos/${promo.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ error: data.message || '更新狀態失敗' });
        return;
      }
      await reloadPromos();
      setFeedback({ success: `已將「${promo.title}」切換為「${STATUS_LABELS[nextStatus]}」` });
    } catch (error) {
      setFeedback({ error: error?.message || '更新狀態失敗' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (promo) => {
    if (!window.confirm(`確定要刪除「${promo.merchantName} - ${promo.title}」嗎？此操作無法復原。`)) {
      return;
    }
    setBusyId(promo.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/promos/${promo.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ error: data.message || '刪除優惠碼失敗' });
        return;
      }
      if (editingId === promo.id) resetForm();
      if (previewPromo?.id === promo.id) setPreviewPromo(null);
      await reloadPromos();
      setFeedback({ success: '優惠碼已刪除' });
    } catch (error) {
      setFeedback({ error: error?.message || '刪除優惠碼失敗' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="admin-container">
      <Link href="/admin" className="admin-back-link">← 回到管理員後台</Link>
      <div className="admin-promos-header">
        <div>
          <h1 className="admin-title">商戶優惠碼管理</h1>
          <p className="admin-subtitle">
            管理 `/promos` 公開商戶優惠碼，與會員邀請碼（invite_codes）完全隔離。時間欄位一律採台灣時間（+08:00）。
          </p>
        </div>
        <Link href="/promos" className="admin-promos-public-link" target="_blank" rel="noopener noreferrer">
          檢視公開頁 /promos ↗
        </Link>
      </div>

      {schemaMissing && (
        <div className="admin-error" role="alert">
          尚未建立 <code>promo_codes</code> 資料表。請先手動執行 <code>db/migrations/2026-12-25-promo-codes.sql</code> 後重新整理。
        </div>
      )}

      {feedback && (
        <div className={feedback.error ? 'admin-error' : 'admin-success'} role={feedback.error ? 'alert' : 'status'}>
          {feedback.error || feedback.success}
        </div>
      )}

      <form className="admin-settings-form admin-campaign-form admin-promos-form" onSubmit={handleSubmit}>
        <h2 className="admin-promos-section-title">{editingId ? '編輯優惠碼' : '新增優惠碼'}</h2>

        <div className="admin-promos-grid-2">
          <div className="admin-setting-row">
            <label className="admin-setting-label" htmlFor="promo-platform">關聯現有平台（選填）</label>
            <select
              id="promo-platform"
              className="admin-setting-input"
              name="platformId"
              value={form.platformId}
              onChange={updateField}
            >
              <option value="">不關聯既有平台</option>
              {platforms.map((platform) => (
                <option key={platform.id} value={platform.id}>
                  {platform.name} ({platform.slug})
                </option>
              ))}
            </select>
          </div>

          <div className="admin-setting-row">
            <label className="admin-setting-label" htmlFor="promo-status">狀態</label>
            <select
              id="promo-status"
              className="admin-setting-input"
              name="status"
              value={form.status}
              onChange={updateField}
            >
              <option value="draft">草稿（不公開）</option>
              <option value="pending_review">待審（不公開）</option>
              <option value="active">已上架（有效期間內公開）</option>
              <option value="inactive">已下架（不公開）</option>
            </select>
          </div>
        </div>

        <div className="admin-promos-grid-2">
          <div className="admin-setting-row">
            <label className="admin-setting-label" htmlFor="promo-merchant-name">商戶名稱 *</label>
            <input
              id="promo-merchant-name"
              className="admin-setting-input"
              name="merchantName"
              value={form.merchantName}
              onChange={updateField}
              maxLength={120}
              required
            />
          </div>
          <div className="admin-setting-row">
            <label className="admin-setting-label" htmlFor="promo-merchant-slug">商戶 Slug（錨點用 /promos#slug）*</label>
            <input
              id="promo-merchant-slug"
              className="admin-setting-input"
              name="merchantSlug"
              value={form.merchantSlug}
              onChange={updateField}
              maxLength={100}
              placeholder="例如 synthtravel"
              required
            />
          </div>
        </div>

        <div className="admin-promos-grid-2">
          <div className="admin-setting-row">
            <label className="admin-setting-label" htmlFor="promo-code">優惠碼（免碼／領券活動可留空）</label>
            <input
              id="promo-code"
              className="admin-setting-input"
              name="code"
              value={form.code}
              onChange={updateField}
              maxLength={120}
              placeholder="保留原大小寫，支援中文與符號"
            />
            <span className="admin-setting-hint">留空時前台會顯示「前往領取」按鈕，不寫入剪貼簿。</span>
          </div>
          <div className="admin-setting-row">
            <label className="admin-setting-label" htmlFor="promo-offer-type">優惠類型</label>
            <select
              id="promo-offer-type"
              className="admin-setting-input"
              name="offerType"
              value={form.offerType}
              onChange={updateField}
            >
              <option value="general">一般優惠</option>
              <option value="category">分類限定</option>
              <option value="payment_card">付款卡優惠</option>
            </select>
          </div>
        </div>

        <div className="admin-setting-row">
          <label className="admin-setting-label" htmlFor="promo-title">優惠標題 *</label>
          <input
            id="promo-title"
            className="admin-setting-input"
            name="title"
            value={form.title}
            onChange={updateField}
            maxLength={200}
            required
          />
        </div>

        <div className="admin-setting-row">
          <label className="admin-setting-label" htmlFor="promo-summary">折扣亮點摘要（選填）</label>
          <input
            id="promo-summary"
            className="admin-setting-input"
            name="summary"
            value={form.summary}
            onChange={updateField}
            maxLength={400}
          />
        </div>

        <div className="admin-setting-row">
          <label className="admin-setting-label" htmlFor="promo-conditions">使用條件與門檻（選填）</label>
          <textarea
            id="promo-conditions"
            className="admin-setting-input"
            name="conditions"
            value={form.conditions}
            onChange={updateField}
            maxLength={2000}
            rows={3}
          />
        </div>

        <div className="admin-promos-grid-2">
          <div className="admin-setting-row">
            <label className="admin-setting-label" htmlFor="promo-payment-req">付款卡限制說明（選填）</label>
            <input
              id="promo-payment-req"
              className="admin-setting-input"
              name="paymentRequirement"
              value={form.paymentRequirement}
              onChange={updateField}
              maxLength={300}
              placeholder="例如：限指定銀行金融卡・每週一"
            />
          </div>
          <div className="admin-setting-row">
            <label className="admin-setting-label" htmlFor="promo-quota">限量／時段說明（選填）</label>
            <input
              id="promo-quota"
              className="admin-setting-input"
              name="quotaNote"
              value={form.quotaNote}
              onChange={updateField}
              maxLength={300}
              placeholder="例如：每日限量、用完為止"
            />
          </div>
        </div>

        <div className="admin-promos-grid-2">
          <div className="admin-setting-row">
            <label className="admin-setting-label" htmlFor="promo-dest-url">跳轉目標連結（限 https://，選填）</label>
            <input
              id="promo-dest-url"
              className="admin-setting-input"
              type="url"
              name="destinationUrl"
              value={form.destinationUrl}
              onChange={updateField}
              placeholder="https://..."
            />
          </div>
          <div className="admin-setting-row">
            <label className="admin-setting-label" htmlFor="promo-dest-type">目標連結類型</label>
            <select
              id="promo-dest-type"
              className="admin-setting-input"
              name="destinationUrlType"
              value={form.destinationUrlType}
              onChange={updateField}
              disabled={!form.destinationUrl.trim()}
            >
              <option value="">無連結</option>
              <option value="affiliate">分潤追蹤連結（rel=sponsored）</option>
              <option value="official">商戶官方連結（rel=noopener）</option>
            </select>
          </div>
        </div>

        <div className="admin-promos-grid-2">
          <div className="admin-setting-row">
            <label className="admin-setting-label" htmlFor="promo-official-url">官方活動頁網址（分欄保存，限 https://，選填）</label>
            <input
              id="promo-official-url"
              className="admin-setting-input"
              type="url"
              name="officialUrl"
              value={form.officialUrl}
              onChange={updateField}
              placeholder="https://..."
            />
          </div>
          <div className="admin-setting-row">
            <label className="admin-setting-label" htmlFor="promo-aff-net">聯盟網名稱（內部欄位，不公開）</label>
            <input
              id="promo-aff-net"
              className="admin-setting-input"
              name="affiliateNetwork"
              value={form.affiliateNetwork}
              onChange={updateField}
              maxLength={80}
            />
          </div>
        </div>

        <div className="admin-promos-grid-2">
          <div className="admin-setting-row">
            <label className="admin-setting-label" htmlFor="promo-starts">開始時間（台灣時間 +08:00，選填）</label>
            <input
              id="promo-starts"
              className="admin-setting-input"
              type="datetime-local"
              name="startsAt"
              value={form.startsAt}
              onChange={updateField}
            />
          </div>
          <div className="admin-setting-row">
            <label className="admin-setting-label" htmlFor="promo-expires">到期時間（台灣時間 +08:00，選填）</label>
            <input
              id="promo-expires"
              className="admin-setting-input"
              type="datetime-local"
              name="expiresAt"
              value={form.expiresAt}
              onChange={updateField}
            />
          </div>
        </div>

        <details className="admin-promos-provenance">
          <summary>來源稽核欄位（內部保留，絕不對外公開）</summary>
          <div className="admin-promos-grid-2" style={{ marginTop: 12 }}>
            <div className="admin-setting-row">
              <label className="admin-setting-label" htmlFor="promo-src-channel">來源頻道</label>
              <input
                id="promo-src-channel"
                className="admin-setting-input"
                name="sourceChannel"
                value={form.sourceChannel}
                onChange={updateField}
                maxLength={120}
              />
            </div>
            <div className="admin-setting-row">
              <label className="admin-setting-label" htmlFor="promo-src-ts">來源訊息 ID / TS</label>
              <input
                id="promo-src-ts"
                className="admin-setting-input"
                name="sourceMessageTs"
                value={form.sourceMessageTs}
                onChange={updateField}
                maxLength={120}
              />
            </div>
          </div>
          <div className="admin-setting-row" style={{ marginTop: 12 }}>
            <label className="admin-setting-label" htmlFor="promo-src-link">來源連結（限 https://）</label>
            <input
              id="promo-src-link"
              className="admin-setting-input"
              type="url"
              name="sourcePermalink"
              value={form.sourcePermalink}
              onChange={updateField}
            />
          </div>
          <div className="admin-setting-row" style={{ marginTop: 12 }}>
            <label className="admin-setting-label" htmlFor="promo-src-raw">原始進件內容</label>
            <textarea
              id="promo-src-raw"
              className="admin-setting-input"
              name="sourceRawText"
              value={form.sourceRawText}
              onChange={updateField}
              maxLength={10000}
              rows={4}
            />
          </div>
        </details>

        <div className="admin-promos-form-actions">
          <button className="admin-save-btn" type="submit" disabled={saving || schemaMissing}>
            {saving ? '儲存中…' : editingId ? '更新優惠碼' : '新增優惠碼'}
          </button>
          {editingId && (
            <button type="button" className="admin-promos-secondary-btn" onClick={resetForm}>
              取消編輯
            </button>
          )}
        </div>
      </form>

      {previewPromo && (
        <section className="admin-promos-preview" aria-label="草稿與待審預覽">
          <div className="admin-promos-preview-head">
            <h2>前台呈現預覽（{STATUS_LABELS[previewPromo.status]}）</h2>
            <button type="button" className="admin-promos-secondary-btn" onClick={() => setPreviewPromo(null)}>
              關閉預覽
            </button>
          </div>
          <div className="admin-promos-preview-card">
            <div className="admin-promos-preview-meta">
              <strong>{previewPromo.merchantName}</strong>
              <span>{OFFER_TYPE_LABELS[previewPromo.offerType]}</span>
              {previewPromo.paymentRequirement && <span>{previewPromo.paymentRequirement}</span>}
              {previewPromo.quotaNote && <span>{previewPromo.quotaNote}</span>}
            </div>
            <h3>{previewPromo.title}</h3>
            {previewPromo.summary && <p>{previewPromo.summary}</p>}
            {previewPromo.conditions && <p className="admin-setting-desc">{previewPromo.conditions}</p>}
            <p className="admin-setting-desc">
              代碼：{previewPromo.code ? <code>{previewPromo.code}</code> : '免碼／領券活動（前往領取）'}
              {' · '}
              rel：<code>{previewPromo.destinationUrl ? relForPromoUrl(previewPromo.destinationUrlType) : '無連結'}</code>
            </p>
            {previewPromo.sourceRawText && (
              <details style={{ marginTop: 8 }}>
                <summary>查看原始進件內文（僅後台可見）</summary>
                <pre className="admin-promos-raw-pre">{previewPromo.sourceRawText}</pre>
              </details>
            )}
          </div>
        </section>
      )}

      <section className="admin-promos-list-section">
        <h2 className="admin-title" style={{ marginTop: 36 }}>優惠碼清單</h2>
        <div className="admin-promos-tabs" role="tablist" aria-label="依狀態篩選">
          {[
            ['all', `全部 (${counts.all})`],
            ['pending_review', `待審 (${counts.pending_review})`],
            ['draft', `草稿 (${counts.draft})`],
            ['active', `已上架 (${counts.active})`],
            ['inactive', `已下架 (${counts.inactive})`],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={statusFilter === key}
              className={`admin-promos-tab ${statusFilter === key ? 'active' : ''}`}
              onClick={() => setStatusFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {visiblePromos.length === 0 ? (
          <p className="admin-subtitle">此狀態目前沒有優惠碼。</p>
        ) : (
          <ul className="admin-nav-list">
            {visiblePromos.map((promo) => {
              const expiry = getTaipeiExpiryInfo(promo.expiresAt);
              const liveState = scheduleStateLabel(promo);
              const isBusy = busyId === promo.id;
              return (
                <li key={promo.id}>
                  <div className="admin-nav-card admin-promo-item">
                    <div className="admin-promo-item__top">
                      <strong>
                        {promo.merchantName} · {promo.title}
                      </strong>
                      <div className="admin-promo-item__badges">
                        <span className={`admin-promo-status admin-promo-status--${promo.status}`}>
                          {STATUS_LABELS[promo.status]}
                        </span>
                        <span className="admin-promo-tag">{OFFER_TYPE_LABELS[promo.offerType]}</span>
                        {liveState && <span className="admin-promo-tag">{liveState}</span>}
                      </div>
                    </div>

                    <div className="admin-promo-item__details">
                      <span>
                        代碼：{promo.code ? <code>{promo.code}</code> : '免碼／領券'}
                      </span>
                      <span>
                        錨點：<code>/promos#{promo.merchantSlug}</code>
                      </span>
                      {expiry && <span>到期：{expiry.dateText}（+08:00）</span>}
                      {promo.destinationUrl && (
                        <span>
                          連結類型：{promo.destinationUrlType}
                          {promo.affiliateNetwork ? ` (${promo.affiliateNetwork})` : ''}
                        </span>
                      )}
                    </div>

                    {promo.conditions && (
                      <p className="admin-setting-desc">{promo.conditions}</p>
                    )}

                    <div className="admin-promo-item__actions">
                      <button
                        type="button"
                        className="admin-promos-action-btn"
                        disabled={isBusy}
                        onClick={() => startEdit(promo)}
                      >
                        編輯
                      </button>
                      <button
                        type="button"
                        className="admin-promos-action-btn"
                        disabled={isBusy}
                        onClick={() => setPreviewPromo(promo)}
                      >
                        預覽
                      </button>
                      {promo.status !== 'active' ? (
                        <button
                          type="button"
                          className="admin-promos-action-btn admin-promos-action-btn--primary"
                          disabled={isBusy}
                          onClick={() => handleStatusChange(promo, 'active')}
                        >
                          上架
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="admin-promos-action-btn"
                          disabled={isBusy}
                          onClick={() => handleStatusChange(promo, 'inactive')}
                        >
                          下架
                        </button>
                      )}
                      <button
                        type="button"
                        className="admin-remove-btn"
                        disabled={isBusy}
                        onClick={() => handleDelete(promo)}
                      >
                        刪除
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
