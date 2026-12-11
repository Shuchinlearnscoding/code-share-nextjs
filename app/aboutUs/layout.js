// aboutUs/page.js is a client component and cannot export metadata itself.
export const metadata = {
  title: '關於我們',
  description: 'PromoHorse 是台灣的推薦碼分享平台：集中各大平台的邀請碼與推薦碼，讓需要的人找得到，有的人也分享得出去。',
  alternates: { canonical: '/aboutUs' },
};

export default function AboutUsLayout({ children }) {
  return children;
}
