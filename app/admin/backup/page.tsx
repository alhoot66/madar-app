'use client';
import {useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../../lib/supabase';
import {useAdmin} from '../../../lib/useAdmin';
import {fetchAll} from '../../../lib/fetch-all';
import {todayLocal} from '../../../lib/dates';
import {principalTheme} from '../../../lib/theme';

// كل جداول بيانات المدرسة. صلاحيات Supabase تجعل كل جدول يعيد بيانات مدرسة المدير فقط.
const TABLES: {name: string; label: string}[] = [
  {name: 'schools', label: 'بيانات المدرسة'},
  {name: 'profiles', label: 'المعلمون والإداريون'},
  {name: 'classes', label: 'الفصول'},
  {name: 'students', label: 'الطلاب'},
  {name: 'subjects', label: 'المواد'},
  {name: 'teacher_assignments', label: 'توزيع الفصول والمواد'},
  {name: 'attendance', label: 'الحضور والغياب'},
  {name: 'behavior', label: 'السلوك والملاحظات'},
  {name: 'student_violations', label: 'المخالفات السلوكية'},
  {name: 'grades', label: 'الدرجات'},
  {name: 'timetable', label: 'جدول الحصص'},
  {name: 'teacher_blocked_periods', label: 'الحصص المحجوزة'},
  {name: 'teacher_absences', label: 'غياب المعلمين'},
  {name: 'cover_lessons', label: 'حصص الانتظار'},
  {name: 'teacher_notes', label: 'المتابعة الإدارية للمعلمين'},
  {name: 'school_bell', label: 'أوقات الجرس'},
  {name: 'approval_requests', label: 'طلبات الاعتماد'},
  {name: 'approvals', label: 'الاعتمادات'},
  {name: 'teacher_invites', label: 'دعوات المعلمين'},
];

type Result = {label: string; count?: number; error?: string};

/** «النسخة الاحتياطية»: يحمّل كل بيانات المدرسة في ملف واحد على الجهاز. */
export default function Backup() {
  const {ready, profile} = useAdmin();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [results, setResults] = useState<Result[] | null>(null);
  const t = principalTheme;

  async function run() {
    if (!profile) return;
    setBusy(true); setResults(null);
    const db = supabase();
    const data: Record<string, unknown[]> = {};
    const out: Result[] = [];
    for (const tb of TABLES) {
      setProgress(`جارٍ نسخ ${tb.label}...`);
      try {
        const rows = await fetchAll<Record<string, unknown>>((from, to) => {
          const q = db.from(tb.name).select('*');
          return (tb.name === 'schools' ? q.eq('id', profile.school_id) : q).range(from, to);
        });
        data[tb.name] = rows;
        out.push({label: tb.label, count: rows.length});
      } catch (e) {
        // جدول لم يُنشأ بعد (ملف SQL لم يُنفَّذ) أو لا صلاحية عليه: نكمل البقية.
        out.push({label: tb.label, error: e instanceof Error ? e.message : 'تعذر النسخ'});
      }
    }
    const file = {
      app: 'madar', kind: 'school-backup', version: 1,
      created_at: new Date().toISOString(), school_id: profile.school_id, school_name: profile.schools?.name ?? null,
      tables: data,
    };
    const blob = new Blob([JSON.stringify(file, null, 1)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `madar-backup-${todayLocal()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setResults(out); setProgress(''); setBusy(false);
  }

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  return (
    <main style={{maxWidth: 520, margin: 'auto', padding: 20}}>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: 20}}>
        <h1 style={{margin: 0, fontSize: 26}}>النسخة الاحتياطية</h1>
        <p style={{margin: '8px 0 0', lineHeight: 1.8}}>يحمّل كل بيانات المدرسة في ملف واحد على هذا الجهاز: الطلاب والفصول والحضور والسلوك والدرجات والجدول والجرس.</p>
      </div>
      <div style={{background: 'white', borderRadius: 16, padding: 16, marginTop: 16, lineHeight: 1.8}}>
        <p style={{marginTop: 0}}>احفظ الملف في مكان آمن (فلاش أو بريدك)، ويُفضّل أخذ نسخة كل أسبوع. الملف يحوي بيانات الطلاب، فلا ترسله لأحد.</p>
        <button type="button" disabled={busy} onClick={run} style={{width: '100%', minHeight: 50, border: 0, borderRadius: 12, background: t.primary, color: 'white', fontFamily: 'inherit', fontWeight: 700, fontSize: 17, cursor: 'pointer'}}>
          {busy ? progress || 'جارٍ النسخ...' : 'تحميل نسخة احتياطية الآن'}
        </button>
        {results && (
          <>
            <p style={{fontWeight: 700, marginBottom: 6}}>تم التحميل إلى مجلد التنزيلات:</p>
            <ul style={{margin: 0, paddingInlineStart: 20}}>
              {results.map(r => <li key={r.label}>{r.label}: {r.error ? <span style={{color: '#a12222'}}>لم يُنسخ</span> : `${r.count} سجل`}</li>)}
            </ul>
          </>
        )}
      </div>
      <Link href="/admin" style={{display: 'block', marginTop: 24, padding: 14, textAlign: 'center', border: `1.5px solid ${t.primary}`, borderRadius: 14, color: t.primary, textDecoration: 'none', fontWeight: 700}}>العودة إلى قسم الإدارة</Link>
    </main>
  );
}
