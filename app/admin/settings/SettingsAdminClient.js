'use client';

import { useState } from 'react';
import Link from 'next/link';

export default function SettingsAdminClient({ defs, initialSettings, loadError }) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(defs.map((def) => [def.key, String(initialSettings?.[def.key] ?? '')])),
  );
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSaving(true);
    setFeedback(null);

    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings: values }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setFeedback({ type: 'error', text: data.message || '儲存失敗' });
        return;
      }

      setValues(
        Object.fromEntries(defs.map((def) => [def.key, String(data.settings?.[def.key] ?? '')])),
      );
      setFeedback({ type: 'success', text: '已儲存，最多 30 秒內全站生效' });
    } catch {
      setFeedback({ type: 'error', text: '儲存失敗，請稍後再試' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="admin-container">
      <Link href="/admin" className="admin-back-link">← 回到管理員後台</Link>

      <h1 className="admin-title">網站設定</h1>
      <p className="admin-subtitle">這裡的設定會直接存進資料庫，改完不需要重新部署。</p>

      {loadError && <div className="admin-error">{loadError}</div>}

      <form className="admin-settings-form" onSubmit={handleSubmit}>
        {defs.map((def) => (
          <div className="admin-setting-row" key={def.key}>
            <label className="admin-setting-label" htmlFor={def.key}>{def.label}</label>
            <p className="admin-setting-desc">{def.description}</p>
            <input
              id={def.key}
              className="admin-setting-input"
              type="number"
              min={def.min ?? undefined}
              max={def.max ?? undefined}
              step="1"
              value={values[def.key]}
              onChange={(e) => setValues((prev) => ({ ...prev, [def.key]: e.target.value }))}
            />
            {def.min != null && def.max != null && (
              <span className="admin-setting-hint">可填 {def.min}–{def.max}</span>
            )}
          </div>
        ))}

        {feedback && (
          <div className={feedback.type === 'error' ? 'admin-error' : 'admin-success'}>
            {feedback.text}
          </div>
        )}

        <button className="admin-save-btn" type="submit" disabled={isSaving || Boolean(loadError)}>
          {isSaving ? '儲存中…' : '儲存設定'}
        </button>
      </form>
    </div>
  );
}
