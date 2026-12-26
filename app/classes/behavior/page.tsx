'use client';
import {Suspense, useEffect, useState} from 'react';
import {useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {supabase} from '../../../lib/supabase';
import {useSchool} from '../../../lib/useSchool';
import {isManager} from '../../../lib/roles';
import {ClassBehavior} from '../../_components/ClassBehavior';
import {teacherCanOpenClass} from '../../../lib/my-classes';
import {HomeLink} from '../../_components/HomeLink';
import {stageKey} from '../../../lib/violations';

type Student = {id: string; full_name: string};

// السلوك: /classes/behavior?id=...
export default function BehaviorPage() {
  return <Suspense fallback={null}><Behavior /></Suspense>;
}

function Behavior() {
  const id = useSearchParams().get('id') ?? '';
  const {ready, profile, theme: t} = useSchool();
  const canManage = isManager(profile?.role);
  const [me, setMe] = useState('');
  const [className, setClassName] = useState('');
  const [classStage, setClassStage] = useState('');
  const [students, setStudents] = useState<Student[]>([]);
  const [error, setError] = useState('');

  async function load() {
    const db = supabase();
    const {data: {user: who}} = await db.auth.getUser();
    if (profile && !await teacherCanOpenClass(db, {schoolId: profile.school_id, manager: isManager(profile.role), teacherId: who?.id, classId: id})) {
      setError('هذا الفصل ليس من فصولك'); return;
    }
    const [c, s, {data: {user}}] = await Promise.all([
      db.from('classes').select('name,stage').eq('id', id).single(),
      db.from('students').select('id,full_name').eq('class_id', id).order('full_name'),
      db.auth.getUser(),
    ]);
    if (c.error || s.error) { setError('تعذر تحميل الفصل'); return; }
    setMe(user?.id ?? ''); setClassName(c.data.name); setClassStage(c.data.stage ?? ''); setStudents(s.data ?? []);
  }
  useEffect(() => { if (ready && id) load(); }, [ready, id]);

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  return (
    <main style={{maxWidth: 620, margin: 'auto', padding: 20}}>
      <HomeLink role={profile?.role} theme={t}/>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0}}>السلوك</h1>
        <p style={{margin: '6px 0 0'}}>فصل: {className}{classStage ? ` — ${stageKey(classStage)}` : ''}</p>
      </div>

      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      {profile && me && <ClassBehavior t={t} schoolId={profile.school_id} me={me} canManage={canManage} students={students}/>}
      <Link href={`/classes/view?id=${id}`} style={{display: 'block', marginTop: 20, textAlign: 'center', color: t.primary, fontWeight: 700}}>العودة إلى الفصل</Link>
    </main>
  );
}
