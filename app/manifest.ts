import type { MetadataRoute } from 'next';
import {principalTheme, teacherTheme} from '../lib/theme';
import {IS_PRINCIPAL_APP} from '../lib/variant';
export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'مَدَار | الإدارة والمتابعة المدرسية',
    short_name: 'مَدَار',
    description: 'منصة مستقلة للإدارة والمتابعة المدرسية',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: teacherTheme.soft,
    theme_color: IS_PRINCIPAL_APP ? principalTheme.primary : teacherTheme.primary,
    lang: 'ar',
    dir: 'rtl',
    icons: [
      {src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
      {src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
    ],
  };
}
