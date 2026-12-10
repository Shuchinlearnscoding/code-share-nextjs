'use client';

import { useState } from 'react';
import Link from 'next/link';
import { reportInviteCode } from '@/lib/referralApi';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import './ReportCodeModal.css';

/**
 * The three-step report dialog (sign in → confirm → reason), shared by the
 * home page and the per-platform pages so both count reports the same way.
 *
 * `step` and `onStepChange` are owned by the parent: a 401 on submit has to be
 * able to send the user back to the sign-in step.
 */
export default function ReportCodeModal({
    step,
    onStepChange,
    inviteCodeId,
    threshold,
    onReported,
    onFailed,
}) {
    const { t } = useLanguage();
    const [reason, setReason] = useState('');
    const [isReporting, setIsReporting] = useState(false);

    if (!step) return null;

    const close = () => {
        setReason('');
        onStepChange(null);
    };

    const submit = async () => {
        if (!inviteCodeId || isReporting) return;

        setIsReporting(true);

        let result;
        try {
            result = await reportInviteCode({ inviteCodeId, reason: reason.trim() });
        } catch {
            setIsReporting(false);
            onFailed?.({ message: t('home.messages.actionFailed') });
            return;
        }

        setIsReporting(false);

        if (!result.ok) {
            // The session can expire between opening the dialog and submitting.
            if (result.status === 401) {
                onStepChange('login');
                return;
            }

            close();

            if (result.data?.code === 'already_reported') {
                onFailed?.({ message: t('home.messages.alreadyReported'), code: 'already_reported' });
            } else {
                onFailed?.({ message: result.data?.message || t('home.messages.actionFailed') });
            }
            return;
        }

        close();
        onReported?.(result.data);
    };

    return (
        <div
            className="report-modal-overlay"
            onClick={(e) => {
                if (e.target.classList.contains('report-modal-overlay')) close();
            }}
        >
            <div className="report-modal">
                {step === 'login' && (
                    <>
                        <h3 className="report-modal-title">{t('home.report.loginTitle')}</h3>
                        <p className="report-modal-desc">{t('home.report.loginDesc')}</p>
                        <div className="report-modal-actions">
                            <button className="report-btn-cancel" onClick={close}>{t('home.report.cancel')}</button>
                            <Link className="report-btn-login" href="/auth/login">{t('home.report.loginCta')}</Link>
                        </div>
                    </>
                )}

                {step === 'confirm' && (
                    <>
                        <h3 className="report-modal-title">{t('home.report.confirmTitle')}</h3>
                        <p className="report-modal-desc">
                            {t('home.report.confirmDesc', { threshold: threshold ?? '' })}
                        </p>
                        <div className="report-modal-actions">
                            <button className="report-btn-cancel" onClick={close}>{t('home.report.cancel')}</button>
                            <button className="report-btn-confirm" onClick={() => onStepChange('reason')}>
                                {t('home.report.confirmReport')}
                            </button>
                        </div>
                    </>
                )}

                {step === 'reason' && (
                    <>
                        <h3 className="report-modal-title">{t('home.report.reasonTitle')}</h3>
                        <p className="report-modal-desc">{t('home.report.reasonDesc')}</p>
                        <textarea
                            className="report-reason-input"
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder={t('home.report.reasonPlaceholder')}
                            rows={4}
                        />
                        <div className="report-modal-actions">
                            <button className="report-btn-cancel" onClick={close}>{t('home.report.cancel')}</button>
                            <button className="report-btn-confirm" onClick={submit} disabled={isReporting}>
                                {isReporting ? t('home.report.submitting') : t('home.report.submit')}
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
