'use client';
import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {flushSync} from 'react-dom';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {loadMyMarks, type MarkKind, type Marks} from '../../lib/signature';
import {usePrincipalName} from './PrincipalName';
import {IS_TEACHER_APP} from '../../lib/variant';

/**
 * توقيع المدير وختمه عند اسمه في كل ورقة تُطبع.
 * <PrincipalMarks> يوضع تحت اسم المدير، و<MarksBar> شريط واحد أسفل الشاشة يظهر للمدير وحده متى وُجدت ورقة فيها اسمه.
 * الاختيار يخص الورقة المعروضة الآن: إذا تغيّر أي شيء فيها أُلغي وعادت بلا توقيع ولا ختم.
 */
type State = {marks: Marks | null; show: Record<MarkKind, boolean>; day: string; slots: number; changed: boolean};
const NONE = {signature: false, stamp: false};
const START: State = {marks: null, show: NONE, day: '', slots: 0, changed: false};
let state = START;
const listeners = new Set<() => void>();
const set = (p: Partial<State>) => { state = {...state, ...p}; listeners.forEach(f => f()); };
const useMarks = () => useSyncExternalStore(f => { listeners.add(f); return () => { listeners.delete(f); }; }, () => state, () => START);

const slots = new Set<HTMLElement>();
let sheetText = ''; // نص الورقة وقت الاختيار

/** كل ما في الورقة من نص وقيم، بلا الأزرار وبلا مكان التوقيع نفسه. */
function readSheets(): string {
  const roots = new Set([...slots].map(s => s.closest('.cert-view, main') ?? document.body));
  const out: string[] = [location.pathname + location.search];
  const walk = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) { out.push(n.nodeValue ?? ''); return; }
    if (!(n instanceof HTMLElement)) { n.childNodes.forEach(walk); return; }
    if (n.matches('.no-print, [data-principal-marks], script, style, button, [role=status]')) return;
    if (n instanceof HTMLInputElement) { out.push(n.type === 'checkbox' || n.type === 'radio' ? String(n.checked) : n.value); return; }
    if (n instanceof HTMLTextAreaElement || n instanceof HTMLSelectElement) { out.push(n.value); return; }
    n.childNodes.forEach(walk);
  };
  roots.forEach(walk);
  return out.join('\n');
}

const shown = () => state.show.signature || state.show.stamp;
function check() {
  if (shown() && readSheets() !== sheetText) set({show: NONE, changed: true});
}
function toggle(kind: MarkKind) {
  if (!shown()) sheetText = readSheets(); else check();
  set({show: {...state.show, [kind]: !state.show[kind]}, day: new Date().toLocaleDateString('ar-SA', {dateStyle: 'medium', timeZone: 'Asia/Riyadh'}), changed: false});
}

/** بعد إضافة التوقيع أو الختم أو حذفهما، أو تغيّر الحساب: تُقرأ الصور من جديد. */
export function forgetMarks(): void { set({marks: null, show: NONE, changed: false}); }

/**
 * اسم المدير ومكان توقيعه وختمه. children سطر التوقيع باليد، ويختفي إذا ظهر التوقيع ويصير الاسم تحته.
 * compact للجداول: الاسم مكتوب قبله في السطر نفسه.
 */
export function PrincipalMarks({children, label, fallback, compact = false}: {children?: React.ReactNode; label?: string; fallback?: string; compact?: boolean}) {
  const ref = useRef<HTMLSpanElement>(null);
  const {marks, show, day} = useMarks();
  const name = usePrincipalName();
  useEffect(() => {
    const el = ref.current!;
    slots.add(el); set({slots: slots.size});
    return () => { slots.delete(el); set({slots: slots.size, ...(slots.size ? {} : {show: NONE, changed: false})}); };
  }, []);
  const signature = show.signature && marks?.signature, stamp = show.stamp && marks?.stamp;
  const h = compact ? ['11mm', '14mm'] : ['20mm', '26mm'];
  return <span ref={ref} data-principal-marks="">
    {!compact && !signature && <>{(name || fallback) && <>{label}{name || fallback}</>}{children}</>}
    {(signature || stamp) && <span style={{display: compact ? 'inline-flex' : 'flex', alignItems: 'center', justifyContent: 'center', gap: '2mm', verticalAlign: 'middle', marginInlineStart: compact ? '3mm' : 0, marginTop: compact ? 0 : '1mm', breakInside: 'avoid'}}>
      {signature && <img src={signature} alt="توقيع المدير" style={{maxHeight: h[0], maxWidth: '42mm'}}/>}
      {stamp && <img src={stamp} alt="ختم المدرسة" style={{maxHeight: h[1], maxWidth: '42mm'}}/>}
      {compact && <small style={{fontSize: 10}}>{day}</small>}
    </span>}
    {signature && !compact && <b style={{display: 'block', textAlign: 'center'}}>{name}</b>}
    {(signature || stamp) && !compact && <small style={{display: 'block', textAlign: 'center', fontSize: 11, lineHeight: 1.5}}>التاريخ: {day}</small>}
  </span>;
}

const CSS = `
.marks-bar{position:fixed;z-index:75;bottom:calc(14px + env(safe-area-inset-bottom,0px));left:50%;transform:translateX(-50%);display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px 10px;box-sizing:border-box;max-width:min(620px,calc(100vw - 24px));padding:10px 14px;border-radius:16px;background:white;color:#1c2b28;border:1px solid #c9d6df;box-shadow:0 8px 28px rgba(15,44,73,.22);font-size:15px}
.marks-bar button,.marks-bar a{min-height:42px;padding:0 16px;box-sizing:border-box;border-radius:11px;border:1.5px solid #1f6b45;background:white;color:#1f6b45;font:inherit;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:7px;text-decoration:none}
.marks-bar button[aria-pressed=true]{background:#1f6b45;color:white}
.marks-bar p{flex-basis:100%;margin:0;text-align:center;font-size:13px;line-height:1.6}
.marks-room{height:90px}
@media(max-width:900px){.marks-bar{bottom:calc(82px + env(safe-area-inset-bottom,0px));width:max-content}.marks-room{height:160px}}
@media print{.marks-bar,.marks-room{display:none!important}}`;

/** شريط المدير: يضع التوقيع أو الختم أو كليهما على الورقة المعروضة قبل طباعتها. */
export function MarksBar() {
  const {marks, show, slots: count, changed} = useMarks();
  const [principal, setPrincipal] = useState(false);
  const need = count > 0 && !marks && !IS_TEACHER_APP;

  useEffect(() => {
    if (!need) return;
    let on = true;
    (async () => {
      const {data: school, error} = await supabase().rpc('my_principal_school');
      const mine = !error && Boolean(school);
      const r = mine ? await loadMyMarks() : null;
      if (!on) return;
      setPrincipal(mine && !r?.error); set({marks: r?.marks ?? {}});
    })().catch(() => {});
    return () => { on = false; };
  }, [need]);

  useEffect(() => {
    let user: string | null | undefined;
    const {data} = supabase().auth.onAuthStateChange((_e, session) => {
      const id = session?.user.id ?? null;
      if (user !== undefined && id !== user) { setPrincipal(false); forgetMarks(); }
      user = id;
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const active = show.signature || show.stamp;
  useEffect(() => {
    if (!active) return;
    const o = new MutationObserver(check);
    o.observe(document.body, {childList: true, characterData: true, subtree: true});
    // قبل الطباعة مباشرة: لا تخرج ورقة تغيّرت بعد الاختيار وعليها توقيع.
    const last = () => flushSync(check);
    addEventListener('input', check); addEventListener('change', check); addEventListener('beforeprint', last);
    return () => { o.disconnect(); removeEventListener('input', check); removeEventListener('change', check); removeEventListener('beforeprint', last); };
  }, [active]);

  if (!principal || !marks || count === 0) return null;
  const button = (kind: MarkKind, label: string) => marks[kind]
    ? <button type="button" aria-pressed={show[kind]} onClick={() => toggle(kind)}>{show[kind] ? '✓ ' : ''}{label}</button>
    : <Link href="/principal/signature">إضافة {label}</Link>;
  return <><div className="marks-room" aria-hidden="true"/><div className="marks-bar" role="group" aria-label="التوقيع والختم على الورقة">
    <style>{CSS}</style>
    <b>عند اسمك في الورقة:</b>{button('signature', 'التوقيع')}{button('stamp', 'الختم')}
    {changed ? <p role="alert" style={{color: '#a12222'}}>تغيّرت الورقة، فأُزيل التوقيع والختم. راجعها ثم اخترهما من جديد.</p>
      : active && count > 1 ? <p>سيظهر في {count} مواضع من الأوراق المعروضة.</p> : null}
  </div></>;
}
