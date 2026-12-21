import type { MetadataRoute } from 'next';
import {principalTheme, teacherTheme} from '../lib/theme';
import {APP_TITLE, IS_PRINCIPAL_APP, IS_TEACHER_APP} from '../lib/variant';
export const dynamic = 'force-static';

// رابط المعلمين على الجوال: اسم «مدار للمعلمين» وأيقونة النجمة الذهبية عند الإضافة للشاشة الرئيسية.
const ICONS = IS_TEACHER_APP ? '/teacher' : '';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: IS_TEACHER_APP ? APP_TITLE : 'مَدَار | الإدارة والمتابعة المدرسية',
    short_name: IS_TEACHER_APP ? 'مدار للمعلمين' : 'مَدَار',
    description: 'منصة مستقلة للإدارة والمتابعة المدرسية',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: teacherTheme.soft,
    theme_color: IS_PRINCIPAL_APP ? principalTheme.primary : teacherTheme.primary,
    lang: 'ar',
    dir: 'rtl',
    icons: [
      {src: `${ICONS}/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any'},
      {src: `${ICONS}/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any'},
    ],
  };
}
