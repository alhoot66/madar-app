import type {Metadata, Viewport} from 'next';
import PwaRegister from './pwa-register';
import {principalTheme, teacherTheme} from '../lib/theme';
import {APP_TITLE, IS_PRINCIPAL_APP, IS_ROLE_APP, IS_TEACHER_APP} from '../lib/variant';

// نسخة المعلمين تستخدم أيقونة النجمة الذهبية (للجوال عند الإضافة للشاشة الرئيسية).
const ICONS = IS_TEACHER_APP ? '/teacher' : '';
import {Splash} from './_components/Splash';
import {AdminFrame} from './_components/AdminFrame';

export const metadata: Metadata = {
  title: IS_TEACHER_APP ? APP_TITLE : 'مَدَار | الإدارة والمتابعة المدرسية',
  description: 'منصة مدرسية مستقلة متعددة المدارس',
  appleWebApp: {capable: true, title: IS_TEACHER_APP ? 'مدار للمعلمين' : 'مَدَار', statusBarStyle: 'default'},
  icons: {
    icon: [
      {url: `${ICONS}/icon-192.png`, sizes: '192x192', type: 'image/png'},
      {url: `${ICONS}/icon-512.png`, sizes: '512x512', type: 'image/png'},
    ],
    apple: [{url: `${ICONS}/apple-touch-icon.png`, sizes: '180x180', type: 'image/png'}],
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
        {IS_ROLE_APP && <Splash />}
        <AdminFrame>{children}</AdminFrame>
      </body>
    </html>
  );
}
