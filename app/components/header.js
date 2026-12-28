'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { UserButton } from '@neondatabase/auth-ui'
import { authClient } from '@/lib/auth-client'
import { ACCOUNT_CAPABILITIES_URL, adminHrefFor } from '@/lib/accountCapabilities'
import { useLanguage } from '../../lib/i18n/LanguageContext'
import LanguageSwitcher from './LanguageSwitcher'
import BrandMark from './BrandMark'

// Must match the collapse breakpoint in layout.css (max-width: 960px).
const DESKTOP_QUERY = '(width > 960px)'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

// Header-bar auth controls. Lives outside the collapsing nav so Login stays
// visible on phones and tablets; CSS hides Register on narrow phones (it moves
// into the drawer) and hides UserButton below desktop (the drawer has sign out).
function HeaderAuth({ user, t }) {
  if (user) {
    return (
      <div className="auth-buttons header-user-button">
        {/* disableDefaultLinks hides the built-in Settings item, which points at
            an account view path this app has no route for (404). Sign out stays. */}
        <UserButton disableDefaultLinks />
      </div>
    )
  }

  return (
    <div className="auth-buttons">
      <Link href="/auth/login" className="btn-login">
        {t('header.nav.login')}
      </Link>
      <Link href="/auth/signup" className="btn-register header-register">
        {t('header.nav.register')}
      </Link>
    </div>
  )
}

// Asks the server whether the signed-in account gets the admin link. The answer
// is tagged with the account it was computed for, so a reply that lands after
// sign-out or an account switch is dropped. Any failure means no link.
function useAdminHref(userId) {
  const [result, setResult] = useState(null)

  useEffect(() => {
    // Forget the previous account's answer before asking for this one.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setResult(null)
    if (!userId) return undefined

    const controller = new AbortController()
    fetch(ACCOUNT_CAPABILITIES_URL, {
      cache: 'no-store',
      credentials: 'same-origin',
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!controller.signal.aborted) setResult({ userId, href: adminHrefFor(data, userId) })
      })
      .catch(() => {})
    return () => controller.abort()
  }, [userId])

  return userId && result?.userId === userId ? result.href : null
}

export default function Header() {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isMobileMemberOpen, setIsMobileMemberOpen] = useState(false)
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [signOutFailed, setSignOutFailed] = useState(false)
  const pathname = usePathname()
  const router = useRouter()
  const { t } = useLanguage()
  const session = authClient.useSession()
  const user = session.data?.user
  const adminHref = useAdminHref(user?.id)

  const toggleRef = useRef(null)
  const panelRef = useRef(null)
  const closeButtonRef = useRef(null)
  // Whether closing the drawer should hand focus back to the hamburger toggle.
  // Route changes and resizing to desktop close it without moving focus.
  const restoreFocusRef = useRef(false)
  const wasOpenRef = useRef(false)

  const openMobileMenu = () => {
    setSignOutFailed(false)
    setIsMobileMenuOpen(true)
  }

  const closeMobileMenu = useCallback((restoreFocus = true) => {
    restoreFocusRef.current = restoreFocus
    setIsMobileMenuOpen(false)
  }, [])

  // Close the mobile menus whenever the route changes.
  useEffect(() => {
    restoreFocusRef.current = false
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMobileMenuOpen(false)
    setIsMobileMemberOpen(false)
  }, [pathname])

  useEffect(() => {
    document.body.style.overflow = isMobileMenuOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [isMobileMenuOpen])

  // Move focus into the drawer on open; return it to the toggle on close.
  useEffect(() => {
    if (isMobileMenuOpen) {
      closeButtonRef.current?.focus()
    } else if (wasOpenRef.current && restoreFocusRef.current) {
      toggleRef.current?.focus()
    }
    wasOpenRef.current = isMobileMenuOpen
  }, [isMobileMenuOpen])

  useEffect(() => {
    if (!isMobileMenuOpen) return undefined

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeMobileMenu()
      }
    }
    document.addEventListener('keydown', onKeyDown)

    // The drawer is hidden on desktop; don't leave it "open" (and the body
    // scroll-locked) if the viewport grows past the breakpoint.
    const desktop = window.matchMedia(DESKTOP_QUERY)
    const onChange = (event) => {
      if (event.matches) closeMobileMenu(false)
    }
    desktop.addEventListener('change', onChange)

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      desktop.removeEventListener('change', onChange)
    }
  }, [isMobileMenuOpen, closeMobileMenu])

  // Keep Tab / Shift+Tab inside the open drawer.
  const handlePanelKeyDown = (event) => {
    if (event.key !== 'Tab' || !panelRef.current) return

    const focusable = Array.from(panelRef.current.querySelectorAll(FOCUSABLE)).filter(
      (el) => el.offsetParent !== null
    )
    if (focusable.length === 0) return

    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const handleSignOut = async () => {
    setIsSigningOut(true)
    setSignOutFailed(false)
    try {
      const { error } = await authClient.signOut()
      if (error) throw error
      closeMobileMenu()
      router.push('/')
      router.refresh()
    } catch {
      setSignOutFailed(true)
    } finally {
      setIsSigningOut(false)
    }
  }

  return (
    <header className="header">
      <div className="header-container">
        <Link href="/" className="logo-group">
          <span className="logo">
            <BrandMark size={26} className="logo-bee" />
            Promo<span className="logo-accent">Horse</span>
          </span>
          <span className="logo-tagline">
            {t('header.tagline')}
          </span>
        </Link>

        <nav className="nav">
          <ul className="nav-links">
            <li>
              <Link
                href="/"
                className={pathname === '/' ? 'active' : ''}
              >
                {t('header.nav.home')}
              </Link>
            </li>
            <li>
              <Link
                href="/promos"
                className={pathname.startsWith('/promos') ? 'active' : ''}
              >
                {t('header.nav.promos')}
              </Link>
            </li>
            <li
              className="member-dropdown"
              onMouseEnter={() => setIsDropdownOpen(true)}
              onMouseLeave={() => setIsDropdownOpen(false)}
            >
              {/* Opens the dropdown; it is not a link, so it must not be an
                  anchor to "#" that does nothing on click. */}
              <button
                type="button"
                className="member-dropdown-toggle"
                aria-expanded={isDropdownOpen}
                onClick={() => setIsDropdownOpen((open) => !open)}
              >
                {t('header.nav.memberArea')}
              </button>
              <div className={`dropdown-menu ${isDropdownOpen ? 'show' : ''}`}>
                <Link
                  href="/profile"
                  className={pathname === '/profile' ? 'active' : ''}
                >
                  {t('header.nav.profileEdit')}
                </Link>
                <Link
                  href="/manageCode"
                  className={pathname === '/manageCode' ? 'active' : ''}
                >
                  {t('header.nav.manageCode')}
                </Link>
                {/* A plain anchor: full navigation, no prefetch, so the admin
                    page re-checks the session on its own request. */}
                {adminHref && (
                  <a href={adminHref} className={pathname.startsWith('/admin') ? 'active' : ''}>
                    {t('header.nav.admin')}
                  </a>
                )}
              </div>
            </li>
            <li>
              <Link
                href="/aboutUs"
                className={pathname === '/aboutUs' ? 'active' : ''}
              >
                {t('header.nav.aboutUs')}
              </Link>
            </li>
          </ul>

          <LanguageSwitcher variant="desktop" />
        </nav>

        <div className="header-actions">
          <HeaderAuth user={user} t={t} />

          <button
            ref={toggleRef}
            type="button"
            className={`mobile-menu-toggle ${isMobileMenuOpen ? 'open' : ''}`}
            aria-label={isMobileMenuOpen ? t('header.closeMenu') : t('header.openMenu')}
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-menu-panel"
            onClick={() => (isMobileMenuOpen ? closeMobileMenu() : openMobileMenu())}
          >
            <span></span>
            <span></span>
            <span></span>
          </button>
        </div>
      </div>

      <div className={`mobile-menu-overlay ${isMobileMenuOpen ? 'show' : ''}`} onClick={() => closeMobileMenu()} />

      <div
        id="mobile-menu-panel"
        ref={panelRef}
        className={`mobile-menu-panel ${isMobileMenuOpen ? 'show' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={t('header.menuLabel')}
        inert={!isMobileMenuOpen}
        onKeyDown={handlePanelKeyDown}
      >
        <div className="mobile-menu-top">
          <button
            ref={closeButtonRef}
            type="button"
            className="mobile-menu-close"
            aria-label={t('header.closeMenu')}
            onClick={() => closeMobileMenu()}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <Link href="/" className={pathname === '/' ? 'active' : ''}>
          {t('header.nav.home')}
        </Link>

        <Link href="/promos" className={pathname.startsWith('/promos') ? 'active' : ''}>
          {t('header.nav.promos')}
        </Link>

        <button
          type="button"
          className={`mobile-member-toggle ${isMobileMemberOpen ? 'open' : ''}`}
          aria-expanded={isMobileMemberOpen}
          aria-controls="mobile-member-submenu"
          onClick={() => setIsMobileMemberOpen((v) => !v)}
        >
          {t('header.nav.memberArea')}
          <span className="mobile-member-caret" aria-hidden="true">▾</span>
        </button>
        <div id="mobile-member-submenu" className={`mobile-submenu ${isMobileMemberOpen ? 'show' : ''}`}>
          <Link href="/profile" className={pathname === '/profile' ? 'active' : ''}>
            {t('header.nav.profileEdit')}
          </Link>
          <Link href="/manageCode" className={pathname === '/manageCode' ? 'active' : ''}>
            {t('header.nav.manageCode')}
          </Link>
          {adminHref && (
            <a href={adminHref} className={pathname.startsWith('/admin') ? 'active' : ''}>
              {t('header.nav.admin')}
            </a>
          )}
        </div>

        <Link href="/aboutUs" className={pathname === '/aboutUs' ? 'active' : ''}>
          {t('header.nav.aboutUs')}
        </Link>

        {user ? (
          <div className="mobile-account">
            <div className="mobile-account-label">{t('header.account.signedInAs')}</div>
            <div className="mobile-account-name">{user.name || user.email}</div>
            {user.name && user.email && (
              <div className="mobile-account-email">{user.email}</div>
            )}
            <button
              type="button"
              className="mobile-signout"
              onClick={handleSignOut}
              disabled={isSigningOut}
              aria-busy={isSigningOut}
            >
              {isSigningOut ? t('header.account.signingOut') : t('header.account.signOut')}
            </button>
            {signOutFailed && (
              <p className="mobile-signout-error" role="alert">
                {t('header.account.signOutError')}
              </p>
            )}
          </div>
        ) : (
          // Login stays in the header bar at every width; Register joins the
          // drawer only on narrow phones, where CSS drops it from the header.
          <div className="mobile-auth-buttons drawer-register">
            <Link href="/auth/signup" className="btn-register">
              {t('header.nav.register')}
            </Link>
          </div>
        )}

        <LanguageSwitcher variant="mobile" />
      </div>
    </header>
  )
}
