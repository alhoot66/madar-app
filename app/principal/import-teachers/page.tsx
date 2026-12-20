'use client';
import {useEffect, useMemo, useState} from 'react';
import Link from 'next/link';
import {PrincipalShell} from '../../_components/PrincipalShell';
import {supabase} from '../../../lib/supabase';
import {downloadCsv} from '../../../lib/csv';
import type {Theme} from '../../../lib/theme';

// استيراد المعلمين وإسناداتهم (المعلم + الفصل + المادة) من ملف Excel دفعة واحدة.
// المعلم المنضم يُضاف إسناده مباشرة، والجديد يأخذ رمز دخول، ويجد فصوله ومواده جاهزة عند انضمامه.
export default function ImportTeachersPage() {
  return <PrincipalShell title="استيراد المعلمين وإسناداتهم من Excel">{({profile, theme, girls}) =>
    profile.role === 'admin'
      ? <Importer theme={theme} schoolId={profile.school_id} girls={girls}/>
      : <p style={{marginTop: 18}}>هذه الصفحة للمدير فقط.</p>}
  </PrincipalShell>;
}

type Grid = string[][];
type Named = {id: string; name: string};
type Result = {teacher: string; status: 'existing' | 'invite' | 'error'; code?: string; count: number; message?: string};
const NONE = -1;
const clean = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();
const key = (s: string) => clean(s).replace(/[أإآ]/g, 'ا').replace(/ة$/g, 'ه').replace(/^ال/, '');

// أسماء مختصرة شائعة في جداول الحصص -> اسم المادة
const SUBJECT_ALIASES: [RegExp, string][] = [
  [/^اسلام|^إسلام|دراسات اسلامية|دراسات إسلامية/, 'الدراسات الإسلامية'],
  [/^قرآن|^قران/, 'القرآن الكريم'],
  [/^لغتي/, 'لغتي'],
  [/^رياض|^ياضي/, 'الرياضيات'],
  [/^علوم/, 'العلوم'],
  [/^انجل|^إنجل|^انقل/, 'اللغة الإنجليزية'],
  [/^اجتماع|^جتماع/, 'الدراسات الاجتماعية'],
  [/رقمية|^رقمي/, 'المهارات الرقمية'],
  [/^فنية|^فني/, 'التربية الفنية'],
  [/^بدنية|^بدني/, 'التربية البدنية'],
  [/^حياتي|حياتية/, 'المهارات الحياتية'],
  [/^تفكير/, 'التفكير الناقد'],
  [/^نشاط/, 'النشاط'],
];
const subjectName = (raw: string) => SUBJECT_ALIASES.find(([re]) => re.test(clean(raw)))?.[1] ?? clean(raw);

function parseCsv(text: string): Grid {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
  const sep = [';', '\t', ','].sort((a, b) => (lines[0]?.split(b).length ?? 0) - (lines[0]?.split(a).length ?? 0))[0];
  return lines.map(l => l.split(sep).map(c => clean(c.replace(/^"|"$/g, ''))));
}

function guess(grid: Grid) {
  const header = grid.slice(0, 20).findIndex(r => r.some(c => /اسم|المعلم/.test(c)));
  const h = header >= 0 ? grid[header] : [];
  const find = (re: RegExp) => h.findIndex(c => re.test(c));
  return {header, teacher: Math.max(0, find(/اسم|المعلم|المدرس/)), klass: find(/الفصل|الصف/), subject: find(/المادة|مادة/)};
}

function Importer({theme: t, schoolId, girls}: {theme: Theme; schoolId: string; girls: boolean}) {
  const word = girls ? 'معلمة' : 'معلم';
  const [grid, setGrid] = useState<Grid>([]);
  const [file, setFile] = useState('');
  const [cols, setCols] = useState({header: NONE, teacher: 0, klass: NONE, subject: NONE});
  const [classes, setClasses] = useState<Named[]>([]);
  const [subjects, setSubjects] = useState<Named[]>([]);
  const [map, setMap] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [results, setResults] = useState<Result[] | null>(null);

  useEffect(() => {
    (async () => {
      const db = supabase();
      const [c, s] = await Promise.all([db.from('classes').select('id,name').order('name'), db.from('subjects').select('id,name').order('name')]);
      setClasses(c.data ?? []); setSubjects(s.data ?? []);
    })();
  }, []);

  async function open(f: File) {
    setError(''); setResults(null); setFile(f.name);
    try {
      let g: Grid;
      if (/\.csv$/i.test(f.name)) g = parseCsv(await f.text());
      else {
        const {default: readExcel} = await import('read-excel-file/universal-single-thread');
        const sheets = await readExcel(await f.arrayBuffer());
        const best = sheets.sort((a, b) => b.data.length - a.data.length)[0];
        g = (best?.data ?? []).map(r => r.map(clean));
      }
      g = g.filter(r => r.some(Boolean));
      if (!g.length) { setError('الملف فارغ'); return; }
      setGrid(g); setCols(guess(g));
    } catch { setError('تعذر قراءة الملف. احفظه بصيغة xlsx أو csv وحاول مرة أخرى.'); }
  }

  const headers = useMemo(() => {
    const width = Math.max(0, ...grid.slice(0, 50).map(r => r.length));
    return Array.from({length: width}, (_, i) => (cols.header >= 0 ? grid[cols.header]?.[i] : '') || `العمود ${i + 1}`);
  }, [grid, cols.header]);

  // صفوف الملف: معلم + فصل (كما كُتب) + مادة
  const rows = useMemo(() => {
    if (cols.klass < 0 || cols.subject < 0) return [];
    const out: {teacher: string; klass: string; subject: string}[] = [];
    const seen = new Set<string>();
    for (const r of grid.slice(cols.header + 1)) {
      const teacher = clean(r[cols.teacher]), klass = clean(r[cols.klass]), subject = subjectName(r[cols.subject] ?? '');
      if (!teacher || teacher.length < 2 || /^\(/.test(teacher) || !klass || !subject) continue;
      const k = `${teacher}|${klass}|${subject}`;
      if (seen.has(k)) continue;
      seen.add(k); out.push({teacher, klass, subject});
    }
    return out;
  }, [grid, cols]);

  const fileClasses = useMemo(() => [...new Set(rows.map(r => r.klass))].sort(), [rows]);
  const fileSubjects = useMemo(() => [...new Set(rows.map(r => r.subject))].sort(), [rows]);
  const teachers = useMemo(() => [...new Set(rows.map(r => r.teacher))], [rows]);

  // ربط تلقائي: الفصل الذي اسمه مطابق
  useEffect(() => {
    setMap(m => {
      const next = {...m};
      for (const fc of fileClasses) if (!next[fc]) { const hit = classes.find(c => key(c.name) === key(fc)); if (hit) next[fc] = hit.id; }
      return next;
    });
  }, [fileClasses, classes]);

  const unmapped = fileClasses.filter(fc => !map[fc]);
  const newSubjects = fileSubjects.filter(s => !subjects.some(x => key(x.name) === key(s)));

  async function run() {
    if (!rows.length || unmapped.length) return;
    setBusy(true); setError(''); setResults(null);
    const db = supabase();
    try {
      // 1) المواد الناقصة
      let subs = subjects;
      if (newSubjects.length) {
        setProgress('إضافة المواد الناقصة...');
        const {error: e} = await db.from('subjects').upsert(newSubjects.map(name => ({school_id: schoolId, name})), {onConflict: 'school_id,name', ignoreDuplicates: true});
        if (e) throw e;
        const {data} = await db.from('subjects').select('id,name').order('name');
        subs = data ?? subs; setSubjects(subs);
      }
      const subId = (s: string) => subs.find(x => key(x.name) === key(s))?.id;
      // 2) كل معلم
      const out: Result[] = [];
      for (const [i, teacher] of teachers.entries()) {
        setProgress(`${word} ${i + 1} من ${teachers.length}: ${teacher}`);
        const list = rows.filter(r => r.teacher === teacher)
          .map(r => ({class_id: map[r.klass], subject_id: subId(r.subject)}))
          .filter(a => a.class_id && a.subject_id);
        const {data, error: e} = await db.rpc('import_teacher', {p_full_name: teacher, p_assignments: list});
        if (e) out.push({teacher, status: 'error', count: list.length, message: e.message});
        else out.push({teacher, status: data?.status === 'existing' ? 'existing' : 'invite', code: data?.code, count: list.length});
      }
      setResults(out);
      if (out.some(r => r.status === 'error' && /import_teacher|function/i.test(r.message ?? '')))
        setError('شغّل ملف madar-principal-all.sql في Supabase (فيه 033_import_teachers) ثم أعد المحاولة.');
    } catch (e) {
      setError('تعذر الاستيراد: ' + ((e as {message?: string})?.message ?? ''));
    }
    setProgress(''); setBusy(false);
  }

  const codesCsv = () => downloadCsv('madar-teacher-codes.csv', [['الاسم', 'رمز الدخول', 'عدد الإسنادات', 'الحالة'],
    ...(results ?? []).map(r => [r.teacher, r.code ?? '', String(r.count), r.status === 'existing' ? 'منضم مسبقًا: أُضيف إسناده' : r.status === 'invite' ? 'رمز جديد (صالح 30 يومًا)' : 'خطأ'])]);

  const box: React.CSSProperties = {background: 'white', borderRadius: 16, padding: 16, display: 'grid', gap: 12};
  const selStyle: React.CSSProperties = {padding: 10, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 15};
  const cell: React.CSSProperties = {padding: '6px 8px', borderBottom: '1px solid #e3e9ef', textAlign: 'start'};
  const sel = (k: 'teacher' | 'klass' | 'subject', label: string) => (
    <label style={{display: 'grid', gap: 4, fontWeight: 700}}>
      {label}
      <select value={cols[k]} onChange={e => setCols(c => ({...c, [k]: Number(e.target.value)}))} style={selStyle}>
        {k !== 'teacher' && <option value={NONE}>— اختر —</option>}
        {headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
      </select>
    </label>
  );

  return (
    <div style={{display: 'grid', gap: 16, marginTop: 18}}>
      <section style={box}>
        <h2 style={{margin: 0, fontSize: 18}}>1. اختر ملف الإسناد</h2>
        <p style={{margin: 0, color: '#4a6072'}}>ملف Excel (xlsx) أو csv فيه ثلاثة أعمدة: اسم ال{word}، والفصل، والمادة. كل صف = {word} + فصل + مادة.</p>
        <input type="file" accept=".xlsx,.csv" onChange={e => e.target.files?.[0] && open(e.target.files[0])} style={{fontFamily: 'inherit', fontSize: 15}}/>
        {file && <p style={{margin: 0}}>الملف: <b>{file}</b>، {grid.length} صف</p>}
      </section>

      {grid.length > 0 && (
        <section style={box}>
          <h2 style={{margin: 0, fontSize: 18}}>2. تأكد من الأعمدة</h2>
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12}}>
            {sel('teacher', `اسم ال${word}`)}{sel('klass', 'الفصل')}{sel('subject', 'المادة')}
          </div>
        </section>
      )}

      {fileClasses.length > 0 && (
        <section style={box}>
          <h2 style={{margin: 0, fontSize: 18}}>3. اربط فصول الملف بفصول المدرسة</h2>
          <p style={{margin: 0, color: '#4a6072'}}>اختر لكل فصل مكتوب في الملف ما يقابله من فصول المدرسة. أضف الطلاب أولًا حتى تظهر الفصول هنا.</p>
          {classes.length === 0 && <p style={{margin: 0, color: '#a12222'}}>لا توجد فصول بعد. <Link href="/principal/import-students">استورد الطلاب أولًا</Link>.</p>}
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 10}}>
            {fileClasses.map(fc => (
              <label key={fc} style={{display: 'grid', gridTemplateColumns: '90px 1fr', alignItems: 'center', gap: 8, fontWeight: 700}}>
                <span style={{direction: 'ltr', textAlign: 'end'}}>{fc}</span>
                <select value={map[fc] ?? ''} onChange={e => setMap(m => ({...m, [fc]: e.target.value}))} style={{...selStyle, borderColor: map[fc] ? '#b9cbd8' : '#e0a400'}}>
                  <option value="">— اختر الفصل —</option>
                  {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            ))}
          </div>
          {newSubjects.length > 0 && <p style={{margin: 0, color: '#4a6072'}}>مواد جديدة ستُضاف: {newSubjects.join('، ')}</p>}
        </section>
      )}

      {rows.length > 0 && !results && (
        <section style={box}>
          <h2 style={{margin: 0, fontSize: 18}}>4. المعاينة: {teachers.length} {word}، {rows.length} إسناد</h2>
          <p style={{margin: 0, color: '#4a6072'}}>ال{word} المنضم مسبقًا بالاسم نفسه يُضاف إسناده مباشرة، والجديد يأخذ رمز دخول صالحًا 30 يومًا ويجد فصوله ومواده جاهزة عند انضمامه.</p>
          {unmapped.length > 0 && <p style={{margin: 0, color: '#a12222'}}>باقي {unmapped.length} فصل بلا ربط: {unmapped.join('، ')}</p>}
          <button type="button" disabled={busy || unmapped.length > 0} onClick={run}
            style={{height: 54, border: 0, borderRadius: 14, background: t.primary, color: 'white', fontFamily: 'inherit', fontSize: 17, fontWeight: 700, opacity: unmapped.length ? .5 : 1}}>
            {busy ? (progress || 'جارٍ الاستيراد...') : `استيراد ${teachers.length} ${word} وإسناداتهم`}
          </button>
        </section>
      )}

      {results && (
        <section style={box}>
          <h2 style={{margin: 0, fontSize: 18}}>تم: {results.filter(r => r.status !== 'error').length} من {results.length}</h2>
          <p role="alert" style={{margin: 0, padding: 10, borderRadius: 10, background: '#fff4e0', color: '#7a4a00'}}>سلّم كل {word} رمزه، يدخل به من «انضمام بكود الدعوة». نزّل الرموز الآن.</p>
          <button type="button" onClick={codesCsv} style={{height: 44, borderRadius: 12, border: `1.5px solid ${t.primary}`, background: 'white', color: t.primary, fontFamily: 'inherit', fontWeight: 700}}>تنزيل الرموز (Excel/CSV)</button>
          <div style={{overflowX: 'auto'}}>
            <table style={{width: '100%', borderCollapse: 'collapse', fontSize: 14}}>
              <thead><tr><th style={cell}>الاسم</th><th style={cell}>رمز الدخول</th><th style={cell}>الإسناد</th><th style={cell}>الحالة</th></tr></thead>
              <tbody>{results.map(r => (
                <tr key={r.teacher}>
                  <td style={cell}>{r.teacher}</td>
                  <td style={{...cell, direction: 'ltr', fontWeight: 800, letterSpacing: 2}}>{r.code ?? '—'}</td>
                  <td style={cell}>{r.count}</td>
                  <td style={{...cell, color: r.status === 'error' ? '#a12222' : '#1d6f6b'}}>{r.status === 'existing' ? 'منضم: أُضيف إسناده' : r.status === 'invite' ? 'رمز جديد' : `خطأ: ${r.message ?? ''}`}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}

      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      <Link href="/admin/assignments" style={{color: t.primary, fontWeight: 700}}>عرض توزيع الفصول والمواد</Link>
    </div>
  );
}
