'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
    fetchReferralMatch,
    fetchReportThreshold,
    reportInviteCode,
    sendReferralEvent,
} from '@/lib/referralApi';
import { authClient } from '@/lib/auth-client';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import HomeBanner from './components/HomeBanner';
import './page.css';

const platformIcons = {
    Foodpanda: '🍔',
    Ubereats: '🛵',
    Uber: '🚗',
    Richart: '🏦',
    MOMO: '🛍️',
    環保集點: '🌱',
    街口支付: '🏪',
    蝦皮購物: '🛒',
    Agoda: '🏨',
    悠遊付: '🚇',
};

function getPlatformIcon(platformName) {
    return platformIcons[platformName] || '🎁';
}

function getDisplayValue(inviteCode, t) {
    if (!inviteCode) return '';
    return inviteCode.code || t('home.referralLinkFallback');
}

export default function HomeClient({ initialPlatforms = [], showBanner = false, bannerSlides = [], siteStats = null }) {
    const { t } = useLanguage();
    const session = authClient.useSession();
    const isSignedIn = Boolean(session.data?.user);
    const [searchInput, setSearchInput] = useState('');
    const [platforms] = useState(initialPlatforms);
    const [suggestions, setSuggestions] = useState([]);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [showResult, setShowResult] = useState(false);
    const [currentInviteCode, setCurrentInviteCode] = useState(null);
    const [message, setMessage] = useState({ text: '', type: '' });
    const [isLoading, setIsLoading] = useState(false);
    const [excludeIds, setExcludeIds] = useState([]);
    const [noMoreCodes, setNoMoreCodes] = useState(false);
    // True when "try another" found nothing else: no other code is shown.
    const [noOtherCode, setNoOtherCode] = useState(false);
    const [missPlatformName, setMissPlatformName] = useState('');

    // Report modal states: null | 'login' | 'confirm' | 'reason'
    const [reportStep, setReportStep] = useState(null);
    const [reportReason, setReportReason] = useState('');
    const [isReporting, setIsReporting] = useState(false);
    const [reportThreshold, setReportThreshold] = useState(null);

    const searchContainerRef = useRef(null);
    const resultSectionRef = useRef(null);

    // The take-down threshold lives on the server; read it so the copy can
    // never drift from the number actually enforced.
    useEffect(() => {
        let cancelled = false;
        fetchReportThreshold()
            .then((threshold) => {
                if (!cancelled && threshold) setReportThreshold(threshold);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, []);

    // Only platforms that actually have a code. The old fallback to
    // platforms.slice(0, 8) meant 7 of the 8 tiles led to "找不到".
    const popularPlatforms = useMemo(
        () => platforms.filter((platform) => platform.codeCount > 0).slice(0, 8),
        [platforms],
    );

    const handleSearchInput = (value) => {
        setSearchInput(value);

        if (value.length === 0) {
            setShowSuggestions(false);
            return;
        }

        const searchTerm = value.toLowerCase();
        // Platforms with codes first; ones we carry but have no code for are
        // still listed, clearly marked, so the search does not look broken.
        const matches = platforms
            .filter((platform) => platform.name.toLowerCase().includes(searchTerm))
            .sort((a, b) => (b.codeCount > 0 ? 1 : 0) - (a.codeCount > 0 ? 1 : 0))
            .slice(0, 8);

        setSuggestions(matches);
        setShowSuggestions(matches.length > 0);
    };

    const selectPlatform = (platform) => {
        setSearchInput(platform.name);
        setShowSuggestions(false);
        setExcludeIds([]);
        setNoMoreCodes(false);
        setMissPlatformName(platform.name);
        searchPlatform({ platformId: platform.id, excludeIds: [] });
    };

    const searchPlatform = async ({ platformId, query, excludeIds: ids = excludeIds } = {}) => {
        setIsLoading(true);
        setNoMoreCodes(false);

        try {
            // Suspended codes, and codes this visitor has already reported, are
            // filtered out server-side, so whatever comes back is showable.
            const data = await fetchReferralMatch({ platformId, query, excludeIds: ids });
            setCurrentInviteCode(data.inviteCode);

            displayResult();
        } catch (error) {
            setCurrentInviteCode(null);
            setNoMoreCodes(true);
            setNoOtherCode(ids.length > 0);
            displayResult();
        } finally {
            setIsLoading(false);
        }
    };

    const randomSearch = () => {
        const query = searchInput.trim();
        setExcludeIds([]);
        setNoMoreCodes(false);
        setMissPlatformName(query);
        searchPlatform(query ? { query, excludeIds: [] } : { excludeIds: [] });
    };

    const displayResult = () => {
        setShowResult(true);

        setTimeout(() => {
            if (resultSectionRef.current) {
                resultSectionRef.current.scrollIntoView({
                    behavior: 'smooth',
                    block: 'center',
                });
            }
        }, 100);
    };

    const useCode = async () => {
        if (!currentInviteCode) return;

        // Recording is best-effort and never blocks copying or opening the
        // link. The server counts signed-in non-owners once per code;
        // anonymous visitors just get the normal behaviour. Not awaiting it
        // also keeps window.open/clipboard inside the click.
        sendReferralEvent({
            inviteCodeId: currentInviteCode.id,
            eventType: 'used',
        }).catch(() => {});

        try {
            if (currentInviteCode.referralUrl) {
                window.open(currentInviteCode.referralUrl, '_blank', 'noopener,noreferrer');
                showMessage(t('home.messages.linkOpened'), 'success');
                return;
            }

            if (currentInviteCode.code && navigator.clipboard) {
                await navigator.clipboard.writeText(currentInviteCode.code);
                showMessage(t('home.messages.codeCopied'), 'success');
                return;
            }

            showMessage(t('home.messages.thanksUse'), 'success');
        } catch (error) {
            showMessage(t('home.messages.actionFailed'), 'error');
        }
    };

    const getNextCode = () => {
        if (!currentInviteCode?.platformId) return;
        const newExcludeIds = [...excludeIds, currentInviteCode.id];
        setExcludeIds(newExcludeIds);
        setMissPlatformName(currentInviteCode.platformName);
        searchPlatform({ platformId: currentInviteCode.platformId, excludeIds: newExcludeIds });
    };

    // Step 1: ask for sign-in first, since reports are counted per account
    const openReportModal = () => {
        setReportReason('');
        setReportStep(isSignedIn ? 'confirm' : 'login');
    };

    // Step 2: move to reason input
    const handleReportConfirm = () => {
        setReportStep('reason');
    };

    // Step 3: submit report
    const handleReportSubmit = async () => {
        if (!currentInviteCode || isReporting) return;

        setIsReporting(true);

        let result;
        try {
            result = await reportInviteCode({
                inviteCodeId: currentInviteCode.id,
                reason: reportReason.trim(),
            });
        } catch {
            setIsReporting(false);
            showMessage(t('home.messages.actionFailed'), 'error');
            return;
        }

        setIsReporting(false);

        if (!result.ok) {
            if (result.status === 401) {
                setReportStep('login');
                return;
            }

            setReportStep(null);
            setReportReason('');

            if (result.data?.code === 'already_reported') {
                showMessage(t('home.messages.alreadyReported'), 'info');
            } else {
                showMessage(result.data?.message || t('home.messages.actionFailed'), 'error');
            }
            return;
        }

        setReportStep(null);
        setReportReason('');

        const threshold = result.data.threshold ?? reportThreshold;

        if (result.data.suspended) {
            showMessage(t('home.messages.reportedSuspended', { threshold }), 'info');
        } else {
            showMessage(
                t('home.messages.reportedCount', {
                    count: result.data.reportCount,
                    threshold,
                }),
                'info',
            );
        }

        // Move to the next code. This one is now excluded server-side too, but
        // keeping it in excludeIds avoids depending on read-after-write timing.
        const newExcludeIds = [...excludeIds, currentInviteCode.id];
        setExcludeIds(newExcludeIds);

        try {
            const data = await fetchReferralMatch({
                platformId: currentInviteCode.platformId,
                excludeIds: newExcludeIds,
            });
            setCurrentInviteCode(data.inviteCode);
            displayResult();
        } catch {
            setCurrentInviteCode(null);
            setNoMoreCodes(true);
            setNoOtherCode(true);
            setMissPlatformName(currentInviteCode.platformName);
            displayResult();
        }
    };

    const showMessage = (text, type) => {
        setMessage({ text, type });

        setTimeout(() => {
            setMessage({ text: '', type: '' });
        }, 4000);
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            randomSearch();
        }
    };

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (searchContainerRef.current && !searchContainerRef.current.contains(event.target)) {
                setShowSuggestions(false);
            }
        };

        document.addEventListener('click', handleClickOutside);
        return () => {
            document.removeEventListener('click', handleClickOutside);
        };
    }, []);

    return (
        <div>
            {showBanner && <HomeBanner slides={bannerSlides} siteStats={siteStats} />}

            <section className="search-section" aria-labelledby="home-search-title">
                <h1 className="search-title" id="home-search-title">{t('home.searchTitle')}</h1>

                <div className="search-container" role="search" ref={searchContainerRef}>
                    <input
                        type="text"
                        className="search-input"
                        aria-labelledby="home-search-title"
                        autoComplete="off"
                        value={searchInput}
                        onChange={(e) => handleSearchInput(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder={t('home.searchPlaceholder')}
                    />

                    <div className={`search-suggestions ${showSuggestions ? 'show' : ''}`}>
                        {suggestions.map((platform) => (
                            <div
                                key={platform.id}
                                className="suggestion-item"
                                onClick={() => selectPlatform(platform)}
                            >
                                {platform.name}
                                <span className="suggestion-category">
                                    {platform.codeCount > 0
                                        ? platform.categoryName
                                        : t('home.platformWanted')}
                                </span>
                            </div>
                        ))}
                    </div>

                    <button className="search-button" onClick={randomSearch} disabled={isLoading}>
                        {isLoading ? t('home.randomButtonLoading') : t('home.randomButton')}
                    </button>
                </div>

                <div className="popular-platforms">
                    <h3 className="platforms-title">{t('home.platformsTitle')}</h3>
                    <div className="platforms-grid">
                        {popularPlatforms.map((platform) => (
                            // Real href so crawlers reach the platform pages;
                            // a normal click still gets a code without leaving.
                            <a
                                href={`/p/${platform.slug}`}
                                key={platform.id}
                                className="platform-item"
                                onClick={(e) => {
                                    e.preventDefault();
                                    selectPlatform(platform);
                                }}
                            >
                                <div className="platform-icon">{getPlatformIcon(platform.name)}</div>
                                <span className="platform-name">{platform.name}</span>
                            </a>
                        ))}
                    </div>
                </div>
            </section>

            <section
                className={`result-section ${showResult && (currentInviteCode || noMoreCodes) ? 'show' : ''}`}
                ref={resultSectionRef}
            >
                {noMoreCodes && !currentInviteCode ? (
                    <p className="no-codes-message">
                        {noOtherCode && missPlatformName
                            ? t('home.noOtherCodes', { platform: missPlatformName })
                            : missPlatformName
                                ? t('home.noCodesForPlatform', { platform: missPlatformName })
                                : t('home.noCodesMessage')}
                    </p>
                ) : currentInviteCode ? (
                    <>
                        <p className="result-title">
                            {t('home.resultPrefix')} <strong>{currentInviteCode.platformName}</strong> {t('home.resultSuffix')}
                        </p>

                        {currentInviteCode.activityDescription && (
                            <p className="result-description">{currentInviteCode.activityDescription}</p>
                        )}

                        {currentInviteCode.possiblyClaimed && (
                            <div className="possibly-claimed-notice" role="note">
                                <strong>{t('home.possiblyClaimedTitle')}</strong>
                                <p>{t('home.possiblyClaimedNotice', { limit: currentInviteCode.useLimit })}</p>
                            </div>
                        )}

                        <div className={`invite-code ${currentInviteCode.referralUrl ? 'link-value' : ''}`}>
                            {getDisplayValue(currentInviteCode, t)}
                        </div>

                        <div className="result-meta">
                            <span>{currentInviteCode.categoryName}</span>
                            <span>{currentInviteCode.verificationStatus === 'unverified' ? t('home.unverified') : t('home.verified')}</span>
                        </div>

                        <div className="result-actions">
                            <button className="action-button btn-use" onClick={useCode}>
                                {currentInviteCode.referralUrl ? t('home.useCodeLink') : t('home.useCodeCopy')}
                            </button>
                            <button className="action-button btn-next" onClick={getNextCode}>
                                {t('home.next')}
                            </button>
                            <button className="action-button btn-report" onClick={openReportModal}>
                                {t('home.reportLine1')}<br />{t('home.reportLine2')}
                            </button>
                        </div>
                    </>
                ) : null}

                {message.text && (
                    <div className={`message ${message.type}`}>
                        {message.text}
                    </div>
                )}
            </section>

            {!showResult && message.text && (
                <div className={`message floating-message ${message.type}`}>
                    {message.text}
                </div>
            )}

            {/* Report Modal */}
            {reportStep && (
                <div className="report-modal-overlay" onClick={(e) => { if (e.target.classList.contains('report-modal-overlay')) setReportStep(null); }}>
                    <div className="report-modal">
                        {reportStep === 'login' && (
                            <>
                                <h3 className="report-modal-title">{t('home.report.loginTitle')}</h3>
                                <p className="report-modal-desc">{t('home.report.loginDesc')}</p>
                                <div className="report-modal-actions">
                                    <button className="report-btn-cancel" onClick={() => setReportStep(null)}>{t('home.report.cancel')}</button>
                                    <Link className="report-btn-login" href="/auth/login">{t('home.report.loginCta')}</Link>
                                </div>
                            </>
                        )}

                        {reportStep === 'confirm' && (
                            <>
                                <h3 className="report-modal-title">{t('home.report.confirmTitle')}</h3>
                                <p className="report-modal-desc">{t('home.report.confirmDesc', { threshold: reportThreshold ?? '' })}</p>
                                <div className="report-modal-actions">
                                    <button className="report-btn-cancel" onClick={() => setReportStep(null)}>{t('home.report.cancel')}</button>
                                    <button className="report-btn-confirm" onClick={handleReportConfirm}>{t('home.report.confirmReport')}</button>
                                </div>
                            </>
                        )}

                        {reportStep === 'reason' && (
                            <>
                                <h3 className="report-modal-title">{t('home.report.reasonTitle')}</h3>
                                <p className="report-modal-desc">{t('home.report.reasonDesc')}</p>
                                <textarea
                                    className="report-reason-input"
                                    value={reportReason}
                                    onChange={(e) => setReportReason(e.target.value)}
                                    placeholder={t('home.report.reasonPlaceholder')}
                                    rows={4}
                                />
                                <div className="report-modal-actions">
                                    <button className="report-btn-cancel" onClick={() => setReportStep(null)}>{t('home.report.cancel')}</button>
                                    <button className="report-btn-confirm" onClick={handleReportSubmit} disabled={isReporting}>
                                        {isReporting ? t('home.report.submitting') : t('home.report.submit')}
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
