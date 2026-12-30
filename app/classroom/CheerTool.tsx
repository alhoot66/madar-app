'use client';
import {useCallback, useEffect, useState} from 'react';
import {supabase} from '../../lib/supabase';
import {localRead, localWrite} from '../../lib/classroom';
import {Certificates} from './Certificates';
import {card, lightBtn, mainBtn, MUTED, type Tools} from './ui';

const SOUND = 'madar_cheer_sound';
export const soundOn = () => localRead<boolean>(SOUND) !== false;

const praise = (girls: boolean, young: boolean) => young
  ? (girls ? ['أحسنتِ يا بطلة', 'ممتازة يا نجمة', 'رائعة، واصلي', 'برافو عليكِ'] : ['أحسنت يا بطل', 'ممتاز يا نجم', 'رائع، واصل', 'برافو عليك'])
  : (girls ? ['أحسنتِ', 'إجابة موفقة', 'تميّز يستحق الشكر', 'بارك الله فيكِ'] : ['أحسنت', 'إجابة موفقة', 'تميّز يستحق الشكر', 'بارك الله فيك']);
const praiseAll = (girls: boolean) => girls ? 'أحسنتنّ يا بطلات' : 'أحسنتم يا أبطال';
export const firstPraise = (girls: boolean, young: boolean) => praise(girls, young)[0];

const REASONS = ['المشاركة المتميزة في الحصة', 'التفوق الدراسي', 'حسن السلوك والانضباط', 'التحسن الملحوظ في المستوى'];
const MEDALS = ['🥇', '🥈', '🥉'];

/** «التحفيز»: عبارة تشجيع بمفرقعات، وأفضل ثلاثة مشاركة، وشهادة شكر للطباعة. */
export function CheerTool({tools: {t, girls, room, today, total, celebrate}, young, className, school, userId}: {tools: Tools; young: boolean; className: string; school: string; userId: string}) {
  const [who, setWho] = useState(''); // فارغ = الفصل كله
  const [custom, setCustom] = useState('');
  const [sound, setSound] = useState(soundOn);
  const [span, setSpan] = useState<'today' | 'all'>('today');
  const [reason, setReason] = useState(REASONS[0]);
  const [print, setPrint] = useState<string[] | null>(null);
  const [teacher, setTeacher] = useState<string>();
  const closePrint = useCallback(() => setPrint(null), []);

  useEffect(() => {
    let on = true;
    // بلا رد: نكمل دون الاسم (نقاط للكتابة باليد) بدل تعطيل طباعة الشهادة.
    const none = () => { if (on) setTeacher(n => n ?? ''); };
    const late = setTimeout(none, 8000);
    supabase().from('profiles').select('full_name').eq('user_id', userId).maybeSingle().then(({data}) => { if (on) setTeacher((data?.full_name as string | undefined) ?? ''); }, none);
    return () => { on = false; clearTimeout(late); };
  }, [userId]);

  const student = room.students.find(s => s.id === who);
  const cheer = (title: string) => celebrate(title, student ? [student.full_name] : []);

  // المتساوون في النقاط لهم المركز نفسه، فلا يُستبعد أحد منهم.
  const score = span === 'today' ? today : total;
  const ranked = room.students.map(s => ({...s, n: score(s.id)})).filter(s => s.n > 0).sort((a, b) => b.n - a.n)
    .map((s, _, all) => ({...s, rank: all.filter(x => x.n > s.n).length})).filter(s => s.rank < 3);
  const tooMany = ranked.length > 6;

  const field: React.CSSProperties = {width: '100%', boxSizing: 'border-box', minHeight: 46, padding: '8px 10px', borderRadius: 12, border: '1.5px solid #d5dee7', background: 'white', color: '#0b2c3d', fontFamily: 'inherit', fontSize: 16, display: 'block', marginTop: 4};
  const chips: React.CSSProperties = {display: 'flex', flexWrap: 'wrap', gap: 8, margin: '10px 0'};

  return <>
    <section style={card(t)}>
      <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
        <b style={{fontSize: 18, flex: 1}}>التحفيز</b>
        <button type="button" aria-pressed={sound} onClick={() => { setSound(!sound); localWrite(SOUND, !sound); }} style={lightBtn(t)}>{sound ? '🔊 الصوت يعمل' : '🔇 الصوت مغلق'}</button>
      </div>
      <label style={{display: 'block', marginTop: 8}}>لمن؟
        <select value={who} onChange={e => setWho(e.target.value)} style={field}>
          <option value="">الفصل كله</option>
          {room.students.map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}
        </select>
      </label>
      <div style={chips}>
        {(student ? praise(girls, young) : [praiseAll(girls)]).map(p => <button key={p} type="button" onClick={() => cheer(p)} style={{...lightBtn(t, true), minHeight: 50, fontSize: 17}}>🎉 {p}</button>)}
      </div>
      <form onSubmit={e => { e.preventDefault(); if (custom.trim()) cheer(custom.trim()); }} style={{display: 'flex', gap: 8, alignItems: 'end'}}>
        <label style={{flex: 1, minWidth: 0}}>أو عبارة من عندك<input value={custom} maxLength={60} onChange={e => setCustom(e.target.value)} style={field}/></label>
        <button type="submit" disabled={!custom.trim()} style={{...lightBtn(t), minHeight: 46, opacity: custom.trim() ? 1 : .5}}>عرض</button>
      </form>
    </section>

    <section style={card(t)}>
      <b style={{fontSize: 18}}>أفضل 3 مشاركة</b>
      <div style={chips}>
        <button type="button" aria-pressed={span === 'today'} onClick={() => setSpan('today')} style={lightBtn(t, span === 'today')}>اليوم</button>
        <button type="button" aria-pressed={span === 'all'} onClick={() => setSpan('all')} style={lightBtn(t, span === 'all')}>منذ البداية</button>
      </div>
      {!ranked.length && <p style={{color: MUTED, lineHeight: 1.7}}>لا توجد نقاط مشاركة {span === 'today' ? 'اليوم' : 'بعد'}. أضف النقاط من «المشاركة» أو «سؤال وطالب» لتظهر الأسماء هنا.</p>}
      {ranked.map(s => (
        <div key={s.id} style={{display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderTop: '1px solid #eef2f6', fontSize: 17}}>
          <span role="img" aria-label={`المركز ${s.rank + 1}`} style={{fontSize: 26}}>{MEDALS[s.rank]}</span>
          <b style={{flex: 1, minWidth: 0, overflowWrap: 'anywhere'}}>{s.full_name}</b>
          <span style={{color: MUTED}}>النقاط: {s.n}</span>
        </div>
      ))}
      {ranked.length > 0 && <>
        {ranked.length > 3 && <p style={{color: MUTED, margin: '8px 0 0'}}>المتساوون في النقاط لهم المركز نفسه.</p>}
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8, marginTop: 10}}>
          {!tooMany && <button type="button" onClick={() => celebrate(girls ? 'نجمات الفصل' : 'نجوم الفصل', ranked.map(s => `${MEDALS[s.rank]} ${s.full_name}`))} style={lightBtn(t, true)}>🎉 عرضهم على الشاشة</button>}
          <button type="button" onClick={() => { setReason(REASONS[0]); setPrint(ranked.map(s => s.full_name)); }} style={lightBtn(t)}>شهادات لهم ({ranked.length})</button>
        </div>
      </>}
    </section>

    <section style={card(t)}>
      <b style={{fontSize: 18}}>شهادة شكر</b>
      <label style={{display: 'block', marginTop: 8}}>{girls ? 'الطالبة' : 'الطالب'}
        <select value={who} onChange={e => setWho(e.target.value)} style={field}>
          <option value="">{girls ? 'اختاري الطالبة' : 'اختر الطالب'}</option>
          {room.students.map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}
        </select>
      </label>
      <div style={chips}>{REASONS.map(r => <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)} style={lightBtn(t, reason === r)}>{r}</button>)}</div>
      <label style={{display: 'block', marginBottom: 10}}>سبب الشكر<input value={reason} maxLength={90} onChange={e => setReason(e.target.value)} style={field}/></label>
      <button type="button" disabled={!student || !reason.trim()} onClick={() => student && setPrint([student.full_name])} style={mainBtn(t, !student || !reason.trim())}>عرض الشهادة وطباعتها</button>
    </section>
    {print && <Certificates t={t} girls={girls} names={print} reason={reason.trim()} className={className} school={school} teacher={teacher} day={room.day} close={closePrint}/>}
  </>;
}
