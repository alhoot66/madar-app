import {readFileSync} from 'node:fs';

/** @type {import('next').NextConfig} */
// عند بناء برنامج سطح المكتب يُصدَّر الموقع كملفات ثابتة في out/ ليغلّفها Tauri.
// Tauri يضبط TAURI_ENV_PLATFORM تلقائيًا أثناء البناء، فما تحتاج أي إعداد إضافي.
// نسخة الويب العادية (npm run build) لا تتأثر.
const desktop = Boolean(process.env.TAURI_ENV_PLATFORM) || process.env.DESKTOP_BUILD === '1';

// رقم الإصدار يظهر في البرنامج حتى يتأكد المستخدم أنه ثبّت النسخة الأحدث.
const version = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;

// صفحة الهبوط على النطاق الجذر: تُعرض من نشر برنامج الإدارة دون المساس بمسارات manager أو teacher.
const landingHosts = (process.env.NEXT_PUBLIC_LANDING_HOSTS || 'madarschool.net,www.madarschool.net')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

const landingStatic = '_next/|brand/|splash/|teacher/|landing(?:/|$)|privacy/?$|favicon\\.ico$|sw\\.js$|manifest\\.webmanifest$|icon-|apple-touch-icon|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|mp4|js|css|woff2?|txt|xml|json)$';

function landingRewrites() {
  return landingHosts.flatMap(host => ([
    {source: '/', has: [{type: 'host', value: host}], destination: '/landing'},
    {source: `/:path((?!${landingStatic}).*)`, has: [{type: 'host', value: host}], destination: '/landing'},
  ]));
}

const nextConfig = desktop
  ? {
      output: 'export',
      trailingSlash: true,
      images: {unoptimized: true},
      env: {NEXT_PUBLIC_DESKTOP: '1', NEXT_PUBLIC_APP_VERSION: version},
    }
  : {
      async rewrites() {
        return {beforeFiles: landingRewrites()};
      },
    };

export default nextConfig;
