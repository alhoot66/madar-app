'use client';
import {useRef, useState, type CSSProperties, type ReactNode} from 'react';
import type {Student} from '../../lib/classroom';
import type {Theme} from '../../lib/theme';
import {lightBtn, mainBtn, MUTED, type Tools} from './ui';

const TILES: {id: string; icon: string; label: string; room?: boolean; secret?: boolean}[] = [
  {id: 'call', icon: '🎲', label: 'نداء', room: true}, {id: 'time', icon: '⏱️', label: 'المؤقت'}, {id: 'signals', icon: '📣', label: 'إشارات الفصل'},
  {id: 'points', icon: '⭐', label: 'المشاركة', room: true}, {id: 'ask', icon: '❓', label: 'سؤال وطالب', room: true}, {id: 'cheer', icon: '🎉', label: 'التحفيز', room: true},
  {id: 'groups', icon: '👥', label: 'المجموعات', room: true}, {id: 'seats', icon: '🪑', label: 'المقاعد', room: true}, {id: 'spot', icon: '🔦', label: 'الكشّاف'},
  {id: 'books', icon: '📚', label: 'الكتب الدراسية', room: true}, {id: 'behavior', icon: '⚖️', label: 'السلوك', room: true, secret: true}, {id: 'notes', icon: '📝', label: 'الملاحظات', room: true, secret: true},
];
const SIGNALS: {icon: string; boys: string; girls?: string}[] = [
  {icon: '🤫', boys: 'هدوء من فضلكم', girls: 'هدوء من فضلكن'}, {icon: '✋', boys: 'ارفع يدك قبل الإجابة', girls: 'ارفعي يدك قبل الإجابة'}, {icon: '💭', boys: 'فكّر وحدك', girls: 'فكّري وحدك'},
  {icon: '🤝', boys: 'ناقش زميلك', girls: 'ناقشي زميلتك'}, {icon: '✍️', boys: 'اكتب في دفترك', girls: 'اكتبي في دفترك'}, {icon: '👥', boys: 'عمل المجموعات'},
  {icon: '📖', boys: 'اقرأ بصمت', girls: 'اقرئي بصمت'}, {icon: '👏', boys: 'أحسنتم', girls: 'أحسنتن'},
];

/**
 * «أدوات الفصل»: أدوات الإدارة الصفية في لوحة جانبية، والسبورة تبقى مفتوحة بجانبها.
 * السلوك والملاحظات لا تُعرض إلا بعد تنبيه، لأن الفصل كله يرى الشاشة.
 */
export function BoardRoom({t, girls, side, bottom, tools, render, onCall, onTime, onSpot, close}: {
  t: Theme; girls: boolean; side: 'right' | 'left'; bottom: number; tools: Tools | null; render: (id: string, tools: Tools) => ReactNode;
  onCall: () => void; onTime: () => void; onSpot: () => void; close: () => void;
}) {
  const [tab, setTab] = useState('');
  const [seen, setSeen] = useState(false); // وافق على عرض القسم الخاص هذه المرة
  const [wide, setWide] = useState(false);
  const [student, setStudent] = useState<Student | null>(null);
  const [signal, setSignal] = useState<typeof SIGNALS[number] | null>(null);
  const tile = TILES.find(x => x.id === tab);
  const word = (s: typeof SIGNALS[number]) => girls ? s.girls ?? s.boys : s.boys;

  function choose(id: string) {
    setSeen(false); setStudent(null);
    if (id === 'call') onCall(); else if (id === 'time') onTime(); else if (id === 'spot') onSpot(); else setTab(id);
  }
  const head: CSSProperties = {display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderBottom: `1.5px solid ${t.accent}`};
  // في السبورة، لمس الاسم يعرض النقاط فقط. الملاحظات السابقة خلف تنبيه.
  const shown: Tools | null = tools && {...tools, open: tile?.secret ? tools.open : setStudent};

  return <>
    <aside aria-label="أدوات الفصل" style={{position: 'absolute', top: 12, bottom, [side]: 12, width: wide ? 'min(1000px, calc(100% - 24px))' : 'min(460px, calc(100% - 24px))', zIndex: 3, display: 'flex', flexDirection: 'column', background: 'white', color: t.primary, borderRadius: 22, border: `1.5px solid ${t.accent}`, boxShadow: '0 8px 34px rgba(9,40,50,.28)', overflow: 'hidden', transition: 'width .2s'}}>
      <div style={head}>
        {tab && <button type="button" onClick={() => choose('')} style={lightBtn(t)}>رجوع</button>}
        <b style={{flex: 1, fontSize: 19}}>{tile?.label ?? 'أدوات الفصل'}</b>
        {tab && <button type="button" onClick={() => setWide(!wide)} style={lightBtn(t)}>{wide ? 'تصغير' : 'توسيع'}</button>}
        <button type="button" onClick={close} style={lightBtn(t)}>إغلاق</button>
      </div>
      <div style={{flex: 1, minHeight: 0, overflow: 'auto', padding: '0 12px 14px'}}>
        {!tab && <div style={{display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, marginTop: 14}}>
          {TILES.filter(x => tools || !x.room).map(x => (
            <button key={x.id} type="button" onClick={() => choose(x.id)} style={{...lightBtn(t), minHeight: 92, padding: 4, fontSize: 15, border: `1.5px solid ${t.accent}`, background: x.secret ? '#f3f5f7' : t.soft}}>
              <span aria-hidden="true" style={{display: 'block', fontSize: 28, marginBottom: 4}}>{x.icon}</span>{x.id === 'call' ? girls ? 'نداء طالبة' : 'نداء طالب' : x.label}
              {x.secret && <small style={{display: 'block', color: MUTED, fontWeight: 400}}>خاص</small>}
            </button>))}
        </div>}
        {tab === 'signals' && <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10, marginTop: 14}}>
          {SIGNALS.map(s => <button key={s.icon} type="button" onClick={() => setSignal(s)} style={{...lightBtn(t), minHeight: 92, fontSize: 16}}><span aria-hidden="true" style={{display: 'block', fontSize: 30, marginBottom: 4}}>{s.icon}</span>{word(s)}</button>)}
        </div>}
        {tile?.secret && !seen && <div role="alert" style={{marginTop: 20, padding: 18, borderRadius: 16, background: '#fff4e5', color: '#6b3a00', lineHeight: 1.8, fontSize: 17}}>
          <b>الفصل كله يرى هذه الشاشة.</b><br/>قسم «{tile.label}» فيه معلومات خاصة {girls ? 'بالطالبات. أوقفي العرض أولًا، أو افتحيه' : 'بالطلاب. أوقف العرض أولًا، أو افتحه'} من جوالك.
          <button type="button" onClick={() => choose('')} style={{...mainBtn(t), marginTop: 14}}>رجوع</button>
          <button type="button" onClick={() => setSeen(true)} style={{...lightBtn(t), width: '100%', marginTop: 8}}>عرض على أي حال</button>
        </div>}
        {tab && tab !== 'signals' && shown && (!tile?.secret || seen) && render(tab, shown)}
      </div>
      {student && tools && <div style={{padding: 14, borderTop: `1.5px solid ${t.accent}`, background: t.soft}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10}}><b style={{flex: 1, fontSize: 18}}>{student.full_name}</b><button type="button" onClick={() => setStudent(null)} style={lightBtn(t)}>إخفاء</button></div>
        <div style={{display: 'flex', gap: 8}}>
          <button type="button" onClick={() => tools.addPoint(student.id)} style={{...mainBtn(t), flex: 1}}>+ نقطة مشاركة ({tools.today(student.id)})</button>
          <button type="button" disabled={!tools.today(student.id)} onClick={() => tools.undoPoint(student.id)} style={{...lightBtn(t), opacity: tools.today(student.id) ? 1 : .4}}>تراجع</button>
        </div>
      </div>}
    </aside>
    {signal && <button type="button" onClick={() => setSignal(null)} aria-label={`${word(signal)}. إخفاء الإشارة`} style={{position: 'absolute', inset: 0, zIndex: 5, border: 0, background: `${t.primaryDark}ee`, color: 'white', fontFamily: 'inherit', cursor: 'pointer', display: 'grid', placeItems: 'center', alignContent: 'center', gap: '3vmin'}}>
      <span aria-hidden="true" style={{display: 'grid', placeItems: 'center', width: '40vmin', height: '40vmin', borderRadius: '50%', background: 'white', fontSize: '21vmin', boxShadow: `0 0 0 12px ${t.accent}55`}}>{signal.icon}</span>
      <b style={{fontSize: 'clamp(30px, 9vmin, 110px)'}}>{word(signal)}</b>
      <span style={{fontSize: 18, opacity: .8}}>{girls ? 'المسي' : 'المس'} الشاشة للعودة</span>
    </button>}
  </>;
}

/** «الكشّاف»: تعتيم السبورة إلا دائرة تتبع اليد. */
export function Spotlight({t, size, close}: {t: Theme; size: {w: number; h: number}; close: () => void}) {
  const [s, set] = useState({x: size.w / 2, y: size.h * .4, r: Math.min(size.w, size.h) * .2});
  const on = useRef(false);
  const go = (e: React.PointerEvent) => { const b = e.currentTarget.getBoundingClientRect(); set(v => ({...v, x: e.clientX - b.left, y: e.clientY - b.top})); };
  const big = (k: number) => set(v => ({...v, r: Math.min(size.w / 2, Math.max(50, v.r * k))}));
  const b: CSSProperties = {...lightBtn(t), minHeight: 56, fontSize: 17, padding: '0 22px'};
  return <div style={{position: 'absolute', inset: 0, zIndex: 4}}>
    <div role="img" aria-label="الكشّاف" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); on.current = true; go(e); }} onPointerMove={e => { if (on.current) go(e); }} onPointerUp={() => { on.current = false; }} onPointerCancel={() => { on.current = false; }}
      style={{position: 'absolute', inset: 0, touchAction: 'none', cursor: 'move', background: `radial-gradient(circle at ${s.x}px ${s.y}px, transparent ${s.r}px, rgba(6,24,24,.9) ${s.r + 5}px)`}}/>
    <div style={{position: 'absolute', bottom: 20, left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: 10}}>
      <button type="button" onClick={() => big(1.25)} style={b}>أكبر</button><button type="button" onClick={() => big(.8)} style={b}>أصغر</button><button type="button" onClick={close} style={b}>إغلاق</button>
    </div>
  </div>;
}
