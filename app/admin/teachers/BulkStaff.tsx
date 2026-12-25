'use client';
import {useMemo, useState} from 'react';
import {supabase} from '../../../lib/supabase';
import {parseStaff, type ParsedStaff} from '../../../lib/staff-paste';
import {addStaffByName} from '../../../lib/staff-records';
import {choiceLabel, roleLabel, splitChoice, STAFF_CHOICES, type StaffChoice} from '../../../lib/roles';
import {downloadCsv} from '../../../lib/csv';
import type {Theme} from '../../../lib/theme';

type Result = {email: string; full_name: string; role: string; stage?: string; duty?: string; status: string; temp_password?: string; message?: string};

const STATE_LABEL: Record<ParsedStaff['state'], [string, string]> = {
  new: ['جديد', '#1f6b45'], invalid: ['غير صالح', '#a12222'], duplicate: ['مكرر', '#b26a00'],
};
const STATUS_LABEL: Record<string, string> = {named: 'أُضيف بالاسم', created: 'أُنشئ', exists: 'مسجّل مسبقًا', present: 'الاسم موجود من قبل', invalid: 'غير صالح', duplicate: 'مكرر', error: 'خطأ'};

/** إضافة جماعية: لصق قائمة من Excel أو نور أو مدرستي وإنشاء الحسابات دفعة واحدة. */
export function BulkStaff({theme: t, girls, onDone}: {theme: Theme; girls: boolean; onDone: () => void}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [roles, setRoles] = useState<Record<number, StaffChoice>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<Result[] | null>(null);
  const [copied, setCopied] = useState(false);

  const rows = useMemo(() => parseStaff(text).map((r, i) => ({...r, role: roles[i] ?? r.role})), [text, roles]);
  const valid = rows.filter(r => r.state === 'new');
  const created = (results ?? []).filter(r => r.status === 'created');

  async function submit() {
    if (!valid.length) return;
    if (valid.length > 200) { setError('الحد 200 حساب في المرة الواحدة'); return; }
    setBusy(true); setError('');
    const withEmail = valid.filter(r => r.email), noEmail = valid.filter(r => !r.email);
    const namesOnly = noEmail.filter(r => r.role === 'teacher'), staffOnly = noEmail.filter(r => r.role !== 'teacher');
    const out: Result[] = [];
    // بلا بريد: أسماء فقط، تظهر في التوزيع والجدول ورابط المدرسة.
    if (namesOnly.length) {
      const {error} = await supabase().rpc('add_teacher_records', {p_names: namesOnly.map(r => r.full_name)});
      if (error) { setBusy(false); setError(/add_teacher_records|function/i.test(error.message) ? 'نفّذ ملف 041 في Supabase أولًا.' : error.message); return; }
      out.push(...namesOnly.map(r => ({email: '', full_name: r.full_name, role: 'teacher', status: 'named'})));
    }
    // وكيل أو مرشد بلا بريد: يدخل برابط الإدارة بعد موافقة المدير عليه وحده.
    if (staffOnly.length) {
      const {results: named, error} = await addStaffByName(supabase(), staffOnly);
      if (error) { setBusy(false); setError(out.length ? `أُضيف المعلمون بلا بريد (${out.length})، لكن ${error}` : error); setResults(out.length ? out : null); onDone(); return; }
      out.push(...named.map(r => ({email: '', full_name: r.full_name, role: r.role, status: r.status === 'added' ? 'named' : 'present'})));
    }
    if (withEmail.length) {
      const {data, error} = await supabase().functions.invoke('bulk-create-staff', {body: {staff: withEmail.map(({full_name, email, role}) => ({full_name, email, ...splitChoice(role)}))}});
      if (error || !data?.results) {
        let msg = 'تعذر الاتصال بدالة الإنشاء. تأكد من نشر bulk-create-staff في Supabase.';
        try { const body = await (error as {context?: Response})?.context?.json(); if (body?.error) msg = body.error; } catch {}
        setBusy(false); setError(out.length ? `أُضيفت الأسماء بلا بريد (${out.length})، لكن ${msg}` : msg); setResults(out.length ? out : null); onDone(); return;
      }
      out.push(...(data.results as Result[]));
    }
    setBusy(false);
    setResults(out);
    setText(''); setRoles({});
    onDone();
  }

  const lines = () => created.map(r => `${r.full_name}\t${r.email}\t${r.temp_password}`).join('\n');
  async function copyAll() {
    try { await navigator.clipboard.writeText(`الاسم\tالبريد\tكلمة المرور المؤقتة\n${lines()}`); setCopied(true); setTimeout(() => setCopied(false), 2500); }
    catch { setError('تعذر النسخ. استخدم «تنزيل CSV».'); }
  }
  function csv() {
    downloadCsv('madar-staff-passwords.csv', [['الاسم', 'البريد', 'الدور', 'كلمة المرور المؤقتة'], ...created.map(r => [r.full_name, r.email, roleLabel(r.role, girls, r.stage, r.duty), r.temp_password])]);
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
        <p style={{margin: 0}}>تمت إضافة {results.filter(r => r.status === 'created' || r.status === 'named').length} من {results.length}.{results.some(r => r.status === 'named') ? ' من أُضيف بالاسم يدخل لاحقًا بالرابط من صفحة «مشاركة النظام».' : ''}</p>
        {created.length > 0 && <p role="alert" style={{margin: 0, padding: 10, borderRadius: 10, background: '#fff4e0', color: '#7a4a00'}}>
          كلمات المرور المؤقتة تظهر <b>مرة واحدة فقط</b>. انسخها أو نزّلها الآن وسلّمها لأصحابها. سيُطلب من كل واحد تغييرها عند أول دخول.
        </p>}
        <div style={{overflowX: 'auto'}}>
          <table style={{width: '100%', borderCollapse: 'collapse', fontSize: 14}}>
            <thead><tr><th style={cell}>الاسم</th><th style={cell}>البريد</th><th style={cell}>الحالة</th><th style={cell}>كلمة المرور المؤقتة</th></tr></thead>
            <tbody>{results.map((r, i) => (
              <tr key={i}><td style={cell}>{r.full_name}</td><td style={{...cell, direction: 'ltr'}}>{r.email}</td>
                <td style={{...cell, color: r.status === 'created' || r.status === 'named' ? '#1f6b45' : r.status === 'exists' || r.status === 'present' ? '#b26a00' : '#a12222'}}>{STATUS_LABEL[r.status] ?? r.status}{r.status === 'error' && r.message ? ` — ${r.message}` : ''}</td>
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
            placeholder={'الاسم\tالبريد الإلكتروني (اختياري)\tالدور\nمحمد أحمد\t\tمعلم\nسعد علي\ts.ali@example.com\tوكيل'}
            style={{width: '100%', boxSizing: 'border-box', padding: 12, marginTop: 6, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 15}}/>
        </label>
        <small style={{color: '#4a6072'}}>يكفي عمود الأسماء (اسم في كل سطر). البريد اختياري: من ليس له بريد يُضاف بالاسم ويدخل لاحقًا بالرابط من صفحة «مشاركة النظام».</small>
        {rows.length > 0 && <>
          <small>جديد: {valid.length} · غير صالح: {rows.filter(r => r.state === 'invalid').length} · مكرر: {rows.filter(r => r.state === 'duplicate').length}</small>
          <div style={{overflowX: 'auto', maxHeight: 360}}>
            <table style={{width: '100%', borderCollapse: 'collapse', fontSize: 14}}>
              <thead><tr><th style={cell}>الاسم</th><th style={cell}>البريد</th><th style={cell}>الدور</th><th style={cell}>الحالة</th></tr></thead>
              <tbody>{rows.map((r, i) => (
                <tr key={i} style={{opacity: r.state === 'new' ? 1 : 0.7}}>
                  <td style={cell}>{r.full_name || '—'}</td>
                  <td style={{...cell, direction: 'ltr'}}>{r.email || '—'}</td>
                  <td style={cell}><select value={r.role} disabled={r.state !== 'new'} onChange={e => setRoles({...roles, [i]: e.target.value as StaffChoice})} style={{fontFamily: 'inherit', padding: 4}}>
                    {STAFF_CHOICES.map(x => <option key={x} value={x}>{choiceLabel(x, girls)}</option>)}</select></td>
                  <td style={{...cell, color: STATE_LABEL[r.state][1], fontWeight: 700}}>{STATE_LABEL[r.state][0]}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </>}
        <button type="button" disabled={busy || !valid.length} onClick={submit} style={{...btn, padding: 14, border: 0, background: valid.length ? t.primary : '#9fb0c0', color: 'white'}}>
          {busy ? 'جارٍ الإضافة...' : `إضافة${valid.length ? ` (${valid.length})` : ''}`}
        </button>
      </>}
      {error && <p role="alert" style={{color: '#a12222', margin: 0}}>{error}</p>}
    </section>
  );
}


