'use client';
import {useEffect, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {loadMySignature, sheetHash, type SheetSignature} from '../../lib/signature';
import {btnStyle, cardStyle} from './PrincipalShell';
import type {Theme} from '../../lib/theme';

/**
 * اعتماد ورقة بتوقيع المدير. sheet = null يعني أن الورقة لم تجهز بعد.
 * content كل ما تعرضه الورقة: إذا تغيّر بعد الاعتماد اختفى التوقيع. لا يعمل إلا في حساب المدير، والقاعدة تفرض ذلك.
 */
export function useSheetSignature(isPrincipal: boolean, sheet: {key: string; title: string; content: unknown} | null) {
  const [state, setState] = useState<'off' | 'none' | 'ready'>('off');
  const [found, setFound] = useState<{text: string; hash: string; sig: SheetSignature | null} | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const text = sheet ? JSON.stringify([sheet.key, sheet.title, sheet.content]) : '';

  useEffect(() => {
    if (!isPrincipal) return;
    loadMySignature().then(({data, error}) => setState(error ? 'off' : data ? 'ready' : 'none'));
  }, [isPrincipal]);

  async function check(h: string) {
    const {data, error} = await supabase().rpc('sheet_signature', {p_key: sheet!.key, p_hash: h});
    if (error) throw error;
    return ((data ?? []) as SheetSignature[])[0] ?? null;
  }
  useEffect(() => {
    setFound(null); setError('');
    if (state !== 'ready' || !text) return;
    let on = true;
    (async () => {
      try {
        const h = await sheetHash(text);
        const sig = await check(h);
        if (on) setFound({text, hash: h, sig});
      } catch { if (on) setError('تعذر التحقق من اعتماد هذه الورقة.'); }
    })();
    return () => { on = false; };
  }, [state, text]);

  // نتيجة تخص المحتوى المعروض الآن بالضبط، لا محتوى سبقه.
  const now = found?.text === text ? found : null;
  async function run(sign: boolean) {
    if (!sheet || !now) return;
    const {hash} = now;
    if (!confirm(sign ? `اعتماد «${sheet.title}» بتوقيعك؟\nيظهر توقيعك عليها مع تاريخ اليوم.` : `سحب اعتمادك من «${sheet.title}»؟`)) return;
    setBusy(true); setError('');
    const {error} = sign
      ? await supabase().rpc('sign_sheet', {p_key: sheet.key, p_hash: hash, p_title: sheet.title})
      : await supabase().rpc('unsign_sheet', {p_key: sheet.key, p_hash: hash});
    try {
      if (error) throw error;
      const sig = await check(hash);
      setFound(f => f?.hash === hash ? {...f, sig} : f);
    } catch (e) { setError((e as {message?: string}).message || 'تعذر حفظ الاعتماد'); }
    setBusy(false);
  }
  return {state, ready: Boolean(now), sig: now?.sig ?? null, busy, error, sign: () => run(true), unsign: () => run(false)};
}

const day = (s: string) => new Date(s).toLocaleDateString('ar-SA', {dateStyle: 'medium', timeZone: 'Asia/Riyadh'});

export function SignBar({s, theme: t}: {s: ReturnType<typeof useSheetSignature>; theme: Theme}) {
  if (s.state === 'off') return null;
  return <div className="no-print" style={{...cardStyle, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center'}}>
    {s.state === 'none' ? <><span style={{flex: 1, minWidth: 200}}>تقدر تعتمد هذا التقرير بتوقيعك بعد إضافته.</span><Link href="/principal/signature" style={{...btnStyle(t), display: 'inline-flex', alignItems: 'center', textDecoration: 'none'}}>إضافة توقيعي</Link></>
      : s.sig ? <><b style={{flex: 1, minWidth: 200, color: '#1f6b45'}}>اعتمدتَ هذا التقرير بتوقيعك في {day(s.sig.signed_at)}</b><button type="button" disabled={s.busy} onClick={s.unsign} style={btnStyle(t)}>سحب الاعتماد</button></>
      : <><span style={{flex: 1, minWidth: 200}}>التقرير غير معتمد، ويُطبع بلا توقيع.</span><button type="button" disabled={s.busy || !s.ready} onClick={s.sign} style={{...btnStyle(t, true), opacity: s.ready ? 1 : .5}}>اعتماد بتوقيعي</button></>}
    {s.error && <p role="alert" style={{flexBasis: '100%', margin: 0, color: '#a12222'}}>{s.error}</p>}
  </div>;
}

/** مكان سطر التوقيع في الورقة المعتمدة. */
export function SignedLine({sig}: {sig: SheetSignature}) {
  return <div style={{marginTop: 4}}>
    <img src={sig.image} alt="التوقيع" style={{display: 'block', margin: '0 auto', maxWidth: 170, maxHeight: 75}}/>
    <small style={{fontSize: 11}}>تاريخ الاعتماد: {day(sig.signed_at)}</small>
  </div>;
}
