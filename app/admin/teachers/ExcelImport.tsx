'use client';
import {useMemo, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../../lib/supabase';
import {normalize} from '../../../lib/names';
import {downloadCsv} from '../../../lib/csv';
import {decodeCsv, downloadXlsx, parseCsv} from '../../../lib/xlsx';
import {
  importable, parseTeacherGrid, templateRows,
  type ParsedTeacherRow, type SchoolClass, type SchoolSubject, type SchoolTeacher,
} from '../../../lib/teacher-import';
import {choiceLabel, roleLabel, splitChoice, type StaffChoice} from '../../../lib/roles';
import {addStaffByName} from '../../../lib/staff-records';
import {showPhone} from '../../../lib/phone';
import type {Theme} from '../../../lib/theme';

type Result = {
  full_name: string; email: string; role: StaffChoice; phone: string; class_name: string; subject_name: string;
  status: string; temp_password?: string; message?: string;
};

const STATE_LABEL: Record<ParsedTeacherRow['state'], [string, string]> = {
  new: ['جديد', '#1f6b45'], existing: ['موجود', '#1d4f8a'], invalid: ['غير صالح', '#a12222'], duplicate: ['مكرر', '#b26a00'],
};
const STATUS_LABEL: Record<string, string> = {
  named: 'أُضيف بالاسم', created: 'أُنشئ الحساب', exists: 'مسجّل مسبقًا', assigned: 'أُسند الفصل',
  updated: 'حُدّثت البيانات', invalid: 'غير صالح', duplicate: 'مكرر', error: 'خطأ', skipped: 'تُرك',
};

async function readGrid(file: File): Promise<unknown[][]> {
  if (/\.csv$/i.test(file.name)) return parseCsv(decodeCsv(await file.arrayBuffer()));
  const {default: readExcel} = await import('read-excel-file/universal-single-thread');
  const sheets = await readExcel(await file.arrayBuffer());
  const best = sheets.sort((a, b) => b.data.length - a.data.length)[0];
  return (best?.data ?? []).map(r => r.map(c => c ?? ''));
}

export function ExcelImport({theme: t, girls, schoolId, schoolName, onDone}: {
  theme: Theme; girls: boolean; schoolId: string; schoolName?: string | null; onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [file, setFile] = useState('');
  const [rows, setRows] = useState<ParsedTeacherRow[] | null>(null);
  const [results, setResults] = useState<Result[] | null>(null);
  const [copied, setCopied] = useState(false);
  const teachersWord = girls ? 'المعلمات' : 'المعلمين';
  const staffWord = girls ? 'المعلمات والوكيلات والموجهات' : 'المعلمين والوكلاء والمرشدين';

  const readyRows = useMemo(() => importable(rows ?? []), [rows]);
  const created = [...new Map((results ?? []).filter(r => r.status === 'created' && r.temp_password && r.email).map(r => [r.email, r])).values()];

  async function loadContext() {
    const db = supabase();
    const [m, c, s] = await Promise.all([
      db.from('profiles').select('user_id,full_name,role').order('full_name'),
      db.from('classes').select('id,name').order('name'),
      db.from('subjects').select('id,name').order('name'),
    ]);
    if (m.error || c.error || s.error) throw new Error('تعذر تحميل بيانات المدرسة');
    return {
      teachers: (m.data ?? []) as SchoolTeacher[],
      classes: (c.data ?? []) as SchoolClass[],
      subjects: (s.data ?? []) as SchoolSubject[],
    };
  }

  async function openFile(f: File) {
    setError(''); setResults(null); setFile(f.name); setBusy(true);
    try {
      const grid = await readGrid(f);
      if (!grid.length) { setError('الملف فارغ'); setRows(null); return; }
      const ctx = await loadContext();
      if (!ctx.classes.length) { setError('أضف الفصول أولًا من صفحة الفصول، ثم أعد رفع الملف.'); }
      setRows(parseTeacherGrid(grid, ctx));
    } catch (e) {
      setRows(null);
      setError((e as Error).message || 'تعذر قراءة الملف. احفظه بصيغة xlsx أو csv وحاول مرة أخرى.');
    }
    setBusy(false);
  }

  function downloadTemplate() {
    downloadXlsx(girls ? 'madar-teachers-template-girls.xlsx' : 'madar-teachers-template.xlsx', templateRows(girls), teachersWord);
  }

  async function findTeacherId(name: string, email: string, known: SchoolTeacher[]): Promise<string | null> {
    const key = normalize(name);
    const hit = known.filter(x => x.role === 'teacher' && normalize(x.full_name) === key);
    if (hit.length === 1) return hit[0].user_id;
    const {data} = await supabase().from('profiles').select('user_id,full_name,role').eq('role', 'teacher');
    const again = ((data ?? []) as SchoolTeacher[]).filter(x => normalize(x.full_name) === key);
    if (again.length === 1) return again[0].user_id;
    return again[0]?.user_id ?? null;
  }

  async function submit() {
    if (!readyRows.length) return;
    if (readyRows.length > 200) { setError('الحد 200 صف في المرة الواحدة'); return; }
    setBusy(true); setError('');
    const out: Result[] = [];
    try {
      const ctx = await loadContext();
      const teachers = [...ctx.teachers];
      const groups = new Map<string, ParsedTeacherRow[]>();
      for (const r of readyRows) {
        const key = r.email || `name:${normalize(r.full_name)}`;
        groups.set(key, [...(groups.get(key) ?? []), r]);
      }

      const nameOnly = [...groups.values()].filter(g => !g[0].email && !g[0].existing_id && g[0].role === 'teacher').map(g => g[0].full_name);
      if (nameOnly.length) {
        const {error: e1} = await supabase().rpc('add_teacher_records', {p_names: nameOnly});
        if (e1) throw new Error(/add_teacher_records|function/i.test(e1.message) ? 'نفّذ ملف 041 في Supabase أولًا.' : e1.message);
      }

      // الوكيل والمرشد بلا بريد: بالاسم فقط، ويدخلان لاحقًا برابط الوكلاء والمرشدين بعد موافقة المدير.
      const staffOnly = [...groups.values()].filter(g => !g[0].email && !g[0].existing_id && g[0].role !== 'teacher');
      const staffResult = new Map<string, {status: string; message?: string}>();
      if (staffOnly.length) {
        const {results: list, error: e2} = await addStaffByName(supabase(), staffOnly.map(g => ({full_name: g[0].full_name, role: g[0].role})));
        if (e2) throw new Error(e2);
        staffOnly.forEach((g, i) => {
          const r = list[i];
          staffResult.set(normalize(g[0].full_name), !r ? {status: 'error', message: 'تعذرت الإضافة'}
            : r.status === 'added' ? {status: 'named'}
            : r.role === splitChoice(g[0].role).role ? {status: 'exists'}
            : {status: 'error', message: `الاسم مسجّل بنوع حساب آخر (${roleLabel(r.role, girls)})`});
        });
      }

      const withEmail = [...groups.values()].filter(g => g[0].email && !g[0].existing_id);
      const createdByEmail = new Map<string, {password?: string; user_id?: string; status: string; message?: string}>();
      if (withEmail.length) {
        const {data, error} = await supabase().functions.invoke('bulk-create-staff', {
          body: {staff: withEmail.map(g => ({full_name: g[0].full_name, email: g[0].email, password: g.find(r => r.password)?.password || undefined, ...splitChoice(g[0].role)}))},
        });
        if (error || !data?.results) {
          let msg = 'تعذر الاتصال بدالة الإنشاء. تأكد من نشر bulk-create-staff في Supabase.';
          try { const body = await (error as {context?: Response})?.context?.json(); if (body?.error) msg = body.error; } catch {}
          throw new Error(msg);
        }
        for (const r of data.results as {email: string; status: string; temp_password?: string; user_id?: string; message?: string}[]) {
          createdByEmail.set(r.email, {password: r.temp_password, user_id: r.user_id, status: r.status, message: r.message});
        }
      }

      const {data: refreshed} = await supabase().from('profiles').select('user_id,full_name,role');
      const latest = ((refreshed ?? teachers) as SchoolTeacher[]);

      // رقم الجوال: لا يوقف الإضافة إن تعذر حفظه، بل يظهر السبب في النتيجة.
      const savePhone = async (id: string | null | undefined, group: ParsedTeacherRow[]): Promise<{saved: boolean; message?: string}> => {
        const phone = group.find(r => r.phone)?.phone;
        if (!phone || !id) return {saved: false};
        const {error: e} = await supabase().rpc('set_staff_phone', {p_user_id: id, p_phone: phone});
        if (!e) return {saved: true};
        return {saved: false, message: /set_staff_phone|function|schema/i.test(e.message) ? 'لم يُحفظ الجوال: نفّذ ملف 055 في Supabase أولًا' : `لم يُحفظ الجوال: ${e.message}`};
      };

      for (const group of groups.values()) {
        const head = group[0];
        const acc = head.email ? createdByEmail.get(head.email) : undefined;
        // الوكيل والمرشد: حساب فقط، بلا إسناد فصول.
        if (head.role !== 'teacher') {
          const res = head.existing_id ? {status: 'exists', message: undefined} : acc ?? staffResult.get(normalize(head.full_name)) ?? {status: 'error', message: undefined};
          const ok = ['exists', 'named', 'created'].includes(res.status);
          const staffId = head.existing_id ?? acc?.user_id
            ?? (head.email ? null : latest.find(x => x.role === splitChoice(head.role).role && normalize(x.full_name) === normalize(head.full_name))?.user_id);
          const ph = ok ? await savePhone(staffId, group) : {saved: false, message: undefined};
          for (const r of group) out.push({...pick(r), status: res.status === 'exists' && ph.saved ? 'updated' : res.status, message: ph.message ?? res.message, temp_password: acc?.password});
          continue;
        }
        const teacherId = head.existing_id || acc?.user_id || await findTeacherId(head.full_name, head.email, latest);
        let baseStatus = head.existing_id ? 'exists' : head.email ? (acc?.status ?? 'error') : 'named';
        if (head.email && acc?.status === 'created') baseStatus = 'created';
        if (head.email && acc?.status && acc.status !== 'created' && acc.status !== 'exists') {
          for (const r of group) out.push({...pick(r), status: acc.status, message: acc.message});
          continue;
        }
        if (!teacherId) {
          for (const r of group) out.push({...pick(r), status: 'error', message: 'تعذر العثور على سجل المعلم بعد الإضافة'});
          continue;
        }
        const ph = await savePhone(teacherId, group);
        for (const r of group) {
          let status = baseStatus === 'exists' && ph.saved ? 'updated' : baseStatus;
          let message = ph.message ?? acc?.message;
          if (r.class_id && r.subject_id) {
            const {error: aErr} = await supabase().from('teacher_assignments').insert({
              school_id: schoolId, teacher_id: teacherId, class_id: r.class_id, subject_id: r.subject_id,
            });
            if (aErr && !/duplicate|unique/i.test(aErr.message)) { status = 'error'; message = 'تعذر إسناد الفصل والمادة'; }
            else if (baseStatus === 'exists' && !aErr) status = 'assigned';
          }
          out.push({...pick(r), status, message, temp_password: acc?.password});
        }
      }
      setResults(out);
      setRows(null); setFile('');
      onDone();
    } catch (e) {
      setError((e as Error).message);
      if (out.length) setResults(out);
    }
    setBusy(false);
  }

  const pick = (r: ParsedTeacherRow) => ({
    full_name: r.full_name, email: r.email, role: r.role, phone: r.phone, class_name: r.class_name, subject_name: r.subject_name,
  });

  function accountMessages() {
    return created.map(r => `السلام عليكم ${r.full_name}\nأُنشئ لك حساب في ${schoolName ?? 'المدرسة'} على تطبيق مدار.\nالبريد: ${r.email}\nكلمة المرور المؤقتة: ${r.temp_password}\nادخل بهما من شاشة الدخول في تطبيق مدار، وسيُطلب منك اختيار كلمة مرور جديدة.`).join('\n\n');
  }
  async function copyAll() {
    try {
      await navigator.clipboard.writeText(accountMessages());
      setCopied(true); setTimeout(() => setCopied(false), 2500);
    } catch { setError('تعذر النسخ. استخدم تنزيل النتيجة.'); }
  }
  function downloadResults() {
    const list = results ?? [];
    downloadXlsx('madar-teachers-import-result.xlsx', [
      ['الاسم', 'نوع الحساب', 'البريد', 'رقم الجوال', 'الفصل', 'المادة', 'الحالة', 'كلمة المرور المؤقتة', 'ملاحظة'],
      ...list.map(r => [r.full_name, choiceLabel(r.role, girls), r.email, r.phone && showPhone(r.phone), r.class_name, r.subject_name, STATUS_LABEL[r.status] ?? r.status, r.temp_password ?? '', r.message ?? '']),
    ], 'النتيجة');
    downloadCsv('madar-teachers-import-passwords.csv', [
      ['الاسم', 'البريد', 'كلمة المرور المؤقتة'],
      ...created.map(r => [r.full_name, r.email, r.temp_password]),
    ]);
  }

  const btn: React.CSSProperties = {minHeight: 42, padding: '0 16px', borderRadius: 10, fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer'};
  const cell: React.CSSProperties = {padding: '6px 8px', borderBottom: '1px solid #e3e9ef', textAlign: 'start', verticalAlign: 'top'};

  if (!open) return (
    <button type="button" onClick={() => setOpen(true)} style={{...btn, width: '100%', marginTop: 14, background: t.primary, color: 'white', border: 0}}>
      رفع ملف إكسل لإضافة {staffWord}
    </button>
  );

  return (
    <section style={{background: 'white', borderRadius: 16, marginTop: 14, padding: 16, display: 'grid', gap: 12}}>
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8}}>
        <b>إضافة {staffWord} من ملف إكسل</b>
        <button type="button" onClick={() => { setOpen(false); setRows(null); setResults(null); setError(''); }} style={{...btn, minHeight: 34, border: '1px solid #d5dee7', background: 'white'}}>إغلاق</button>
      </div>

      <div style={{padding: 12, borderRadius: 12, background: t.soft, lineHeight: 1.8}}>
        <b>الأعمدة المطلوبة في الصف الأول:</b>
        <ol style={{margin: '6px 0 0', paddingInlineStart: 22}}>
          <li><b>الاسم الكامل</b> — مطلوب</li>
          <li><b>نوع الحساب</b> — {girls ? 'معلمة أو وكيلة أو موجهة' : 'معلم أو وكيل أو مرشد'}، ويمكن إضافة المرحلة مثل «{girls ? 'وكيلة ثانوي' : 'وكيل ثانوي'}». إن تُرك فارغًا فهو {girls ? 'معلمة' : 'معلم'}</li>
          <li><b>البريد الإلكتروني</b> — اختياري. بدونه يُضاف الاسم ويدخل صاحبه لاحقًا برابط المدرسة، {girls ? 'والوكيلة والموجهة' : 'والوكيل والمرشد'} برابط الوكلاء والمرشدين</li>
          <li><b>كلمة المرور</b> — اختيارية. إن تُركت فارغة مع وجود بريد تُنشأ كلمة مؤقتة تظهر مرة واحدة</li>
          <li><b>الفصل المسند</b> — اختياري، ويجب أن يطابق اسم فصل موجود في المدرسة</li>
          <li><b>المادة</b> — اختيارية، ويجب أن تطابق مادة موجودة. الفصل والمادة يُكتبان معًا، {girls ? 'للمعلمة' : 'للمعلم'} فقط</li>
          <li><b>رقم الجوال</b> — اختياري، مثل 0501234567. {girls ? 'تراه المديرة فقط' : 'يراه المدير فقط'}، ويكفي كتابته مرة واحدة لمن تكرر اسمه</li>
        </ol>
        <small style={{color: '#4a6072'}}>يمكن تكرار الاسم في أكثر من صف لإسناد أكثر من فصل. احفظ الملف xlsx أو csv. ملفات CSV من Excel العربي تُقرأ حتى لو كانت بترميز ويندوز.</small>
      </div>

      <div style={{display: 'flex', flexWrap: 'wrap', gap: 8}}>
        <button type="button" onClick={downloadTemplate} style={{...btn, border: `1.5px solid ${t.primary}`, background: 'white', color: t.primary}}>تحميل ملف إكسل نموذجي</button>
        <label style={{...btn, display: 'inline-flex', alignItems: 'center', border: 0, background: t.primary, color: 'white'}}>
          اختيار ملف xlsx أو csv
          <input type="file" accept=".xlsx,.csv" hidden onChange={e => e.target.files?.[0] && openFile(e.target.files[0])}/>
        </label>
      </div>
      {file && <p style={{margin: 0}}>الملف: <b>{file}</b></p>}

      {results ? <>
        <p style={{margin: 0}}>اكتملت المعالجة: {results.filter(r => r.status === 'created' || r.status === 'named' || r.status === 'assigned' || r.status === 'updated' || r.status === 'exists').length} من {results.length} صف.</p>
        {created.length > 0 && <p role="alert" style={{margin: 0, padding: 10, borderRadius: 10, background: '#fff4e0', color: '#7a4a00'}}>
          كلمات المرور المؤقتة تظهر <b>مرة واحدة فقط</b>. نزّل ورقة النتيجة أو انسخ الرسائل الآن. سيُطلب من كل {girls ? 'واحدة' : 'واحد'} تغييرها عند أول دخول إن كانت مؤقتة.
        </p>}
        <div style={{overflowX: 'auto'}}>
          <table style={{width: '100%', borderCollapse: 'collapse', fontSize: 14}}>
            <thead><tr>
              <th style={cell}>الاسم</th><th style={cell}>نوع الحساب</th><th style={cell}>البريد</th><th style={cell}>الفصل / المادة</th><th style={cell}>الحالة</th><th style={cell}>كلمة المرور</th>
            </tr></thead>
            <tbody>{results.map((r, i) => (
              <tr key={i}>
                <td style={cell}>{r.full_name}</td>
                <td style={cell}>{choiceLabel(r.role, girls)}</td>
                <td style={{...cell, direction: 'ltr'}}>{r.email || '—'}</td>
                <td style={cell}>{[r.class_name, r.subject_name].filter(Boolean).join(' — ') || '—'}</td>
                <td style={{...cell, color: r.status === 'error' || r.status === 'invalid' ? '#a12222' : '#1f6b45'}}>{STATUS_LABEL[r.status] ?? r.status}{r.message ? ` — ${r.message}` : ''}</td>
                <td style={{...cell, direction: 'ltr', fontFamily: 'monospace'}}>{r.temp_password ?? ''}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <div style={{display: 'flex', gap: 10, flexWrap: 'wrap'}}>
          {created.length > 0 && <button type="button" onClick={copyAll} style={{...btn, border: 0, background: t.primary, color: 'white'}}>{copied ? 'تم النسخ' : 'نسخ رسالة الحساب'}</button>}
          <button type="button" onClick={downloadResults} style={{...btn, border: `1.5px solid ${t.primary}`, background: 'white', color: t.primary}}>تنزيل ورقة النتيجة</button>
        </div>
        {created.length > 0 && <small style={{color: '#4a6072'}}>
          مثال الرسالة: السلام عليكم … أُنشئ لك حساب في {schoolName ?? 'المدرسة'} على تطبيق مدار. البريد وكلمة المرور المؤقتة في ورقة النتيجة.
        </small>}
        {results.some(r => !r.email) && <Link href="/admin/logins" style={{...btn, display: 'grid', placeItems: 'center', background: t.primary, color: 'white', textDecoration: 'none'}}>الخطوة التالية: بيانات الدخول للكل</Link>}
        <button type="button" onClick={() => setResults(null)} style={{...btn, border: '1px solid #d5dee7', background: 'white'}}>رفع ملف آخر</button>
      </> : rows && <>
        <small>جديد: {rows.filter(r => r.state === 'new').length} · موجود: {rows.filter(r => r.state === 'existing').length} · غير صالح: {rows.filter(r => r.state === 'invalid').length} · مكرر: {rows.filter(r => r.state === 'duplicate').length}</small>
        <div style={{overflowX: 'auto', maxHeight: 420}}>
          <table style={{width: '100%', borderCollapse: 'collapse', fontSize: 14}}>
            <thead><tr>
              <th style={cell}>الاسم</th><th style={cell}>نوع الحساب</th><th style={cell}>البريد</th><th style={cell}>الجوال</th><th style={cell}>الفصل</th><th style={cell}>المادة</th><th style={cell}>الحالة</th>
            </tr></thead>
            <tbody>{rows.map((r, i) => (
              <tr key={i} style={{opacity: r.state === 'new' || r.state === 'existing' ? 1 : 0.75}}>
                <td style={cell}>{r.full_name || '—'}</td>
                <td style={cell}>{choiceLabel(r.role, girls)}</td>
                <td style={{...cell, direction: 'ltr'}}>{r.email || '—'}</td>
                <td style={{...cell, direction: 'ltr'}}>{r.phone ? showPhone(r.phone) : '—'}</td>
                <td style={cell}>{r.class_name || '—'}</td>
                <td style={cell}>{r.subject_name || '—'}</td>
                <td style={{...cell, color: STATE_LABEL[r.state][1], fontWeight: 700}}>{STATE_LABEL[r.state][0]}{r.issues.length ? ` — ${r.issues.join('، ')}` : ''}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <button type="button" disabled={busy || !readyRows.length} onClick={submit} style={{...btn, padding: 14, border: 0, background: readyRows.length ? t.primary : '#9fb0c0', color: 'white'}}>
          {busy ? 'جارٍ الإضافة...' : `إضافة الصفوف الصالحة (${readyRows.length})`}
        </button>
      </>}
      {busy && !rows && <p>جارٍ قراءة الملف...</p>}
      {error && <p role="alert" style={{color: '#a12222', margin: 0}}>{error}</p>}
    </section>
  );
}
