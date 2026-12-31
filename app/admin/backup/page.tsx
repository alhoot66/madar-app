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
  {name: 'grade_sheets', label: 'توزيع الدرجات'},
  {name: 'grade_scores', label: 'الدرجات'},
  {name: 'grades', label: 'الدرجات (الجدول القديم)'},
  {name: 'timetable', label: 'جدول الحصص'},
  {name: 'teacher_blocked_periods', label: 'الحصص المحجوزة'},
  {name: 'teacher_absences', label: 'غياب المعلمين'},
  {name: 'cover_lessons', label: 'حصص الانتظار'},
  {name: 'teacher_notes', label: 'المتابعة الإدارية للمعلمين'},
  {name: 'period_attendance', label: 'الغياب بالحصة'},
  {name: 'school_bell', label: 'أوقات الجرس'},
  {name: 'approval_requests', label: 'طلبات الاعتماد'},
  {name: 'approvals', label: 'الاعتمادات'},
  {name: 'teacher_invites', label: 'دعوات المعلمين'},
  {name: 'student_merits', label: 'السلوك المتميز'},
  {name: 'violation_cases', label: 'حالات الموجه الطلابي'},
  {name: 'participation_points', label: 'نقاط المشاركة'},
  // ملاحظات الحصة ومخطط الجلوس خاصان بالمعلم، فلا تصل إليهما الإدارة ولا يُنسخان.
  {name: 'exam_terms', label: 'فترات الاختبارات'},
  {name: 'exam_sessions', label: 'جدول الاختبارات'},
  {name: 'exam_rooms', label: 'لجان الاختبارات'},
  {name: 'exam_seats', label: 'أرقام الجلوس'},
  {name: 'exam_invigilators', label: 'ملاحظة الاختبارات'},
  {name: 'exam_absences', label: 'غياب الاختبارات'},
  // رابط انضمام المعلمين وطلباته لا تُنسخ: الرابط سرّ يُستخرج من جديد عند الحاجة.
];

type Result = {label: string; count?: number; error?: string; missing?: boolean};
const isMissing = (m: string) => /does not exist|schema cache|Could not find the table|relation .* does not exist|PGRST205|42P01/i.test(m);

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
        if (tb.name === 'profiles') {
          const {data: ids} = await db.rpc('teacher_national_ids');
          const map = new Map(((ids ?? []) as {user_id: string; national_id: string}[]).map(x => [x.user_id, x.national_id]));
          const {data: ph} = await db.rpc('staff_phones');
          const phones = new Map(((ph ?? []) as {user_id: string; phone: string}[]).map(x => [x.user_id, x.phone]));
          data[tb.name] = rows.map(r => ({...r, national_id: map.get(String(r.user_id)) ?? null, phone: phones.get(String(r.user_id)) ?? null}));
        } else data[tb.name] = rows;
        out.push({label: tb.label, count: rows.length});
      } catch (e) {
        // جدول لم يُنشأ بعد (ملف SQL لم يُنفَّذ) أو لا صلاحية عليه: نكمل البقية.
        const m = (e as {message?: string; code?: string})?.message ?? '';
        const code = (e as {code?: string})?.code ?? '';
        out.push({label: tb.label, error: m || 'تعذر النسخ', missing: isMissing(`${m} ${code}`)});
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
              {results.map(r => <li key={r.label}>{r.label}: {r.error
                ? <span style={{color: r.missing ? '#92400e' : '#a12222'}}>{r.missing ? 'القسم غير مفعّل بعد في قاعدة البيانات' : `لم يُنسخ (${r.error})`}</span>
                : `${r.count} سجل`}</li>)}
            </ul>
            {results.some(r => r.missing) && (
              <p style={{margin: '12px 0 0', padding: '10px 12px', borderRadius: 10, background: '#fef3c7', color: '#92400e'}}>
                الأقسام المعلَّمة بالبرتقالي جداولها غير موجودة بعد، فلا يوجد ما يُنسخ منها. شغّل ملف madar-principal-all.sql في Supabase مرة واحدة، ثم خذ نسخة جديدة.
              </p>
            )}
          </>
        )}
      </div>
      <Link href="/admin" style={{display: 'block', marginTop: 24, padding: 14, textAlign: 'center', border: `1.5px solid ${t.primary}`, borderRadius: 14, color: t.primary, textDecoration: 'none', fontWeight: 700}}>العودة إلى قسم الإدارة</Link>
    </main>
  );
}
