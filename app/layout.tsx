import type {Metadata, Viewport} from 'next';
import {headers} from 'next/headers';
import {principalTheme, teacherTheme} from '../lib/theme';
import {APP_TITLE, IS_PRINCIPAL_APP, IS_TEACHER_APP} from '../lib/variant';
import {isLandingHost} from '../lib/sites';
import {AppChrome} from './_components/AppChrome';
import {DESIGN_BOOT, DESIGN_CSS} from '../lib/designTheme';

// نسخة المعلمين تستخدم أيقونة النجمة الذهبية (للجوال عند الإضافة للشاشة الرئيسية).
const ICONS = IS_TEACHER_APP ? '/teacher' : '';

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

export default async function RootLayout({children}: {children: React.ReactNode}) {
  // برنامج سطح المكتب تصدير ثابت: لا ترويسة طلب. صفحة الهبوط على الويب تُعرف من اسم المضيف.
  const landingHost = process.env.NEXT_PUBLIC_DESKTOP === '1' ? false : isLandingHost((await headers()).get('host'));
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{__html: DESIGN_CSS}}/>
        <script dangerouslySetInnerHTML={{__html: DESIGN_BOOT}}/>
      </head>
      <body style={{margin: 0, background: landingHost ? '#040a1f' : IS_PRINCIPAL_APP ? principalTheme.soft : teacherTheme.soft, fontFamily: 'system-ui,Arial', color: landingHost ? '#e9e4d6' : IS_PRINCIPAL_APP ? principalTheme.primary : teacherTheme.primary}}>
        <AppChrome landingHost={landingHost}>{children}</AppChrome>
      </body>
    </html>
  );
}
