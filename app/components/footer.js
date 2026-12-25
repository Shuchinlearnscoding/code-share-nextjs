'use client';

import Link from 'next/link'
import { useLanguage } from '../../lib/i18n/LanguageContext'

// year comes from the server render (see app/layout.js) rather than the
// client clock, so hydration never disagrees around New Year.
export default function Footer({ year }) {
  const { t } = useLanguage()

  return (
    <footer className="footer">
      <nav className="footer-links">
        <Link href="/">{t('header.nav.home')}</Link>
        <Link href="/promos">{t('header.nav.promos')}</Link>
        <Link href="/aboutUs">{t('header.nav.aboutUs')}</Link>
      </nav>
      <p>{t('footer.copyright', { year })}</p>
    </footer>
  )
}
