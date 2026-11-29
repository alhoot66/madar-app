'use client';
import {useCallback, useEffect, useMemo, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {useSchool} from '../../lib/useSchool';
import {todayLocal} from '../../lib/dates';
import {fetchAll} from '../../lib/fetch-all';
import {longDay, parentMessage, summaryCard, summaryText, waLink, type Summary} from '../../lib/messages';

type Cls = {id: string; name: string};
type Stu = {id: string; full_name: string; class_id: string; guardian_phone: string | null};
type Att = {student_id: string; status: 'present' | 'absent' | 'late' | 'excused'};
type Beh = {category: 'positive' | 'negative'};

// شاشة «اليوم»: كل ما يهم المعلم أو الإدارة صباحًا في مكان واحد.
export default function Today() {
  const {ready, profile, theme: t} = useSchool();
  const [day] = useState(todayLocal());
  const [classes, setClasses] = useState<Cls[]>([]);
  const [students, setStudents] = useState<Stu[]>([]);
  const [att, setAtt] = useState<Att[]>([]);
  const [beh, setBeh] = useState<Beh[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [names, setNames] = useState(true);
  const [note, setNote] = useState('');

  const girls = profile?.schools?.school_type === 'girls';
  const school = profile?.schools?.name || 'المدرسة';
  const manager = profile?.role === 'admin' || profile?.role === 'deputy';

  const load = useCallback(async () => {
    setError('');
    try {
      const db = supabase();
      // حدود اليوم بتوقيت الجهاز، ثم نحوّلها إلى ISO للمقارنة مع created_at.
      const [y, m, d] = day.split('-').map(Number);
      const from = new Date(y, m - 1, d).toISOString();
      const to = new Date(y, m - 1, d + 1).toISOString();
      const [c, s, a, b] = await Promise.all([
        fetchAll<Cls>((f, e) => db.from('classes').select('id,name').order('name').order('id').range(f, e)),
        fetchAll<Stu>((f, e) => db.from('students').select('id,full_name,class_id,guardian_phone').order('full_name').order('id').range(f, e)),
        fetchAll<Att>((f, e) => db.from('attendance').select('student_id,status').eq('day', day).order('student_id').range(f, e)),
        fetchAll<Beh>((f, e) => db.from('behavior').select('category').gte('created_at', from).lt('created_at', to).order('created_at').order('id').range(f, e)),
      ]);
      setClasses(c); setStudents(s); setAtt(a); setBeh(b); setLoaded(true);
    } catch { setError('تعذر تحميل بيانات اليوم. تحقق من الاتصال وحاول مرة أخرى.'); }
  }, [day]);
  useEffect(() => { if (ready) load(); }, [ready, load]);

  const summary: Summary = useMemo(() => {
    const status = new Map(att.map(r => [r.student_id, r.status]));
    const counts = {present: 0, absent: 0, late: 0, excused: 0};
    const rows = classes.map(c => {
      const list = students.filter(s => s.class_id === c.id);
      const recorded = list.some(s => status.has(s.id));
      const absent: string[] = [], late: string[] = [];
      for (const s of list) {
        const st = status.get(s.id);
        if (!st) continue;
        counts[st]++;
        if (st === 'absent') absent.push(s.full_name);
        if (st === 'late') late.push(s.full_name);
      }
      return {name: c.name, recorded, absent, late};
    });
    return {
      school, day, counts, classes: rows,
      classesTotal: classes.length, classesRecorded: rows.filter(r => r.recorded).length,
      positive: beh.filter(x => x.category === 'positive').length, negative: beh.filter(x => x.category === 'negative').length,
    };
  }, [classes, students, att, beh, school, day]);

  const needFollowUp = useMemo(() => {
    const status = new Map(att.map(r => [r.student_id, r.status]));
    const cname = new Map(classes.map(c => [c.id, c.name]));
    return students
      .filter(s => status.get(s.id) === 'absent' || status.get(s.id) === 'late')
      .map(s => ({id: s.id, name: s.full_name, phone: s.guardian_phone, cls: cname.get(s.class_id) ?? '', status: status.get(s.id) as 'absent' | 'late'}));
  }, [students, att, classes]);

  const text = summaryText(summary, names);

  async function copy() {
    try { await navigator.clipboard.writeText(text); setNote('تم نسخ الملخص'); } catch { setNote('تعذر النسخ، استخدم زر واتساب'); }
  }
  async function shareCard() {
    let blob: Blob | null = null;
    try { blob = await summaryCard(summary, t); } catch { blob = null; }
    if (!blob) { setNote('تعذر إنشاء الصورة'); return; }
    const file = new File([blob], `madar-${day}.png`, {type: 'image/png'});
    if (navigator.canShare?.({files: [file]})) {
      try { await navigator.share({files: [file], title: 'ملخص اليوم'}); return; } catch { /* أُلغيت المشاركة */ }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    setNote('تم حفظ الصورة على جهازك');
  }

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const box = {background: 'white', borderRadius: 16, padding: '14px 16px'} as const;
  const btn = {minHeight: 44, padding: '0 16px', borderRadius: 12, border: `1.5px solid ${t.primary}`, background: 'white', color: t.primary, fontFamily: 'inherit', fontWeight: 700, fontSize: 15, cursor: 'pointer', textDecoration: 'none', display: 'inline-flex', alignItems: 'center'} as const;
  const stat = (label: string, n: number, color: string) => (
    <div key={label} style={{...box, textAlign: 'center'}}>
      <div style={{fontSize: 34, fontWeight: 800, color}}>{n}</div><div style={{color: '#4a6072'}}>{label}</div>
    </div>
  );

  return (
    <main style={{maxWidth: 760, margin: 'auto', padding: 20}}>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0}}>اليوم</h1>
        <p style={{margin: '6px 0 0'}}>{longDay(day)} — {school}</p>
      </div>

      {error && <p role="alert" style={{color: '#a12222'}}>{error} <button type="button" onClick={load} style={btn}>إعادة المحاولة</button></p>}
      {!loaded && !error && <p>جارٍ تحميل بيانات اليوم...</p>}

      {loaded && <>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10, margin: '16px 0'}}>
          {stat('حاضر', summary.counts.present, '#1d6f6b')}
          {stat('غائب', summary.counts.absent, '#a12222')}
          {stat('متأخر', summary.counts.late, '#b26a00')}
          {stat('بعذر', summary.counts.excused, '#4a6072')}
        </div>

        <section style={{...box, marginBottom: 14}}>
          <h2 style={{margin: '0 0 10px', fontSize: 18}}>{manager ? 'الفصول' : 'فصولك'} — سُجّل {summary.classesRecorded} من {summary.classesTotal}</h2>
          {classes.length === 0 && <p style={{margin: 0}}>لا توجد فصول ظاهرة لك بعد.{manager ? ' أضفها من «الفصول والطلاب».' : ' اطلب من الإدارة إسنادك إلى فصل.'}</p>}
          <div style={{display: 'grid', gap: 8}}>
            {summary.classes.map((c, i) => (
              <div key={classes[i].id} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '8px 0', borderTop: i ? '1px solid #f8e8ed' : 0}}>
                <div>
                  <strong>{c.name}</strong>
                  <div style={{fontSize: 14, color: c.recorded ? '#1d6f6b' : '#b26a00'}}>
                    {c.recorded ? `سُجّل — غائب ${c.absent.length}، متأخر ${c.late.length}` : 'لم يُسجَّل بعد'}
                  </div>
                </div>
                <Link href={`/classes/attendance?id=${classes[i].id}`} style={{...btn, background: c.recorded ? 'white' : t.primary, color: c.recorded ? t.primary : 'white'}}>{c.recorded ? 'تعديل' : 'سجّل الغياب'}</Link>
              </div>
            ))}
          </div>
        </section>

        {needFollowUp.length > 0 && (
          <section style={{...box, marginBottom: 14}}>
            <h2 style={{margin: '0 0 4px', fontSize: 18}}>رسائل أولياء الأمور</h2>
            <p style={{margin: '0 0 10px', fontSize: 14, color: '#4a6072'}}>يفتح واتساب برسالة جاهزة. إن كان رقم ولي الأمر محفوظًا تُفتح محادثته مباشرة، وإلا تختار جهة الاتصال بنفسك. تُضاف الأرقام من صفحة الفصل.</p>
            <div style={{display: 'grid', gap: 8}}>
              {needFollowUp.map(s => (
                <div key={s.id} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10}}>
                  <span><strong>{s.name}</strong> <small style={{color: '#4a6072'}}>({s.cls} — {s.status === 'absent' ? 'غائب' : 'متأخر'})</small></span>
                  <a href={waLink(parentMessage(s.name, s.status, {school, girls, day}), s.phone)} target="_blank" rel="noopener noreferrer" style={btn}>رسالة لولي الأمر</a>
                </div>
              ))}
            </div>
          </section>
        )}

        <section style={{...box, marginBottom: 14}}>
          <h2 style={{margin: '0 0 10px', fontSize: 18}}>ملخص اليوم للمشاركة</h2>
          <label style={{display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10}}>
            <input type="checkbox" checked={names} onChange={e => setNames(e.target.checked)}/> تضمين أسماء الغائبين والمتأخرين
          </label>
          <pre style={{whiteSpace: 'pre-wrap', fontFamily: 'inherit', background: t.soft, borderRadius: 12, padding: 12, margin: '0 0 12px', lineHeight: 1.8}}>{text}</pre>
          <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
            <a href={waLink(text)} target="_blank" rel="noopener noreferrer" style={{...btn, background: t.primary, color: 'white'}}>إرسال عبر واتساب</a>
            <button type="button" onClick={copy} style={btn}>نسخ النص</button>
            <button type="button" onClick={shareCard} style={btn}>بطاقة صورة (أرقام فقط)</button>
          </div>
          {note && <p role="status" style={{color: '#1d6f6b', marginBottom: 0}}>{note}</p>}
        </section>

        <div style={{display: 'flex', gap: 10, flexWrap: 'wrap'}}>
          <Link href="/classes" style={btn}>الفصول والطلاب</Link>
          <Link href="/dashboard?menu=1" style={btn}>كل الأقسام</Link>
        </div>
      </>}
    </main>
  );
}
