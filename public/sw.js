// عامل الخدمة: يحفظ صفحات مَدَار وملفاتها لتعمل دون اتصال.
// بيانات المدرسة تأتي من Supabase (موقع آخر) ولا تُحفظ هنا أبدًا.
const CACHE = 'madar-shell-v3';
// الصفحات التي يحتاجها المعلم دون إنترنت، نحفظها مع ملفاتها من أول زيارة.
const PAGES = ['/', '/dashboard', '/login', '/teacher', '/principal', '/today', '/classes', '/classes/view', '/classes/attendance', '/classroom'];
const OFFLINE = '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>مدار</title><body style="font-family:system-ui;text-align:center;padding:15vh 24px"><h1>لا يوجد اتصال</h1><p>هذه الصفحة تحتاج إلى الإنترنت.</p><p><a href="/dashboard">العودة إلى الرئيسية</a></p></body></html>';

async function precache() {
  const c = await caches.open(CACHE);
  await Promise.all(PAGES.map(async p => {
    try {
      const res = await fetch(p, {cache: 'no-cache'});
      if (!res.ok) return;
      const html = await res.clone().text();
      await c.put(p, res);
      const files = [...new Set(html.match(/\/_next\/static\/[^"'\\\s<>]+/g) || [])];
      await Promise.all(files.map(async f => { if (!(await c.match(f, {ignoreVary: true}))) await c.add(f).catch(() => {}); }));
    } catch { /* نحاول مع الزيارة نفسها لاحقًا */ }
  }));
}

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(precache()); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const r = e.request;
  const url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/auth')) return;
  // الصفحة تُحفظ بمسارها دون ما بعد «؟»، فصفحة الفصل نفسها تفتح لكل الفصول.
  const page = r.mode === 'navigate';
  const key = page ? (url.pathname.replace(/\/+$/, '') || '/') : r;
  // الشبكة أولًا لتصل التحديثات، وإن انقطعت فآخر نسخة محفوظة.
  // لا نعيد صفحة أخرى بدل المطلوبة: ذلك يوقع البرنامج في إعادة تحميل لا تنتهي.
  e.respondWith(
    fetch(r).then(res => {
      if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(key, copy))); }
      return res;
    }).catch(async () => {
      const hit = await caches.match(key, {ignoreVary: page});
      if (hit) return hit;
      return page ? new Response(OFFLINE, {status: 503, headers: {'Content-Type': 'text/html; charset=utf-8'}}) : Response.error();
    })
  );
});
