'use client';
import {useMemo, useState} from 'react';
import {supabase} from '../../../lib/supabase';
import {parseStaff, type ParsedStaff, type StaffRole} from '../../../lib/staff-paste';
import {downloadCsv} from '../../../lib/csv';
import type {Theme} from '../../../lib/theme';

type Result = {email: string; full_name: string; role: string; status: string; temp_password?: string; message?: string};

const STATE_LABEL: Record<ParsedStaff['state'], [string, string]> = {
  new: ['جديد', '#1f6b45'], invalid: ['غير صالح', '#a12222'], duplicate: ['مكرر', '#b26a00'],
};
const STATUS_LABEL: Record<string, string> = {created: 'أُنشئ', exists: 'مسجّل مسبقًا', invalid: 'غير صالح', duplicate: 'مكرر', error: 'خطأ'};

/** إضافة جماعية: لصق قائمة من Excel أو نور أو مدرستي وإنشاء الحسابات دفعة واحدة. */
export function BulkStaff({theme: t, girls, onDone}: {theme: Theme; girls: boolean; onDone: () => void}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [roles, setRoles] = useState<Record<number, StaffRole>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<Result[] | null>(null);
  const [copied, setCopied] = useState(false);

  const rows = useMemo(() => parseStaff(text).map((r, i) => ({...r, role: roles[i] ?? r.role})), [text, roles]);
  const valid = rows.filter(r => r.state === 'new');
  const created = (results ?? []).filter(r => r.status === 'created');
  const roleWord = (r: string) => r === 'deputy' ? (girls ? 'وكيلة' : 'وكيل') : (girls ? 'معلمة' : 'معلم');

  async function submit() {
    if (!valid.length) return;
    if (valid.length > 200) { setError('الحد 200 حساب في المرة الواحدة'); return; }
    setBusy(true); setError('');
    const {data, error} = await supabase().functions.invoke('bulk-create-staff', {
      body: {staff: valid.map(({full_name, email, role}) => ({full_name, email, role}))},
    });
    setBusy(false);
    if (error || !data?.results) {
      let msg = 'تعذر الاتصال بدالة الإنشاء. تأكد من نشر bulk-create-staff في Supabase.';
      try { const body = await (error as {context?: Response})?.context?.json(); if (body?.error) msg = body.error; } catch {}
      setError(msg); return;
    }
    setResults(data.results as Result[]);
    setText(''); setRoles({});
    onDone();
  }

  const lines = () => created.map(r => `${r.full_name}\t${r.email}\t${r.temp_password}`).join('\n');
  async function copyAll() {
    try { await navigator.clipboard.writeText(`الاسم\tالبريد\tكلمة المرور المؤقتة\n${lines()}`); setCopied(true); setTimeout(() => setCopied(false), 2500); }
    catch { setError('تعذر النسخ. استخدم «تنزيل CSV».'); }
  }
  function csv() {
    downloadCsv('madar-staff-passwords.csv', [['الاسم', 'البريد', 'الدور', 'كلمة المرور المؤقتة'], ...created.map(r => [r.full_name, r.email, roleWord(r.role), r.temp_password])]);
  }

  const btn: React.CSSProperties = {minHeight: 42, padding: '0 16px', borderRadius: 10, fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer'};
  const cell: React.CSSProperties = {padding: '6px 8px', borderBottom: '1px solid #e3e9ef', textAlign: 'start'};

  if (!open) return (
    <button type="button" onClick={() => setOpen(true)} style={{...btn, width: '100%', marginTop: 14, background: 'white', color: t.primary, border: `1.5px solid ${t.primary}`}}>إضافة جماعية</button>
  );

  return (
    <section style={{background: 'white', borderRadius: 16, marginTop: 14, padding: 16, display: 'grid', gap: 12}}>
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
        <b>إضافة جماعية</b>
        <button type="button" onClick={() => { setOpen(false); setResults(null); }} style={{...btn, minHeight: 34, border: '1px solid #d5dee7', background: 'white'}}>إغلاق</button>
      </div>

      {results ? <>
        <p style={{margin: 0}}>أُنشئ {created.length} حساب من {results.length}.</p>
        {created.length > 0 && <p role="alert" style={{margin: 0, padding: 10, borderRadius: 10, background: '#fff4e0', color: '#7a4a00'}}>
          كلمات المرور المؤقتة تظهر <b>مرة واحدة فقط</b>. انسخها أو نزّلها الآن وسلّمها لأصحابها. سيُطلب من كل واحد تغييرها عند أول دخول.
        </p>}
        <div style={{overflowX: 'auto'}}>
          <table style={{width: '100%', borderCollapse: 'collapse', fontSize: 14}}>
            <thead><tr><th style={cell}>الاسم</th><th style={cell}>البريد</th><th style={cell}>الحالة</th><th style={cell}>كلمة المرور المؤقتة</th></tr></thead>
            <tbody>{results.map((r, i) => (
              <tr key={i}><td style={cell}>{r.full_name}</td><td style={{...cell, direction: 'ltr'}}>{r.email}</td>
                <td style={{...cell, color: r.status === 'created' ? '#1f6b45' : r.status === 'exists' ? '#b26a00' : '#a12222'}}>{STATUS_LABEL[r.status] ?? r.status}{r.status === 'error' && r.message ? ` — ${r.message}` : ''}</td>
                <td style={{...cell, direction: 'ltr', fontFamily: 'monospace', fontSize: 16}}>{r.temp_password ?? ''}</td></tr>
            ))}</tbody>
          </table>
        </div>
        {created.length > 0 && <div style={{display: 'flex', gap: 10, flexWrap: 'wrap'}}>
          <button type="button" onClick={copyAll} style={{...btn, border: 0, background: t.primary, color: 'white'}}>{copied ? 'تم النسخ' : 'نسخ الكل'}</button>
          <button type="button" onClick={csv} style={{...btn, border: `1.5px solid ${t.primary}`, background: 'white', color: t.primary}}>تنزيل CSV</button>
        </div>}
        <button type="button" onClick={() => setResults(null)} style={{...btn, border: '1px solid #d5dee7', background: 'white'}}>إضافة قائمة أخرى</button>
      </> : <>
        <label>الصق من Excel أو نور أو مدرستي
          <textarea value={text} onChange={e => { setText(e.target.value); setRoles({}); }} rows={7}
            placeholder={'الاسم\tالبريد الإلكتروني\tالدور\nمحمد أحمد\tm.ahmad@example.com\tمعلم'}
            style={{width: '100%', boxSizing: 'border-box', padding: 12, marginTop: 6, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 15}}/>
        </label>
        <small style={{color: '#4a6072'}}>انسخ الأعمدة من الجدول (الاسم والبريد على الأقل، ويمكن إضافة عمود الدور: معلم أو وكيل) والصقها هنا. يُتعرّف على العناوين بالعربية أو الإنجليزية.</small>
        {rows.length > 0 && <>
          <small>جديد: {valid.length} · غير صالح: {rows.filter(r => r.state === 'invalid').length} · مكرر: {rows.filter(r => r.state === 'duplicate').length}</small>
          <div style={{overflowX: 'auto', maxHeight: 360}}>
            <table style={{width: '100%', borderCollapse: 'collapse', fontSize: 14}}>
              <thead><tr><th style={cell}>الاسم</th><th style={cell}>البريد</th><th style={cell}>الدور</th><th style={cell}>الحالة</th></tr></thead>
              <tbody>{rows.map((r, i) => (
                <tr key={i} style={{opacity: r.state === 'new' ? 1 : 0.7}}>
                  <td style={cell}>{r.full_name || '—'}</td>
                  <td style={{...cell, direction: 'ltr'}}>{r.email || '—'}</td>
                  <td style={cell}><select value={r.role} disabled={r.state !== 'new'} onChange={e => setRoles({...roles, [i]: e.target.value as StaffRole})} style={{fontFamily: 'inherit', padding: 4}}>
                    <option value="teacher">{roleWord('teacher')}</option><option value="deputy">{roleWord('deputy')}</option></select></td>
                  <td style={{...cell, color: STATE_LABEL[r.state][1], fontWeight: 700}}>{STATE_LABEL[r.state][0]}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </>}
        <button type="button" disabled={busy || !valid.length} onClick={submit} style={{...btn, padding: 14, border: 0, background: valid.length ? t.primary : '#9fb0c0', color: 'white'}}>
          {busy ? 'جارٍ الإنشاء...' : `إنشاء الحسابات${valid.length ? ` (${valid.length})` : ''}`}
        </button>
      </>}
      {error && <p role="alert" style={{color: '#a12222', margin: 0}}>{error}</p>}
    </section>
  );
}


