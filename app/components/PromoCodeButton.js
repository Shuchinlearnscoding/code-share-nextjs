'use client';

import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { COPY_AND_GO_STATES, executeCopyAndGo } from '@/lib/copyAndGo';
import { relForPromoUrl, sanitizePromoUrl } from '@/lib/promoValidation';

const SUCCESS_RESET_MS = 2800;

export default function PromoCodeButton({ offer, onExpired }) {
  const { t } = useLanguage();
  const [state, setState] = useState(COPY_AND_GO_STATES.IDLE);
  const [fallbackUrl, setFallbackUrl] = useState(null);
  const [fallbackRel, setFallbackRel] = useState(null);
  const timerRef = useRef(null);
  const manualInputRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (state === COPY_AND_GO_STATES.COPY_FAILED && manualInputRef.current) {
      manualInputRef.current.focus();
      manualInputRef.current.select();
    }
  }, [state]);

  const safeUrl = sanitizePromoUrl(offer?.destinationUrl);
  const linkRel = safeUrl ? relForPromoUrl(offer?.destinationUrlType) : null;
  const hasCode = Boolean(offer?.code);

  // Code-less / claim-link offer: render a native <a> so there is no clipboard
  // write and no popup-blocker interference, while preserving rel attributes.
  if (!hasCode) {
    if (!safeUrl) {
      return (
        <div className="promo-action-wrap">
          <div className="promo-no-code-note">{t('promos.button.noCodeNeeded')}</div>
        </div>
      );
    }

    return (
      <div className="promo-action-wrap">
        <a
          href={safeUrl}
          target="_blank"
          rel={linkRel}
          className="promo-code-btn promo-code-btn--claim"
          aria-label={t('promos.aria.claimOffer', { merchant: offer.merchantName })}
        >
          <span className="promo-code-btn__claim-label">
            {t('promos.button.claimOffer')}
            <span aria-hidden="true"> ↗</span>
          </span>
        </a>
      </div>
    );
  }

  const handleClick = async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    // Never await network requests here so user activation stays intact.
    const result = await executeCopyAndGo({
      code: offer.code,
      destinationUrl: offer.destinationUrl,
      destinationUrlType: offer.destinationUrlType,
      startsAt: offer.startsAt,
      expiresAt: offer.expiresAt,
      now: new Date(),
    });

    setState(result.state);
    setFallbackUrl(result.url);
    setFallbackRel(result.rel);

    if (result.state === COPY_AND_GO_STATES.EXPIRED) {
      onExpired?.(offer.id);
      return;
    }

    if (
      result.state === COPY_AND_GO_STATES.COPIED_AND_OPENED ||
      result.state === COPY_AND_GO_STATES.COPIED_ONLY
    ) {
      timerRef.current = setTimeout(() => {
        setState(COPY_AND_GO_STATES.IDLE);
      }, SUCCESS_RESET_MS);
    }
  };

  const isSuccess =
    state === COPY_AND_GO_STATES.COPIED_AND_OPENED ||
    state === COPY_AND_GO_STATES.COPIED_ONLY;

  const actionLabel =
    state === COPY_AND_GO_STATES.COPIED_AND_OPENED
      ? t('promos.button.copiedAndOpened')
      : state === COPY_AND_GO_STATES.COPIED_ONLY
        ? t('promos.button.copiedOnly')
        : t('promos.button.clickToCopy');

  const buttonAriaLabel = safeUrl
    ? t('promos.aria.copyAndGo', { merchant: offer.merchantName, code: offer.code })
    : t('promos.aria.copyOnly', { merchant: offer.merchantName, code: offer.code });

  return (
    <div className="promo-action-wrap">
      <button
        type="button"
        className={`promo-code-btn ${isSuccess ? 'promo-code-btn--done' : ''}`}
        onClick={handleClick}
        disabled={state === COPY_AND_GO_STATES.EXPIRED}
        aria-label={buttonAriaLabel}
      >
        <span className="promo-code-btn__code">{offer.code}</span>
        <span className="promo-code-btn__action">
          {actionLabel}
          {isSuccess && <span aria-hidden="true"> ✓</span>}
        </span>
      </button>

      {/* Polite status announcements for copy success & popup-blocked states */}
      <div className="promo-sr-only" role="status" aria-live="polite">
        {state === COPY_AND_GO_STATES.COPIED_AND_OPENED &&
          t('promos.status.copiedAndOpened', { code: offer.code, merchant: offer.merchantName })}
        {state === COPY_AND_GO_STATES.COPIED_ONLY &&
          t('promos.status.copiedOnly', { code: offer.code })}
        {state === COPY_AND_GO_STATES.POPUP_BLOCKED &&
          t('promos.status.popupBlocked', { code: offer.code, merchant: offer.merchantName })}
      </div>

      {/* Persistent fallback when browser/WebView blocks window.open */}
      {state === COPY_AND_GO_STATES.POPUP_BLOCKED && fallbackUrl && (
        <div className="promo-fallback promo-fallback--warn" role="status" aria-live="polite">
          <p className="promo-fallback__text">
            {t('promos.fallback.popupBlockedText', { code: offer.code })}
          </p>
          <a
            href={fallbackUrl}
            target="_blank"
            rel={fallbackRel || 'noopener noreferrer'}
            className="promo-fallback__link"
            aria-label={t('promos.aria.openMerchant', { merchant: offer.merchantName })}
          >
            {t('promos.fallback.goToMerchant', { merchant: offer.merchantName })}
            <span aria-hidden="true"> ↗</span>
          </a>
        </div>
      )}

      {/* Persistent manual-copy fallback when clipboard fails */}
      {state === COPY_AND_GO_STATES.COPY_FAILED && (
        <div className="promo-fallback promo-fallback--error" role="alert">
          <p className="promo-fallback__text">{t('promos.fallback.copyFailedText')}</p>
          <input
            ref={manualInputRef}
            type="text"
            readOnly
            value={offer.code}
            className="promo-fallback__input"
            aria-label={t('promos.fallback.manualCodeInput')}
            onClick={(e) => e.currentTarget.select()}
            onFocus={(e) => e.currentTarget.select()}
          />
          {fallbackUrl && (
            <a
              href={fallbackUrl}
              target="_blank"
              rel={fallbackRel || 'noopener noreferrer'}
              className="promo-fallback__link"
              aria-label={t('promos.aria.openMerchant', { merchant: offer.merchantName })}
            >
              {t('promos.fallback.goToMerchant', { merchant: offer.merchantName })}
              <span aria-hidden="true"> ↗</span>
            </a>
          )}
        </div>
      )}

      {/* Expired notice if promo expired while page stayed open */}
      {state === COPY_AND_GO_STATES.EXPIRED && (
        <div className="promo-fallback promo-fallback--error" role="alert">
          <p className="promo-fallback__text">{t('promos.fallback.expiredText')}</p>
        </div>
      )}
    </div>
  );
}
