'use client';
import {useEffect, useState} from 'react';
import {TEACHER_WEB} from './variant';

/** بريد «اتصل بنا» (طلب المستخدم 2026-12-30: البريد بدل الواتساب). */
export const SUPPORT_EMAIL = 'admin@madarschool.net';

// رقم الواتساب بقي لزر طلب التجربة في صفحة الهبوط، ولنسخ البرنامج المثبّتة قبل هذا التغيير.
// رقم الدعم يأتي من الموقع وليس من البرنامج نفسه، فيتغير عند الجميع بلا نسخة جديدة.
const KEY = 'madar_support';
const valid = (v: unknown): string | null => (typeof v === 'string' && /^\d{9,15}$/.test(v) ? v : null);

/** رقم واتساب الدعم بصيغة دولية، أو null إذا لم يُضبط بعد (فيختفي «اتصل بنا»)، أو undefined أثناء التحميل. */
export function useSupport(): string | null | undefined {
  const [phone, setPhone] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    let saved: string | null = null;
    try { saved = valid(localStorage.getItem(KEY)); } catch {}
    if (saved) setPhone(saved);
    fetch(`${TEACHER_WEB}/support.json`, {cache: 'no-store'})
      .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((d: {whatsapp?: unknown}) => {
        const p = valid(d.whatsapp);
        try { if (p) localStorage.setItem(KEY, p); else localStorage.removeItem(KEY); } catch {}
        if (active) setPhone(p);
      })
      .catch(() => { if (active) setPhone(saved); }); // بلا اتصال: آخر رقم معروف
    return () => { active = false; };
  }, []);
  return phone;
}
