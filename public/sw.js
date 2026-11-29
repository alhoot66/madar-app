// عامل الخدمة: يحفظ صفحات مَدَار وملفاتها بعد أول زيارة لتعمل دون اتصال.
// بيانات المدرسة تأتي من Supabase (موقع آخر) ولا تُحفظ هنا أبدًا.
const CACHE = 'madar-shell-v2';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const r = e.request;
  const url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/auth')) return;
  // الشبكة أولًا لتصل التحديثات، وإن انقطعت فآخر نسخة محفوظة.
  e.respondWith(
    fetch(r).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); }
      return res;
    }).catch(() => caches.match(r).then(hit => hit || caches.match('/')))
  );
});
