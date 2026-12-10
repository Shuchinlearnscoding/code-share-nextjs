'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authClient } from '@/lib/auth-client';
import { fetchUserReferralStats } from '@/lib/referralApi';
import './page.css';

// Better Auth returns the provider under `providerId`; older payloads use `provider`.
function providerIdOf(account) {
    return account.providerId ?? account.provider;
}

function statValue(value) {
    return typeof value === 'number' ? value : '–';
}

function ProfileEditContent() {
    const router = useRouter();
    const session = authClient.useSession();
    const user = session.data?.user;
    const [formData, setFormData] = useState({
        email: user?.email || '',
        nickname: '',
        phone: '',
        birthday: '',
        gender: '',
        bio: '',
        emailNotification: true,
        reportNotification: true,
        weeklyReport: false,
        marketingEmail: false,
        showStats: true
    });
    // Until the saved profile has loaded the form must not be submitted, or a
    // blank state would overwrite real values.
    const [profileLoaded, setProfileLoaded] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    const [stats, setStats] = useState(null);
    const [linkedProviders, setLinkedProviders] = useState(null);
    const [linkingProvider, setLinkingProvider] = useState(null);

    const [alert, setAlert] = useState({ message: '', type: '' });

    useEffect(() => {
        if (!session.isPending && !user) {
            router.replace('/auth/login');
        }
    }, [router, session.isPending, user]);

    useEffect(() => {
        if (!user) return;
        let cancelled = false;

        fetch('/api/profile')
            .then((res) => (res.ok ? res.json() : Promise.reject(res)))
            .then(({ profile, email }) => {
                if (cancelled) return;
                setFormData((prev) => ({ ...prev, ...profile, email: email || prev.email }));
                setProfileLoaded(true);
            })
            .catch(() => {
                if (cancelled) return;
                // Still let the member edit; saving will report its own error.
                setFormData((prev) => ({
                    ...prev,
                    email: user.email || '',
                    nickname: prev.nickname || user.name || '',
                }));
                setProfileLoaded(true);
            });

        return () => {
            cancelled = true;
        };
    }, [user]);

    useEffect(() => {
        if (!user) return;
        let cancelled = false;

        fetchUserReferralStats()
            .then(({ stats: userStats }) => {
                if (!cancelled) setStats(userStats);
            })
            .catch(() => {
                if (!cancelled) setStats(null);
            });

        return () => {
            cancelled = true;
        };
    }, [user]);

    useEffect(() => {
        if (!user) return;
        let cancelled = false;

        authClient
            .listAccounts()
            .then(({ data }) => {
                if (cancelled) return;
                setLinkedProviders(data ? data.map(providerIdOf) : null);
            })
            .catch(() => {
                if (!cancelled) setLinkedProviders(null);
            });

        return () => {
            cancelled = true;
        };
    }, [user]);

    if (session.isPending || !user) {
        return null;
    }

    // Handle form input changes
    const handleInputChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value
        }));
    };

    // Handle nickname validation
    const handleNicknameChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: value
        }));
        
        // Real-time validation
        const input = e.target;
        if (value.trim().length < 2) {
            input.style.borderColor = '#dc3545';
        } else {
            input.style.borderColor = '#28a745';
        }
    };

    // Handle phone validation
    const handlePhoneChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: value
        }));
        
        // Real-time validation
        const input = e.target;
        const phoneRegex = /^09\d{8}$/;
        if (value && !phoneRegex.test(value)) {
            input.style.borderColor = '#dc3545';
        } else {
            input.style.borderColor = '#e0e0e0';
        }
    };

    // Show alert message
    const showAlert = (message, type) => {
        setAlert({ message, type });
        
        // Auto hide after 5 seconds
        setTimeout(() => {
            setAlert({ message: '', type: '' });
        }, 5000);
    };

    // Handle form submission
    const handleSubmit = async (e) => {
        e.preventDefault();
        if (isSaving || !profileLoaded) return;

        setIsSaving(true);

        try {
            const res = await fetch('/api/profile', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    nickname: formData.nickname,
                    phone: formData.phone,
                    birthday: formData.birthday,
                    gender: formData.gender,
                    bio: formData.bio,
                    emailNotification: formData.emailNotification,
                    reportNotification: formData.reportNotification,
                    weeklyReport: formData.weeklyReport,
                    marketingEmail: formData.marketingEmail,
                    showStats: formData.showStats,
                }),
            });
            const payload = await res.json().catch(() => null);

            if (!res.ok) {
                showAlert(payload?.message || '儲存失敗，請稍後再試。', 'warning');
                return;
            }

            if (payload?.profile) {
                setFormData((prev) => ({ ...prev, ...payload.profile }));
            }
            showAlert('個人資料已儲存。', 'success');
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch {
            showAlert('儲存失敗，請檢查網路後再試。', 'warning');
        } finally {
            setIsSaving(false);
        }
    };

    // Starts the real OAuth link flow; the browser leaves the page and comes back.
    const handleSocialBinding = async (provider) => {
        setLinkingProvider(provider);

        const { error } = await authClient
            .linkSocial({ provider, callbackURL: '/profile' })
            .catch((err) => ({ error: err }));

        if (error) {
            setLinkingProvider(null);
            showAlert(error.message || '綁定失敗，請稍後再試。', 'warning');
        }
    };

    // Handle account deletion: files a request for a person to act on. The site
    // cannot delete the account on its own, so the message says what happens.
    const deleteAccount = async () => {
        if (!confirm('確定要申請刪除帳戶嗎？送出後我們會以 email 與您確認，確認後資料將無法復原。')) {
            return;
        }
        if (!confirm('最後確認：您真的要送出刪除帳戶的申請嗎？')) {
            return;
        }

        try {
            const res = await fetch('/api/profile/deletion-request', { method: 'POST' });
            const payload = await res.json().catch(() => null);

            if (!res.ok) {
                showAlert(payload?.message || '送出失敗，請稍後再試。', 'warning');
                return;
            }
            if (payload?.alreadyPending) {
                showAlert('您已經有一筆待處理的刪除申請，我們會盡快與您聯繫。', 'warning');
                return;
            }
            showAlert('已收到您的刪除申請，我們會以註冊的 email 與您確認後再進行刪除。', 'warning');
        } catch {
            showAlert('送出失敗，請檢查網路後再試。', 'warning');
        }
    };

    return (
        <div className="profile-container">
            <div className="profile-header">
                <h1 className="profile-title">會員資料編輯</h1>
                <p className="profile-subtitle">管理您的個人資料和帳戶設定</p>
            </div>

            {/* 統計信息 */}
            <div className="stats-section">
                <h3 className="section-title">我的統計</h3>
                <div className="stats-grid">
                    <div className="stat-item">
                        <div className="stat-number">{statValue(stats?.codeCount)}</div>
                        <div className="stat-label">已提供邀請碼</div>
                    </div>
                    <div className="stat-item">
                        <div className="stat-number">{statValue(stats?.uniqueUserCount)}</div>
                        <div
                            className="stat-label"
                            title="有多少位已登入的其他使用者複製過你的邀請碼或開啟過推薦連結，每人每組只算一次；不代表對方已完成註冊或兌換。"
                        >
                            不重複使用人數
                        </div>
                    </div>
                    <div className="stat-item">
                        <div className="stat-number">{statValue(stats?.reportCount)}</div>
                        <div className="stat-label">被檢舉次數</div>
                    </div>
                    <div className="stat-item">
                        <div className="stat-number">{statValue(stats?.platformCount)}</div>
                        <div className="stat-label">涵蓋平台數</div>
                    </div>
                </div>
            </div>

            <form className="profile-form" onSubmit={handleSubmit}>
                {/* Alert Message */}
                {alert.message && (
                    <div className={`alert ${alert.type}`}>
                        {alert.message}
                    </div>
                )}

                {/* 基本資料 */}
                <div className="form-section">
                    <h3 className="section-title">基本資料</h3>
                    
                    <div className="form-group">
                        <label className="form-label" htmlFor="email">電子郵件 *</label>
                        <input 
                            type="email" 
                            className="form-input" 
                            id="email" 
                            name="email" 
                            value={formData.email}
                            disabled
                        />
                        <small style={{color: '#666', fontSize: '12px'}}>電子郵件地址無法修改</small>
                    </div>

                    <div className="form-group">
                        <label className="form-label" htmlFor="nickname">暱稱 *</label>
                        <input 
                            type="text" 
                            className="form-input" 
                            id="nickname" 
                            name="nickname" 
                            placeholder="請輸入您的暱稱" 
                            value={formData.nickname}
                            onChange={handleNicknameChange}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label" htmlFor="phone">手機號碼</label>
                        <input 
                            type="tel" 
                            className="form-input" 
                            id="phone" 
                            name="phone" 
                            placeholder="請輸入手機號碼" 
                            value={formData.phone}
                            onChange={handlePhoneChange}
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label" htmlFor="birthday">生日</label>
                        <input 
                            type="date" 
                            className="form-input" 
                            id="birthday" 
                            name="birthday" 
                            value={formData.birthday}
                            onChange={handleInputChange}
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label" htmlFor="gender">性別</label>
                        <select 
                            className="form-select" 
                            id="gender" 
                            name="gender"
                            value={formData.gender}
                            onChange={handleInputChange}
                        >
                            <option value="">請選擇</option>
                            <option value="male">男性</option>
                            <option value="female">女性</option>
                            <option value="other">其他</option>
                        </select>
                    </div>

                    <div className="form-group">
                        <label className="form-label" htmlFor="bio">個人簡介</label>
                        <textarea 
                            className="form-input form-textarea" 
                            id="bio" 
                            name="bio" 
                            placeholder="介紹一下自己..."
                            value={formData.bio}
                            onChange={handleInputChange}
                        />
                    </div>
                </div>

                {/* 社交帳號綁定 */}
                <div className="form-section">
                    <h3 className="section-title">社交帳號綁定</h3>
                    <div className="social-login-section">
                        <div className="social-buttons">
                            {(() => {
                                const isLinked = linkedProviders?.includes('google');
                                const isLoading = linkedProviders === null;

                                return (
                                    <button
                                        type="button"
                                        className={`social-btn google ${isLinked ? 'connected' : ''}`}
                                        onClick={() => handleSocialBinding('google')}
                                        disabled={isLoading || isLinked || linkingProvider === 'google'}
                                    >
                                        <span className="social-icon">🟡</span>
                                        {isLoading
                                            ? 'Google 讀取中…'
                                            : isLinked
                                              ? 'Google 已綁定'
                                              : linkingProvider === 'google'
                                                ? 'Google 綁定中…'
                                                : '綁定 Google'}
                                    </button>
                                );
                            })()}
                        </div>
                    </div>
                </div>

                {/* 通知設定 */}
                <div className="form-section">
                    <h3 className="section-title">通知設定</h3>
                    <p className="form-note">
                        以下偏好會被記錄下來，等通知信功能上線後就會依照這裡的設定寄送；目前站上還不會主動寄信。
                    </p>
                    
                    <div className="form-group">
                        <div className="checkbox-group">
                            <input 
                                type="checkbox" 
                                className="checkbox-input" 
                                id="emailNotification" 
                                name="emailNotification" 
                                checked={formData.emailNotification}
                                onChange={handleInputChange}
                            />
                            <label className="checkbox-label" htmlFor="emailNotification">
                                接收電子郵件通知（邀請碼使用情況、系統公告等）
                            </label>
                        </div>
                    </div>

                    <div className="form-group">
                        <div className="checkbox-group">
                            <input 
                                type="checkbox" 
                                className="checkbox-input" 
                                id="reportNotification" 
                                name="reportNotification" 
                                checked={formData.reportNotification}
                                onChange={handleInputChange}
                            />
                            <label className="checkbox-label" htmlFor="reportNotification">
                                當邀請碼被檢舉時通知我
                            </label>
                        </div>
                    </div>

                    <div className="form-group">
                        <div className="checkbox-group">
                            <input 
                                type="checkbox" 
                                className="checkbox-input" 
                                id="weeklyReport" 
                                name="weeklyReport"
                                checked={formData.weeklyReport}
                                onChange={handleInputChange}
                            />
                            <label className="checkbox-label" htmlFor="weeklyReport">
                                接收每週使用統計報告
                            </label>
                        </div>
                    </div>

                    <div className="form-group">
                        <div className="checkbox-group">
                            <input 
                                type="checkbox" 
                                className="checkbox-input" 
                                id="marketingEmail" 
                                name="marketingEmail"
                                checked={formData.marketingEmail}
                                onChange={handleInputChange}
                            />
                            <label className="checkbox-label" htmlFor="marketingEmail">
                                接收行銷推廣訊息
                            </label>
                        </div>
                    </div>
                </div>

                {/* 隱私設定 */}
                <div className="form-section">
                    <h3 className="section-title">隱私設定</h3>
                    
                    <div className="form-group">
                        <div className="checkbox-group">
                            <input 
                                type="checkbox" 
                                className="checkbox-input" 
                                id="showStats" 
                                name="showStats" 
                                checked={formData.showStats}
                                onChange={handleInputChange}
                            />
                            <label className="checkbox-label" htmlFor="showStats">
                                公開顯示我的邀請碼使用統計
                            </label>
                        </div>
                    </div>
                </div>

                {/* 按鈕區域 */}
                <div className="form-actions">
                    <button type="submit" className="btn btn-primary" disabled={isSaving || !profileLoaded}>
                        {isSaving ? '儲存中…' : '儲存變更'}
                    </button>
                    <a href="/manageCode" className="btn btn-secondary">管理邀請碼</a>
                    <button type="button" className="btn btn-danger" onClick={deleteAccount}>刪除帳戶</button>
                </div>
            </form>
        </div>
    );
}

export default function ProfileEditPage() {
    return (
        <Suspense fallback={null}>
            <ProfileEditContent />
        </Suspense>
    );
}
