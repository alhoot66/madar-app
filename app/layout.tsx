import type {Metadata, Viewport} from 'next';
import PwaRegister from './pwa-register';
import {principalTheme, teacherTheme} from '../lib/theme';
import {IS_PRINCIPAL_APP, IS_ROLE_APP} from '../lib/variant';
import {Splash} from './_components/Splash';
import {AndroidLinks} from './_components/AndroidLinks';

export const metadata: Metadata = {
  title: 'مَدَار | الإدارة والمتابعة المدرسية',
  description: 'منصة مدرسية مستقلة متعددة المدارس',
  appleWebApp: {capable: true, title: 'مَدَار', statusBarStyle: 'default'},
  icons: {
    icon: [
      {url: '/icon-192.png', sizes: '192x192', type: 'image/png'},
      {url: '/icon-512.png', sizes: '512x512', type: 'image/png'},
    ],
    apple: [{url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png'}],
  },
};

export const viewport: Viewport = {
  themeColor: IS_PRINCIPAL_APP ? principalTheme.primary : teacherTheme.primary,
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="ar" dir="rtl">
      <body style={{margin: 0, background: IS_PRINCIPAL_APP ? principalTheme.soft : teacherTheme.soft, fontFamily: 'system-ui,Arial', color: IS_PRINCIPAL_APP ? principalTheme.primary : teacherTheme.primary}}>
        <PwaRegister />
        <AndroidLinks />
        {IS_ROLE_APP && <Splash />}
        {children}
      </body>
    </html>
  );
}
