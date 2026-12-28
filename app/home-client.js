'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    fetchReferralMatch,
    reportInviteCode,
    sendReferralEvent,
} from '@/lib/referralApi';
import { authClient } from '@/lib/auth-client';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { findBrandForQuery } from '@/lib/brandPages';
import { findPlatformForQuery, platformPath } from '@/lib/platformSearch';
import { filterPlatformsByCategory, resolveCategorySelection } from '@/lib/categoryFilter';
import { reportOutcome } from '@/lib/reportOutcome';
import HomeBanner from './components/HomeBanner';
import ReportModal, { useReportThreshold } from './components/ReportModal';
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

export default function HomeClient({ initialPlatforms = [], categoryOptions = [], showBanner = false, bannerSlides = [], siteStats = null, brandHubs = [] }) {
    const { t } = useLanguage();
    const router = useRouter();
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
    const reportThreshold = useReportThreshold();

    const searchContainerRef = useRef(null);
    const resultSectionRef = useRef(null);

    // Only platforms that actually have a code. The old fallback to
    // platforms.slice(0, 8) meant 7 of the 8 tiles led to "找不到".
    const popularPlatforms = useMemo(
        () => platforms.filter((platform) => platform.codeCount > 0).slice(0, 8),
        [platforms],
    );

    // Category filter: narrows the platforms already on the page by stable
    // category id. Choosing one only filters what is listed; it never fetches
    // or hands out a code. '' means all.
    const [categoryId, setCategoryId] = useState('');
    const activeCategoryId = resolveCategorySelection(categoryOptions, categoryId);
    const categoryPlatforms = useMemo(
        () => (activeCategoryId ? filterPlatformsByCategory(platforms, activeCategoryId) : []),
        [platforms, activeCategoryId],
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
        const matches = filterPlatformsByCategory(platforms, activeCategoryId)
            .filter((platform) => platform.name.toLowerCase().includes(searchTerm))
            .sort((a, b) => (b.codeCount > 0 ? 1 : 0) - (a.codeCount > 0 ? 1 : 0))
            .slice(0, 8);

        setSuggestions(matches);
        setShowSuggestions(matches.length > 0);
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
        if (activeCategoryId && query) {
            setShowSuggestions(false);
            const match = findPlatformForQuery(categoryPlatforms, query);
            if (match) {
                router.push(platformPath(match.slug));
            } else {
                showMessage(t('home.categoryNoMatches'), 'error');
            }
            return;
        }
        // A brand's exact name goes to its overview page, before any single
        // platform under that brand can claim the query.
        const hub = query ? findBrandForQuery(brandHubs, query) : null;
        if (hub) {
            setShowSuggestions(false);
            router.push(hub.path);
            return;
        }
        // A query that clearly names one platform goes to that platform's
        // page; anything else keeps the query search below.
        const match = query ? findPlatformForQuery(platforms, query) : null;
        if (match) {
            setShowSuggestions(false);
            router.push(platformPath(match.slug));
            return;
        }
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

        const outcome = reportOutcome(result, reportThreshold);
        if (outcome.step) {
            setReportStep(outcome.step);
            return;
        }

        setReportStep(null);
        setReportReason('');
        showMessage(outcome.text || t(outcome.key, outcome.params), outcome.type);
        if (!outcome.reported) return;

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

            <nav className="home-entry-switcher" aria-label={t('home.entrySwitcherLabel')}>
                <Link href="/" className="home-entry-switcher__link home-entry-switcher__link--active" aria-current="page">
                    {t('home.entryInviteCodes')}
                </Link>
                <Link href="/promos" className="home-entry-switcher__link">
                    {t('home.entryPromoCodes')}
                </Link>
            </nav>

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
                            <Link
                                href={platformPath(platform.slug)}
                                key={platform.id}
                                className="suggestion-item"
                                onClick={() => setShowSuggestions(false)}
                            >
                                {platform.name}
                                <span className="suggestion-category">
                                    {platform.codeCount > 0
                                        ? platform.categoryName
                                        : t('home.platformWanted')}
                                </span>
                            </Link>
                        ))}
                    </div>

                    <button className="search-button" onClick={randomSearch} disabled={isLoading}>
                        {isLoading ? t('home.randomButtonLoading') : t('home.randomButton')}
                    </button>
                </div>

                {categoryOptions.length > 0 && (
                    <div className="category-filter" role="group" aria-label={t('home.categoryFilterLabel')}>
                        <button
                            type="button"
                            className={`category-chip ${activeCategoryId === '' ? 'active' : ''}`}
                            aria-pressed={activeCategoryId === ''}
                            onClick={() => { setCategoryId(''); setShowSuggestions(false); }}
                        >
                            {t('home.categoryAll')}
                        </button>
                        {categoryOptions.map((option) => (
                            <button
                                type="button"
                                key={option.id}
                                className={`category-chip ${activeCategoryId === option.id ? 'active' : ''}`}
                                aria-pressed={activeCategoryId === option.id}
                                onClick={() => { setCategoryId(option.id); setShowSuggestions(false); }}
                            >
                                {option.name}
                            </button>
                        ))}
                    </div>
                )}

                <div className="popular-platforms">
                    <h3 className="platforms-title">
                        {activeCategoryId
                            ? categoryOptions.find((option) => option.id === activeCategoryId)?.name
                            : t('home.platformsTitle')}
                    </h3>
                    {activeCategoryId && categoryPlatforms.length === 0 && (
                        <p className="category-empty">{t('home.categoryNoMatches')}</p>
                    )}
                    <div className="platforms-grid">
                        {(activeCategoryId ? categoryPlatforms : popularPlatforms).map((platform) => (
                            // A real link to the platform page, for clicks and
                            // crawlers alike; the page hands out the code.
                            <Link
                                href={platformPath(platform.slug)}
                                key={platform.id}
                                className="platform-item"
                            >
                                <div className="platform-icon">{getPlatformIcon(platform.name)}</div>
                                <span className="platform-name">{platform.name}</span>
                            </Link>
                        ))}
                    </div>
                </div>

                {brandHubs.length > 0 && (
                    <nav className="brand-hub-links" aria-labelledby="home-brand-hubs-title">
                        <h2 className="brand-hub-links-title" id="home-brand-hubs-title">{t('home.brandHubsTitle')}</h2>
                        <ul>
                            {brandHubs.map((hub) => (
                                <li key={hub.key}>
                                    <Link href={hub.path}>{hub.linkText}</Link>
                                </li>
                            ))}
                        </ul>
                    </nav>
                )}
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
            <ReportModal
                step={reportStep}
                reason={reportReason}
                onReasonChange={setReportReason}
                threshold={reportThreshold}
                isReporting={isReporting}
                onClose={() => setReportStep(null)}
                onConfirm={handleReportConfirm}
                onSubmit={handleReportSubmit}
            />
        </div>
    );
}
