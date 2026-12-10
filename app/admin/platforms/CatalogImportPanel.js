'use client';

import { useState } from 'react';
import { ICON_LICENSES, IMPORT_ACTIONS, MAX_IMPORT_ENTRIES, parseImportJson } from '@/lib/catalogImport';

const PLACEHOLDER = `{
  "batchLabel": "2026-12 使用者核可清單",
  "entries": [
    {
      "name": "平台名稱",
      "aliases": ["其他寫法"],
      "sourceUrl": "https://官方頁面（你確認過的）",
      "categoryId": "分類 id，可省略",
      "icon": { "license": "press-kit", "sourceUrl": "https://授權來源" }
    }
  ]
}`;

const WRITES = ['create', 'update_provenance'];

export default function CatalogImportPanel({ statusLabels, onImported, onClose }) {
  const [text, setText] = useState('');
  const [batchLabel, setBatchLabel] = useState('');
  const [plan, setPlan] = useState(null);
  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Any edit invalidates the preview: only what was previewed can be imported.
  const changeText = (value) => {
    setText(value);
    setPlan(null);
  };

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) changeText(await file.text());
  };

  const send = async (action) => {
    const parsed = parseImportJson(text);
    if (parsed.error) {
      setFeedback({ type: 'error', text: parsed.error });
      return;
    }

    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/platforms/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          entries: parsed.entries,
          batchLabel: batchLabel.trim() || parsed.batchLabel,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.message || '操作失敗' });
        return;
      }
      setPlan(data);
      if (action === 'import') {
        onImported(data.platforms);
        setFeedback({
          type: 'success',
          text: `已新增 ${data.counts.created || 0} 個待審核平台，更新 ${data.counts.updated || 0} 筆來源資料`,
        });
      }
    } catch {
      setFeedback({ type: 'error', text: '操作失敗，請稍後再試' });
    } finally {
      setIsBusy(false);
    }
  };

  const writable = plan?.mode === 'preview'
    ? plan.rows.filter((r) => WRITES.includes(r.action)).length
    : 0;

  return (
    <section className="pa-import">
      <div className="pa-modal-header">
        <h2>批次匯入平台</h2>
        <button type="button" className="pa-close" onClick={onClose} aria-label="關閉">×</button>
      </div>
      <p className="admin-setting-hint">
        只匯入已經確認過的清單（一次最多 {MAX_IMPORT_ENTRIES} 筆）。每筆都要有你查證過的官方來源網址；
        匯入後全部進「待審核」，不會直接上架。圖示不會從網址抓取，需記錄授權（icon.license：
        {Object.keys(ICON_LICENSES).join(' / ')}）後在審核時用「上傳圖示」加入。同名或別名重複的資料會略過，重複匯入同一份檔案是安全的。
      </p>

      {feedback && (
        <div className={feedback.type === 'error' ? 'admin-error' : 'admin-success'}>{feedback.text}</div>
      )}

      <div className="pa-form">
        <label className="pa-field">
          <span>批次名稱（記錄在來源資料中）</span>
          <input value={batchLabel} onChange={(e) => setBatchLabel(e.target.value)} placeholder="可省略，預設取 JSON 的 batchLabel" />
        </label>
        <div className="pa-field">
          <span>JSON 檔案</span>
          <label className="pa-secondary-btn pa-import-file">
            選擇檔案
            <input type="file" accept="application/json,.json" onChange={handleFile} hidden disabled={isBusy} />
          </label>
        </div>
        <label className="pa-field pa-field-wide">
          <span>或直接貼上</span>
          <textarea
            rows={10}
            className="pa-import-text"
            spellCheck={false}
            placeholder={PLACEHOLDER}
            value={text}
            onChange={(e) => changeText(e.target.value)}
          />
        </label>
      </div>

      <div className="pa-actions">
        <button type="button" className="pa-secondary-btn" disabled={isBusy || !text.trim()} onClick={() => send('preview')}>
          預覽
        </button>
        <button
          type="button"
          className="admin-save-btn"
          disabled={isBusy || writable === 0}
          onClick={() => confirm(`匯入 ${writable} 筆？新平台會進入待審核。`) && send('import')}
        >
          匯入 {writable || ''} 筆為待審核
        </button>
      </div>

      {plan && (
        <table className="pa-import-table">
          <thead>
            <tr>
              <th>#</th>
              <th>名稱</th>
              <th>結果</th>
              <th>說明</th>
            </tr>
          </thead>
          <tbody>
            {plan.rows.map((r) => (
              <tr key={r.index}>
                <td>{r.index + 1}</td>
                <td>
                  <span className="pa-name">{r.name || '—'}</span>
                  {r.entry?.aliases?.length > 0 && (
                    <div className="pa-row-meta">別名：{r.entry.aliases.join('、')}</div>
                  )}
                </td>
                <td>
                  <span className={`pa-badge pa-import-badge-${r.action}`}>{IMPORT_ACTIONS[r.action] || r.action}</span>
                </td>
                <td className="pa-row-meta">
                  {r.match && (
                    <div>對應：「{r.match.name}」（{statusLabels[r.match.status] || r.match.status}）</div>
                  )}
                  {r.entry && (
                    <div>
                      來源：{r.entry.sourceUrl}
                      {' · '}
                      圖示授權：{r.entry.icon ? ICON_LICENSES[r.entry.icon.license] : '未提供（不能上傳圖示）'}
                    </div>
                  )}
                  {r.errors?.map((m) => <div key={m} className="pa-import-error">{m}</div>)}
                  {r.warnings?.map((m) => <div key={m} className="pa-import-warning">{m}</div>)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
