'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ICON_LICENSES } from '@/lib/catalogImport';
import { PRODUCT_TYPES } from '@/lib/brandPages';
import CatalogImportPanel from './CatalogImportPanel';

const STATUS_LABELS = {
  pending: '待審核',
  active: '上架中',
  wanted: '徵求中',
  inactive: '已下架',
  rejected: '未通過',
  merged: '已合併',
};

const FILTERS = [
  { key: 'pending', label: '待審核', match: (p) => p.status === 'pending' },
  { key: 'live', label: '上架中', match: (p) => p.status === 'active' || p.status === 'wanted' },
  { key: 'inactive', label: '已下架', match: (p) => p.status === 'inactive' },
  { key: 'rejected', label: '未通過', match: (p) => p.status === 'rejected' },
  { key: 'merged', label: '已合併', match: (p) => p.status === 'merged' },
  { key: 'all', label: '全部', match: () => true },
];

function normaliseName(name) {
  return String(name || '').toLowerCase().replace(/[\s\-_.・·/]+/g, '');
}

function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 3) return 99;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
      last = tmp;
    }
  }
  return prev[b.length];
}

/** Live platforms whose name (or alias) looks like the requested one. */
function similarPlatforms(request, livePlatforms) {
  const key = normaliseName(request.name);
  if (!key) return [];

  return livePlatforms
    .map((p) => {
      const names = [p.name, ...(p.aliases || [])].map(normaliseName);
      const score = Math.min(...names.map((n) => {
        if (n === key) return 0;
        if (n.includes(key) || key.includes(n)) return 1;
        const d = editDistance(n, key);
        return d <= Math.max(1, Math.floor(key.length * 0.34)) ? 1 + d : 99;
      }));
      return { platform: p, score };
    })
    .filter((x) => x.score < 99)
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
    .map((x) => x.platform);
}

function defaultSlug(name) {
  return String(name || '')
    .trim()
    .replace(/[\s/\\?#%&]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function toForm(p) {
  return {
    name: p.name,
    slug: p.slug.startsWith('pending-') ? defaultSlug(p.name) : p.slug,
    categoryId: p.categoryId,
    activityDescription: p.activityDescription || '',
    acceptsPlainCode: p.acceptsPlainCode,
    acceptsReferralUrl: p.acceptsReferralUrl,
    codePattern: p.codePattern || '',
    codeExample: p.codeExample || '',
    codeHint: p.codeHint || '',
    isPopular: p.isPopular,
    aliases: (p.aliases || []).join(', '),
    brandId: p.brandId || '',
    productType: p.productType || '',
    brandDisplayName: p.brandDisplayName || '',
    brandSortOrder: p.brandSortOrder ?? '',
  };
}

const CODE_STATUS_LABELS = { active: '上架中', inactive: '已下架', reported: '被檢舉停用' };

const MOVE_OUTCOME_TEXT = {
  moved: '已搬移',
  moved_inactive: '已搬移，但不符合目標平台的格式，已下架並通知主人',
  duplicate_removed: '主人在目標平台已有同一組碼，這份重複的已移除',
};

function PlatformIcon({ platform, size = 40 }) {
  if (platform.iconUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={platform.iconUrl} alt="" width={size} height={size} className="pa-icon" />
    );
  }
  return (
    <span className="pa-icon pa-icon-empty" style={{ width: size, height: size }}>
      {platform.name.slice(0, 1)}
    </span>
  );
}

export default function PlatformsAdminClient({ initialPlatforms, categories, brandOptions = { ready: false, brands: [] } }) {
  const [platforms, setPlatforms] = useState(initialPlatforms);
  const [filter, setFilter] = useState(
    initialPlatforms.some((p) => p.status === 'pending') ? 'pending' : 'live',
  );
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(null);
  const [mergeTarget, setMergeTarget] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [showImport, setShowImport] = useState(false);
  // Single-code move: the edited platform's codes, loaded on demand.
  const [codes, setCodes] = useState(null);
  const [codeTargets, setCodeTargets] = useState({});

  const livePlatforms = useMemo(
    () => platforms.filter((p) => p.status === 'active' || p.status === 'wanted'),
    [platforms],
  );

  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map((f) => [f.key, platforms.filter(f.match).length])),
    [platforms],
  );

  const visible = useMemo(() => {
    const term = normaliseName(query);
    const match = FILTERS.find((f) => f.key === filter)?.match || (() => true);
    return platforms
      .filter(match)
      .filter((p) => !term || [p.name, p.slug, ...(p.aliases || [])].some((n) => normaliseName(n).includes(term)));
  }, [platforms, filter, query]);

  const editing = platforms.find((p) => p.id === editingId) || null;

  const openEditor = (platform, presetMergeTarget = '') => {
    setEditingId(platform.id);
    setForm(toForm(platform));
    setMergeTarget(presetMergeTarget);
    setRejectReason('');
    setFeedback(null);
    setCodes(null);
    setCodeTargets({});
  };

  const closeEditor = () => {
    setEditingId(null);
    setForm(null);
  };

  const replacePlatform = (updated) => {
    if (!updated) return;
    setPlatforms((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const formPayload = () => {
    const { brandId, productType, brandDisplayName, brandSortOrder, ...fields } = form;
    return {
      ...fields,
      aliases: form.aliases.split(/[,，、\n]/).map((a) => a.trim()).filter(Boolean),
      // Only once the brand tables exist; otherwise the server leaves the
      // brand columns alone.
      ...(brandOptions.ready
        ? { brand: { brandId, productType, displayName: brandDisplayName, sortOrder: brandSortOrder } }
        : {}),
    };
  };

  const loadCodes = async () => {
    if (!editing) return;
    setIsBusy(true);
    try {
      const res = await fetch(`/api/admin/platforms/${editing.id}/codes`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.message || '讀取邀請碼失敗' });
        return;
      }
      setCodes(data.codes || []);
    } catch {
      setFeedback({ type: 'error', text: '讀取邀請碼失敗' });
    } finally {
      setIsBusy(false);
    }
  };

  const moveCode = async (code) => {
    const target = livePlatforms.find((p) => p.id === codeTargets[code.id]);
    if (!editing || !target) return;
    if (!confirm(`確定這組碼屬於「${target.name}」？\n${code.value}\n\n會套用目標平台的格式規則，並通知碼的主人。`)) return;

    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/codes/move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codeId: code.id, fromPlatformId: editing.id, targetPlatformId: target.id, confirm: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.message || '搬移失敗' });
        return;
      }
      setCodes((prev) => (prev || []).filter((c) => c.id !== code.id));
      // Both platforms' counts changed.
      const fresh = await fetch('/api/admin/platforms').then((r) => r.json()).catch(() => null);
      if (fresh?.platforms) setPlatforms(fresh.platforms);
      setFeedback({ type: 'success', text: `${MOVE_OUTCOME_TEXT[data.outcome] || '已搬移'}（→ ${data.target.name}）` });
    } catch {
      setFeedback({ type: 'error', text: '搬移失敗，請稍後再試' });
    } finally {
      setIsBusy(false);
    }
  };

  const runAction = async (action, extra, successText) => {
    if (!editing) return;
    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/platforms/${editing.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.message || '操作失敗' });
        return;
      }
      replacePlatform(data.platform);
      if (action === 'merge') {
        // The target gained codes and an alias; reload everything.
        const fresh = await fetch('/api/admin/platforms').then((r) => r.json()).catch(() => null);
        if (fresh?.platforms) setPlatforms(fresh.platforms);
      }
      setFeedback({ type: 'success', text: successText(data) });
      if (['approve', 'merge', 'reject'].includes(action)) closeEditor();
      else if (data.platform) setForm(toForm(data.platform));
    } catch {
      setFeedback({ type: 'error', text: '操作失敗，請稍後再試' });
    } finally {
      setIsBusy(false);
    }
  };

  const handleIconChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !editing) return;

    setIsBusy(true);
    setFeedback(null);
    try {
      const body = new FormData();
      body.append('file', file);
      const res = await fetch(`/api/admin/platforms/${editing.id}/icon`, { method: 'POST', body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.message || '圖示上傳失敗' });
        return;
      }
      replacePlatform({ ...editing, iconUrl: data.iconUrl });
      setFeedback({ type: 'success', text: '圖示已更新' });
    } catch {
      setFeedback({ type: 'error', text: '圖示上傳失敗' });
    } finally {
      setIsBusy(false);
    }
  };

  const removeIcon = async () => {
    if (!editing || !confirm('確定要移除這個平台的圖示嗎？')) return;
    setIsBusy(true);
    try {
      const res = await fetch(`/api/admin/platforms/${editing.id}/icon`, { method: 'DELETE' });
      if (res.ok) replacePlatform({ ...editing, iconUrl: null });
    } finally {
      setIsBusy(false);
    }
  };

  const setField = (name, value) => setForm((prev) => ({ ...prev, [name]: value }));

  const targetName = livePlatforms.find((p) => p.id === mergeTarget)?.name;
  // An imported platform gets an icon only once its rights are on record.
  const iconLocked = Boolean(editing?.importSource && !editing.importSource.iconLicense);

  const handleImported = (fresh) => {
    if (!fresh) return;
    setPlatforms(fresh);
    setFilter('pending');
  };

  return (
    <div className="admin-container pa-container">
      <Link href="/admin" className="admin-back-link">← 回到管理員後台</Link>

      <h1 className="admin-title">平台管理</h1>
      <p className="admin-subtitle">
        使用者新增的平台會先進「待審核」，他們的邀請碼已經存好，核准後立即上架。
        打錯字或重複的申請請用「合併」併到正確的平台，原本的名稱會變成別名。
      </p>

      {feedback && !editing && (
        <div className={feedback.type === 'error' ? 'admin-error' : 'admin-success'}>{feedback.text}</div>
      )}

      <div className="pa-toolbar">
        <div className="pa-filters" role="tablist">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={filter === f.key}
              className={`pa-filter ${filter === f.key ? 'active' : ''} ${f.key === 'pending' && counts.pending ? 'has-pending' : ''}`}
              onClick={() => setFilter(f.key)}
            >
              {f.label} <span className="pa-filter-count">{counts[f.key]}</span>
            </button>
          ))}
        </div>
        <input
          type="search"
          className="admin-email-input pa-search"
          placeholder="搜尋名稱、代稱或別名"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="button" className="pa-secondary-btn" onClick={() => setShowImport((v) => !v)}>
          批次匯入
        </button>
      </div>

      {showImport && (
        <CatalogImportPanel
          statusLabels={STATUS_LABELS}
          onImported={handleImported}
          onClose={() => setShowImport(false)}
        />
      )}

      {visible.length === 0 && <p className="pa-empty">沒有符合的平台</p>}

      <ul className="pa-list">
        {visible.map((p) => {
          const similar = p.status === 'pending' ? similarPlatforms(p, livePlatforms) : [];
          return (
            <li key={p.id} className={`pa-row pa-status-${p.status}`}>
              <PlatformIcon platform={p} />
              <div className="pa-row-main">
                <div className="pa-row-title">
                  <span className="pa-name">{p.name}</span>
                  <span className={`pa-badge pa-badge-${p.status}`}>{STATUS_LABELS[p.status] || p.status}</span>
                </div>
                <div className="pa-row-meta">
                  {p.categoryName} · {p.activeCodes} 組上架 / {p.totalCodes} 組 · {p.requesterCount} 位使用者
                  {p.status === 'pending' && ` · ${p.importSource ? '匯入' : '申請'}於 ${new Date(p.createdAt).toLocaleDateString('zh-TW')}`}
                  {p.status === 'merged' && p.mergedIntoName && ` · 併入「${p.mergedIntoName}」`}
                  {p.status === 'rejected' && p.reviewNote && ` · 原因：${p.reviewNote}`}
                </div>
                {p.aliases.length > 0 && (
                  <div className="pa-row-meta">別名：{p.aliases.join('、')}</div>
                )}
                {similar.length > 0 && (
                  <div className="pa-similar">
                    可能是：
                    {similar.map((s) => (
                      <button key={s.id} type="button" className="pa-similar-btn" onClick={() => openEditor(p, s.id)}>
                        {s.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {p.status !== 'merged' && (
                <button type="button" className="pa-open-btn" onClick={() => openEditor(p)}>
                  {p.status === 'pending' ? '審核' : '編輯'}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {editing && form && (
        <div className="pa-modal-overlay" onClick={(e) => e.target === e.currentTarget && closeEditor()}>
          <div className="pa-modal" role="dialog" aria-modal="true" aria-labelledby="pa-modal-title">
            <div className="pa-modal-header">
              <h2 id="pa-modal-title">
                {editing.status === 'pending' ? '審核平台申請' : '編輯平台'}
                <span className={`pa-badge pa-badge-${editing.status}`}>{STATUS_LABELS[editing.status]}</span>
              </h2>
              <button type="button" className="pa-close" onClick={closeEditor} aria-label="關閉">×</button>
            </div>

            {editing.status === 'pending' && !editing.importSource && (
              <p className="pa-modal-note">
                使用者輸入的名稱是「{editing.name}」，目前有 {editing.totalCodes} 組邀請碼掛在這個申請上。
              </p>
            )}

            {editing.importSource && (
              <div className="pa-modal-note pa-provenance">
                <div>
                  批次匯入：
                  <a href={editing.importSource.sourceUrl} target="_blank" rel="noopener noreferrer">
                    {editing.importSource.sourceUrl}
                  </a>
                  （上架前請確認來源仍有效）
                </div>
                <div>
                  圖示授權：
                  {editing.importSource.iconLicense ? (
                    <>
                      {ICON_LICENSES[editing.importSource.iconLicense] || editing.importSource.iconLicense}
                      {' · '}
                      <a href={editing.importSource.iconSourceUrl} target="_blank" rel="noopener noreferrer">出處</a>
                      {editing.importSource.iconNote && ` · ${editing.importSource.iconNote}`}
                    </>
                  ) : '未記錄，不能上傳圖示'}
                </div>
                <div className="admin-setting-hint">
                  {editing.importSource.batchLabel && `${editing.importSource.batchLabel} · `}
                  {editing.importSource.importedBy} · {new Date(editing.importSource.importedAt).toLocaleDateString('zh-TW')}
                </div>
              </div>
            )}

            {feedback && (
              <div className={feedback.type === 'error' ? 'admin-error' : 'admin-success'}>{feedback.text}</div>
            )}

            <div className="pa-icon-row">
              <PlatformIcon platform={editing} size={64} />
              <label className={`pa-secondary-btn ${iconLocked ? 'pa-disabled' : ''}`}>
                {editing.iconUrl ? '更換圖示' : '上傳圖示'}
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleIconChange} hidden disabled={isBusy || iconLocked} />
              </label>
              {editing.iconUrl && (
                <button type="button" className="pa-link-btn" onClick={removeIcon} disabled={isBusy}>移除</button>
              )}
              <span className="admin-setting-hint">PNG / JPEG / WebP，1MB 以內，建議正方形</span>
            </div>

            <div className="pa-form">
              <label className="pa-field">
                <span>平台名稱</span>
                <input value={form.name} onChange={(e) => setField('name', e.target.value)} />
              </label>
              <label className="pa-field">
                <span>網址代稱（/p/…）</span>
                <div className="pa-inline">
                  <input value={form.slug} onChange={(e) => setField('slug', e.target.value)} />
                  <button type="button" className="pa-link-btn" onClick={() => setField('slug', defaultSlug(form.name))}>
                    依名稱產生
                  </button>
                </div>
              </label>
              <label className="pa-field">
                <span>分類</span>
                <select value={form.categoryId} onChange={(e) => setField('categoryId', e.target.value)}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label className="pa-field pa-field-wide">
                <span>活動說明</span>
                <textarea rows={2} value={form.activityDescription} onChange={(e) => setField('activityDescription', e.target.value)} />
              </label>
              <div className="pa-field">
                <span>接受的格式</span>
                <label className="pa-check">
                  <input type="checkbox" checked={form.acceptsPlainCode} onChange={(e) => setField('acceptsPlainCode', e.target.checked)} />
                  邀請碼
                </label>
                <label className="pa-check">
                  <input type="checkbox" checked={form.acceptsReferralUrl} onChange={(e) => setField('acceptsReferralUrl', e.target.checked)} />
                  推薦網址
                </label>
                <span className="admin-setting-hint">兩個都不勾＝都接受</span>
              </div>
              <label className="pa-field">
                <span>格式規則（正規表示式，可留空）</span>
                <input value={form.codePattern} placeholder="例如 [A-Z0-9]{6}" onChange={(e) => setField('codePattern', e.target.value)} />
              </label>
              <label className="pa-field">
                <span>範例</span>
                <input value={form.codeExample} onChange={(e) => setField('codeExample', e.target.value)} />
              </label>
              <label className="pa-field">
                <span>提示文字</span>
                <input value={form.codeHint} onChange={(e) => setField('codeHint', e.target.value)} />
              </label>
              <label className="pa-field pa-field-wide">
                <span>別名（逗號分隔；使用者輸入這些名稱會自動對到這個平台）</span>
                <input value={form.aliases} onChange={(e) => setField('aliases', e.target.value)} />
              </label>
              <label className="pa-check">
                <input type="checkbox" checked={form.isPopular} onChange={(e) => setField('isPopular', e.target.checked)} />
                熱門平台（首頁優先顯示）
              </label>
            </div>

            <div className="pa-section">
              <h3>品牌頁</h3>
              {brandOptions.ready ? (
                <div className="pa-form">
                  <label className="pa-field">
                    <span>品牌（可不填）</span>
                    <select
                      value={form.brandId}
                      onChange={(e) => setForm((prev) => ({
                        ...prev,
                        brandId: e.target.value,
                        ...(e.target.value ? {} : { productType: '', brandDisplayName: '', brandSortOrder: '' }),
                      }))}
                    >
                      <option value="">— 不屬於任何品牌 —</option>
                      {brandOptions.brands.map((b) => (
                        <option key={b.id} value={b.id}>{b.name}{b.isPublished ? '' : '（未發布）'}</option>
                      ))}
                    </select>
                  </label>
                  <label className="pa-field">
                    <span>產品類型</span>
                    <select
                      value={form.productType}
                      disabled={!form.brandId}
                      onChange={(e) => setField('productType', e.target.value)}
                    >
                      <option value="">請選擇…</option>
                      {PRODUCT_TYPES.map((t) => (
                        <option key={t.id} value={t.id}>{t.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="pa-field">
                    <span>品牌頁短名（不含品牌名，例如「吉鶴卡」）</span>
                    <input
                      value={form.brandDisplayName}
                      disabled={!form.brandId}
                      placeholder={form.name}
                      onChange={(e) => setField('brandDisplayName', e.target.value)}
                    />
                  </label>
                  <label className="pa-field">
                    <span>品牌頁排序（小的在前，可留空）</span>
                    <input
                      type="number"
                      min="0"
                      max="9999"
                      value={form.brandSortOrder}
                      disabled={!form.brandId}
                      onChange={(e) => setField('brandSortOrder', e.target.value)}
                    />
                  </label>
                </div>
              ) : (
                <p className="admin-setting-hint">品牌功能尚未啟用：資料庫還沒有品牌表。</p>
              )}
            </div>

            <p className="admin-setting-hint">
              核准或修改格式規則時，不符合新規則的邀請碼會被下架，並通知擁有者修正。
            </p>

            <div className="pa-actions">
              {['pending', 'rejected'].includes(editing.status) && (
                <button
                  type="button"
                  className="admin-save-btn"
                  disabled={isBusy}
                  onClick={() => runAction('approve', { fields: formPayload() }, () => `已核准「${form.name}」並上架，已通知相關使用者`)}
                >
                  核准上架
                </button>
              )}
              <button
                type="button"
                className="pa-secondary-btn"
                disabled={isBusy}
                onClick={() => runAction('save', { fields: formPayload() }, () => '已儲存')}
              >
                只儲存
              </button>
              {['active', 'wanted'].includes(editing.status) && (
                <button
                  type="button"
                  className="pa-danger-btn"
                  disabled={isBusy}
                  onClick={() => confirm(`確定要下架「${editing.name}」嗎？擁有邀請碼的使用者會收到通知。`)
                    && runAction('deactivate', {}, () => '已下架')}
                >
                  下架
                </button>
              )}
              {editing.status === 'inactive' && (
                <button
                  type="button"
                  className="pa-secondary-btn"
                  disabled={isBusy}
                  onClick={() => runAction('activate', {}, () => '已重新上架')}
                >
                  重新上架
                </button>
              )}
            </div>

            {['active', 'wanted', 'inactive'].includes(editing.status) && (
              <div className="pa-section">
                <h3>搬移單組邀請碼</h3>
                <p className="admin-setting-hint">
                  只搬已確認屬於目標產品的碼，一次一組。會套用目標平台的格式規則（不符合的會下架）；
                  主人在目標平台已有同一組碼時不會變成兩組；碼的主人會收到通知。
                </p>
                {codes === null ? (
                  <button type="button" className="pa-secondary-btn" disabled={isBusy} onClick={loadCodes}>
                    列出這個平台的邀請碼（{editing.totalCodes} 組）
                  </button>
                ) : codes.length === 0 ? (
                  <p className="pa-empty">這個平台沒有邀請碼</p>
                ) : (
                  <ul className="pa-code-list">
                    {codes.map((c) => (
                      <li key={c.id} className="pa-code-row">
                        <div className="pa-code-value">{c.value}</div>
                        <div className="pa-row-meta">
                          {CODE_STATUS_LABELS[c.status] || c.status} · {c.hasOwner ? '會員分享' : '匯入資料'} · {new Date(c.createdAt).toLocaleDateString('zh-TW')}
                        </div>
                        <div className="pa-inline">
                          <select
                            value={codeTargets[c.id] || ''}
                            aria-label="目標平台"
                            onChange={(e) => setCodeTargets((prev) => ({ ...prev, [c.id]: e.target.value }))}
                          >
                            <option value="">搬到…</option>
                            {livePlatforms.filter((p) => p.id !== editing.id).map((p) => (
                              <option key={p.id} value={p.id}>{p.name}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className="pa-secondary-btn"
                            disabled={isBusy || !codeTargets[c.id]}
                            onClick={() => moveCode(c)}
                          >
                            搬移
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {['pending', 'rejected'].includes(editing.status) && (
              <>
                <div className="pa-section">
                  <h3>合併到現有平台</h3>
                  <p className="admin-setting-hint">
                    邀請碼會移到目標平台，「{editing.name}」會成為它的別名。同一位使用者重複的碼會被略過。
                  </p>
                  <div className="pa-inline">
                    <select value={mergeTarget} onChange={(e) => setMergeTarget(e.target.value)}>
                      <option value="">選擇目標平台…</option>
                      {similarPlatforms(editing, livePlatforms).map((p) => (
                        <option key={`s-${p.id}`} value={p.id}>★ {p.name}</option>
                      ))}
                      {livePlatforms.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}（{p.categoryName}）</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="pa-secondary-btn"
                      disabled={isBusy || !mergeTarget}
                      onClick={() => confirm(`把「${editing.name}」合併到「${targetName}」？`)
                        && runAction('merge', { targetId: mergeTarget }, (d) => `已合併到「${targetName}」，移動了 ${d.moved} 組邀請碼`)}
                    >
                      合併
                    </button>
                  </div>
                </div>

                {editing.status === 'pending' && (
                  <div className="pa-section">
                    <h3>不通過</h3>
                    <textarea
                      rows={2}
                      className="pa-reason"
                      placeholder="原因（會顯示給使用者），例如：非邀請制平台、無法確認是否存在"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                    />
                    <button
                      type="button"
                      className="pa-danger-btn"
                      disabled={isBusy || !rejectReason.trim()}
                      onClick={() => runAction('reject', { reason: rejectReason }, () => `已拒絕「${editing.name}」，已通知使用者`)}
                    >
                      確認不通過
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
