'use client';
import {useCallback, useEffect, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../../lib/supabase';
import {useAdmin} from '../../../lib/useAdmin';
import {loginLine, loginNumber} from '../../../lib/login-number';
import {waLink} from '../../../lib/messages';
import {roleLabel} from '../../../lib/roles';
import {ADMIN_WEB, TEACHER_WEB} from '../../../lib/variant';

// بيانات الدخول لكل المنسوبين دفعة واحدة: رقم دخول (أو البريد إن وُجد) وكلمة مرور مؤقتة.
// كلمات المرور تبقى في هذه الصفحة فقط ولا تُحفظ؛ من ضاعت بطاقته قبل أن يدخل يُعاد الإصدار له.
type State = 'none' | 'waiting' | 'entered' | 'phone' | 'error';
type Member = {user_id: string; full_name: string; role: string; staff_stage: string | null; staff_duty: string | null; state: State};
type Card = {member: Member; email: string; password: string};

const BATCH = 40;
const STATE_LABEL: Record<State, [string, string]> = {
  none: ['بلا بيانات دخول', '#a12222'], waiting: ['صدرت البيانات، ولم يتم الدخول بعد', '#b26a00'],
  entered: ['تم الدخول', '#1f6b45'], phone: ['الدخول من الجوال برابط المدرسة', '#1f6b45'], error: ['تعذرت قراءة الحالة', '#a12222'],
};

async function callFunction<T>(body: Record<string, unknown>): Promise<{results: T[]; error: string}> {
  const {data, error} = await supabase().functions.invoke('bulk-create-staff', {body});
  if (!error && data?.results) return {results: data.results, error: ''};
  let msg = 'تعذر الاتصال. حاول مرة أخرى.';
  try { const b = await (error as {context?: Response})?.context?.json(); if (b?.error) msg = b.error; } catch {}
  return {results: [], error: msg};
}

export default function Logins() {
  const {ready, profile, theme: t} = useAdmin();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [phones, setPhones] = useState<Map<string, string>>(new Map());
  const [cards, setCards] = useState<Card[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const girls = profile?.schools?.school_type === 'girls';
  const school = profile?.schools?.name ?? 'المدرسة';

  const load = useCallback(async () => {
    const db = supabase();
    const [p, ph, st] = await Promise.all([
      db.from('profiles').select('user_id,full_name,role,staff_stage,staff_duty').neq('role', 'admin').eq('active', true).order('full_name'),
      db.rpc('staff_phones'),
      callFunction<{user_id: string; state: State}>({action: 'logins_status'}),
    ]);
    if (p.error || st.error) { setError(st.error || 'تعذر تحميل الأسماء. حاول مرة أخرى.'); return; }
    const states = new Map(st.results.map(x => [x.user_id, x.state]));
    // الوكلاء والمرشدون أولًا، ثم المعلمون بالترتيب الهجائي.
    const list = (p.data ?? []).map(m => ({...m, state: states.get(m.user_id) ?? 'error'}) as Member);
    setMembers([...list.filter(m => m.role !== 'teacher'), ...list.filter(m => m.role === 'teacher')]);
    setPhones(new Map(((ph.data ?? []) as {user_id: string; phone: string}[]).map(x => [x.user_id, x.phone])));
  }, []);
  useEffect(() => { if (ready) load(); }, [ready, load]);

  async function issue(list: Member[]) {
    setBusy(true); setError('');
    const made: Card[] = [];
    let problem = '', failed = 0;
    for (let i = 0; i < list.length && !problem; i += BATCH) {
      const part = list.slice(i, i + BATCH);
      const r = await callFunction<{user_id: string; state: State; email?: string; temp_password?: string}>({action: 'issue_logins', user_ids: part.map(m => m.user_id)});
      problem = r.error;
      for (const m of part) {
        const x = r.results.find(y => y.user_id === m.user_id);
        if (x?.email && x.temp_password) made.push({member: m, email: x.email, password: x.temp_password});
        else if (x?.state === 'error') failed++;
      }
    }
    // الجديدة تحل محل القديمة للشخص نفسه، وتبقى بطاقات غيره.
    setCards(old => {
      const all = new Map([...old, ...made].map(c => [c.member.user_id, c]));
      return (members ?? []).flatMap(m => all.get(m.user_id) ?? []);
    });
    await load();
    if (problem) setError(problem);
    else if (failed) setError(`تعذر الإصدار لـ ${failed}. اضغط الزر مرة أخرى.`);
    setBusy(false);
  }
  function issueNew() {
    if (confirm(`إصدار بيانات الدخول لـ ${fresh.length}؟\n\nتظهر كلمات المرور لك هنا، ثم تطبعها أو ترسلها. ${girls ? 'كل واحدة تختار' : 'كل واحد يختار'} كلمة جديدة عند أول دخول.`)) issue(fresh);
  }
  function reissue(list: Member[]) {
    const who = list.length === 1 ? list[0].full_name : `كل من لم يدخل بعد (${list.length})`;
    if (confirm(`كلمة مرور جديدة لـ ${who}؟\n\nكلمة المرور السابقة تتوقف، والبطاقة القديمة لا تعمل.`)) issue(list);
  }

  const site = (m: Member) => m.role === 'teacher' ? TEACHER_WEB : ADMIN_WEB;
  function message(c: Card) {
    const n = loginNumber(c.email);
    return `السلام عليكم ${c.member.full_name}\nهذه بيانات دخولك إلى مدار، ${school}:\n${site(c.member)}/login${n ? `#${n}` : ''}\n\n${loginLine(c.email)}\nكلمة المرور المؤقتة: ${c.password}\n\nعند أول دخول تختار كلمة مرور جديدة. لا ترسل هذه الرسالة لأحد.`;
  }

  if (!ready || (!members && !error)) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const list = members ?? [];
  const fresh = list.filter(m => m.state === 'none'), waiting = list.filter(m => m.state === 'waiting');
  const box: React.CSSProperties = {background: 'white', borderRadius: 16, boxShadow: '0 4px 14px rgba(74,15,36,0.07)', marginTop: 18, padding: 16};
  const btn: React.CSSProperties = {minHeight: 42, padding: '0 16px', borderRadius: 10, fontFamily: 'inherit', fontSize: 15, fontWeight: 700, cursor: 'pointer'};
  const outline: React.CSSProperties = {...btn, border: `1.5px solid ${t.primary}`, background: 'white', color: t.primary};

  return (
    <main style={{maxWidth: 860, margin: 'auto', padding: 20}}>
      <style>{`@media print { @page { size: A4; margin: 10mm } .no-print { display: none !important } main { max-width: none !important; padding: 0 !important } .login-cards { grid-template-columns: 1fr 1fr !important; margin: 0 !important; gap: 0 !important } .login-card { break-inside: avoid; border-radius: 0 !important; box-shadow: none !important } }`}</style>
      <div className="no-print" style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0, fontSize: 24}}>بيانات الدخول</h1>
        <p style={{margin: '6px 0 0'}}>{school}</p>
      </div>

      <section className="no-print" style={{...box, display: 'grid', gap: 12}}>
        <p style={{margin: 0, lineHeight: 1.9}}>زر واحد يعطي كل {girls ? 'معلمة ووكيلة وموجهة' : 'معلم ووكيل ومرشد'} رقم دخول وكلمة مرور مؤقتة، بلا حاجة إلى بريد. ثم اطبع البطاقات ووزّعها، أو أرسل كل بطاقة لصاحبها بالواتساب.</p>
        {fresh.length > 0
          ? <button type="button" disabled={busy} onClick={issueNew} style={{...btn, minHeight: 50, border: 0, background: t.primary, color: 'white'}}>{busy ? 'جارٍ الإصدار...' : `إصدار بيانات الدخول للكل (${fresh.length})`}</button>
          : members && <p role="status" style={{margin: 0, color: '#1f6b45', fontWeight: 700}}>{list.length ? 'كل الأسماء لها بيانات دخول.' : 'لا توجد أسماء بعد. أضفها من صفحة المعلمين.'}</p>}
        {waiting.length > 0 && !cards.length && <button type="button" disabled={busy} onClick={() => reissue(waiting)} style={outline}>ضاعت البطاقات؟ إصدار جديد لمن لم يدخل بعد ({waiting.length})</button>}
        {error && <p role="alert" style={{margin: 0, color: '#a12222'}}>{error}</p>}
      </section>

      {cards.length > 0 && <>
        <div className="no-print" style={{...box, display: 'grid', gap: 10}}>
          <p role="alert" style={{margin: 0, padding: 10, borderRadius: 10, background: '#fff4e0', color: '#7a4a00'}}>كلمات المرور تظهر <b>الآن فقط</b>، وتختفي إذا خرجت من الصفحة. اطبعها أو أرسلها قبل الخروج.</p>
          <button type="button" onClick={() => window.print()} style={{...btn, border: 0, background: t.primary, color: 'white'}}>طباعة البطاقات ({cards.length})</button>
        </div>
        <div className="login-cards" style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12, marginTop: 14}}>
          {cards.map(c => {
            const n = loginNumber(c.email);
            return (
              <article key={c.member.user_id} className="login-card" style={{background: 'white', border: '1px dashed #9fb0c0', borderRadius: 14, padding: 14, display: 'grid', gap: 6, fontSize: 15}}>
                <small style={{color: '#4a6072'}}>مدار · {school}</small>
                <span><b style={{fontSize: 17}}>{c.member.full_name}</b> <small style={{color: '#4a6072'}}>({roleLabel(c.member.role, girls, c.member.staff_stage, c.member.staff_duty)})</small></span>
                <span>الموقع: <span dir="ltr">{site(c.member).replace(/^https?:\/\//, '')}</span></span>
                <span>{n ? 'رقم الدخول' : 'البريد'}: <b dir="ltr" style={{fontSize: n ? 20 : 15, wordBreak: 'break-all'}}>{n ?? c.email}</b></span>
                <span>كلمة المرور المؤقتة: <b dir="ltr" style={{fontFamily: 'monospace', fontSize: 18}}>{c.password}</b></span>
                <small style={{color: '#4a6072'}}>عند أول دخول تختار كلمة مرور جديدة.</small>
                <a className="no-print" href={waLink(message(c), phones.get(c.member.user_id))} target="_blank" rel="noreferrer"
                  style={{...btn, minHeight: 0, padding: '10px 16px', textAlign: 'center', background: '#166534', color: 'white', textDecoration: 'none'}}>إرسال بالواتساب</a>
              </article>
            );
          })}
        </div>
      </>}

      {list.length > 0 && <section className="no-print" style={box}>
        <b>الأسماء ({list.length})</b>
        {list.map(m => (
          <div key={m.user_id} style={{display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: '10px 0', borderTop: '1px solid #e3e9ef', marginTop: 8}}>
            <span style={{flex: 1, minWidth: 200}}>{m.full_name} <small style={{color: '#4a6072'}}>({roleLabel(m.role, girls, m.staff_stage, m.staff_duty)})</small><br/>
              <small style={{color: STATE_LABEL[m.state][1]}}>{STATE_LABEL[m.state][0]}</small></span>
            {m.state === 'waiting' && <button type="button" disabled={busy} onClick={() => reissue([m])} style={{...outline, minHeight: 38}}>إصدار جديد</button>}
          </div>
        ))}
        <p style={{margin: '14px 0 0', color: '#4a6072', fontSize: 14}}>من دخل ونسي كلمة مروره: من <Link href="/admin/teachers" style={{color: t.primary, fontWeight: 700}}>صفحة المعلمين</Link>، زر «كلمة مرور جديدة» أمام اسمه.</p>
      </section>}

      <Link className="no-print" href="/admin/teachers" style={{display: 'block', marginTop: 24, textAlign: 'center', color: t.primary, fontWeight: 700}}>العودة إلى المعلمين</Link>
    </main>
  );
}
