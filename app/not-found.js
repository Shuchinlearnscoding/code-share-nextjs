'use client';

import Link from 'next/link';
import BeeEmblem from './components/BeeEmblem';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import './not-found.css';

export default function NotFound() {
  const { t } = useLanguage();

  return (
    <div className="not-found">
      <BeeEmblem />
      <p className="not-found-code">404</p>
      <h1 className="not-found-title">{t('notFound.title')}</h1>
      <p className="not-found-text">{t('notFound.text')}</p>
      <Link href="/" className="not-found-home">{t('notFound.home')}</Link>
    </div>
  );
}
