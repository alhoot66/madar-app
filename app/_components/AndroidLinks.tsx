'use client';
import {useEffect} from 'react';
import {isAndroidApp, openExternal} from '../../lib/android';

// في تطبيق أندرويد: روابط واتساب والاتصال وأي موقع خارجي تُفتح في تطبيقاتها،
// لأن نافذة التطبيق الواحدة لا تفتح نوافذ جديدة.
export function AndroidLinks() {
  useEffect(() => {
    if (!isAndroidApp()) return;
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a) return;
      const url = new URL(a.href, location.href);
      const external = url.origin !== location.origin && /^(https?|tel|sms|mailto|whatsapp):$/.test(url.protocol);
      if (!external) return;
      if (openExternal(url.href)) e.preventDefault();
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  return null;
}
