import './layout.css'
import '@neondatabase/auth-ui/css'
import { LanguageProvider } from '../lib/i18n/LanguageContext'
import Header from './components/header'
import Footer from './components/footer'
import Providers from './providers'
import HtmlLangSync from './components/HtmlLangSync'
import { getSiteUrl } from '../lib/siteUrl'
import { siteYear } from '../lib/siteYear'

const SITE_URL = getSiteUrl()
const DESCRIPTION =
  '蒐集台灣各大平台的推薦碼與邀請碼：外送、電商、銀行數位帳戶、支付、旅遊。一鍵取得可用的邀請碼，也可以分享自己的推薦碼。'

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    template: '%s | PromoHorse',
    default: 'PromoHorse - 最完整的推薦碼分享平台'
  },
  description: DESCRIPTION,
  applicationName: 'PromoHorse',
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    siteName: 'PromoHorse',
    locale: 'zh_TW',
    url: SITE_URL,
    title: 'PromoHorse - 最完整的推薦碼分享平台',
    description: DESCRIPTION,
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PromoHorse - 最完整的推薦碼分享平台',
    description: DESCRIPTION,
  },
}

export default function RootLayout({ children }) {
  // lang is set here for the server render and kept in step with the language
  // switcher by HtmlLangSync; it used to be hardcoded zh-TW forever.
  return (
    <html lang="zh-TW" suppressHydrationWarning>
      <body>
        <LanguageProvider>
          <HtmlLangSync />
          <Providers>
            <Header />
            <main className="main-container">
              {children}
            </main>
            <Footer year={siteYear()} />
          </Providers>
        </LanguageProvider>
      </body>
    </html>
  )
}
