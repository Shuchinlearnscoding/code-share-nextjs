'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { UNCATEGORIZED, filterMerchants } from '@/lib/categoryManagement';

async function request(url, method, body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export default function CategoriesAdminClient({ initialCategories, initialMerchants }) {
  const [categories, setCategories] = useState(initialCategories);
  const [merchants, setMerchants] = useState(initialMerchants);
  const [feedback, setFeedback] = useState(null);
  const [isBusy, setIsBusy] = useState(false);

  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');

  const [filterCategory, setFilterCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(() => new Set());
  const [destinationId, setDestinationId] = useState('');
  const [preview, setPreview] = useState(null);

  const visible = useMemo(
    () => filterMerchants(merchants, { categoryId: filterCategory, query }),
    [merchants, filterCategory, query],
  );
  const byId = useMemo(() => new Map(merchants.map((m) => [m.id, m])), [merchants]);

  const applyServerData = (data) => {
    if (data.categories) setCategories(data.categories);
    if (data.merchants) setMerchants(data.merchants);
  };

  const resetSelection = () => {
    setSelected(new Set());
    setPreview(null);
  };

  const refresh = async () => {
    const result = await request('/api/admin/categories', 'GET').catch(() => null);
    if (result?.ok) applyServerData(result.data);
  };

  const run = async (task) => {
    setIsBusy(true);
    setFeedback(null);
    try {
      await task();
    } catch {
      setFeedback({ type: 'error', text: '操作失敗，請稍後再試' });
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreate = (event) => {
    event.preventDefault();
    run(async () => {
      const result = await request('/api/admin/categories', 'POST', { name: newName });
      if (!result.ok) {
        setFeedback({ type: 'error', text: result.data.message || '新增失敗' });
        return;
      }
      applyServerData(result.data);
      setNewName('');
      setFeedback({ type: 'success', text: `已新增分類「${result.data.category.name}」` });
    });
  };

  const startEdit = (category) => {
    setEditingId(category.id);
    setEditName(category.name);
  };

  const handleRename = (event) => {
    event.preventDefault();
    run(async () => {
      const result = await request(`/api/admin/categories/${encodeURIComponent(editingId)}`, 'PATCH', { name: editName });
      if (!result.ok) {
        setFeedback({ type: 'error', text: result.data.message || '更新失敗' });
        return;
      }
      applyServerData(result.data);
      setEditingId(null);
      setFeedback({ type: 'success', text: '已重新命名，原本的商家都維持在這個分類' });
    });
  };

  const toggle = (id) => {
    setPreview(null);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allVisibleSelected = visible.length > 0 && visible.every((m) => selected.has(m.id));

  const toggleAllVisible = () => {
    setPreview(null);
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) visible.forEach((m) => next.delete(m.id));
      else visible.forEach((m) => next.add(m.id));
      return next;
    });
  };

  // The category recorded per item is the one on screen when it was ticked.
  const moveBody = () => ({
    destinationId,
    items: [...selected].map((id) => ({ id, sourceCategoryId: byId.get(id)?.categoryId })),
  });

  const handlePreview = () => {
    run(async () => {
      const result = await request('/api/admin/categories/move', 'POST', { mode: 'preview', ...moveBody() });
      if (!result.ok) {
        setPreview(null);
        setFeedback({ type: 'error', text: result.data.message || '無法預覽' });
        if (result.status === 409) {
          resetSelection();
          await refresh();
        }
        return;
      }
      setPreview(result.data.preview);
    });
  };

  const handleConfirm = () => {
    run(async () => {
      const result = await request('/api/admin/categories/move', 'POST', {
        mode: 'move',
        confirm: true,
        ...moveBody(),
      });
      if (!result.ok) {
        setFeedback({ type: 'error', text: result.data.message || '移動失敗' });
        // Stale data: show what the database says now and start again.
        resetSelection();
        await refresh();
        return;
      }
      applyServerData(result.data);
      resetSelection();
      setFeedback({ type: 'success', text: `已移動 ${result.data.moved} 個商家` });
    });
  };

  const categoryName = (id) => categories.find((c) => c.id === id)?.name || id;

  return (
    <div className="admin-container">
      <Link href="/admin" className="admin-back-link">← 回到管理員後台</Link>

      <h1 className="admin-title">商家分類管理</h1>
      <p className="admin-subtitle">
        新增與重新命名分類，並把商家批次移到其他分類。這裡不會刪除、封存或排序分類，也不會改變商家的上下架狀態。
      </p>

      <div role="status" aria-live="polite">
        {feedback && (
          <div className={feedback.type === 'error' ? 'admin-error' : 'admin-success'}>
            {feedback.text}
          </div>
        )}
      </div>

      <section className="cat-section" aria-labelledby="cat-list-title">
        <h2 id="cat-list-title">分類</h2>

        <form className="cat-form" onSubmit={handleCreate}>
          <input
            className="cat-input"
            type="text"
            maxLength={30}
            placeholder="新分類名稱"
            aria-label="新分類名稱"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button className="cat-btn" type="submit" disabled={isBusy || !newName.trim()}>
            新增分類
          </button>
        </form>

        <ul className="cat-list">
          {categories.map((category) => (
            <li className="cat-row" key={category.id}>
              {editingId === category.id ? (
                <form className="cat-form" onSubmit={handleRename}>
                  <input
                    className="cat-input"
                    type="text"
                    maxLength={30}
                    aria-label={`「${category.name}」的新名稱`}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    autoFocus
                  />
                  <button className="cat-btn" type="submit" disabled={isBusy || !editName.trim()}>儲存</button>
                  <button className="cat-btn secondary" type="button" onClick={() => setEditingId(null)}>取消</button>
                </form>
              ) : (
                <>
                  <div>
                    <span className="cat-row-name">{category.name}</span>
                    <div className="cat-row-meta">
                      {category.merchantCount} 個商家{category.isSystem ? '・系統分類，不能修改' : ''}
                    </div>
                  </div>
                  {!category.isSystem && (
                    <button
                      className="cat-btn secondary"
                      type="button"
                      disabled={isBusy}
                      onClick={() => startEdit(category)}
                      aria-label={`重新命名「${category.name}」`}
                    >
                      重新命名
                    </button>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="cat-section" aria-labelledby="cat-move-title">
        <h2 id="cat-move-title">移動商家</h2>

        <div className="cat-toolbar">
          <label>
            <span className="admin-setting-hint">依分類篩選 </span>
            <select
              className="cat-select"
              value={filterCategory}
              onChange={(e) => { setFilterCategory(e.target.value); resetSelection(); }}
            >
              <option value="all">全部分類</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}（{c.merchantCount}）</option>
              ))}
            </select>
          </label>
          <input
            className="cat-input"
            type="search"
            placeholder="搜尋商家名稱或網址代稱"
            aria-label="搜尋商家"
            value={query}
            onChange={(e) => { setQuery(e.target.value); resetSelection(); }}
          />
        </div>

        {visible.length === 0 ? (
          <p className="cat-empty">沒有符合的商家。</p>
        ) : (
          <>
            <label className="cat-merchant">
              <input
                className="cat-check"
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleAllVisible}
              />
              <span>選取目前列出的全部 {visible.length} 個商家</span>
            </label>
            <ul className="cat-merchants">
              {visible.map((m) => (
                <li className="cat-merchant" key={m.id}>
                  <label>
                    <input
                      className="cat-check"
                      type="checkbox"
                      checked={selected.has(m.id)}
                      onChange={() => toggle(m.id)}
                    />
                    <span>
                      <span className="cat-merchant-name">{m.name}</span>
                      <span className="cat-merchant-meta"> ・ {m.categoryName}・{m.status}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="cat-toolbar" style={{ marginTop: 16 }}>
          <span>已選 {selected.size} 個</span>
          <label>
            <span className="admin-setting-hint">移到 </span>
            <select
              className="cat-select"
              value={destinationId}
              onChange={(e) => { setDestinationId(e.target.value); setPreview(null); }}
            >
              <option value="">選擇目標分類</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}{c.id === UNCATEGORIZED ? '（僅限未上架商家）' : ''}
                </option>
              ))}
            </select>
          </label>
          <button
            className="cat-btn"
            type="button"
            disabled={isBusy || selected.size === 0 || !destinationId}
            onClick={handlePreview}
          >
            預覽移動
          </button>
        </div>

        {preview && (
          <div className="cat-confirm" role="group" aria-label="確認移動">
            <p>
              即將把 <strong>{preview.count}</strong> 個商家移到「{categoryName(preview.destination.id)}」
              （從 {preview.from.map((f) => `「${f.categoryName}」${f.count} 個`).join('、')}）。
              商家的上下架狀態不會改變，他們的邀請碼分類會一起更新。
            </p>
            <div className="cat-confirm-actions">
              <button className="cat-btn" type="button" disabled={isBusy} onClick={handleConfirm}>
                確認移動
              </button>
              <button className="cat-btn secondary" type="button" disabled={isBusy} onClick={() => setPreview(null)}>
                取消
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
