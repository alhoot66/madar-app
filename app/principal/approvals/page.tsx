'use client';
import {useEffect, useState} from 'react';
import {supabase} from '../../../lib/supabase';
import {REQUEST_COLUMNS, STATUS, typeLabel, type ApprovalRequest} from '../../../lib/approvals';
import {downloadCsv} from '../../../lib/csv';
import {PrincipalShell, PrintHeader, cardStyle, cellStyle, tableStyle, btnStyle, inputStyle} from '../../_components/PrincipalShell';
import type {Theme} from '../../../lib/theme';

export default function ApprovalsPage() {
  return <PrincipalShell title="الاعتمادات والتوقيعات">{({profile, theme}) => <Approvals theme={theme} school={profile.schools?.name}/>}</PrincipalShell>;
}

const fmt = (s?: string | null) => s ? new Date(s).toLocaleString('ar-SA', {dateStyle: 'medium', timeStyle: 'short'}) : '';

function Approvals({theme: t, school}: {theme: Theme; school?: string | null}) {
  const [tab, setTab] = useState<'pending' | 'history'>('pending');
  const [rows, setRows] = useState<ApprovalRequest[]>([]);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [me, setMe] = useState('');

  async function load() {
    const db = supabase();
    const [r, p] = await Promise.all([
      db.from('approval_requests').select(REQUEST_COLUMNS).order('created_at', {ascending: false}).limit(500),
      db.from('profiles').select('user_id,full_name'),
    ]);
    if (r.error) { setError('تعذر تحميل الطلبات. تأكد من تنفيذ ملف 021_approval_requests.sql في Supabase.'); setLoaded(true); return; }
    setRows((r.data ?? []) as unknown as ApprovalRequest[]);
    setNames(new Map((p.data ?? []).map(x => [x.user_id as string, x.full_name as string])));
    setLoaded(true);
  }
  useEffect(() => { load(); supabase().auth.getUser().then(({data}) => setMe(data.user?.id ?? '')); }, []);

  async function decide(id: string, approve: boolean) {
    const note = (notes[id] ?? '').trim();
    if (!approve && !note && !confirm('رفض الطلب بلا ملاحظة؟ يفضّل كتابة السبب.')) return;
    setBusy(id); setError('');
    const {error} = await supabase().rpc('decide_approval_request', {p_id: id, p_approve: approve, p_note: note || null});
    setBusy('');
    if (error) setError(error.message || 'تعذر حفظ القرار'); else { setNotes(n => ({...n, [id]: ''})); load(); }
  }

  const pending = rows.filter(r => r.status === 'pending');
  const history = rows.filter(r => r.status !== 'pending');
  const who = (id?: string | null) => (id && names.get(id)) || '—';

  function csv() {
    downloadCsv('madar-approvals.csv', [
      ['التاريخ', 'مقدم الطلب', 'النوع', 'العنوان', 'التفاصيل', 'الحالة', 'صاحب القرار', 'تاريخ القرار', 'ملاحظة القرار'],
      ...rows.map(r => [fmt(r.created_at), who(r.requested_by), typeLabel(r.request_type), r.title ?? '', r.details ?? '', STATUS[r.status]?.[0] ?? r.status, who(r.decided_by), fmt(r.decided_at), r.decision_note ?? '']),
    ]);
  }

  const tabBtn = (k: typeof tab, label: string) => <button type="button" onClick={() => setTab(k)} style={btnStyle(t, tab === k)}>{label}</button>;

  return <>
    <div className="no-print" style={{...cardStyle, display: 'flex', gap: 10, flexWrap: 'wrap'}}>
      {tabBtn('pending', `بانتظار الاعتماد (${pending.length})`)}{tabBtn('history', `السجل (${history.length})`)}
      <span style={{flex: 1}}/>
      {tab === 'history' && <button type="button" onClick={() => window.print()} style={btnStyle(t)}>طباعة</button>}
      <button type="button" onClick={csv} style={btnStyle(t)}>تنزيل CSV</button>
    </div>
    {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
    {!loaded ? <p>جارٍ التحميل...</p> : tab === 'pending' ? (
      pending.length === 0 ? <p style={{...cardStyle, color: '#4a6072'}}>لا طلبات بانتظار الاعتماد.</p> :
      pending.map(r => (
        <section key={r.id} style={cardStyle}>
          <div style={{display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap'}}>
            <b style={{fontSize: 17}}>{r.title || typeLabel(r.request_type)}</b>
            <small style={{color: '#4a6072'}}>{typeLabel(r.request_type)} · {who(r.requested_by)} · {fmt(r.created_at)}</small>
          </div>
          {r.details && <p style={{whiteSpace: 'pre-wrap', margin: '10px 0'}}>{r.details}</p>}
          {r.requested_by === me ? <p style={{color: '#7a4a00', margin: '10px 0 0'}}>هذا طلبك أنت، فيعتمده مدير أو وكيل آخر.</p> : <>
          <textarea placeholder="ملاحظة (اختيارية عند الاعتماد، ومهمة عند الرفض)" value={notes[r.id] ?? ''} maxLength={1000}
            onChange={e => setNotes(n => ({...n, [r.id]: e.target.value}))} rows={2}
            style={{...inputStyle, width: '100%', boxSizing: 'border-box', marginTop: 6}}/>
          <div style={{display: 'flex', gap: 10, marginTop: 10}}>
            <button type="button" disabled={busy === r.id} onClick={() => decide(r.id, true)} style={btnStyle(t, true)}>اعتماد</button>
            <button type="button" disabled={busy === r.id} onClick={() => decide(r.id, false)} style={{...btnStyle(t), color: '#a12222', borderColor: '#a12222'}}>رفض</button>
          </div></>}
        </section>))
    ) : <section style={cardStyle}>
      <PrintHeader school={school} title="سجل الاعتمادات والتوقيعات"/>
      {history.length === 0 ? <p style={{color: '#4a6072'}}>لا يوجد سجل بعد.</p> :
        <table style={tableStyle}>
          <thead><tr><th style={cellStyle}>الطلب</th><th style={cellStyle}>مقدم الطلب</th><th style={cellStyle}>الحالة</th><th style={cellStyle}>صاحب القرار</th><th style={cellStyle}>ملاحظة</th></tr></thead>
          <tbody>{history.map(r => (
            <tr key={r.id}>
              <td style={cellStyle}><b>{r.title || typeLabel(r.request_type)}</b><br/><small>{typeLabel(r.request_type)} · {fmt(r.created_at)}</small></td>
              <td style={cellStyle}>{who(r.requested_by)}</td>
              <td style={{...cellStyle, color: STATUS[r.status]?.[1], fontWeight: 700}}>{STATUS[r.status]?.[0] ?? r.status}</td>
              <td style={cellStyle}>{who(r.decided_by)}<br/><small>{fmt(r.decided_at)}</small></td>
              <td style={cellStyle}>{r.decision_note ?? ''}</td>
            </tr>))}</tbody>
        </table>}
    </section>}
  </>;
}
