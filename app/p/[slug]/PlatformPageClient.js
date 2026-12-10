'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { authClient } from '@/lib/auth-client';
import { fetchReferralMatch, fetchReportThreshold, sendReferralEvent } from '@/lib/referralApi';
import ReportCodeModal from '@/app/components/ReportCodeModal';

export default function PlatformPageClient({ platform }) {
  const session = authClient.useSession();
  const isSignedIn = Boolean(session.data?.user);

  const [inviteCode, setInviteCode] = useState(null);
  // Starts true: the page fetches a code as soon as it loads, so the first
  // paint should already say "取得中…" rather than offer a button.
  const [isLoading, setIsLoading] = useState(platform.codeCount > 0);
  const [status, setStatus] = useState(null);
  const [exhausted, setExhausted] = useState(false);
  const [excludeIds, setExcludeIds] = useState([]);
  const [reportStep, setReportStep] = useState(null);
  const [reportThreshold, setReportThreshold] = useState(null);

  const getCode = useCallback(async (skipIds = []) => {
    setIsLoading(true);
    setStatus(null);

    try {
      const data = await fetchReferralMatch({ platformId: platform.id, excludeIds: skipIds });
      setInviteCode(data.inviteCode);
      setExhausted(false);
    } catch {
      setInviteCode(null);
      setExhausted(true);
      setStatus(
        skipIds.length > 0
          ? '沒有其他可用的邀請碼了'
          : '目前沒有可用的邀請碼了，稍後再來看看',
      );
    } finally {
      setIsLoading(false);
    }
  }, [platform.id]);

  // Fetch on arrival. The page itself is prerendered for search engines, so
  // the code cannot be baked into the HTML — every visitor has to draw their
  // own, or they would all be handed the same one.
  useEffect(() => {
    if (platform.codeCount === 0) return;
    // getCode sets state before awaiting; that is the point here — the page
    // should show "取得中…" the moment it mounts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    getCode([]);
  }, [getCode, platform.codeCount]);

  useEffect(() => {
    let cancelled = false;
    fetchReportThreshold()
      .then((value) => {
        if (!cancelled) setReportThreshold(value);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const nextCode = () => {
    if (!inviteCode) return;
    const skipIds = [...excludeIds, inviteCode.id];
    setExcludeIds(skipIds);
    getCode(skipIds);
  };

  const useCode = async () => {
    if (!inviteCode) return;

    try {
      await sendReferralEvent({ inviteCodeId: inviteCode.id, eventType: 'used' });
    } catch {
      // Counting a use must never block the user from using it.
    }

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

  // Reports are counted per account, so ask for sign-in before anything else.
  const openReport = () => setReportStep(isSignedIn ? 'confirm' : 'login');

  const handleReported = (data) => {
    const threshold = data.threshold ?? reportThreshold;
    setStatus(
      data.suspended
        ? `已有 ${threshold} 個帳號回報，這組邀請碼已自動下架。幫你換一組。`
        : `已收到回報（${data.reportCount}/${threshold}）。幫你換一組。`,
    );
    // A code you reported is hidden from you from now on, so just draw again.
    getCode(excludeIds);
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
      {isLoading && <p className="platform-loading">取得邀請碼中…</p>}

      {!isLoading && !inviteCode && (
        <button type="button" className="platform-button" onClick={() => getCode(excludeIds)}>
          {exhausted ? '再試一次' : `取得 ${platform.name} 邀請碼`}
        </button>
      )}

      {!isLoading && inviteCode && (
        <div className="platform-result">
          <div className="platform-code">{inviteCode.referralUrl || inviteCode.code}</div>
          <div className="platform-result-actions">
            <button type="button" className="platform-button" onClick={useCode}>
              {inviteCode.referralUrl ? '開啟推薦連結' : '複製邀請碼'}
            </button>
            <button type="button" className="platform-button secondary" onClick={nextCode}>
              換一組
            </button>
            <button type="button" className="platform-button danger" onClick={openReport}>
              無法使用
            </button>
          </div>
          <p className="platform-note">
            回報需要登入，我們以帳號計算回報人數；人數到了這組碼會自動下架。
          </p>
        </div>
      )}

      {status && <p className="platform-status">{status}</p>}

      <ReportCodeModal
        step={reportStep}
        onStepChange={setReportStep}
        inviteCodeId={inviteCode?.id}
        threshold={reportThreshold}
        onReported={handleReported}
        onFailed={({ message }) => setStatus(message)}
      />
    </div>
  );
}
