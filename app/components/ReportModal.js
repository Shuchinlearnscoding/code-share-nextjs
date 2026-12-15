'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { fetchReportThreshold } from '@/lib/referralApi';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import './report-modal.css';

/**
 * The take-down threshold lives on the server; read it so the copy can never
 * drift from the number actually enforced. null until loaded.
 */
export function useReportThreshold() {
    const [threshold, setThreshold] = useState(null);

    useEffect(() => {
        let cancelled = false;
        fetchReportThreshold()
            .then((value) => {
                if (!cancelled && value) setThreshold(value);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, []);

    return threshold;
}

/** Report steps: 'login' | 'confirm' | 'reason'; renders nothing when step is null. */
export default function ReportModal({ step, reason, onReasonChange, threshold, isReporting, onClose, onConfirm, onSubmit }) {
    const { t } = useLanguage();
    if (!step) return null;

    return (
        <div className="report-modal-overlay" onClick={(e) => { if (e.target.classList.contains('report-modal-overlay')) onClose(); }}>
            <div className="report-modal">
                {step === 'login' && (
                    <>
                        <h3 className="report-modal-title">{t('home.report.loginTitle')}</h3>
                        <p className="report-modal-desc">{t('home.report.loginDesc')}</p>
                        <div className="report-modal-actions">
                            <button className="report-btn-cancel" onClick={onClose}>{t('home.report.cancel')}</button>
                            <Link className="report-btn-login" href="/auth/login">{t('home.report.loginCta')}</Link>
                        </div>
                    </>
                )}

                {step === 'confirm' && (
                    <>
                        <h3 className="report-modal-title">{t('home.report.confirmTitle')}</h3>
                        <p className="report-modal-desc">{t('home.report.confirmDesc', { threshold: threshold ?? '' })}</p>
                        <div className="report-modal-actions">
                            <button className="report-btn-cancel" onClick={onClose}>{t('home.report.cancel')}</button>
                            <button className="report-btn-confirm" onClick={onConfirm}>{t('home.report.confirmReport')}</button>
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
                            onChange={(e) => onReasonChange(e.target.value)}
                            placeholder={t('home.report.reasonPlaceholder')}
                            rows={4}
                        />
                        <div className="report-modal-actions">
                            <button className="report-btn-cancel" onClick={onClose}>{t('home.report.cancel')}</button>
                            <button className="report-btn-confirm" onClick={onSubmit} disabled={isReporting}>
                                {isReporting ? t('home.report.submitting') : t('home.report.submit')}
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
