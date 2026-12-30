'use client';
import {useEffect, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {fetchAll} from '../../lib/fetch-all';
import {useSchool} from '../../lib/useSchool';
import {appHome} from '../../lib/roles';
import {HomeLink} from '../_components/HomeLink';
import {REQUEST_COLUMNS, REQUEST_TYPES, STATUS, typeLabel, type ApprovalRequest} from '../../lib/approvals';

const NO_SCHOOL = 'حسابك غير مرتبط بمدرسة بعد، لذلك لا يمكن إرسال الطلب. يجب أن ينشئ المدير المدرسة في مدار أولًا ثم يضيفك معلمًا فيها.';

/** رسالة واضحة حسب سبب رفض قاعدة البيانات، بدل رسالة عامة. */
function sendErrorMessage(e: {code?: string; message?: string; details?: string | null}): string {
  const msg = `${e.message ?? ''} ${e.details ?? ''}`;
  if (e.code === '42501' || /row-level security/i.test(msg))
    return 'لم تقبل قاعدة البيانات الطلب لأن حسابك غير مرتبط بهذه المدرسة (أو الحساب موقوف). اطلب من المدير التأكد من إضافتك معلمًا في مدرسته.';
  if (e.code === '42P01' || /does not exist/i.test(msg))
    return 'خدمة الطلبات غير مفعّلة في قاعدة البيانات بعد. على المسؤول تنفيذ ملف madar-principal-all.sql في Supabase.';
  if (e.code === '23502' || e.code === '23514' || e.code === '23503')
    return `جدول الطلبات في قاعدة البيانات يحتاج تحديثًا. على المسؤول تنفيذ ملف madar-principal-all.sql في Supabase. (التفاصيل: ${e.message ?? e.code})`;
  if (/fetch|network/i.test(msg)) return 'لا يوجد اتصال بالإنترنت. تأكد من الاتصال ثم أعد الإرسال.';
  return `تعذر إرسال الطلب. أبلغ المدير بهذه الرسالة: ${e.message || e.code || 'خطأ غير معروف'}`;
}

/** «طلب اعتماد»: المعلم يرسل طلبًا إلى المدير أو الوكيل ويتابع حالته. */
export default function Requests() {
  const {ready, profile, theme: t} = useSchool();
  const [type, setType] = useState(REQUEST_TYPES[0].value);
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [rows, setRows] = useState<ApprovalRequest[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function load() {
    const {data: {user}} = await supabase().auth.getUser();
    if (!user) return;
    try {
      setRows(await fetchAll<ApprovalRequest>((a, b) => supabase().from('approval_requests').select(REQUEST_COLUMNS).eq('requested_by', user.id).order('created_at', {ascending: false}).order('id').range(a, b) as never));
      setLoaded(true);
    } catch { setError('تعذر تحميل طلباتك. قد تكون الخدمة غير مفعّلة بعد في مدرستك.'); }
  }
  useEffect(() => { if (ready) load(); }, [ready]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSent(false);
    if (!profile.school_id) { setError(NO_SCHOOL); return; }
    setBusy(true); setError('');
    const {data: {user}} = await supabase().auth.getUser();
    if (!user) { setBusy(false); setError('انتهت جلسة الدخول. سجّل الدخول من جديد ثم أعد الإرسال.'); return; }
    const {error} = await supabase().from('approval_requests').insert({
      school_id: profile.school_id, requested_by: user.id, request_type: type, title: title.trim(), details: details.trim() || null, status: 'pending',
    });
    setBusy(false);
    if (error) { console.error('approval_requests insert', error); setError(sendErrorMessage(error)); return; }
    setTitle(''); setDetails(''); setSent(true); load();
  }

  async function cancel(id: string) {
    if (!confirm('سحب هذا الطلب؟')) return;
    const {error} = await supabase().from('approval_requests').delete().eq('id', id).eq('status', 'pending');
    if (error) setError('تعذر سحب الطلب'); else load();
  }

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const input: React.CSSProperties = {width: '100%', boxSizing: 'border-box', padding: 12, marginTop: 6, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16};
  const fmt = (s?: string | null) => s ? new Date(s).toLocaleDateString('ar-SA') : '';
  return (
    <main style={{maxWidth: 620, margin: 'auto', padding: 20}}>
      <HomeLink role={profile?.role} theme={t}/>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0, fontSize: 24}}>طلب اعتماد</h1>
        <p style={{margin: '6px 0 0'}}>{profile?.schools?.name}</p>
      </div>
      {!profile?.school_id && <p role="alert" style={{background: '#fff4e5', color: '#8a4b00', borderRadius: 12, padding: 12, marginTop: 14}}>{NO_SCHOOL}</p>}
      <form onSubmit={submit} style={{background: 'white', borderRadius: 16, marginTop: 18, padding: 16, display: 'grid', gap: 12}}>
        <label>نوع الطلب<select value={type} onChange={e => setType(e.target.value)} style={input}>{REQUEST_TYPES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}</select></label>
        <label>العنوان<input required maxLength={200} value={title} onChange={e => setTitle(e.target.value)} placeholder="مثال: استئذان يوم الأحد القادم" style={input}/></label>
        <label>التفاصيل<textarea maxLength={2000} rows={4} value={details} onChange={e => setDetails(e.target.value)} style={input}/></label>
        <button disabled={busy || !title.trim()} style={{padding: 14, border: 0, borderRadius: 12, background: t.primary, color: 'white', fontFamily: 'inherit', fontWeight: 700}}>{busy ? 'جارٍ الإرسال...' : 'إرسال إلى الإدارة'}</button>
        {sent && <p style={{color: '#1f6b45', margin: 0}}>أُرسل الطلب. ستظهر حالته هنا.</p>}
        {error && <p role="alert" style={{color: '#a12222', margin: 0}}>{error}</p>}
      </form>
      <h2 style={{fontSize: 15, color: '#4a6072', margin: '22px 4px 8px'}}>طلباتي</h2>
      <div style={{display: 'grid', gap: 10}}>
        {!loaded && !error && <p role="status" style={{color: '#4a6072', margin: 0}}>جارٍ التحميل...</p>}
        {loaded && rows.length === 0 && <p style={{color: '#4a6072', margin: 0}}>لا طلبات بعد.</p>}
        {rows.map(r => (
          <div key={r.id} style={{background: 'white', borderRadius: 14, padding: 14}}>
            <div style={{display: 'flex', justifyContent: 'space-between', gap: 8}}>
              <b>{r.title || typeLabel(r.request_type)}</b>
              <span style={{color: STATUS[r.status]?.[1], fontWeight: 700}}>{STATUS[r.status]?.[0] ?? r.status}</span>
            </div>
            <small style={{color: '#4a6072'}}>{typeLabel(r.request_type)} · {fmt(r.created_at)}{r.decided_at ? ` · القرار ${fmt(r.decided_at)}` : ''}</small>
            {r.decision_note && <p style={{margin: '8px 0 0'}}>ملاحظة الإدارة: {r.decision_note}</p>}
            {r.status === 'pending' && <button type="button" onClick={() => cancel(r.id)} style={{marginTop: 8}}>سحب الطلب</button>}
          </div>
        ))}
      </div>
      <Link href={appHome(profile?.role, profile?.schools?.solo)} style={{display: 'block', marginTop: 24, textAlign: 'center', color: t.primary, fontWeight: 700}}>رجوع</Link>
    </main>
  );
}
