'use client';
import {useCallback, useEffect, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {linkError} from '../../lib/school-link';

type Req = {id: string; full_name: string; num: number; created_at: string; replaces: boolean; rivals: number};

/** الطلبات المعلقة من رابط المدرسة، تتحدث كل 10 ثوانٍ ما دامت الصفحة ظاهرة. */
function usePendingJoins() {
  const [rows, setRows] = useState<Req[]>([]);
  const load = useCallback(async () => {
    const {data, error} = await supabase().rpc('pending_joins');
    if (!error) setRows((data ?? []) as Req[]); // قبل تنفيذ 043 لا يظهر شيء
  }, []);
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
  const {rows} = usePendingJoins();
  if (rows.length === 0) return null;
  return (
    <Link href="/principal/share" style={{...card, display: 'block', marginTop: 22, padding: '14px 20px', borderRight: '4px solid var(--d-main)', color: 'var(--d-side)', fontWeight: 700, textDecoration: 'none'}}>
      {girls ? 'معلمات ينتظرن موافقتك' : 'معلمون ينتظرون موافقتك'}: {rows.length} ← اضغط للموافقة
    </Link>
  );
}

/** قائمة الطلبات: «موافقة على الكل» للطلبات الواضحة، وما فيه تكرار أو جوال بديل يُقرَّر وحده. */
export function JoinRequests({girls, onChange}: {girls: boolean; onChange: () => void}) {
  const {rows, load} = usePendingJoins();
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
