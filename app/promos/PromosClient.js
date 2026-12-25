'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import PromoCodeButton from '@/app/components/PromoCodeButton';
import {
  PROMO_OFFER_TYPES,
  getTaipeiExpiryInfo,
  isPromoActiveAt,
  relForPromoUrl,
  sanitizePromoUrl,
} from '@/lib/promoValidation';

function groupByMerchant(offers) {
  const groups = new Map();
  for (const offer of offers) {
    const key = offer.merchantSlug || offer.merchantName.toLowerCase();
    if (!groups.has(key)) {
      groups.set(key, {
        merchantSlug: offer.merchantSlug || key,
        merchantName: offer.merchantName,
        standard: [],
        paymentCards: [],
      });
    }
    const group = groups.get(key);
    if (offer.offerType === 'payment_card') {
      group.paymentCards.push(offer);
    } else {
      group.standard.push(offer);
    }
  }
  return Array.from(groups.values());
}

function OfferCard({ offer, nowIso, onExpired, t }) {
  const isPaymentCard = offer.offerType === 'payment_card';
  const expiry = getTaipeiExpiryInfo(offer.expiresAt, nowIso);
  const destUrl = sanitizePromoUrl(offer.destinationUrl);
  const destRel = destUrl ? relForPromoUrl(offer.destinationUrlType) : null;
  const officialUrl = sanitizePromoUrl(offer.officialUrl);
  const showSeparateOfficial = officialUrl && officialUrl !== destUrl;

  const offerTypeLabel =
    offer.offerType === 'payment_card'
      ? t('promos.types.payment_card')
      : offer.offerType === 'category'
        ? t('promos.types.category')
        : t('promos.types.general');

  const expiryText = expiry
    ? expiry.isToday
      ? t('promos.expiry.today', { date: expiry.dateText })
      : t('promos.expiry.daysLeft', { date: expiry.dateText, days: expiry.daysLeft })
    : null;

  return (
    <li className={`promo-card ${isPaymentCard ? 'promo-card--payment' : ''}`}>
      <div className="promo-card__body">
        <div className="promo-card__meta">
          <span className="promo-card__merchant">{offer.merchantName}</span>
          <span
            className={`promo-badge ${
              isPaymentCard ? 'promo-badge--payment' : 'promo-badge--type'
            }`}
          >
            {offerTypeLabel}
          </span>
          {offer.paymentRequirement && (
            <span className="promo-badge promo-badge--payment-req">
              {offer.paymentRequirement}
            </span>
          )}
          {offer.quotaNote && (
            <span className="promo-badge promo-badge--quota">{offer.quotaNote}</span>
          )}
        </div>

        <h3 className="promo-card__title">{offer.title}</h3>

        {offer.summary && <p className="promo-card__summary">{offer.summary}</p>}
        {offer.conditions && <p className="promo-card__conditions">{offer.conditions}</p>}

        {(offer.conditions || offer.quotaNote || expiry || destUrl || showSeparateOfficial) && (
          <details className="promo-details">
            <summary>{t('promos.card.detailsSummary')}</summary>
            <dl className="promo-details__list">
              {expiry && (
                <>
                  <dt>{t('promos.card.expiresLabel')}</dt>
                  <dd>{t('promos.card.expiresValue', { date: expiry.dateText })}</dd>
                </>
              )}
              {offer.paymentRequirement && (
                <>
                  <dt>{t('promos.card.paymentLabel')}</dt>
                  <dd>{offer.paymentRequirement}</dd>
                </>
              )}
              {offer.quotaNote && (
                <>
                  <dt>{t('promos.card.quotaLabel')}</dt>
                  <dd>{offer.quotaNote}</dd>
                </>
              )}
              {offer.conditions && (
                <>
                  <dt>{t('promos.card.conditionsLabel')}</dt>
                  <dd>{offer.conditions}</dd>
                </>
              )}
              {destUrl && (
                <>
                  <dt>{t('promos.card.activityLinkLabel')}</dt>
                  <dd>
                    <a
                      href={destUrl}
                      target="_blank"
                      rel={destRel}
                      className="promo-inline-link"
                      aria-label={t('promos.aria.openMerchant', {
                        merchant: offer.merchantName,
                      })}
                    >
                      {t('promos.card.openActivityLink', { merchant: offer.merchantName })}
                      <span aria-hidden="true"> ↗</span>
                    </a>
                  </dd>
                </>
              )}
              {showSeparateOfficial && (
                <>
                  <dt>{t('promos.card.officialLinkLabel')}</dt>
                  <dd>
                    <a
                      href={officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="promo-inline-link"
                      aria-label={t('promos.aria.openOfficial', {
                        merchant: offer.merchantName,
                      })}
                    >
                      {t('promos.card.openOfficialLink')}
                      <span aria-hidden="true"> ↗</span>
                    </a>
                  </dd>
                </>
              )}
            </dl>
          </details>
        )}
      </div>

      <div className="promo-card__cta">
        <PromoCodeButton offer={offer} onExpired={onExpired} />
        {expiryText && (
          <div className="promo-card__under">
            <span className={`promo-expiry ${expiry.isExpiringSoon ? 'promo-expiry--soon' : ''}`}>
              {expiryText}
            </span>
          </div>
        )}
      </div>
    </li>
  );
}

export default function PromosClient({
  initialPromos = [],
  serverNowIso,
  initialMerchant = '',
}) {
  const { t } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMerchant, setSelectedMerchant] = useState(initialMerchant);
  const [selectedType, setSelectedType] = useState('');
  const [expiredIds, setExpiredIds] = useState([]);
  // Starts at serverNowIso for deterministic hydration, then refreshes on mount
  // and periodically so offers that expire while the tab stays open disappear.
  const [clientNowIso, setClientNowIso] = useState(serverNowIso);

  useEffect(() => {
    const syncNow = () => setClientNowIso(new Date().toISOString());
    syncNow();
    const interval = setInterval(syncNow, 60_000);
    document.addEventListener('visibilitychange', syncNow);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', syncNow);
    };
  }, []);

  const activePromos = useMemo(() => {
    const expiredSet = new Set(expiredIds);
    return initialPromos.filter(
      (offer) => !expiredSet.has(offer.id) && isPromoActiveAt(offer, clientNowIso),
    );
  }, [initialPromos, clientNowIso, expiredIds]);

  const merchantOptions = useMemo(() => {
    const seen = new Map();
    for (const offer of activePromos) {
      if (!seen.has(offer.merchantSlug)) {
        seen.set(offer.merchantSlug, offer.merchantName);
      }
    }
    return Array.from(seen.entries()).map(([slug, name]) => ({ slug, name }));
  }, [activePromos]);

  const activeMerchant = merchantOptions.some((m) => m.slug === selectedMerchant)
    ? selectedMerchant
    : '';

  const filteredPromos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activePromos.filter((offer) => {
      if (activeMerchant && offer.merchantSlug !== activeMerchant) return false;
      if (selectedType && offer.offerType !== selectedType) return false;
      if (!q) return true;
      const haystack = [
        offer.merchantName,
        offer.merchantSlug,
        offer.title,
        offer.summary,
        offer.conditions,
        offer.paymentRequirement,
        offer.quotaNote,
        offer.code,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [activePromos, activeMerchant, selectedType, searchQuery]);

  const merchantGroups = useMemo(() => groupByMerchant(filteredPromos), [filteredPromos]);

  const handleExpired = (id) => {
    setExpiredIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedMerchant('');
    setSelectedType('');
  };

  return (
    <div className="promos-shell">
      <nav className="entry-switcher" aria-label={t('home.entrySwitcherLabel')}>
        <Link href="/" className="entry-switcher__link">
          {t('home.entryInviteCodes')}
        </Link>
        <Link href="/promos" className="entry-switcher__link entry-switcher__link--active" aria-current="page">
          {t('home.entryPromoCodes')}
        </Link>
      </nav>

      <article className="promos-page">
        <nav className="promos-breadcrumb" aria-label="breadcrumb">
          <Link href="/">{t('header.nav.home')}</Link>
          <span aria-hidden="true"> / </span>
          <span>{t('header.nav.promos')}</span>
        </nav>

        <header className="promos-header">
          <div className="promos-title-row">
            <h1 className="promos-title">{t('promos.title')}</h1>
            {activePromos.length > 0 && (
              <span className="promos-count" aria-live="polite">
                {t('promos.activeCount', { count: filteredPromos.length })}
              </span>
            )}
          </div>
          <p className="promos-intro">
            {t('promos.intro')}{' '}
            <span>
              {t('promos.inviteLinkPrefix')}
              <Link href="/" className="promo-inline-link">
                {t('home.entryInviteCodes')}
              </Link>
              {t('promos.inviteLinkSuffix')}
            </span>
          </p>
        </header>

        {activePromos.length > 0 && (
          <>
            <div className="promos-controls" role="search">
              <input
                type="search"
                className="promos-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('promos.searchPlaceholder')}
                aria-label={t('promos.searchAriaLabel')}
              />
              <select
                className="promos-merchant-select"
                value={activeMerchant}
                onChange={(e) => setSelectedMerchant(e.target.value)}
                aria-label={t('promos.merchantFilterLabel')}
              >
                <option value="">{t('promos.allMerchants')}</option>
                {merchantOptions.map((merchant) => (
                  <option key={merchant.slug} value={merchant.slug}>
                    {merchant.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="promos-type-chips" role="group" aria-label={t('promos.typeFilterLabel')}>
              <button
                type="button"
                className={`promos-chip ${selectedType === '' ? 'promos-chip--active' : ''}`}
                aria-pressed={selectedType === ''}
                onClick={() => setSelectedType('')}
              >
                {t('promos.types.all')}
              </button>
              {PROMO_OFFER_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  className={`promos-chip ${selectedType === type ? 'promos-chip--active' : ''}`}
                  aria-pressed={selectedType === type}
                  onClick={() => setSelectedType(type)}
                >
                  {t(`promos.types.${type}`)}
                </button>
              ))}
            </div>

            {merchantOptions.length >= 2 && (
              <nav className="promos-merchant-jumps" aria-label={t('promos.merchantJumpLabel')}>
                {merchantOptions.map((merchant) => (
                  <a
                    key={merchant.slug}
                    href={`#${encodeURIComponent(merchant.slug)}`}
                    className="promos-jump-pill"
                  >
                    {merchant.name}
                  </a>
                ))}
              </nav>
            )}

            <p className="promos-notice">{t('promos.termsNotice')}</p>
          </>
        )}

        {activePromos.length === 0 ? (
          <section className="promos-empty" aria-label={t('promos.empty.title')}>
            <strong className="promos-empty__title">{t('promos.empty.title')}</strong>
            <p className="promos-empty__desc">{t('promos.empty.description')}</p>
            <Link href="/" className="promos-secondary-btn">
              {t('promos.empty.cta')}
            </Link>
          </section>
        ) : filteredPromos.length === 0 ? (
          <section className="promos-empty" aria-label={t('promos.noMatches.title')}>
            <strong className="promos-empty__title">{t('promos.noMatches.title')}</strong>
            <p className="promos-empty__desc">{t('promos.noMatches.description')}</p>
            <button type="button" className="promos-secondary-btn" onClick={clearFilters}>
              {t('promos.noMatches.clearFilters')}
            </button>
          </section>
        ) : (
          <div className="promos-groups">
            {merchantGroups.map((group) => {
              const totalCount = group.standard.length + group.paymentCards.length;
              return (
                <section
                  key={group.merchantSlug}
                  id={group.merchantSlug}
                  className="promo-merchant-group"
                  aria-labelledby={`merchant-${group.merchantSlug}`}
                >
                  <div className="promo-merchant-group__header">
                    <h2 id={`merchant-${group.merchantSlug}`} className="promo-merchant-group__title">
                      {group.merchantName}
                    </h2>
                    <span className="promo-merchant-group__count">
                      {t('promos.merchantCount', { count: totalCount })}
                    </span>
                  </div>

                  {group.standard.length > 0 && (
                    <ul className="promo-offer-list">
                      {group.standard.map((offer) => (
                        <OfferCard
                          key={offer.id}
                          offer={offer}
                          nowIso={clientNowIso}
                          onExpired={handleExpired}
                          t={t}
                        />
                      ))}
                    </ul>
                  )}

                  {group.paymentCards.length > 0 && (
                    <div className="promo-payment-subsection">
                      <div className="promo-payment-subsection__header">
                        <h3 className="promo-payment-subsection__title">
                          {t('promos.paymentSection.title')}
                        </h3>
                        <p className="promo-payment-subsection__desc">
                          {t('promos.paymentSection.description')}
                        </p>
                      </div>
                      <ul className="promo-offer-list">
                        {group.paymentCards.map((offer) => (
                          <OfferCard
                            key={offer.id}
                            offer={offer}
                            nowIso={serverNowIso}
                            onExpired={handleExpired}
                            t={t}
                          />
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}

        <section className="promos-diff" aria-labelledby="promos-diff-title">
          <h2 id="promos-diff-title" className="promos-diff__title">
            {t('promos.diff.title')}
          </h2>
          <div className="promos-diff__table-wrap">
            <table className="promos-diff__table">
              <thead>
                <tr>
                  <td></td>
                  <th scope="col">{t('promos.diff.promoCol')}</th>
                  <th scope="col">{t('promos.diff.inviteCol')}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">{t('promos.diff.issuerLabel')}</th>
                  <td>{t('promos.diff.issuerPromo')}</td>
                  <td>{t('promos.diff.issuerInvite')}</td>
                </tr>
                <tr>
                  <th scope="row">{t('promos.diff.eligibilityLabel')}</th>
                  <td>{t('promos.diff.eligibilityPromo')}</td>
                  <td>{t('promos.diff.eligibilityInvite')}</td>
                </tr>
                <tr>
                  <th scope="row">{t('promos.diff.usageLabel')}</th>
                  <td>{t('promos.diff.usagePromo')}</td>
                  <td>{t('promos.diff.usageInvite')}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </article>
    </div>
  );
}
