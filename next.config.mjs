import {readFileSync} from 'node:fs';

/** @type {import('next').NextConfig} */
// عند بناء برنامج سطح المكتب يُصدَّر الموقع كملفات ثابتة في out/ ليغلّفها Tauri.
// Tauri يضبط TAURI_ENV_PLATFORM تلقائيًا أثناء البناء، فما تحتاج أي إعداد إضافي.
// نسخة الويب العادية (npm run build) لا تتأثر.
const desktop = Boolean(process.env.TAURI_ENV_PLATFORM) || process.env.DESKTOP_BUILD === '1';

// رقم الإصدار يظهر في البرنامج حتى يتأكد المستخدم أنه ثبّت النسخة الأحدث.
const version = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;

const nextConfig = desktop
  ? {
      output: 'export',
      trailingSlash: true,
      images: {unoptimized: true},
      env: {NEXT_PUBLIC_DESKTOP: '1', NEXT_PUBLIC_APP_VERSION: version},
    }
  : {};

export default nextConfig;
