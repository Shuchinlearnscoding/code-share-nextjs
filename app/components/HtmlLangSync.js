'use client';

import { useEffect } from 'react';
import { useLanguage } from '@/lib/i18n/LanguageContext';

const HTML_LANG = {
  'zh-TW': 'zh-Hant-TW',
  en: 'en',
  ja: 'ja',
};

/**
 * Keeps <html lang> in step with the language switcher. The attribute was
 * hardcoded to zh-TW, so a page read in Japanese still announced itself as
 * Chinese to screen readers, translation tools and search engines.
 */
export default function HtmlLangSync() {
  const { lang } = useLanguage();

  useEffect(() => {
    document.documentElement.lang = HTML_LANG[lang] || lang || 'zh-Hant-TW';
  }, [lang]);

  return null;
}
