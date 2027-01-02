'use client';
import {Suspense, useEffect, useMemo, useState} from 'react';
import {useRouter, useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {supabase} from '../../../lib/supabase';
import {useSchool} from '../../../lib/useSchool';
import {isManager} from '../../../lib/roles';
import {teacherCanOpenClass} from '../../../lib/my-classes';
import {parseNames, splitNew} from '../../../lib/names';
import {StudentComment} from './StudentComment';
import {normalizePhone, showPhone} from '../../../lib/phone';
import {IS_TEACHER_APP} from '../../../lib/variant';
import {HomeLink} from '../../_components/HomeLink';

type Student = {id: string; full_name: string; guardian_phone: string | null};
type Left = {id: string; full_name: string; left_class: string | null; left_at: string};
const leaveError = (m: string) => /could not find|does not exist|schema cache/i.test(m) ? 'هذه الميزة تحتاج تنفيذ ملف 044_student_leave.sql في Supabase مرة واحدة.' : /[\u0600-\u06FF]/.test(m) ? m : 'تعذر الحفظ. حاول مرة أخرى.';

// صفحة الفصل: /classes/view?id=... (مسار ثابت حتى تعمل نسخة سطح المكتب بدون خادم)
export default function ClassStudentsPage() {
  return <Suspense fallback={null}><ClassStudents /></Suspense>;
}

function ClassStudents() {
  const id = useSearchParams().get('id') ?? '';
  const router = useRouter();
  const {ready, profile, theme: t} = useSchool();
  const canManage = isManager(profile?.role);
  const [editingName, setEditingName] = useState<string | null>(null);
  const [className, setClassName] = useState('');
  const [students, setStudents] = useState<Student[]>([]);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [guide, setGuide] = useState(false);
  const [commentFor, setCommentFor] = useState<Student | null>(null);
  const [moveFor, setMoveFor] = useState<{id: string; to: string} | null>(null);
  const [classes, setClasses] = useState<{id: string; name: string}[]>([]);
  const [left, setLeft] = useState<Left[]>([]);
  const word = profile?.schools?.school_type === 'girls' ? 'الطالبة' : 'الطالب';
  const [phoneFor, setPhoneFor] = useState<{id: string; value: string} | null>(null);

  async function load() {
    const db = supabase();
    const {data: {user}} = await db.auth.getUser();
    if (profile && !await teacherCanOpenClass(db, {schoolId: profile.school_id, manager: canManage, teacherId: user?.id, classId: id})) {
      setError('هذا الفصل ليس من فصولك'); return;
    }
    const [c, s] = await Promise.all([
      db.from('classes').select('name').eq('id', id).single(),
      db.from('students').select('id,full_name,guardian_phone').eq('class_id', id).order('full_name'),
    ]);
    if (c.error) { setError('تعذر تحميل الفصل'); return; }
    setClassName(c.data.name);
    setStudents(s.data ?? []);
    if (!canManage) return;
    const [all, gone] = await Promise.all([db.from('classes').select('id,name').order('name'), db.rpc('students_left')]);
    setClasses((all.data ?? []).filter(x => x.id !== id));
    setLeft(gone.error ? [] : (gone.data ?? []) as Left[]);
  }
  useEffect(() => { if (ready && id) load(); }, [ready, id]);

  const {fresh, dupes} = useMemo(() => splitNew(parseNames(text), students.map(s => s.full_name)), [text, students]);

  async function save() {
    if (!profile || fresh.length === 0) return;
    setBusy(true); setError(''); setMsg('');
    const rows = fresh.map(full_name => ({school_id: profile.school_id, class_id: id, full_name}));
    // إذا أُضيف الاسم نفسه من جهاز آخر في اللحظة نفسها، نتجاهله بدل إفشال القائمة كلها.
    const {data, error} = await supabase().from('students')
      .upsert(rows, {onConflict: 'class_id,full_name', ignoreDuplicates: true})
      .select('id');
    setBusy(false);
    if (error) { setError('تعذر حفظ الطلاب. حاول مرة أخرى.'); return; }
    const added = data?.length ?? fresh.length;
    const skipped = fresh.length - added;
    setMsg(`تمت إضافة ${added} طالب` + (skipped > 0 ? ` (${skipped} موجود من قبل)` : ''));
    setText('');
    load();
  }

  async function removeStudent(s: Student) {
    if (!confirm(`حذف ${word} ${s.full_name} من الفصل؟`)) return;
    setError(''); setMsg('');
    const {error} = await supabase().from('students').delete().eq('id', s.id);
    if (!error) { load(); return; }
    if (error.code !== '23503') { setError('تعذر الحذف. حاول مرة أخرى.'); return; }
    // له سجل حضور أو سلوك أو درجات: لا نمحو السجل، بل نخرجه من القوائم ويمكن إرجاعه.
    if (!confirm(`${s.full_name} له سجل محفوظ (حضور أو سلوك أو درجات). هل نخرجه من قوائم المدرسة مع بقاء سجله؟ يمكنك إرجاعه لاحقًا.`)) return;
    const {error: e} = await supabase().rpc('student_leave', {p_student_id: s.id});
    if (e) { setError(leaveError(e.message)); return; }
    setMsg(`خرج ${s.full_name} من القوائم، وسجله محفوظ.`); load();
  }

  async function moveStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!moveFor?.to) return;
    setError(''); setMsg('');
    const {data, error} = await supabase().from('students').update({class_id: moveFor.to}).eq('id', moveFor.id).select('full_name');
    if (error?.code === '23505') { setError('في الفصل الآخر اسم مطابق.'); return; }
    if (error || !data?.length) { setError('تعذر النقل. حاول مرة أخرى.'); return; }
    setMsg(`نُقل ${data[0].full_name} إلى ${classes.find(c => c.id === moveFor.to)?.name ?? 'الفصل الآخر'} مع سجله.`);
    setMoveFor(null); load();
  }

  async function restoreStudent(s: Left) {
    setError(''); setMsg('');
    const {error} = await supabase().rpc('student_return', {p_student_id: s.id, p_class_id: id});
    if (error) { setError(error.code === '23505' ? 'في هذا الفصل اسم مطابق.' : leaveError(error.message)); return; }
    setMsg(`رجع ${s.full_name} إلى هذا الفصل مع سجله.`); load();
  }

  async function savePhone(e: React.FormEvent) {
    e.preventDefault();
    if (!phoneFor) return;
    const raw = phoneFor.value.trim();
    const phone = raw ? normalizePhone(raw) : null;
    if (raw && !phone) { setError('رقم الجوال غير صالح. مثال: 0501234567'); return; }
    setError(''); setMsg('');
    const {error} = await supabase().rpc('set_guardian_phone', {p_student_id: phoneFor.id, p_phone: phone});
    if (error) { setError('تعذر حفظ رقم ولي الأمر'); return; }
    setPhoneFor(null); setMsg(phone ? 'تم حفظ رقم ولي الأمر' : 'تم مسح رقم ولي الأمر'); load();
  }

  async function renameClass(e: React.FormEvent) {
    e.preventDefault();
    const n = (editingName ?? '').trim();
    if (!n) return;
    setError(''); setMsg('');
    const {error} = await supabase().from('classes').update({name: n}).eq('id', id);
    if (error) setError('تعذر تعديل اسم الفصل'); else { setEditingName(null); load(); }
  }

  async function removeClass() {
    const n = students.length;
    if (!confirm(n ? `حذف فصل ${className} مع طلابه (${n}) وكل سجلاتهم؟ لا يمكن التراجع.` : `حذف فصل ${className}؟`)) return;
    setError(''); setMsg('');
    const {error} = await supabase().rpc('delete_class', {p_class_id: id, p_with_students: n > 0});
    if (!error) { router.replace('/classes'); return; }
    if (/function|schema/i.test(error.message)) setError('شغّل ملف madar-principal-all.sql في Supabase أولًا، ثم أعد المحاولة.');
    else setError('تعذر حذف الفصل: ' + error.message);
  }

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const smallBtn: React.CSSProperties = {minHeight: 36, padding: '0 12px', borderRadius: 10, border: '1px solid #d5dee7', background: 'white', fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer'};

  return (
    <main style={{maxWidth: 620, margin: 'auto', padding: 20}}>
      <HomeLink role={profile?.role} theme={t}/>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0}}>إضافة طلاب</h1>
        <p style={{margin: '6px 0 0'}}>إلى فصل: {className} — فيه الآن {students.length} طالب</p>
      </div>

      <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 12}}>
        <Link href={`/classes/attendance?id=${id}`} style={{...smallBtn, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', background: t.primary, color: 'white', border: 0, minHeight: 46}}>تسجيل الغياب</Link>
        <Link href={`/classes/behavior?id=${id}`} style={{...smallBtn, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', color: t.primary, minHeight: 46}}>السلوك</Link>
        <Link href={`/classes/report?id=${id}`} style={{...smallBtn, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', color: t.primary, minHeight: 46, gridColumn: '1 / -1'}}>تقرير الغياب الشهري والطباعة</Link>
      </div>

      {canManage && (editingName === null ? (
        <div style={{display: 'flex', gap: 8, marginTop: 12}}>
          <button type="button" onClick={() => setEditingName(className)} style={{...smallBtn, color: t.primary}}>تعديل اسم الفصل</button>
          <button type="button" onClick={removeClass} style={{...smallBtn, color: '#a12222'}}>حذف الفصل</button>
        </div>
      ) : (
        <form onSubmit={renameClass} style={{display: 'flex', gap: 8, marginTop: 12}}>
          <input required value={editingName} onChange={e => setEditingName(e.target.value)} style={{flex: 1, padding: 10, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16}}/>
          <button style={{...smallBtn, background: t.primary, color: 'white', border: 0}}>حفظ</button>
          <button type="button" onClick={() => setEditingName(null)} style={smallBtn}>إلغاء</button>
        </form>
      ))}

      <div style={{marginTop: 18, display: 'grid', gap: 10}}>
        <label htmlFor="names" style={{fontWeight: 700}}>الصق أسماء الطلاب، اسم في كل سطر</label>
        <button type="button" onClick={() => setGuide(true)} style={{justifySelf: 'start', background: 'none', border: 0, padding: '6px 0', color: t.primary, fontFamily: 'inherit', fontSize: 15, fontWeight: 700, textDecoration: 'underline', cursor: 'pointer'}}>كيف أنسخ الأسماء من نور؟</button>
        <textarea id="names" value={text} onChange={e => setText(e.target.value)} placeholder="انسخ عمود الأسماء من نور أو Excel والصقه هنا" rows={9} style={{padding: 14, borderRadius: 14, border: '1.5px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16, lineHeight: 1.9, resize: 'vertical'}}/>
        <p style={{margin: 0, padding: '10px 14px', borderRadius: 12, background: t.soft, fontSize: 14}}>يتعرف التطبيق على الأسماء تلقائيًا، ويتجاهل الأرقام والأسطر الفارغة والأسماء المكررة.</p>

        {text.trim() && (
          <div style={{background: 'white', borderRadius: 16, padding: '14px 16px', display: 'grid', gap: 6}}>
            <b style={{fontSize: 14, color: '#4a6072'}}>معاينة قبل الحفظ</b>
            <div style={{display: 'flex', justifyContent: 'space-between'}}><span>أسماء جديدة</span><b>{fresh.length}</b></div>
            <div style={{display: 'flex', justifyContent: 'space-between'}}><span>مكررة (لن تُضاف)</span><b>{dupes.length}</b></div>
            {fresh.length > 0 && <details><summary>عرض الأسماء الجديدة</summary><ol>{fresh.map(n => <li key={n}>{n}</li>)}</ol></details>}
          </div>
        )}

        <button type="button" disabled={busy || fresh.length === 0} onClick={save} style={{height: 54, border: 0, borderRadius: 14, background: fresh.length ? t.primary : '#9fb0c0', color: 'white', fontFamily: 'inherit', fontSize: 17, fontWeight: 700}}>{busy ? 'جارٍ الحفظ' : `إضافة ${fresh.length || ''} طالب إلى الفصل`}</button>
        {msg && <p role="status" style={{margin: 0, color: '#1d6f6b'}}>{msg}</p>}
        {error && <p role="alert" style={{margin: 0, color: '#a12222'}}>{error}</p>}
      </div>

      {students.length > 0 && (
        <details style={{marginTop: 20, background: 'white', borderRadius: 16, padding: '14px 16px'}}>
          <summary>طلاب الفصل ({students.length})</summary>
          <ol style={{paddingInlineStart: 22}}>{students.map(s => (
            <li key={s.id} style={{padding: '4px 0'}}>
              <span style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8}}>
                {canManage && !IS_TEACHER_APP ? <Link href={`/principal/student?id=${s.id}`} style={{color: t.primary, fontWeight: 700}}>{s.full_name}</Link> : s.full_name}
                <span style={{display: 'flex', gap: 6}}>
                  <button type="button" onClick={() => setPhoneFor({id: s.id, value: s.guardian_phone ? showPhone(s.guardian_phone) : ''})} aria-label={`رقم ولي أمر ${s.full_name}`} style={{...smallBtn, minHeight: 32, color: t.primary}}>{s.guardian_phone ? showPhone(s.guardian_phone) : 'رقم ولي الأمر'}</button>
                  <button type="button" onClick={() => setCommentFor(s)} aria-label={`كتابة ملاحظة عن ${s.full_name}`} style={{...smallBtn, minHeight: 32, color: t.primary}}>ملاحظة</button>
                  {canManage && classes.length > 0 && <button type="button" onClick={() => setMoveFor({id: s.id, to: ''})} aria-label={`نقل ${s.full_name}`} style={{...smallBtn, minHeight: 32, color: t.primary}}>نقل</button>}
                  {canManage && <button type="button" onClick={() => removeStudent(s)} aria-label={`حذف ${s.full_name}`} style={{...smallBtn, minHeight: 32, color: '#a12222'}}>حذف</button>}
                </span>
              </span>
              {moveFor?.id === s.id && (
                <form onSubmit={moveStudent} style={{display: 'flex', gap: 6, marginTop: 6}}>
                  <select required autoFocus aria-label="الفصل الجديد" value={moveFor.to} onChange={e => setMoveFor({id: s.id, to: e.target.value})} style={{flex: 1, padding: 8, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16}}>
                    <option value="">اختر الفصل الجديد</option>
                    {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <button style={{...smallBtn, background: t.primary, color: 'white', border: 0}}>نقل</button>
                  <button type="button" onClick={() => setMoveFor(null)} style={smallBtn}>إلغاء</button>
                </form>
              )}
              {phoneFor?.id === s.id && (
                <form onSubmit={savePhone} style={{display: 'flex', gap: 6, marginTop: 6}}>
                  <input autoFocus inputMode="tel" dir="ltr" placeholder="05xxxxxxxx (اتركه فارغًا للمسح)" value={phoneFor.value} onChange={e => setPhoneFor({id: s.id, value: e.target.value})} style={{flex: 1, padding: 8, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16}}/>
                  <button style={{...smallBtn, background: t.primary, color: 'white', border: 0}}>حفظ</button>
                  <button type="button" onClick={() => setPhoneFor(null)} style={smallBtn}>إلغاء</button>
                </form>
              )}
            </li>
          ))}</ol>
        </details>
      )}

      {left.length > 0 && (
        <details style={{marginTop: 12, background: 'white', borderRadius: 16, padding: '14px 16px'}}>
          <summary>خرجوا من المدرسة ({left.length})</summary>
          <ul style={{paddingInlineStart: 22}}>{left.map(s => (
            <li key={s.id} style={{padding: '4px 0'}}>
              <span style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8}}>
                <span>{s.full_name}{s.left_class && <small style={{color: '#4a6072'}}> (كان في {s.left_class})</small>}</span>
                <button type="button" onClick={() => restoreStudent(s)} aria-label={`إرجاع ${s.full_name}`} style={{...smallBtn, minHeight: 32, color: t.primary}}>إرجاع إلى هذا الفصل</button>
              </span>
            </li>
          ))}</ul>
        </details>
      )}

      <Link href="/classes?list=1" style={{display: 'block', marginTop: 20, textAlign: 'center', color: t.primary, fontWeight: 700}}>العودة إلى الفصول</Link>
      <div style={{marginTop: 8, textAlign: 'center'}}><HomeLink role={profile?.role} theme={t}/></div>

      {commentFor && <StudentComment student={commentFor} theme={t} onClose={() => setCommentFor(null)}/>}

      {guide && (
        <div role="dialog" aria-modal="true" aria-labelledby="guide-title" style={{position: 'fixed', inset: 0, background: 'rgba(15,44,73,0.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center'}}>
          <div style={{background: 'white', width: '100%', maxWidth: 560, borderRadius: '24px 24px 0 0', padding: '20px 22px 26px', maxHeight: '90vh', overflow: 'auto'}}>
            <h2 id="guide-title" style={{marginTop: 0, color: t.primary}}>كيف أنسخ الأسماء من نور؟</h2>
            <ol style={{lineHeight: 1.9, paddingInlineStart: 22}}>
              <li><b>ادخل إلى نور</b> باسم المستخدم وكلمة المرور، أو عبر النفاذ الوطني الموحد.</li>
              <li><b>اختر دور «معلم»</b> إن كان لديك أكثر من دور.</li>
              <li>من القائمة: <b>التقارير ← تقارير أخرى ← كشف بأسماء الطلاب</b>.</li>
              <li><b>اختر الفصل</b>، ثم صدّر الكشف بصيغة <b>Excel</b>.</li>
              <li>افتح الملف، <b>حدد عمود الأسماء وانسخه</b>، ثم الصقه هنا.</li>
            </ol>
            <p style={{padding: '10px 14px', borderRadius: 12, background: '#fff4e5', color: '#6b3a00'}}>انسخ <b>الأسماء فقط</b>، دون أرقام الهوية. إذا لم يظهر الكشف في حسابك، اطلبه من وكيل شؤون الطلاب.</p>
            <button type="button" onClick={() => setGuide(false)} style={{width: '100%', height: 52, border: 0, borderRadius: 14, background: t.primary, color: 'white', fontFamily: 'inherit', fontSize: 16, fontWeight: 700}}>فهمت، سألصق الأسماء</button>
          </div>
        </div>
      )}
    </main>
  );
}
