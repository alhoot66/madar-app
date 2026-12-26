'use client';
import {useCallback, useEffect, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {linkError} from '../../lib/school-link';
import {roleLabel} from '../../lib/roles';

type Req = {id: string; full_name: string; num: number; created_at: string; replaces: boolean; rivals: number};
type StaffReq = Req & {role: string; stage: string | null; duty: string | null};
type Signup = {user_id: string; full_name: string; email: string; role: string; stage: string | null; duty: string | null; num: number};

/** الطلبات المعلقة من رابط المدرسة، تتحدث كل 10 ثوانٍ ما دامت الصفحة ظاهرة. */
function usePendingJoins<T extends Req | Signup>(rpc: 'pending_joins' | 'pending_staff_joins' | 'pending_staff_signups') {
  const [rows, setRows] = useState<T[]>([]);
  const load = useCallback(async () => {
    const {data, error} = await supabase().rpc(rpc);
    if (!error) setRows((data ?? []) as T[]); // قبل تنفيذ 043 (أو 054 للإدارة) لا يظهر شيء
  }, [rpc]);
  useEffect(() => {
    load();
    const id = setInterval(() => { if (!document.hidden) load(); }, 10000);
    return () => clearInterval(id);
  }, [load]);
  return {rows, load};
}

const card: React.CSSProperties = {background: 'white', borderRadius: 12, boxShadow: '0 2px 10px rgba(0,0,0,0.06)'};
const btn: React.CSSProperties = {minHeight: 44, padding: '0 18px', borderRadius: 8, border: 0, background: 'var(--d-main)', color: 'white', fontFamily: 'inherit', fontSize: 15, fontWeight: 700, cursor: 'pointer'};

/** تنبيه في الرئيسية: معلمون ينتظرون الموافقة. لا يظهر إن لم يوجد أحد. */
export function PendingJoinsNotice({girls}: {girls: boolean}) {
  const {rows} = usePendingJoins<Req>('pending_joins');
  const {rows: staff} = usePendingJoins<StaffReq>('pending_staff_joins');
  const {rows: signups} = usePendingJoins<Signup>('pending_staff_signups');
  const teachers = rows.length + signups.filter(r => r.role === 'teacher').length;
  const office = staff.length + signups.filter(r => r.role !== 'teacher').length;
  return <>
    {teachers > 0 && <Notice text={`${girls ? 'معلمات ينتظرن موافقتك' : 'معلمون ينتظرون موافقتك'}: ${teachers}`}/>}
    {office > 0 && <Notice text={`طلبات دخول من الإدارة تنتظر موافقتك: ${office}`}/>}
  </>;
}

function Notice({text}: {text: string}) {
  return (
    <Link href="/principal/share" style={{...card, display: 'block', marginTop: 22, padding: '14px 20px', borderRight: '4px solid var(--d-main)', color: 'var(--d-side)', fontWeight: 700, textDecoration: 'none'}}>
      {text} ← اضغط للموافقة
    </Link>
  );
}

/** قائمة الطلبات: «موافقة على الكل» للطلبات الواضحة، وما فيه تكرار أو جوال بديل يُقرَّر وحده. */
export function JoinRequests({girls, onChange}: {girls: boolean; onChange: () => void}) {
  const {rows, load} = usePendingJoins<Req>('pending_joins');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const clear = rows.filter(r => !r.replaces && r.rivals === 0);

  async function decide(list: Req[], approve: boolean) {
    setBusy(true); setMsg(''); setError('');
    const {data, error} = await supabase().rpc('decide_joins', {p_ids: list.map(r => r.id), p_approve: approve});
    setBusy(false);
    if (error) setError(linkError(error));
    else setMsg(data === 0 ? 'تغيّر الطلب قبل قرارك. راجع القائمة.' : approve ? `تمت الموافقة (${data}).` : 'تم الرفض.');
    load(); onChange();
  }

  return (
    <section style={{...card, maxWidth: 700, margin: '16px auto 0', padding: 24, boxSizing: 'border-box'}}>
      <h2 style={{color: 'var(--d-side)', margin: '0 0 6px', fontSize: 19}}>{girls ? 'طلبات المعلمات' : 'طلبات المعلمين'}</h2>
      {rows.length === 0
        ? <p style={{color: '#64748b', margin: 0}}>لا توجد طلبات الآن. من يختار اسمه من الرابط يظهر هنا.</p>
        : <p style={{color: '#64748b', margin: '0 0 14px'}}>تأكد أن كل اسم {girls ? 'لمعلمة أرسلتِ لها' : 'لمعلم أرسلت له'} الرابط. بعد الموافقة تظهر له أسماء الطلاب.</p>}
      {clear.length > 1 && <button type="button" disabled={busy} onClick={() => decide(clear, true)} style={{...btn, width: '100%', marginBottom: 14}}>موافقة على الكل ({clear.length})</button>}
      <div style={{display: 'grid', gap: 10}}>
        {rows.map(r => (
          <div key={r.id} style={{display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: 12, borderRadius: 8, background: 'var(--d-bg)'}}>
            <span style={{flex: 1, minWidth: 180}}><b>{r.full_name}</b> <small style={{color: '#64748b'}}>رقم الطلب {r.num}</small>
              {r.rivals > 0 && <><br/><small style={{color: '#a12222'}}>أكثر من جوال اختار هذا الاسم. اسأل صاحبه عن الرقم الظاهر عنده، ووافق على جواله فقط.</small></>}
              {r.replaces && <><br/><small style={{color: '#a12222'}}>صاحب هذا الاسم مسجّل من قبل. اسأله: هل هو من طلب؟ إذا وافقت يدخل من هذا الجوال ويتوقف دخوله القديم.</small></>}
            </span>
            <button type="button" disabled={busy} onClick={() => decide([r], true)} style={btn}>موافقة</button>
            <button type="button" disabled={busy} onClick={() => decide([r], false)} style={{...btn, background: 'white', color: '#a12222', border: '1px solid #cbd5e1'}}>رفض</button>
          </div>
        ))}
      </div>
      {msg && <p role="status" style={{color: '#166534', fontWeight: 700, margin: '12px 0 0'}}>{msg}</p>}
      {error && <p role="alert" style={{color: '#a12222', margin: '12px 0 0'}}>{error}</p>}
    </section>
  );
}

/**
 * طلبات الوكلاء والمرشدين: كل طلب وحده وبدوره الظاهر، بلا «موافقة على الكل»، لأن حساباتهم ترى المدرسة كلها.
 * الدور المعروض يُرسل مع الموافقة، فإن تغيّر السجل بعد فتح الصفحة رفضها الخادم.
 */
export function StaffJoinRequests({girls, onChange}: {girls: boolean; onChange: () => void}) {
  const {rows, load} = usePendingJoins<StaffReq>('pending_staff_joins');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const label = (r: StaffReq) => roleLabel(r.role, girls, r.stage, r.duty);

  async function approve(r: StaffReq) {
    if (!confirm(`${r.full_name}\nنوع الحساب: ${label(r)}\nرقم الطلب: ${r.num}\n\nبعد الموافقة يرى بيانات المدرسة كلها. هل تأكدت من رقم الطلب مع صاحب الاسم؟`)) return;
    setBusy(true); setMsg(''); setError('');
    const {data, error} = await supabase().rpc('approve_staff_join', {p_id: r.id, p_role: r.role, p_stage: r.stage, p_duty: r.duty});
    setBusy(false);
    if (error) setError(linkError(error));
    else setMsg(data ? `تمت الموافقة على ${r.full_name} (${label(r)}).` : 'تغيّر الطلب قبل قرارك. راجع القائمة.');
    load(); onChange();
  }
  async function reject(r: StaffReq) {
    setBusy(true); setMsg(''); setError('');
    const {error} = await supabase().rpc('decide_joins', {p_ids: [r.id], p_approve: false});
    setBusy(false);
    if (error) setError(linkError(error)); else setMsg('تم الرفض.');
    load(); onChange();
  }

  if (rows.length === 0 && !msg && !error) return null;
  return (
    <section style={{...card, maxWidth: 700, margin: '16px auto 0', padding: 24, boxSizing: 'border-box'}}>
      <h2 style={{color: 'var(--d-side)', margin: '0 0 6px', fontSize: 19}}>{girls ? 'طلبات الوكيلات والموجهات' : 'طلبات الوكلاء والمرشدين'}</h2>
      {rows.length > 0 && <p style={{color: '#64748b', margin: '0 0 14px'}}>هذه الحسابات ترى المدرسة كلها. اسأل صاحب الاسم عن رقم الطلب الظاهر عنده قبل الموافقة.</p>}
      <div style={{display: 'grid', gap: 10}}>
        {rows.map(r => (
          <div key={r.id} style={{display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: 12, borderRadius: 8, background: 'var(--d-bg)'}}>
            <span style={{flex: 1, minWidth: 180}}><b>{r.full_name}</b><br/><b style={{color: 'var(--d-main)'}}>{label(r)}</b> <small style={{color: '#64748b'}}>رقم الطلب {r.num}</small>
              {r.rivals > 0 && <><br/><small style={{color: '#a12222'}}>أكثر من جهاز اختار هذا الاسم. وافق على صاحب الرقم الصحيح فقط.</small></>}
              {r.replaces && <><br/><small style={{color: '#a12222'}}>صاحب هذا الاسم دخل من قبل. إذا وافقت يدخل من الجهاز الجديد ويتوقف دخوله القديم.</small></>}
            </span>
            <button type="button" disabled={busy} onClick={() => approve(r)} style={btn}>موافقة</button>
            <button type="button" disabled={busy} onClick={() => reject(r)} style={{...btn, background: 'white', color: '#a12222', border: '1px solid #cbd5e1'}}>رفض</button>
          </div>
        ))}
      </div>
      {msg && <p role="status" style={{color: '#166534', fontWeight: 700, margin: '12px 0 0'}}>{msg}</p>}
      {error && <p role="alert" style={{color: '#a12222', margin: '12px 0 0'}}>{error}</p>}
    </section>
  );
}

type Unlinked = {user_id: string; full_name: string};
const NEW = 'new'; // المعلم ليس من الأسماء المضافة
const norm = (n: string) => n.trim().replace(/\s+/g, ' ').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

/** من سجّل نفسه من صفحة الدخول: المعلم (060)، والوكيل والمرشد (059). كل طلب وحده، وبالبيانات الظاهرة للمدير. */
export function StaffSignupRequests({girls, onChange}: {girls: boolean; onChange: () => void}) {
  const {rows, load} = usePendingJoins<Signup>('pending_staff_signups');
  const [records, setRecords] = useState<Unlinked[]>([]); // معلمون مضافون بالاسم ولم يدخلوا بعد
  const [pick, setPick] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const label = (r: Signup) => roleLabel(r.role, girls, r.stage, r.duty);
  const teachers = rows.filter(r => r.role === 'teacher');
  const office = rows.filter(r => r.role !== 'teacher');

  const hasTeachers = teachers.length > 0;
  const loadRecords = useCallback(async () => {
    const {data} = await supabase().from('profiles').select('user_id,full_name').eq('role', 'teacher').eq('no_account', true).order('full_name');
    setRecords(data ?? []);
  }, []);
  useEffect(() => { if (hasTeachers) loadRecords(); }, [hasTeachers, loadRecords]);

  /** اختيار المدير، وإلا الاسم المطابق إن وُجد. الفارغ يعني أن المدير لم يحدد بعد. */
  const chosen = (r: Signup) => pick[r.user_id] ?? (records.length === 0 ? NEW : records.find(x => norm(x.full_name) === norm(r.full_name))?.user_id ?? '');

  async function decide(r: Signup, approve: boolean) {
    const teacher = r.role === 'teacher';
    const c = teacher ? chosen(r) : NEW;
    if (approve && !c) { setMsg(''); setError(`اختر أولًا من القائمة: من هو ${r.full_name} في مدرستك؟`); return; }
    const record = c === NEW ? undefined : records.find(x => x.user_id === c);
    if (approve && !confirm(`${r.full_name}\nنوع الحساب: ${label(r)}\nالبريد: ${r.email}\nرقم الطلب: ${r.num}\n${record ? `الاسم في المدرسة: ${record.full_name}\n` : ''}\n${teacher ? 'بعد الموافقة يرى طلاب فصوله.' : 'بعد الموافقة يرى بيانات المدرسة كلها.'} هل تأكدت من رقم الطلب مع صاحب الاسم؟`)) return;
    setBusy(true); setMsg(''); setError('');
    const {data, error} = await supabase().rpc('decide_staff_signup', {p_user_id: r.user_id, p_approve: approve, p_full_name: r.full_name, p_num: r.num, p_role: r.role, p_stage: r.stage, p_duty: r.duty, ...(record ? {p_record: record.user_id} : {})});
    setBusy(false);
    if (error) setError(linkError(error));
    else setMsg(!data ? 'تغيّر الطلب قبل قرارك. راجع القائمة.' : approve ? `تمت الموافقة على ${r.full_name} (${label(r)}).` : 'تم الرفض.');
    load(); loadRecords(); onChange();
  }

  if (rows.length === 0 && !msg && !error) return null;
  const row = (r: Signup) => (
    <div key={r.user_id} style={{display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: 12, borderRadius: 8, background: 'var(--d-bg)'}}>
      <span style={{flex: 1, minWidth: 180}}><b>{r.full_name}</b><br/><b style={{color: 'var(--d-main)'}}>{label(r)}</b> <small style={{color: '#64748b'}}>رقم الطلب {r.num}</small>
        <br/><small dir="ltr" style={{color: '#64748b', wordBreak: 'break-all'}}>{r.email}</small></span>
      <button type="button" disabled={busy} onClick={() => decide(r, true)} style={btn}>موافقة</button>
      <button type="button" disabled={busy} onClick={() => decide(r, false)} style={{...btn, background: 'white', color: '#a12222', border: '1px solid #cbd5e1'}}>رفض</button>
      {r.role === 'teacher' && records.length > 0 && (
        <label style={{flexBasis: '100%', fontSize: 14, color: '#475569'}}>{girls ? 'اسمها في المدرسة (ليصلها جدولها وفصولها)' : 'اسمه في المدرسة (ليصله جدوله وفصوله)'}
          <select value={chosen(r)} onChange={e => { setPick({...pick, [r.user_id]: e.target.value}); setError(''); }} style={{display: 'block', width: '100%', minHeight: 44, marginTop: 4, padding: '0 10px', borderRadius: 8, border: '1px solid #cbd5e1', background: 'white', fontFamily: 'inherit', fontSize: 15}}>
            <option value="">اختر الاسم</option>
            <option value={NEW}>{girls ? 'معلمة جديدة ليست في القائمة' : 'معلم جديد ليس في القائمة'}</option>
            {records.map(x => <option key={x.user_id} value={x.user_id}>{x.full_name}</option>)}
          </select>
        </label>
      )}
    </div>
  );
  const h2: React.CSSProperties = {color: 'var(--d-side)', margin: '0 0 6px', fontSize: 19};
  const hint: React.CSSProperties = {color: '#64748b', margin: '0 0 14px'};
  return (
    <section style={{...card, maxWidth: 700, margin: '16px auto 0', padding: 24, boxSizing: 'border-box', display: 'grid', gap: 18}}>
      {teachers.length > 0 && <div>
        <h2 style={h2}>{girls ? 'معلمات سجّلن من صفحة الدخول' : 'معلمون سجّلوا من صفحة الدخول'}</h2>
        <p style={hint}>اسأل صاحب الاسم عن رقم الطلب الظاهر عنده قبل الموافقة، وارفض من لا تعرفه.</p>
        <div style={{display: 'grid', gap: 10}}>{teachers.map(row)}</div>
      </div>}
      {office.length > 0 && <div>
        <h2 style={h2}>{girls ? 'وكيلات وموجهات سجّلن من صفحة الدخول' : 'وكلاء ومرشدون سجّلوا من صفحة الدخول'}</h2>
        <p style={hint}>هذه الحسابات ترى المدرسة كلها. اسأل صاحب الاسم عن رقم الطلب الظاهر عنده قبل الموافقة، وارفض من لا تعرفه.</p>
        <div style={{display: 'grid', gap: 10}}>{office.map(row)}</div>
      </div>}
      {msg && <p role="status" style={{color: '#166534', fontWeight: 700, margin: 0}}>{msg}</p>}
      {error && <p role="alert" style={{color: '#a12222', margin: 0}}>{error}</p>}
    </section>
  );
}
