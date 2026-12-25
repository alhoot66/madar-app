'use client';
import {useEffect, useState} from 'react';
import {supabase} from '../../../lib/supabase';
import {fetchAll} from '../../../lib/fetch-all';
import {REQUEST_COLUMNS, STATUS, typeLabel, type ApprovalRequest} from '../../../lib/approvals';
import {downloadCsv} from '../../../lib/csv';
import {PrincipalShell, PrintHeader, Signatures, cardStyle, cellStyle, tableStyle, btnStyle, inputStyle} from '../../_components/PrincipalShell';
import type {Theme} from '../../../lib/theme';

export default function ApprovalsPage() {
  return <PrincipalShell title="الاعتمادات والتوقيعات">{({profile, theme, girls}) => <Approvals girls={girls} theme={theme} school={profile.schools?.name}/>}</PrincipalShell>;
}

const fmt = (s?: string | null) => s ? new Date(s).toLocaleString('ar-SA', {dateStyle: 'medium', timeStyle: 'short'}) : '';

function Approvals({theme: t, school, girls}: {girls: boolean; theme: Theme; school?: string | null}) {
  const [tab, setTab] = useState<'pending' | 'history'>('pending');
  const [rows, setRows] = useState<ApprovalRequest[]>([]);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [historyCapped, setHistoryCapped] = useState(false);
  const [me, setMe] = useState('');

  const HISTORY_LIMIT = 500;
  async function load() {
    const db = supabase();
    try {
      // المعلقة كلها دائمًا (مهما كثر السجل)، والسجل أحدث 500 قرار.
      const [pend, hist, p] = await Promise.all([
        fetchAll<ApprovalRequest>((a, b) => db.from('approval_requests').select(REQUEST_COLUMNS).eq('status', 'pending').order('created_at', {ascending: true}).order('id').range(a, b) as never),
        db.from('approval_requests').select(REQUEST_COLUMNS).neq('status', 'pending').order('decided_at', {ascending: false, nullsFirst: false}).order('id').limit(HISTORY_LIMIT),
        db.from('profiles').select('user_id,full_name'),
      ]);
      if (hist.error) throw new Error(hist.error.message);
      setRows([...pend, ...((hist.data ?? []) as unknown as ApprovalRequest[])]);
      setHistoryCapped((hist.data ?? []).length >= HISTORY_LIMIT);
      setNames(new Map((p.data ?? []).map(x => [x.user_id as string, x.full_name as string])));
    } catch { setError('تعذر تحميل الطلبات. تأكد من تنفيذ ملف 021_approval_requests.sql في Supabase.'); }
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
      <section style={{background: 'white', padding: 25, borderRadius: 12, boxShadow: '0 2px 10px rgba(0,0,0,0.06)', marginTop: 16}}>
        <h2 style={{margin: '0 0 16px', fontSize: 19, color: 'var(--d-side)', borderBottom: '1px solid #e2e8f0', paddingBottom: 12}}>الاعتماد الإلكتروني</h2>
        {pending.map(r => (
        <div key={r.id} style={{padding: 15, border: '1px solid #e2e8f0', borderRadius: 8, marginBottom: 12}}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap'}}>
            <div>
              <strong>{r.title || typeLabel(r.request_type)} - {who(r.requested_by)}</strong>
              <p style={{fontSize: 13, color: '#64748b', margin: '4px 0 0'}}>التاريخ: {fmt(r.created_at)}{r.details ? ` | ${r.details}` : ` | ${typeLabel(r.request_type)}`}</p>
            </div>
            {r.requested_by === me ? <small style={{color: '#92400e'}}>طلبك أنت، يعتمده مدير أو وكيل آخر.</small> :
              <div style={{display: 'flex', gap: 6}}>
                <button type="button" disabled={busy === r.id} onClick={() => decide(r.id, true)} style={{background: '#16a34a', color: 'white', border: 'none', padding: '8px 14px', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700}}>اعتماد</button>
                <button type="button" disabled={busy === r.id} onClick={() => decide(r.id, false)} style={{background: '#dc2626', color: 'white', border: 'none', padding: '8px 14px', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700}}>رفض</button>
              </div>}
          </div>
          {r.requested_by !== me && <input placeholder="ملاحظة (اختيارية، ومهمة عند الرفض)" value={notes[r.id] ?? ''} maxLength={1000}
            onChange={e => setNotes(n => ({...n, [r.id]: e.target.value}))}
            style={{width: '100%', boxSizing: 'border-box', marginTop: 10, padding: 8, border: '1px solid #e2e8f0', borderRadius: 6, fontFamily: 'inherit', fontSize: 13}}/>}
        </div>))}
      </section>
    ) : <section style={cardStyle}>
      <PrintHeader school={school} title="سجل الاعتمادات والتوقيعات"/>
      {historyCapped && <small className="no-print" style={{color: '#4a6072', display: 'block', marginBottom: 8}}>يظهر أحدث {HISTORY_LIMIT} قرار.</small>}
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
      <Signatures girls={girls} who={['admin']}/>
    </section>}
  </>;
}
