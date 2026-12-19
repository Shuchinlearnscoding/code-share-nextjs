'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { authClient } from '@/lib/auth-client';
import { fetchReportThreshold } from '@/lib/referralApi';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import DemoTour from '../components/DemoTour';
import PlatformPicker from '../components/PlatformPicker';
import {
    validateInviteValue,
    VALIDATION_MESSAGES,
    looksLikeUrl,
    extractCodeFromUrl,
} from '@/lib/inviteCodeFormat';
import { parseUseLimit } from '@/lib/codeAvailability';
import { merchantIdForPlatform } from '@/lib/merchantLinks';
import { parseSharePaste } from '@/lib/sharePaste';
import './page.css';

export default function ManageCodePage() {
    const router = useRouter();
    const session = authClient.useSession();
    const { t } = useLanguage();
    const [tourTrigger, setTourTrigger] = useState(0);
    const [showModal, setShowModal] = useState(false);
    const [editingCodeId, setEditingCodeId] = useState(null);
    const [formData, setFormData] = useState({
        platform: '',
        campaignId: '',
        customPlatform: '',
        inviteCode: '',
        description: '',
        expiryDate: '',
        useLimit: ''
    });
    const [showCustomPlatform, setShowCustomPlatform] = useState(false);
    const [filterData, setFilterData] = useState({
        searchPlatform: '',
        filterStatus: '',
        sortBy: 'created_desc'
    });

    const [reportThreshold, setReportThreshold] = useState(null);
    const [inviteCodes, setInviteCodes] = useState([]);
    // showAlert() was called in ten places but never defined, so every call threw
    // a ReferenceError. On a successful add that threw before closeModal(), which
    // is why the modal stayed open and users pressed 新增 again (-> duplicates).
    const [alerts, setAlerts] = useState([]);
    // Submit errors belong inside the modal, not in a toast that fades away
    // while the user is still looking at the form.
    const [formError, setFormError] = useState(null);
    const [isSaving, setIsSaving] = useState(false);
    const [isLoadingCodes, setIsLoadingCodes] = useState(true);
    const [platforms, setPlatforms] = useState([]);
    const [campaignResult, setCampaignResult] = useState({
        productId: null,
        campaigns: null,
        hasCampaigns: false,
        error: false,
    });
    // Share-text paste helper. Only lives in this component's memory: the raw
    // text is cleared on apply/discard/close and is never sent or stored.
    const [pasteText, setPasteText] = useState('');
    const [pasteReview, setPasteReview] = useState(null); // parse result or null
    const [pasteError, setPasteError] = useState(null);
    const [pasteReward, setPasteReward] = useState('');

    useEffect(() => {
        if (!session.isPending && !session.data?.user) {
            router.replace('/auth/login');
        }
    }, [router, session.isPending, session.data?.user]);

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

    useEffect(() => {
        fetch('/api/referrals/platforms')
            .then((res) => (res.ok ? res.json() : { platforms: [] }))
            .then((data) => setPlatforms(data.platforms || []))
            .catch(() => setPlatforms([]));
    }, []);

    useEffect(() => {
        let cancelled = false;
        const productId = formData.platform;
        if (!productId || productId === 'other') {
            return undefined;
        }
        fetch(`/api/referrals/campaigns?productId=${encodeURIComponent(productId)}`)
            .then(async (res) => {
                if (!res.ok) throw new Error('failed to load campaigns');
                return res.json();
            })
            .then((data) => {
                if (!cancelled) {
                    setCampaignResult({
                        productId,
                        campaigns: data.campaigns || [],
                        hasCampaigns: Boolean(data.hasCampaigns),
                        error: false,
                    });
                }
            })
            .catch(() => {
                if (!cancelled) setCampaignResult({ productId, campaigns: null, error: true });
            });
        return () => {
            cancelled = true;
        };
    }, [formData.platform]);

    // Scroll lock belongs in an effect: assigning to document.body from an
    // event handler is what the react-hooks/immutability rule was flagging.
    useEffect(() => {
        if (!showModal) return undefined;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = '';
        };
    }, [showModal]);

    const selectedPlatform = platforms.find((p) => p.id === formData.platform) || null;
    const campaigns = campaignResult.productId === formData.platform ? campaignResult.campaigns || [] : [];
    const hasCampaigns = campaignResult.productId === formData.platform && campaignResult.hasCampaigns;
    const campaignLoading = Boolean(selectedPlatform && campaignResult.productId !== selectedPlatform.id);
    const campaignLoadError = Boolean(
        selectedPlatform && campaignResult.productId === selectedPlatform.id && campaignResult.error,
    );
    const selectedCampaign = campaigns.find((campaign) => campaign.id === formData.campaignId) || null;
    const acceptsUrl = selectedCampaign
        ? selectedCampaign.inputPolicy === 'url_only' || selectedCampaign.inputPolicy === 'either'
        : selectedPlatform
        ? selectedPlatform.acceptsReferralUrl || !selectedPlatform.acceptsPlainCode
        : true;
    const acceptsCode = selectedCampaign
        ? selectedCampaign.inputPolicy === 'code_only' || selectedCampaign.inputPolicy === 'either'
        : selectedPlatform
        ? selectedPlatform.acceptsPlainCode || !selectedPlatform.acceptsReferralUrl
        : true;

    // Known merchants keep their link whole; do not advertise a derived code.
    const isKnownMerchant = Boolean(merchantIdForPlatform(selectedPlatform));

    const codeFieldHint = (() => {
        if (selectedCampaign?.inputPolicy === 'code_only') return t('manageCode.modal.codeOnly');
        if (selectedCampaign?.inputPolicy === 'url_only') return t('manageCode.modal.urlOnly');
        if (!selectedPlatform) return t('manageCode.modal.codeHelp');
        if (selectedPlatform.codeHint) return selectedPlatform.codeHint;
        if (selectedPlatform.codeExample) {
            return t('manageCode.modal.codeExample', { example: selectedPlatform.codeExample });
        }
        if (!acceptsCode) return t('manageCode.modal.urlOnly');
        if (!acceptsUrl) return t('manageCode.modal.codeOnly');
        return t('manageCode.modal.codeOrUrl');
    })();

    const showAlert = (message, type = 'info') => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        setAlerts((prev) => [...prev, { id, message, type }]);
        setTimeout(() => {
            setAlerts((prev) => prev.filter((a) => a.id !== id));
        }, 4000);
    };

    const formatDaysCreated = (createdAt, now) => {
        if (!createdAt) return 0;
        const diffMs = now - new Date(createdAt).getTime();
        return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
    };

    // Based on unique users, not the legacy last_used_at, which also moved on
    // anonymous clicks and the owner's own clicks.
    const formatLastUniqueUser = (lastUniqueUserAt) => {
        if (!lastUniqueUserAt) return t('manageCode.info.noUniqueUsersYet');
        return new Date(lastUniqueUserAt).toLocaleDateString('zh-TW');
    };

    const withDisplayFields = (c) => ({
        ...c,
        daysCreated: formatDaysCreated(c.createdAt, Date.now()),
        lastUniqueUserDisplay: formatLastUniqueUser(c.lastUniqueUserAt),
    });

    const loadInviteCodes = async () => {
        try {
            const res = await fetch('/api/referrals/mine');
            if (!res.ok) throw new Error('failed to load');
            const data = await res.json();
            setInviteCodes((data.inviteCodes || []).map(withDisplayFields));
        } catch {
            showAlert(t('manageCode.alerts.loadError'), 'error');
        } finally {
            setIsLoadingCodes(false);
        }
    };

    // Fetching the user's codes when the session appears is exactly the
    // "subscribe to an external system" case the rule allows; the setState
    // happens in the fetch callback, not synchronously in the effect body.
    useEffect(() => {
        if (!session.data?.user) return;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        loadInviteCodes();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [session.data?.user]);

    // 'reported' is the status the server sets once enough distinct users have
    // reported a code; the UI has always called that state 'suspended'.
    const codes = inviteCodes.map((c) => ({
        id: c.id,
        platform: c.platform,
        code: c.code,
        status: c.status === 'reported' ? 'suspended' : c.status,
        uniqueUserCount: c.uniqueUserCount || 0,
        daysCreated: c.daysCreated,
        lastUniqueUser: c.lastUniqueUserDisplay,
        expiresAt: c.expiresAt,
        referralUrl: c.referralUrl || null,
        activityDescription: c.activityDescription || '',
        reportCount: c.reportCount || 0,
        reports: c.reports || [],
        useLimit: c.useLimit ?? null,
        exhaustedAt: c.exhaustedAt ?? null,
    }));

    // The three filter controls used to be bound to inputs and nothing else:
    // applyFilter() only showed a toast and the list never changed.
    const visibleCodes = (() => {
        const term = filterData.searchPlatform.trim().toLowerCase();

        const filtered = codes.filter((code) => {
            if (term && !`${code.platform} ${code.code || ''}`.toLowerCase().includes(term)) {
                return false;
            }
            if (!filterData.filterStatus) return true;
            if (filterData.filterStatus === 'reported') return code.status === 'suspended';
            return code.status === filterData.filterStatus;
        });

        const sorters = {
            created_desc: (a, b) => a.daysCreated - b.daysCreated,
            created_asc: (a, b) => b.daysCreated - a.daysCreated,
            usage_desc: (a, b) => b.uniqueUserCount - a.uniqueUserCount,
            usage_asc: (a, b) => a.uniqueUserCount - b.uniqueUserCount,
        };

        return [...filtered].sort(sorters[filterData.sortBy] || sorters.created_desc);
    })();

    const [expandedReports, setExpandedReports] = useState({});

    const toggleReports = (codeId) => {
        setExpandedReports((prev) => ({ ...prev, [codeId]: !prev[codeId] }));
    };

    // Handle form input changes
    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: value
        }));
    };

    // Handle filter input changes
    const handleFilterChange = (e) => {
        const { name, value } = e.target;
        setFilterData(prev => ({
            ...prev,
            [name]: value
        }));
    };

    // Handle platform selection
    const handlePlatformChange = (value) => {
        setFormData(prev => ({
            ...prev,
            platform: value,
            campaignId: '',
        }));
        setShowCustomPlatform(value === 'other');
        setFormError(null);
        // A review made for another platform no longer applies.
        setPasteReview(null);
        setPasteError(null);
    };

    const resetPaste = () => {
        setPasteText('');
        setPasteReview(null);
        setPasteError(null);
        setPasteReward('');
    };

    // Explicit button only: never on paste/typing, and never submits the form.
    const handleParsePaste = () => {
        setPasteReview(null);
        setPasteError(null);
        const result = parseSharePaste(pasteText, { platform: selectedPlatform, platforms });
        if (result.status !== 'ok') {
            setPasteError(result);
            return;
        }
        setPasteReward(result.rewardPreview || '');
        setPasteReview(result);
    };

    const reviewPlatform = pasteReview
        ? platforms.find((p) => p.id === (selectedPlatform?.id || pasteReview.platformId)) || null
        : null;

    const requestedPlatformName = reviewPlatform ? null : pasteReview?.suggestedPlatformName;

    const pasteWouldOverwrite = Boolean(
        pasteReview &&
            ((formData.inviteCode.trim() && formData.inviteCode.trim() !== pasteReview.value) ||
                (formData.description.trim() && pasteReward.trim() && formData.description.trim() !== pasteReward.trim()) ||
                (requestedPlatformName && formData.customPlatform.trim() && formData.customPlatform.trim() !== requestedPlatformName)),
    );

    // Deliberate action: copies the reviewed values into the ordinary form
    // fields, where they stay editable. Saving is still the form's own button.
    const applyPasteReview = () => {
        if (!pasteReview || (!reviewPlatform && !requestedPlatformName)) return;
        setFormData((prev) => ({
            ...prev,
            platform: reviewPlatform?.id || 'other',
            campaignId: '',
            customPlatform: requestedPlatformName || '',
            inviteCode: pasteReview.value,
            description: pasteReward.trim() || prev.description,
        }));
        setShowCustomPlatform(Boolean(requestedPlatformName));
        setFormError(null);
        resetPaste();
    };

    // Only trim surrounding whitespace. The old version upper-cased the value
    // and stripped everything outside [A-Z0-9], which destroyed case-sensitive
    // codes, codes containing - or _, and any pasted referral URL.
    const handleInviteCodeChange = (e) => {
        const value = e.target.value.replace(/^\s+/, '');
        setFormData(prev => ({
            ...prev,
            inviteCode: value
        }));
    };

    // Open add modal
    const openAddModal = () => {
        setEditingCodeId(null);
        setFormData({
            platform: '',
            campaignId: '',
            customPlatform: '',
            inviteCode: '',
            description: '',
            expiryDate: '',
            useLimit: ''
        });
        setFormError(null);
        setShowCustomPlatform(false);
        resetPaste();
        setShowModal(true);
    };

    // Open edit modal
    const editCode = (codeId) => {
        const target = codes.find((c) => c.id === codeId);
        if (!target) return;

        setEditingCodeId(codeId);
        setFormData({
            platform: target.platform,
            campaignId: '',
            customPlatform: '',
            inviteCode: target.referralUrl || target.code || '',
            description: target.activityDescription || '',
            expiryDate: target.expiresAt ? target.expiresAt.slice(0, 10) : '',
            useLimit: target.useLimit ? String(target.useLimit) : ''
        });
        setFormError(null);
        setShowCustomPlatform(false);
        resetPaste();
        setShowModal(true);
    };

    // Close modal
    const closeModal = () => {
        resetPaste();
        setShowModal(false);
        setFormError(null);
        setEditingCodeId(null);
        setShowCustomPlatform(false);
    };

    // Toggle code status
    const toggleCode = async (codeId) => {
        const code = codes.find(c => c.id === codeId);
        const isActive = code?.status === 'active';
        const confirmMsg = isActive ? t('manageCode.alerts.confirmDeactivate') : t('manageCode.alerts.confirmReactivate');

        if (!confirm(confirmMsg)) return;

        const nextStatus = isActive ? 'inactive' : 'active';
        try {
            const res = await fetch(`/api/referrals/mine/${codeId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: nextStatus }),
            });
            if (!res.ok) throw new Error('failed');
            const data = await res.json();
            setInviteCodes((prev) => prev.map((c) => (c.id === codeId ? withDisplayFields(data.inviteCode) : c)));
            showAlert(isActive ? t('manageCode.alerts.deactivated') : t('manageCode.alerts.reactivated'), 'success');
        } catch {
            showAlert(t('manageCode.alerts.actionError'), 'error');
        }
    };

    // Delete code
    const deleteCode = async (codeId) => {
        if (!confirm(t('manageCode.alerts.confirmDelete'))) return;

        try {
            const res = await fetch(`/api/referrals/mine/${codeId}`, { method: 'DELETE' });
            if (!res.ok) throw new Error('failed');
            setInviteCodes((prev) => prev.filter((c) => c.id !== codeId));
            showAlert(t('manageCode.alerts.deleted'), 'success');
        } catch {
            showAlert(t('manageCode.alerts.actionError'), 'error');
        }
    };

    // Filtering is live as you type; this button resets it.
    const resetFilter = () => {
        setFilterData({ searchPlatform: '', filterStatus: '', sortBy: 'created_desc' });
    };

    // Form submission
    const handleSubmit = async (e) => {
        e.preventDefault();
        if (isSaving) return;

        setIsSaving(true);
        setFormError(null);

        if (campaignLoadError) {
            setFormError('無法載入活動，請重新選擇產品或稍後再試');
            setIsSaving(false);
            return;
        }
        if (!editingCodeId && campaignLoading) {
            setFormError('活動資料載入中，請稍後再試');
            setIsSaving(false);
            return;
        }
        if (!editingCodeId && campaigns.length > 0 && !selectedCampaign) {
            setFormError('此產品目前有活動，請選擇正確的活動');
            setIsSaving(false);
            return;
        }
        if (!editingCodeId && hasCampaigns && campaigns.length === 0) {
            setFormError('此產品目前沒有開放中的活動，暫時無法新增');
            setIsSaving(false);
            return;
        }

        if (selectedPlatform) {
            const check = validateInviteValue(
                {
                    name: selectedPlatform.name,
                    slug: selectedPlatform.slug,
                    acceptsPlainCode: selectedCampaign
                        ? selectedCampaign.inputPolicy === 'code_only' || selectedCampaign.inputPolicy === 'either'
                        : selectedPlatform.acceptsPlainCode,
                    acceptsReferralUrl: selectedCampaign
                        ? selectedCampaign.inputPolicy === 'url_only' || selectedCampaign.inputPolicy === 'either'
                        : selectedPlatform.acceptsReferralUrl,
                    codePattern: selectedPlatform.codePattern,
                },
                formData.inviteCode,
            );

            if (check.error) {
                // Same module the API validates with; the server still decides.
                setFormError(
                    selectedPlatform.codeHint
                        ? `${VALIDATION_MESSAGES[check.error]}（${selectedPlatform.codeHint}）`
                        : VALIDATION_MESSAGES[check.error],
                );
                setIsSaving(false);
                return;
            }
        }

        const useLimit = parseUseLimit(formData.useLimit);
        if (useLimit.error) {
            setFormError(t('manageCode.useLimit.invalid'));
            setIsSaving(false);
            return;
        }

        const payload = {
            value: formData.inviteCode.trim(),
            expiresAt: formData.expiryDate || null,
            activityDescription: formData.description.trim() || null,
            useLimit: useLimit.value,
        };

        try {
            if (editingCodeId) {
                const res = await fetch(`/api/referrals/mine/${editingCodeId}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    setFormError(data.message || t('manageCode.alerts.actionError'));
                    return;
                }

                setInviteCodes((prev) =>
                    prev.map((c) => (c.id === editingCodeId ? withDisplayFields(data.inviteCode) : c)),
                );

                const target = codes.find((c) => c.id === editingCodeId);
                if (target?.status === 'suspended') {
                    await confirmStillValid(editingCodeId);
                }
                showAlert(t('manageCode.alerts.updatedSuccess'), 'success');
            } else {
                const isCustomPlatform = formData.platform === 'other';
                const res = await fetch('/api/referrals/mine', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        ...payload,
                        platformId: isCustomPlatform ? null : formData.platform,
                        platformName: isCustomPlatform ? formData.customPlatform.trim() : null,
                        campaignId: selectedCampaign?.id || null,
                    }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    setFormError(data.message || t('manageCode.alerts.actionError'));
                    return;
                }

                setInviteCodes((prev) => [withDisplayFields(data.inviteCode), ...prev]);
                showAlert(t('manageCode.alerts.addedSuccess'), 'success');
            }

            closeModal();
        } catch {
            setFormError(t('manageCode.alerts.actionError'));
        } finally {
            setIsSaving(false);
        }
    };

    // Handle modal click outside
    const handleModalClick = (e) => {
        if (e.target.classList.contains('modal-overlay')) {
            closeModal();
        }
    };

    // Handle ESC key
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                closeModal();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, []);

    const confirmStillValid = async (codeId) => {
        try {
            const res = await fetch(`/api/referrals/mine/${codeId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'reactivate' }),
            });
            if (!res.ok) throw new Error('failed');
            const data = await res.json();
            setInviteCodes((prev) =>
                prev.map((c) => (c.id === codeId ? withDisplayFields(data.inviteCode) : c)),
            );
            showAlert(t('manageCode.alerts.reactivated'), 'success');
        } catch {
            showAlert(t('manageCode.alerts.actionError'), 'error');
        }
    };

    // Only the owner can say a limited code is used up; visitors copying it
    // never mark it, because a copy is not a confirmed redemption.
    const setExhausted = async (codeId, exhausted) => {
        if (exhausted && !confirm(t('manageCode.useLimit.confirmMarkExhausted'))) return;

        try {
            const res = await fetch(`/api/referrals/mine/${codeId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: exhausted ? 'markExhausted' : 'unmarkExhausted' }),
            });
            if (!res.ok) throw new Error('failed');
            const data = await res.json();
            setInviteCodes((prev) =>
                prev.map((c) => (c.id === codeId ? withDisplayFields(data.inviteCode) : c)),
            );
            showAlert(
                exhausted ? t('manageCode.useLimit.markedExhausted') : t('manageCode.useLimit.unmarkedExhausted'),
                'success',
            );
        } catch {
            showAlert(t('manageCode.alerts.actionError'), 'error');
        }
    };

    // Get status class
    const getStatusClass = (status) => {
        switch (status) {
            case 'active': return 'status-active';
            case 'inactive': return 'status-inactive';
            case 'reported': return 'status-reported';
            case 'suspended': return 'status-reported';
            default: return '';
        }
    };

    // Get status text
    const getStatusText = (status) => {
        switch (status) {
            case 'active': return t('manageCode.status.active');
            case 'inactive': return t('manageCode.status.inactive');
            case 'reported': return t('manageCode.status.reported');
            case 'suspended': return t('manageCode.status.suspended');
            default: return '';
        }
    };

    if (session.isPending || !session.data?.user) return null;

    return (
        <div className="manage-container">
            <DemoTour trigger={tourTrigger} codeCount={visibleCodes.length} />

            {alerts.length > 0 && (
                <div className="alert-stack" role="status" aria-live="polite">
                    {alerts.map((alert) => (
                        <div key={alert.id} className={`alert-toast alert-${alert.type}`}>
                            {alert.message}
                        </div>
                    ))}
                </div>
            )}

            {/* 頁面標題 */}
            <div className="manage-header">
                <h1 className="manage-title">{t('manageCode.title')}</h1>
                <div className="manage-header-actions">
                    <button className="tutorial-mode-btn" onClick={() => setTourTrigger((n) => n + 1)}>
                        {t('manageCode.tutorialMode')}
                    </button>
                    <button className="add-code-btn" data-tour="add-code" onClick={openAddModal}>
                        {t('manageCode.addCode')}
                    </button>
                </div>
            </div>

            {/* 統計摘要 */}
            <div className="stats-summary" data-tour="stats">
                <div className="stats-grid">
                    <div className="stat-item">
                        <div className="stat-number">{codes.length}</div>
                        <div className="stat-label">{t('manageCode.stats.total')}</div>
                    </div>
                    <div className="stat-item">
                        <div className="stat-number">{codes.filter(c => c.status === 'active').length}</div>
                        <div className="stat-label">{t('manageCode.stats.active')}</div>
                    </div>
                    <div className="stat-item">
                        <div className="stat-number">{codes.reduce((sum, c) => sum + c.uniqueUserCount, 0)}</div>
                        <div className="stat-label" title={t('manageCode.uniqueUsersHelp')}>
                            {t('manageCode.stats.totalUniqueUsers')}
                        </div>
                    </div>
                    <div className="stat-item">
                        <div className="stat-number">{codes.filter(c => c.reportCount > 0).length}</div>
                        <div className="stat-label">{t('manageCode.stats.reported')}</div>
                    </div>
                    <div className="stat-item">
                        <div className="stat-number">{codes.filter(c => c.status === 'suspended').length}</div>
                        <div className="stat-label">{t('manageCode.stats.suspended')}</div>
                    </div>
                </div>
                <p className="stats-note">{t('manageCode.uniqueUsersHelp')}</p>
            </div>

            {/* 警告提示 */}
            <div className="warning-box">
                <div className="warning-icon">⚠️</div>
                <div className="warning-content">
                    <div className="warning-title">{t('manageCode.warningTitle')}</div>
                    <div className="warning-text">
                        {t('manageCode.warningLines').map((line, i) => (
                            <span key={i}>• {line}<br /></span>
                        ))}
                    </div>
                </div>
            </div>

            {/* 篩選和搜尋 */}
            <div className="filter-section">
                <div className="filter-controls">
                    <div className="filter-group">
                        <label className="filter-label">{t('manageCode.filter.searchLabel')}</label>
                        <input
                            type="text"
                            className="filter-input"
                            name="searchPlatform"
                            value={filterData.searchPlatform}
                            onChange={handleFilterChange}
                            placeholder={t('manageCode.filter.searchPlaceholder')}
                        />
                    </div>
                    <div className="filter-group">
                        <label className="filter-label">{t('manageCode.filter.statusLabel')}</label>
                        <select
                            className="filter-select"
                            name="filterStatus"
                            value={filterData.filterStatus}
                            onChange={handleFilterChange}
                        >
                            <option value="">{t('manageCode.filter.statusAll')}</option>
                            <option value="active">{t('manageCode.filter.statusActive')}</option>
                            <option value="inactive">{t('manageCode.filter.statusInactive')}</option>
                            <option value="reported">{t('manageCode.filter.statusReported')}</option>
                        </select>
                    </div>
                    <div className="filter-group">
                        <label className="filter-label">{t('manageCode.filter.sortLabel')}</label>
                        <select
                            className="filter-select"
                            name="sortBy"
                            value={filterData.sortBy}
                            onChange={handleFilterChange}
                        >
                            <option value="created_desc">{t('manageCode.filter.sortCreatedDesc')}</option>
                            <option value="created_asc">{t('manageCode.filter.sortCreatedAsc')}</option>
                            <option value="usage_desc">{t('manageCode.filter.sortUsageDesc')}</option>
                            <option value="usage_asc">{t('manageCode.filter.sortUsageAsc')}</option>
                        </select>
                    </div>
                    <div className="filter-group">
                        <button className="filter-btn" onClick={resetFilter}>{t('manageCode.filter.reset')}</button>
                    </div>
                </div>
            </div>

            {/* 邀請碼列表 */}
            <div className="codes-list" data-tour="codes-list">
                {isLoadingCodes && (
                    <div className="empty-state">{t('manageCode.loading')}</div>
                )}
                {!isLoadingCodes && codes.length === 0 && (
                    <div className="empty-state">{t('manageCode.emptyState')}</div>
                )}
                {!isLoadingCodes && codes.length > 0 && visibleCodes.length === 0 && (
                    <div className="empty-state">{t('manageCode.filter.noMatch')}</div>
                )}
                {visibleCodes.map((code) => (
                    <div key={code.id} className={`code-card ${code.status === 'inactive' ? 'inactive' : ''} ${code.status === 'reported' ? 'reported' : ''} ${code.status === 'suspended' ? 'reported' : ''}`}>
                        <div className="code-header">
                            <div className="code-platform">{code.platform}</div>
                            <div className={`code-status ${getStatusClass(code.status)}`}>
                                {getStatusText(code.status)}
                            </div>
                        </div>

                        {code.status === 'suspended' && (
                            <div className="suspended-notice">
                                {t('manageCode.suspendedNotice', { count: code.reportCount })}
                            </div>
                        )}

                        <div className={`code-value ${code.referralUrl ? 'code-value-url' : ''}`}>
                            {code.referralUrl || code.code}
                        </div>

                        {code.activityDescription && (
                            <div className="code-activity">{code.activityDescription}</div>
                        )}

                        {(code.useLimit || code.exhaustedAt) && (
                            <div className="code-use-limit">
                                {code.useLimit && (
                                    <span className="use-limit-badge">
                                        {t('manageCode.useLimit.badge', { limit: code.useLimit })}
                                    </span>
                                )}
                                {code.exhaustedAt && (
                                    <span className="use-limit-badge exhausted">
                                        {t('manageCode.useLimit.exhaustedBadge')}
                                    </span>
                                )}
                                {code.exhaustedAt && (
                                    <div className="use-limit-notice">{t('manageCode.useLimit.exhaustedNotice')}</div>
                                )}
                            </div>
                        )}

                        <div className="code-info">
                            <div className="info-item">
                                <div className="info-number">{code.uniqueUserCount}</div>
                                <div className="info-label" title={t('manageCode.uniqueUsersHelp')}>
                                    {t('manageCode.info.uniqueUsers')}
                                </div>
                            </div>
                            <div className="info-item">
                                <div className="info-number" style={{ color: reportThreshold && code.reportCount >= reportThreshold ? '#dc3545' : code.reportCount > 0 ? '#f08030' : undefined }}>
                                    {code.reportCount}
                                </div>
                                <div className="info-label">{t('manageCode.info.reportCount')}</div>
                            </div>
                            <div className="info-item">
                                <div className="info-number">{code.daysCreated}</div>
                                <div className="info-label">{t('manageCode.info.daysCreated')}</div>
                            </div>
                            <div className="info-item">
                                <div className="info-number">{code.lastUniqueUser}</div>
                                <div className="info-label">{t('manageCode.info.lastUniqueUser')}</div>
                            </div>
                        </div>

                        {code.reports.length > 0 && (
                            <div className="report-section">
                                <button className="report-toggle-btn" onClick={() => toggleReports(code.id)}>
                                    {expandedReports[code.id] ? '▲' : '▼'} {t('manageCode.alerts.viewReports', { count: code.reports.length })}
                                </button>
                                {expandedReports[code.id] && (
                                    <div className="report-list">
                                        {code.reports.map((r, i) => (
                                            <div key={i} className="report-item">
                                                <span className="report-time">{new Date(r.reportedAt).toLocaleDateString('zh-TW')}</span>
                                                <span className="report-reason">{r.reason || t('manageCode.alerts.noReportReason')}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="code-actions" data-tour="actions">
                            <button className="action-btn btn-edit" onClick={() => editCode(code.id)}>
                                {t('manageCode.actions.edit')}
                            </button>
                            {code.status === 'suspended' ? (
                                <button className="action-btn btn-toggle" onClick={() => confirmStillValid(code.id)}>
                                    {t('manageCode.actions.confirmValid')}
                                </button>
                            ) : (
                                <button
                                    className={`action-btn btn-toggle ${code.status === 'active' ? 'deactivate' : ''}`}
                                    onClick={() => toggleCode(code.id)}
                                >
                                    {code.status === 'active' ? t('manageCode.actions.deactivate') : t('manageCode.actions.reactivate')}
                                </button>
                            )}
                            {(code.useLimit || code.exhaustedAt) && (
                                <button className="action-btn btn-toggle" onClick={() => setExhausted(code.id, !code.exhaustedAt)}>
                                    {code.exhaustedAt
                                        ? t('manageCode.useLimit.unmarkExhausted')
                                        : t('manageCode.useLimit.markExhausted')}
                                </button>
                            )}
                            <button className="action-btn btn-delete" onClick={() => deleteCode(code.id)}>
                                {t('manageCode.actions.delete')}
                            </button>
                        </div>
                    </div>
                ))}
            </div>

            {/* 新增/編輯邀請碼彈窗 */}
            <div className={`modal-overlay ${showModal ? 'show' : ''}`} onClick={handleModalClick}>
                <div className="modal-content">
                    <div className="modal-header">
                        <h2 className="modal-title">
                            {editingCodeId ? t('manageCode.modal.editTitle') : t('manageCode.modal.addTitle')}
                        </h2>
                        <button className="close-btn" onClick={closeModal}>&times;</button>
                    </div>

                    <form className="modal-form" onSubmit={handleSubmit}>

                        {!editingCodeId && (
                            <div className="form-group paste-box" data-testid="share-paste">
                                <label className="form-label" htmlFor="sharePaste">{t('manageCode.paste.label')}</label>
                                <textarea
                                    id="sharePaste"
                                    className="form-input"
                                    rows="3"
                                    value={pasteText}
                                    onChange={(e) => {
                                        setPasteText(e.target.value);
                                        setPasteReview(null);
                                        setPasteError(null);
                                    }}
                                    placeholder={t('manageCode.paste.placeholder')}
                                    aria-describedby="sharePasteHelp"
                                    autoComplete="off"
                                    autoCapitalize="none"
                                    autoCorrect="off"
                                    spellCheck={false}
                                    enterKeyHint="enter"
                                />
                                <div className="form-help" id="sharePasteHelp">{t('manageCode.paste.help')}</div>
                                <div className="paste-actions">
                                    <button
                                        type="button"
                                        className="btn btn-secondary"
                                        onClick={handleParsePaste}
                                        disabled={!pasteText.trim()}
                                    >
                                        {t('manageCode.paste.parse')}
                                    </button>
                                    {pasteText && (
                                        <button type="button" className="btn btn-secondary" onClick={resetPaste}>
                                            {t('manageCode.paste.clear')}
                                        </button>
                                    )}
                                </div>

                                <div role="status" aria-live="polite">
                                    {pasteError && (
                                        <div className="form-error">
                                            {t(`manageCode.paste.errors.${pasteError.error}`)}
                                            {pasteError.detail && VALIDATION_MESSAGES[pasteError.detail]
                                                ? `（${VALIDATION_MESSAGES[pasteError.detail]}）`
                                                : ''}
                                        </div>
                                    )}

                                    {pasteReview && (
                                        <div className="paste-review">
                                            <div className="paste-review-title">{t('manageCode.paste.reviewTitle')}</div>
                                            <div className="form-help">{t('manageCode.paste.reviewHelp')}</div>

                                            <div className="paste-field-label">{t('manageCode.paste.platformLabel')}</div>
                                            {reviewPlatform ? (
                                                <div className="form-help form-help-ok">
                                                    {selectedPlatform
                                                        ? reviewPlatform.name
                                                        : t('manageCode.paste.platformWillBeSet', { platform: reviewPlatform.name })}
                                                </div>
                                            ) : requestedPlatformName ? (
                                                <div className="form-help">{t('manageCode.paste.platformRequest', { platform: requestedPlatformName })}</div>
                                            ) : (
                                                <div className="form-help">{t('manageCode.paste.platformChoose')}</div>
                                            )}

                                            <div className="paste-field-label">
                                                {pasteReview.kind === 'code'
                                                    ? t('manageCode.paste.codeLabel')
                                                    : t('manageCode.paste.linkLabel')}
                                            </div>
                                            <div className="paste-value">{pasteReview.value}</div>

                                            {pasteReview.codePreview && (
                                                <>
                                                    <div className="paste-field-label">{t('manageCode.paste.codePreviewLabel')}</div>
                                                    <div className="paste-value">{pasteReview.codePreview}</div>
                                                    <div className="form-help">{t('manageCode.paste.codePreviewNote')}</div>
                                                </>
                                            )}

                                            {pasteReview.kind === 'link' && (pasteReview.merchantId === 'klook' || pasteReview.merchantId === 'shopBack') && (
                                                <>
                                                    <label className="paste-field-label" htmlFor="pasteReward">
                                                        {t('manageCode.paste.rewardLabel')}
                                                    </label>
                                                    <textarea
                                                        id="pasteReward"
                                                        className="form-input"
                                                        rows="3"
                                                        value={pasteReward}
                                                        onChange={(e) => setPasteReward(e.target.value)}
                                                    />
                                                    <div className="form-help">{t('manageCode.paste.rewardNote')}</div>
                                                </>
                                            )}

                                            {pasteWouldOverwrite && (
                                                <div className="form-error">{t('manageCode.paste.overwriteWarn')}</div>
                                            )}

                                            <div className="paste-actions">
                                                <button
                                                    type="button"
                                                    className="btn btn-primary"
                                                    onClick={applyPasteReview}
                                                    disabled={!reviewPlatform && !requestedPlatformName}
                                                >
                                                    {pasteWouldOverwrite
                                                        ? t('manageCode.paste.applyOverwrite')
                                                        : t('manageCode.paste.apply')}
                                                </button>
                                                <button type="button" className="btn btn-secondary" onClick={resetPaste}>
                                                    {t('manageCode.paste.discard')}
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {editingCodeId ? (
                            /* 編輯模式：平台固定不可更改 */
                            <div className="form-group">
                                <label className="form-label">{t('manageCode.modal.platformLabel')}</label>
                                <div className="form-static">{formData.platform}</div>
                            </div>
                        ) : (
                            /* 新增模式：可選擇平台 */
                            <>
                                <div className="form-group">
                                    <label className="form-label" htmlFor="platform">{t('manageCode.modal.platformRequired')}</label>
                                    <PlatformPicker
                                        platforms={platforms}
                                        value={formData.platform}
                                        onChange={handlePlatformChange}
                                        t={t}
                                    />
                                    <div className="form-help">{t('manageCode.modal.platformHelp')}</div>
                                </div>

                                {selectedPlatform?.brandName && (
                                    <div className="form-help">
                                        {selectedPlatform.brandName}
                                        {selectedPlatform.productType === 'credit_card' ? ' · 信用卡'
                                            : selectedPlatform.productType === 'bank_account' ? ' · 銀行帳戶' : ''}
                                        {selectedPlatform.brandDisplayName ? ` · ${selectedPlatform.brandDisplayName}` : ''}
                                    </div>
                                )}

                                {selectedPlatform && campaignLoading && (
                                    <div className="form-help">正在載入此產品的活動…</div>
                                )}
                                {selectedPlatform && campaignLoadError && (
                                    <div className="form-help form-help-error">無法載入活動，請重新載入頁面後再試。</div>
                                )}
                                {selectedPlatform && hasCampaigns && campaigns.length === 0 && !campaignLoading && !campaignLoadError && (
                                    <div className="form-help form-help-error">此產品目前沒有開放中的活動，暫時無法新增。</div>
                                )}
                                {selectedPlatform && !campaignLoading && !campaignLoadError && campaigns.length > 0 && (
                                    <div className="form-group">
                                        <label className="form-label" htmlFor="campaignId">活動（必選）</label>
                                        <select
                                            id="campaignId"
                                            className="form-select"
                                            name="campaignId"
                                            value={formData.campaignId}
                                            onChange={handleInputChange}
                                            required
                                        >
                                            <option value="">選擇此產品的活動</option>
                                            {campaigns.map((campaign) => (
                                                <option key={campaign.id} value={campaign.id}>
                                                    {campaign.name}{campaign.reward ? ` · ${campaign.reward}` : ''}
                                                </option>
                                            ))}
                                        </select>
                                        {selectedCampaign?.reward && (
                                            <div className="form-help">活動資訊：{selectedCampaign.reward}</div>
                                        )}
                                        {selectedCampaign && (
                                            <div className="form-help">
                                                {selectedCampaign.inputPolicy === 'code_only' ? '僅收邀請碼'
                                                    : selectedCampaign.inputPolicy === 'url_only' ? '僅收推薦網址'
                                                        : '邀請碼或推薦網址皆可'}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {showCustomPlatform && (
                                    <div className="form-group">
                                        <label className="form-label" htmlFor="customPlatform">{t('manageCode.modal.customPlatformLabel')}</label>
                                        <input
                                            type="text"
                                            className="form-input"
                                            name="customPlatform"
                                            value={formData.customPlatform}
                                            onChange={handleInputChange}
                                            placeholder={t('manageCode.modal.customPlatformPlaceholder')}
                                            required={showCustomPlatform}
                                        />
                                        <div className="form-help">{t('manageCode.modal.customPlatformHelp')}</div>
                                    </div>
                                )}
                            </>
                        )}

                        <div className="form-group">
                            <label className="form-label" htmlFor="inviteCode">
                                {acceptsCode ? t('manageCode.modal.codeLabel') : t('manageCode.modal.urlLabel')}
                            </label>
                            <input
                                type="text"
                                id="inviteCode"
                                className="form-input"
                                name="inviteCode"
                                value={formData.inviteCode}
                                onChange={handleInviteCodeChange}
                                inputMode={acceptsCode ? 'text' : 'url'}
                                autoComplete="off"
                                autoCapitalize="none"
                                autoCorrect="off"
                                spellCheck={false}
                                enterKeyHint="next"
                                placeholder={
                                    acceptsCode
                                        ? t('manageCode.modal.codePlaceholder')
                                        : t('manageCode.modal.urlPlaceholder')
                                }
                                required
                            />
                            <div className="form-help">{codeFieldHint}</div>
                            {looksLikeUrl(formData.inviteCode) && acceptsUrl && (
                                <div className="form-help form-help-ok">
                                    {t('manageCode.modal.urlDetected')}
                                    {!isKnownMerchant && extractCodeFromUrl(formData.inviteCode) && (
                                        <> · {t('manageCode.modal.codeDetected', {
                                            code: extractCodeFromUrl(formData.inviteCode),
                                        })}</>
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="form-group">
                            <label className="form-label" htmlFor="description">{t('manageCode.modal.descLabel')}</label>
                            <textarea
                                className="form-input"
                                name="description"
                                value={formData.description}
                                onChange={handleInputChange}
                                rows="3"
                                placeholder={t('manageCode.modal.descPlaceholder')}
                            />
                        </div>

                        <div className="form-group">
                            <label className="form-label" htmlFor="expiryDate">{t('manageCode.modal.expiryLabel')}</label>
                            <input
                                type="date"
                                className="form-input"
                                name="expiryDate"
                                value={formData.expiryDate}
                                onChange={handleInputChange}
                            />
                            <div className="form-help">{t('manageCode.modal.expiryHelp')}</div>
                        </div>

                        <div className="form-group">
                            <label className="form-label" htmlFor="useLimit">{t('manageCode.useLimit.label')}</label>
                            <input
                                type="number"
                                className="form-input"
                                id="useLimit"
                                name="useLimit"
                                min="1"
                                max="1000"
                                step="1"
                                value={formData.useLimit}
                                onChange={handleInputChange}
                                placeholder={t('manageCode.useLimit.placeholder')}
                            />
                            <div className="form-help">{t('manageCode.useLimit.help')}</div>
                        </div>

                        {formError && (
                            <div className="form-error" role="alert">{formError}</div>
                        )}

                        <div className="form-buttons">
                            <button type="button" className="btn btn-secondary" onClick={closeModal} disabled={isSaving}>
                                {t('manageCode.modal.cancel')}
                            </button>
                            <button type="submit" className="btn btn-primary" disabled={isSaving}>
                                {isSaving
                                    ? t('manageCode.modal.saving')
                                    : editingCodeId
                                        ? t('manageCode.modal.submitEdit')
                                        : t('manageCode.modal.submitAdd')}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
