import type {Metadata, Viewport} from 'next';
import PwaRegister from './pwa-register';
import {principalTheme} from '../lib/theme';
import {ICON_DIR, IS_PRINCIPAL_APP} from '../lib/variant';

export const metadata: Metadata = {
  title: 'مَدَار | الإدارة والمتابعة المدرسية',
  description: 'منصة مدرسية مستقلة متعددة المدارس',
  appleWebApp: {capable: true, title: 'مَدَار', statusBarStyle: 'default'},
  icons: {
    icon: [
      {url: `${ICON_DIR}/icon.svg`, type: 'image/svg+xml'},
      {url: `${ICON_DIR}/icon-192.png`, sizes: '192x192', type: 'image/png'},
      {url: `${ICON_DIR}/icon-512.png`, sizes: '512x512', type: 'image/png'},
    ],
    apple: [{url: `${ICON_DIR}/apple-touch-icon.png`, sizes: '180x180', type: 'image/png'}],
  },
};

export const viewport: Viewport = {
  themeColor: IS_PRINCIPAL_APP ? principalTheme.primary : '#173f68',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="ar" dir="rtl">
      <body style={{margin: 0, background: IS_PRINCIPAL_APP ? principalTheme.soft : '#f2f6fb', fontFamily: 'system-ui,Arial', color: IS_PRINCIPAL_APP ? principalTheme.primary : '#173f68'}}>
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
