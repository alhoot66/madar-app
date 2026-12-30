'use client';
import {useEffect, useRef, useState} from 'react';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {supabase} from '../../lib/supabase';
import {useAssistantMode, type AssistantMode} from '../../lib/assistant';
import {IS_PRINCIPAL_APP, IS_TEACHER_APP} from '../../lib/variant';
import {findHelp, HELP, type Audience} from '../../supabase/functions/assistant/help';
import {MAX_ANSWER, MAX_MESSAGES, MAX_QUESTION, type ChatMessage} from '../../supabase/functions/assistant/chat';

// «مساعد مدار»: زر صغير على جانب الشاشة في كل الصفحات (طلب المستخدم 2026-12-30).
// لا يظهر حتى يُضبط SUPPORT_ASSISTANT في Vercel (lib/assistant.ts). وإن تعذر الذكاء الاصطناعي يجيب من الإجابات الجاهزة.

/** notice: لماذا لم يجب الذكاء الاصطناعي. ai: إجابة منه، وهي وحدها تُرسل مع السؤال التالي. */
type Entry = {question: string; answer: string; ai?: boolean; notice?: string; more?: string[]};

const FIRST: Record<Audience | 'login', string[]> = {
  login: ['كيف أدخل إلى مدار؟', 'نسيت كلمة المرور', 'لم أجد اسمي في رابط المدرسة', 'ليس لدي حساب، كيف أسجل؟'],
  teacher: ['كيف أسجل الغياب؟', 'كيف أرصد الدرجات؟', 'كيف أعمل اختبارًا؟', 'كيف أضيف الكتاب المدرسي؟'],
  admin: ['كيف أضيف الطلاب؟', 'كيف يدخل المعلمون إلى مدار؟', 'كيف أنشئ جدول الحصص؟', 'كيف أوزع حصص الانتظار؟'],
};
type Look = 'circle' | 'tab' | 'pill';
const LOOK = (typeof window !== 'undefined' && (window as any).__look || 'circle') as Look; // مؤقت للتصوير
const Logo = ({white, w}: {white?: boolean; w: number}) => <span aria-hidden="true" className={white ? 'a-logo white' : 'a-logo'} style={{width: w, height: Math.round(w * .49)}}/>;
const LOGIN_PAGES = ['/login', '/register', '/register-staff', '/register-solo', '/forgot-password', '/reset-password', '/change-password', '/join', '/s', '/contact', '/privacy'];

export function Assistant() {
  const mode = useAssistantMode();
  return mode === 'off' ? null : <Helper mode={mode}/>;
}

function Helper({mode}: {mode: AssistantMode}) {
  const path = (usePathname() ?? '').replace(/\/+$/, '');
  const office = path.startsWith('/principal') || path.startsWith('/admin');
  const audience: Audience = IS_PRINCIPAL_APP ? 'admin' : IS_TEACHER_APP ? 'teacher' : office ? 'admin' : 'teacher';
  const [open, setOpen] = useState(false);
  const [log, setLog] = useState<Entry[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const opener = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const last = useRef<HTMLDivElement>(null);
  const turn = useRef(0); // إجابة وصلت بعد تسجيل الخروج أو مسح المحادثة تُهمل

  // جهاز مشترك: لا تبقى أسئلة من خرج لمن يدخل بعده.
  useEffect(() => { if (path === '/login') { turn.current++; setLog([]); setBusy(''); setOpen(false); } }, [path]);
  useEffect(() => { if (open) field.current?.focus(); }, [open]);
  useEffect(() => { last.current?.scrollIntoView({block: 'nearest'}); }, [log, busy, open]);

  function close() { setOpen(false); setTimeout(() => opener.current?.focus()); }

  function ready(question: string, notice?: string): Entry {
    const [best, ...others] = findHelp(question, audience);
    return {question, notice, answer: best?.a ?? 'لم أجد إجابة لهذا السؤال. جرّب كلمات أخرى، مثل: الغياب، الدرجات، كلمة المرور.', more: others.map(o => o.q)};
  }

  async function ask(raw: string) {
    const question = raw.trim();
    if (!question || busy) return;
    setText('');
    if (mode === 'ready') { setLog(l => [...l, ready(question)]); return; }
    const mine = ++turn.current;
    setBusy(question);
    const past: ChatMessage[] = log.filter(e => e.ai).slice(-(MAX_MESSAGES - 1) / 2)
      .flatMap(e => [{role: 'user' as const, text: e.question}, {role: 'assistant' as const, text: e.answer.slice(0, MAX_ANSWER)}]);
    let entry: Entry;
    try {
      const {data, error} = await supabase().functions.invoke('assistant', {body: {audience, messages: [...past, {role: 'user', text: question}]}});
      if (!error && typeof data?.text === 'string') entry = {question, answer: data.text, ai: true};
      else {
        let why = 'تعذر الوصول إلى المساعد الذكي.';
        try { const body = await (error as {context?: Response} | null)?.context?.json(); if (typeof body?.error === 'string') why = body.error; } catch {}
        entry = ready(question, why);
      }
    } catch { entry = ready(question, 'تعذر الوصول إلى المساعد الذكي.'); }
    if (turn.current !== mine) return;
    setBusy(''); setLog(l => [...l, entry]);
  }

  const chip = (q: string) => <button key={q} type="button" disabled={!!busy} onClick={() => ask(q)}
    style={{textAlign: 'right', minHeight: 44, padding: '8px 14px', borderRadius: 12, border: '1px solid var(--a-line)', background: 'white', color: 'var(--a-blue)', fontFamily: 'inherit', fontSize: 15, fontWeight: 700, cursor: 'pointer'}}>{q}</button>;
  const asked: React.CSSProperties = {justifySelf: 'start', maxWidth: '88%', padding: '10px 14px', borderRadius: '14px 4px 14px 14px', background: 'var(--a-blue)', color: 'white', overflowWrap: 'anywhere'};
  const contact = office ? '/principal/contact' : '/contact';

  return <div className="assist">
    <style>{`
.assist { --a-blue: #154885; --a-green: #2f7d44; --a-line: #cfe3d5; --a-bg: #f6faf7; }
html[data-school="girls"] .assist { --a-blue: #4a2353; --a-green: #8a4f99; --a-line: #e4d2e9; --a-bg: #fbf7fc; }
.a-logo { display: block; background: url(/brand/assistant-logo.svg) center / contain no-repeat; }
html[data-school="girls"] .a-logo { background-image: url(/brand/assistant-logo-girls.svg); }
.a-logo.white, html[data-school="girls"] .a-logo.white { background-image: url(/brand/assistant-logo-white.svg); }
.assist-tab { position: fixed; z-index: 40; border: 0; font-family: inherit; font-weight: 700; cursor: pointer; display: grid; place-items: center; background: white; color: var(--a-blue); }
.assist-tab.circle { left: 14px; bottom: calc(16px + env(safe-area-inset-bottom, 0px)); width: 68px; height: 68px; border-radius: 50%; border: 3px solid var(--a-green); box-shadow: 0 4px 16px rgba(21,72,133,.32); }
.assist-tab.tab { left: 0; top: 56%; width: 62px; padding: 9px 4px 0; border-radius: 0 14px 14px 0; overflow: hidden; box-shadow: 0 3px 14px rgba(21,72,133,.35); }
.assist-tab.tab b { display: block; width: calc(100% + 8px); margin-top: 8px; padding: 4px 0 5px; background: var(--a-green); color: white; font-size: 13px; }
.assist-tab.pill { left: 14px; bottom: calc(16px + env(safe-area-inset-bottom, 0px)); min-height: 54px; padding: 0 18px 0 14px; border-radius: 27px; grid-auto-flow: column; gap: 10px; font-size: 16px; background: var(--a-blue); color: white; box-shadow: 0 4px 16px rgba(21,72,133,.4); }
.assist-panel { position: fixed; z-index: 45; left: 18px; bottom: 18px; width: 390px; max-width: calc(100vw - 36px); height: min(620px, calc(100dvh - 36px)); display: flex; flex-direction: column; background: var(--a-bg); color: #1e293b; border-radius: 18px; overflow: hidden; box-shadow: 0 12px 40px rgba(21,72,133,.35); }
.assist-head { display: flex; align-items: center; gap: 12px; padding: 12px 16px; background: white; color: var(--a-blue); border-bottom: 4px solid var(--a-green); }
.assist-head .x { min-width: 64px; min-height: 44px; border: 1px solid currentColor; border-radius: 10px; background: transparent; color: inherit; font-family: inherit; font-size: 15px; font-weight: 700; cursor: pointer; }
.assist-head.tab { background: var(--a-green); color: white; border: 0; }
.assist-head.tab .logo { background: white; border-radius: 10px; padding: 8px 7px; display: grid; }
.assist-head.pill { background: var(--a-blue); color: white; border: 0; }
.assist-tab:focus-visible, .assist-panel button:focus-visible, .assist-panel a:focus-visible, .assist-panel input:focus-visible { outline: 3px solid #f59e0b; outline-offset: 2px; }
@media (max-width: 760px) { .assist-panel { left: 0; right: 0; bottom: 0; width: 100%; max-width: none; height: 82dvh; border-radius: 18px 18px 0 0; } }
@media print { .assist-tab, .assist-panel { display: none !important; } }`}</style>
    {!open && <button ref={opener} type="button" className={`assist-tab ${LOOK}`} onClick={() => setOpen(true)} aria-label="افتح مساعد مدار">
      {LOOK === 'circle' ? <Logo w={52}/> : LOOK === 'tab' ? <><Logo w={50}/><b>مساعد</b></> : <><Logo white w={40}/>اسأل مدار</>}
    </button>}
    {open && <section className="assist-panel" role="dialog" aria-labelledby="assist-title" onKeyDown={e => { if (e.key === 'Escape') close(); }}>
      <header className={`assist-head ${LOOK}`}>
        <span className="logo"><Logo white={LOOK === 'pill'} w={LOOK === 'tab' ? 46 : 58}/></span>
        <div style={{flex: 1}}>
          <h2 id="assist-title" style={{margin: 0, fontSize: 18}}>مساعد مدار</h2>
          <small style={{opacity: .9}}>{mode === 'ai' ? 'يجيب بالذكاء الاصطناعي، وقد يخطئ' : 'إجابات جاهزة عن استخدام مدار'}</small>
        </div>
        <button type="button" className="x" onClick={close}>إغلاق</button>
      </header>
      <div aria-live="polite" style={{flex: 1, overflowY: 'auto', padding: 14, display: 'grid', gap: 12, alignContent: 'start', lineHeight: 1.8, fontSize: 16}}>
        {!log.length && !busy && <>
          {LOOK === 'pill' && <div style={{display: 'grid', placeItems: 'center', padding: '10px 0 2px'}}><Logo w={150}/></div>}
          <p style={{margin: 0}}>أهلًا بك. اسألني عن طريقة استخدام مدار، أو اختر سؤالًا:</p>
          {FIRST[LOGIN_PAGES.includes(path) ? 'login' : audience].filter(q => HELP.some(h => h.q === q)).map(chip)}
        </>}
        {log.map((e, i) => <div key={i} ref={i === log.length - 1 && !busy ? last : undefined} style={{display: 'grid', gap: 8}}>
          <div style={asked}>{e.question}</div>
          {e.notice && <small style={{color: '#78350f'}}>{e.notice} هذه أقرب إجابة جاهزة:</small>}
          <div style={{justifySelf: 'end', maxWidth: '92%', padding: '10px 14px', borderRadius: '4px 14px 14px 14px', background: 'white', border: '1px solid #e2e8f0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere'}}>{e.answer}</div>
          {i === log.length - 1 && !!e.more?.length && <><small style={{color: '#475569'}}>أو ربما تقصد:</small>{e.more.map(chip)}</>}
        </div>)}
        {busy && <div ref={last} style={{display: 'grid', gap: 8}}><div style={asked}>{busy}</div><div role="status" style={{justifySelf: 'end', color: '#475569'}}>يكتب الإجابة...</div></div>}
        {!!log.length && <Link href={contact} onClick={() => setOpen(false)} style={{color: 'var(--a-blue)', fontWeight: 700, padding: '6px 0'}}>لم تجد الجواب؟ تواصل معنا</Link>}
      </div>
      <form onSubmit={e => { e.preventDefault(); ask(text); }} style={{padding: '10px 14px calc(12px + env(safe-area-inset-bottom, 0px))', borderTop: '1px solid #e2e8f0', background: 'white'}}>
        <small style={{display: 'block', marginBottom: 6, color: '#78350f'}}>لا تكتب أسماء الطلاب أو أي معلومات عنهم.</small>
        <div style={{display: 'flex', gap: 8}}>
          <input ref={field} value={text} maxLength={MAX_QUESTION} onChange={e => setText(e.target.value)} aria-label="سؤالك" placeholder="اكتب سؤالك" enterKeyHint="send"
            style={{flex: 1, minWidth: 0, minHeight: 48, boxSizing: 'border-box', padding: '0 12px', border: '1px solid #94a3b8', borderRadius: 10, fontFamily: 'inherit', fontSize: 16}}/>
          <button disabled={!!busy || !text.trim()} style={{minWidth: 72, minHeight: 48, border: 0, borderRadius: 10, background: 'var(--a-green)', color: 'white', fontFamily: 'inherit', fontSize: 16, fontWeight: 700, cursor: 'pointer', opacity: busy || !text.trim() ? .55 : 1}}>إرسال</button>
        </div>
      </form>
    </section>}
  </div>;
}
