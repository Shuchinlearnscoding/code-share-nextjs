'use client';

import { useState } from 'react';
import Link from 'next/link';

export default function AdminsClient({ initialAdmins, currentEmail }) {
  const [admins, setAdmins] = useState(initialAdmins);
  const [email, setEmail] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const send = async (method, target, successText) => {
    setIsSaving(true);
    setFeedback(null);

    try {
      const res = await fetch('/api/admin/admins', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: target }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setFeedback({ type: 'error', text: data.message || '更新失敗' });
        return false;
      }

      setAdmins(data.admins);
      setFeedback({ type: 'success', text: successText });
      return true;
    } catch {
      setFeedback({ type: 'error', text: '更新失敗，請稍後再試' });
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (await send('POST', email, '已新增管理員')) {
      setEmail('');
    }
  };

  const handleRemove = (target) => {
    if (confirm(`確定要移除 ${target} 的管理員權限嗎？`)) {
      send('DELETE', target, '已移除管理員');
    }
  };

  return (
    <div className="admin-container">
      <Link href="/admin" className="admin-back-link">← 回到管理員後台</Link>

      <h1 className="admin-title">管理員</h1>
      <p className="admin-subtitle">
        名單上的 Email 以驗證過的帳號（例如 Google 登入）登入後，就能使用管理員後台。
      </p>

      {feedback && (
        <div className={feedback.type === 'error' ? 'admin-error' : 'admin-success'}>
          {feedback.text}
        </div>
      )}

      <form className="admin-add-form" onSubmit={handleSubmit}>
        <input
          className="admin-email-input"
          type="email"
          required
          placeholder="name@example.com"
          aria-label="新管理員 Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button className="admin-save-btn" type="submit" disabled={isSaving}>
          新增管理員
        </button>
      </form>

      <ul className="admin-email-list">
        {admins.map((item) => (
          <li className="admin-email-row" key={item.email}>
            <span className="admin-email-text">{item.email}</span>
            {item.email === currentEmail ? (
              <span className="admin-setting-hint">你自己</span>
            ) : (
              <button
                className="admin-remove-btn"
                type="button"
                disabled={isSaving}
                onClick={() => handleRemove(item.email)}
              >
                移除
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
