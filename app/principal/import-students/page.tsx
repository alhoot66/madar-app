'use client';
import {useMemo, useState} from 'react';
import Link from 'next/link';
import {PrincipalShell} from '../../_components/PrincipalShell';
import {supabase} from '../../../lib/supabase';
import {normalizePhone} from '../../../lib/phone';
import type {Theme} from '../../../lib/theme';

// استيراد أسماء الطلاب من ملف Excel (مثل ملف نور) دفعة واحدة، مع إنشاء الفصول الناقصة.
// كل طالب يُضاف هنا يظهر فورًا عند كل معلم في المدرسة.
export default function ImportStudentsPage() {
  return <PrincipalShell title="استيراد الطلاب من Excel">{({profile, theme, girls}) => <Importer theme={theme} schoolId={profile.school_id} girls={girls}/>}</PrincipalShell>;
}

type Grid = string[][];
const NONE = -1;
const clean = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();

/** ملفات CSV المحفوظة من Excel العربي تكون غالبًا بترميز Windows-1256 لا UTF-8. */
function decodeCsv(buf: ArrayBuffer): string {
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf);
  try { return new TextDecoder('utf-8', {fatal: true}).decode(buf); } catch { return new TextDecoder('windows-1256').decode(buf); }
}

/** يقرأ CSV مع احترام علامات التنصيص: الفاصلة وبداية السطر داخلها جزء من الخانة. */
function parseCsv(raw: string): Grid {
  const text = raw.replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/).find(l => l.trim())?.replace(/"[^"]*"/g, '') ?? '';
  const sep = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const grid: Grid = [];
  let row: string[] = [], cell = '', quoted = false;
  const endCell = () => { row.push(clean(cell)); cell = ''; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === sep) endCell();
    else if (c === '\n') { endCell(); grid.push(row); row = []; }
    else cell += c;
  }
  if (cell || row.length) { endCell(); grid.push(row); }
  return grid;
}

/** يبحث عن صف العناوين ويخمّن أعمدة الاسم والصف والفصل والجوال. */
function guess(grid: Grid) {
  const top = grid.slice(0, 20);
  let header = top.findIndex(r => r.some(c => /اسم/.test(c)));
  if (header < 0) header = NONE;
  const h = header >= 0 ? grid[header] : [];
  const find = (re: RegExp, not?: RegExp) => h.findIndex(c => re.test(c) && !(not && not.test(c)));
  return {
    header,
    name: header >= 0 ? find(/اسم/, /ولي|أب|الأم|معلم|مدرس/) : 0,
    grade: find(/الصف|المرحلة|المستوى/),
    section: find(/الفصل|الشعبة/),
    phone: find(/جوال|هاتف|الجوال|موبايل/),
  };
}

type Prepared = {className: string; stage: string; name: string; phone: string | null}[];

function Importer({theme: t, schoolId, girls}: {theme: Theme; schoolId: string; girls: boolean}) {
  const [grid, setGrid] = useState<Grid>([]);
  const [file, setFile] = useState('');
  const [cols, setCols] = useState({header: NONE, name: 0, grade: NONE, section: NONE, phone: NONE});
  const [oneClass, setOneClass] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const word = girls ? 'طالبة' : 'طالب';

  async function open(f: File) {
    setError(''); setMsg(''); setFile(f.name);
    try {
      let g: Grid;
      if (/\.csv$/i.test(f.name)) g = parseCsv(decodeCsv(await f.arrayBuffer()));
      else {
        const {default: readExcel} = await import('read-excel-file/universal-single-thread');
        const sheets = await readExcel(await f.arrayBuffer());
        // نأخذ الورقة التي فيها أكثر صفوف.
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

  const rows: Prepared = useMemo(() => {
    const out: Prepared = [];
    const seen = new Set<string>();
    for (const r of grid.slice(cols.header + 1)) {
      const name = clean(r[cols.name]);
      if (!name || name.length < 3 || /^\d+$/.test(name) || /اسم/.test(name)) continue;
      const grade = cols.grade >= 0 ? clean(r[cols.grade]) : '';
      const section = cols.section >= 0 ? clean(r[cols.section]) : '';
      const className = oneClass.trim() || [grade, section].filter(Boolean).join(' / ');
      if (!className) continue;
      const key = `${className}|${name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({className, stage: oneClass.trim() ? '' : grade, name, phone: cols.phone >= 0 ? normalizePhone(clean(r[cols.phone])) : null});
    }
    return out;
  }, [grid, cols, oneClass]);

  const groups = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) m.set(r.className, (m.get(r.className) ?? 0) + 1);
    return [...m.entries()];
  }, [rows]);

  async function run() {
    if (!rows.length) return;
    setBusy(true); setError(''); setMsg('');
    const db = supabase();
    try {
      // 1) الفصول: نستخدم الموجود وننشئ الناقص.
      const {data: existing, error: e1} = await db.from('classes').select('id,name');
      if (e1) throw e1;
      const ids = new Map((existing ?? []).map(c => [c.name.trim(), c.id as string]));
      const missing = groups.map(([n]) => n).filter(n => !ids.has(n));
      if (missing.length) {
        const stageOf = (n: string) => rows.find(r => r.className === n)?.stage || null;
        const {data: made, error: e2} = await db.from('classes').insert(missing.map(n => ({school_id: schoolId, name: n, stage: stageOf(n)}))).select('id,name');
        if (e2) throw e2;
        for (const c of made ?? []) ids.set(c.name.trim(), c.id);
      }
      // 2) الطلاب: الاسم المكرر في الفصل نفسه يُتجاهل.
      let added = 0;
      const phones: {id: string; phone: string}[] = [];
      for (const [cn] of groups) {
        const list = rows.filter(r => r.className === cn);
        for (let i = 0; i < list.length; i += 300) {
          const chunk = list.slice(i, i + 300);
          const {data, error} = await db.from('students')
            .upsert(chunk.map(r => ({school_id: schoolId, class_id: ids.get(cn), full_name: r.name})), {onConflict: 'class_id,full_name', ignoreDuplicates: true})
            .select('id,full_name');
          if (error) throw error;
          added += data?.length ?? 0;
          for (const s of data ?? []) { const p = chunk.find(r => r.name === s.full_name)?.phone; if (p) phones.push({id: s.id, phone: p}); }
        }
      }
      // 3) جوال ولي الأمر إن وُجد في الملف.
      for (const p of phones) await db.rpc('set_guardian_phone', {p_student_id: p.id, p_phone: p.phone});
      const skipped = rows.length - added;
      setMsg(`تمت إضافة ${added} ${word} في ${groups.length} فصل` + (missing.length ? ` (فصول جديدة: ${missing.length})` : '') + (skipped > 0 ? `، و${skipped} موجود من قبل` : '') + '. يظهرون الآن عند كل المعلمين.');
      setGrid([]); setFile('');
    } catch (e) {
      setError('تعذر الاستيراد: ' + ((e as {message?: string})?.message ?? ''));
    }
    setBusy(false);
  }

  const sel = (key: 'name' | 'grade' | 'section' | 'phone', label: string, optional = true) => (
    <label style={{display: 'grid', gap: 4, fontWeight: 700}}>
      {label}
      <select value={cols[key]} onChange={e => setCols(c => ({...c, [key]: Number(e.target.value)}))} style={{padding: 10, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 15}}>
        {optional && <option value={NONE}>— لا يوجد —</option>}
        {headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
      </select>
    </label>
  );

  return (
    <div style={{display: 'grid', gap: 16, marginTop: 18}}>
      <section style={{background: 'white', borderRadius: 16, padding: 16}}>
        <h2 style={{margin: '0 0 8px', fontSize: 18}}>1. اختر ملف الطلاب</h2>
        <p style={{margin: '0 0 12px', color: '#4a6072'}}>ملف Excel (xlsx) أو csv فيه عمود لاسم ال{word}، ويفضّل عمود للصف وعمود للفصل (مثل ملف نور).</p>
        <input type="file" accept=".xlsx,.csv" onChange={e => e.target.files?.[0] && open(e.target.files[0])} style={{fontFamily: 'inherit', fontSize: 15}}/>
        {file && <p style={{margin: '8px 0 0'}}>الملف: <b>{file}</b> — {grid.length} صف</p>}
      </section>

      {grid.length > 0 && (
        <section style={{background: 'white', borderRadius: 16, padding: 16, display: 'grid', gap: 12}}>
          <h2 style={{margin: 0, fontSize: 18}}>2. تأكد من الأعمدة</h2>
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12}}>
            {sel('name', `اسم ال${word}`, false)}
            {sel('grade', 'الصف (مثل الأول المتوسط)')}
            {sel('section', 'الفصل أو الشعبة (مثل 1)')}
            {sel('phone', 'جوال ولي الأمر')}
          </div>
          <label style={{display: 'grid', gap: 4, fontWeight: 700}}>
            أو ضع الكل في فصل واحد (اختياري)
            <input value={oneClass} onChange={e => setOneClass(e.target.value)} placeholder="مثال: أول متوسط 1" style={{padding: 10, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 15}}/>
          </label>
        </section>
      )}

      {grid.length > 0 && (
        <section style={{background: 'white', borderRadius: 16, padding: 16}}>
          <h2 style={{margin: '0 0 8px', fontSize: 18}}>3. المعاينة: {rows.length} {word} في {groups.length} فصل</h2>
          {rows.length === 0 && <p style={{color: '#a12222'}}>لم أجد أسماء. اختر عمود الاسم، وعمود الصف أو الفصل (أو اكتب اسم فصل واحد).</p>}
          <div style={{display: 'flex', flexWrap: 'wrap', gap: 8}}>
            {groups.map(([n, c]) => <span key={n} style={{padding: '6px 12px', borderRadius: 999, background: t.soft, border: `1px solid ${t.accent}`, color: t.primary, fontWeight: 700}}>{n}: {c}</span>)}
          </div>
          {rows.length > 0 && <p style={{color: '#4a6072', margin: '10px 0 0'}}>أمثلة: {rows.slice(0, 4).map(r => r.name).join('، ')}</p>}
          <button type="button" disabled={busy || rows.length === 0} onClick={run}
            style={{width: '100%', height: 54, marginTop: 14, border: 0, borderRadius: 14, background: t.primary, color: 'white', fontFamily: 'inherit', fontSize: 17, fontWeight: 700, opacity: rows.length ? 1 : .5}}>
            {busy ? 'جارٍ الاستيراد...' : `استيراد ${rows.length} ${word}`}
          </button>
        </section>
      )}

      {msg && <p role="status" style={{color: '#1d6f6b', fontWeight: 700}}>{msg}</p>}
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      <Link href="/classes" style={{color: t.primary, fontWeight: 700}}>الذهاب إلى الفصول</Link>
    </div>
  );
}
