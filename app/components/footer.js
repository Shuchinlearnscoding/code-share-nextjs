'use client';

import Link from 'next/link'
import { useLanguage } from '../../lib/i18n/LanguageContext'

export default function Footer() {
  const { t } = useLanguage()

  return (
    <footer className="footer">
      {/* These links also give crawlers a path to every platform page. */}
      <nav className="footer-links">
        <Link href="/">{t('header.nav.home')}</Link>
        <Link href="/platforms">{t('footer.allPlatforms')}</Link>
        <Link href="/aboutUs">{t('header.nav.aboutUs')}</Link>
      </nav>
      <p>{t('footer.copyright')}</p>
    </footer>
  )
}
