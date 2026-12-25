// Shared copy-and-go interaction state machine (DAI-156 / DAI-166).
// Pure logic with injectable browser APIs so every state transition can be
// verified under plain `node --test`.
// Never awaits any network request inside a click handler, preserving browser
// transient user activation.

import {
  isPromoActiveAt,
  normalizePromoCode,
  relForPromoUrl,
  sanitizePromoUrl,
} from './promoValidation.js';

export const COPY_AND_GO_STATES = Object.freeze({
  IDLE: 'idle',
  COPIED_AND_OPENED: 'copied_and_opened',
  COPIED_ONLY: 'copied_only',
  POPUP_BLOCKED: 'popup_blocked',
  COPY_FAILED: 'copy_failed',
  OPENED_NO_CODE: 'opened_no_code',
  EXPIRED: 'expired',
});

/**
 * Fallback clipboard write using a temporary off-screen textarea.
 * Compatible with iOS Safari (contentEditable + setSelectionRange).
 */
export function execCommandCopy(text, doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || typeof doc.createElement !== 'function' || !doc.body) {
    return false;
  }
  const textarea = doc.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.setAttribute('aria-hidden', 'true');
  textarea.contentEditable = 'true';
  textarea.style.position = 'fixed';
  textarea.style.top = '0';
  textarea.style.left = '-9999px';
  textarea.style.opacity = '0';
  textarea.style.pointerEvents = 'none';

  doc.body.appendChild(textarea);
  let ok = false;
  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    if (typeof textarea.setSelectionRange === 'function') {
      textarea.setSelectionRange(0, text.length);
    }
    ok = typeof doc.execCommand === 'function' ? Boolean(doc.execCommand('copy')) : false;
  } catch {
    ok = false;
  } finally {
    if (textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
  return ok;
}

/**
 * Writes text to clipboard with two-tier fallback:
 * 1) navigator.clipboard.writeText (when in secure context)
 * 2) off-screen textarea + document.execCommand('copy')
 */
export async function copyTextWithFallback(
  text,
  {
    clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : null,
    isSecureContext = typeof window !== 'undefined' ? window.isSecureContext : true,
    doc = typeof document !== 'undefined' ? document : null,
    fallbackCopy = execCommandCopy,
  } = {},
) {
  if (typeof text !== 'string' || text.length === 0) return false;

  if (isSecureContext !== false && clipboard && typeof clipboard.writeText === 'function') {
    try {
      await clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback.
    }
  }

  try {
    return Boolean(fallbackCopy(text, doc));
  } catch {
    return false;
  }
}

/**
 * Opens an external URL in a new tab without passing `noopener` in features
 * (which causes browsers to always return null per HTML spec and breaks popup
 * detection), then immediately severs `win.opener = null` to prevent reverse
 * tabnabbing.
 */
export function openSafeNewTab(
  url,
  openWindow = typeof window !== 'undefined' ? window.open.bind(window) : null,
) {
  const safeUrl = sanitizePromoUrl(url);
  if (!safeUrl || typeof openWindow !== 'function') return false;
  try {
    const win = openWindow(safeUrl, '_blank');
    if (!win) return false;
    try {
      win.opener = null;
    } catch {
      // Cross-origin window handle may restrict opener writes; modern browsers
      // already isolate _blank openers by default.
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Executes the promo interaction state machine:
 * - Double-checks expiry at click time (never uses stale expired promo).
 * - Validates destination URL strictly (`https://` only; unsafe URLs become null).
 * - Code-less offers: NEVER writes empty string to clipboard; opens link only.
 * - Code-based offers: copies first; if copy fails -> `copy_failed` (no forced
 *   navigation); if copy succeeds and no URL -> `copied_only` (no window.open);
 *   if copy succeeds and URL exists -> opens new tab (`copied_and_opened`) or
 *   returns `popup_blocked` with fallback URL + `rel`.
 */
export async function executeCopyAndGo(
  {
    code = null,
    destinationUrl = null,
    destinationUrlType = null,
    startsAt = null,
    expiresAt = null,
    now = new Date(),
  } = {},
  deps = {},
) {
  if (!isPromoActiveAt({ status: 'active', startsAt, expiresAt }, now)) {
    return {
      state: COPY_AND_GO_STATES.EXPIRED,
      code: null,
      copied: false,
      opened: false,
      url: null,
      rel: null,
    };
  }

  const normalizedCode = normalizePromoCode(code);
  const safeUrl = sanitizePromoUrl(destinationUrl);
  const rel = safeUrl ? relForPromoUrl(destinationUrlType) : null;
  const openFn = deps.openWindow ?? (typeof window !== 'undefined' ? window.open.bind(window) : null);

  // Code-less / claim-link offer: never write empty string to clipboard.
  if (!normalizedCode) {
    if (!safeUrl) {
      return {
        state: COPY_AND_GO_STATES.IDLE,
        code: null,
        copied: false,
        opened: false,
        url: null,
        rel: null,
      };
    }
    const opened = openSafeNewTab(safeUrl, openFn);
    return {
      state: opened ? COPY_AND_GO_STATES.OPENED_NO_CODE : COPY_AND_GO_STATES.POPUP_BLOCKED,
      code: null,
      copied: false,
      opened,
      url: safeUrl,
      rel,
    };
  }

  const copied = await copyTextWithFallback(normalizedCode, deps);
  if (!copied) {
    return {
      state: COPY_AND_GO_STATES.COPY_FAILED,
      code: normalizedCode,
      copied: false,
      opened: false,
      url: safeUrl,
      rel,
    };
  }

  if (!safeUrl) {
    return {
      state: COPY_AND_GO_STATES.COPIED_ONLY,
      code: normalizedCode,
      copied: true,
      opened: false,
      url: null,
      rel: null,
    };
  }

  const opened = openSafeNewTab(safeUrl, openFn);
  return {
    state: opened ? COPY_AND_GO_STATES.COPIED_AND_OPENED : COPY_AND_GO_STATES.POPUP_BLOCKED,
    code: normalizedCode,
    copied: true,
    opened,
    url: safeUrl,
    rel,
  };
}
