'use client';

import { useState } from 'react';
import Link from 'next/link';
import { fetchReferralMatch, sendReferralEvent } from '@/lib/referralApi';
import { useLanguage } from '@/lib/i18n/LanguageContext';

export default function PlatformPageClient({ platform }) {
  const { t } = useLanguage();
  const [inviteCode, setInviteCode] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState(null);
  // Codes already shown here; "換一組" never hands one of them back.
  const [excludeIds, setExcludeIds] = useState([]);

  const getCode = async () => {
    setIsLoading(true);
    setStatus(null);

    const ids = inviteCode ? [...excludeIds, inviteCode.id] : excludeIds;
    setExcludeIds(ids);

    try {
      const data = await fetchReferralMatch({ platformId: platform.id, excludeIds: ids });
      setInviteCode(data.inviteCode);
    } catch {
      setInviteCode(null);
      setStatus(
        ids.length > 0
          ? t('home.noOtherCodes', { platform: platform.name })
          : '目前沒有可用的邀請碼了，稍後再來看看',
      );
    } finally {
      setIsLoading(false);
    }
  };

  const useCode = async () => {
    if (!inviteCode) return;

    // Counting a use must never block the user from using it, and is not
    // awaited so window.open/clipboard stay inside the click. The server
    // counts signed-in non-owners once per code; anonymous visitors are not
    // counted.
    sendReferralEvent({ inviteCodeId: inviteCode.id, eventType: 'used' }).catch(() => {});

    if (inviteCode.referralUrl) {
      window.open(inviteCode.referralUrl, '_blank', 'noopener,noreferrer');
      setStatus('已為您開啟推薦連結');
      return;
    }

    if (inviteCode.code && navigator.clipboard) {
      await navigator.clipboard.writeText(inviteCode.code);
      setStatus('邀請碼已複製');
    }
  };

  if (platform.codeCount === 0) {
    return (
      <div className="platform-cta">
        <Link href="/manageCode" className="platform-button">
          我有這個平台的邀請碼，去分享
        </Link>
      </div>
    );
  }

  return (
    <div className="platform-cta">
      {!inviteCode && excludeIds.length === 0 && (
        <button type="button" className="platform-button" onClick={getCode} disabled={isLoading}>
          {isLoading ? '取得中…' : `取得 ${platform.name} 邀請碼`}
        </button>
      )}

      {inviteCode && (
        <div className="platform-result">
          {inviteCode.possiblyClaimed && (
            <div className="platform-possibly-claimed" role="note">
              <strong>{t('home.possiblyClaimedTitle')}</strong>
              <p>{t('home.possiblyClaimedNotice', { limit: inviteCode.useLimit })}</p>
            </div>
          )}
          <div className="platform-code">{inviteCode.referralUrl || inviteCode.code}</div>
          <div className="platform-result-actions">
            <button type="button" className="platform-button" onClick={useCode}>
              {inviteCode.referralUrl ? '開啟推薦連結' : '複製邀請碼'}
            </button>
            <button type="button" className="platform-button secondary" onClick={getCode} disabled={isLoading}>
              換一組
            </button>
          </div>
          <p className="platform-note">
            用不了嗎？到<Link href="/">首頁</Link>搜尋這個平台就能回報，回報的人夠多會自動下架。
          </p>
        </div>
      )}

      {status && <p className="platform-status">{status}</p>}
    </div>
  );
}
