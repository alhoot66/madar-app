'use client';
import {useEffect} from 'react';
import {useRouter} from 'next/navigation';
import {useSchool} from '../../lib/useSchool';
import {isManager} from '../../lib/roles';
import {RoleHome} from '../_components/RoleHome';

const modules = ['الحضور والغياب', 'الدرجات والكشوف', 'السلوك والمواظبة', 'الإدارة الصفية', 'التقارير والطباعة'];

/** واجهة المعلم: فصوله وطلابه فقط، بلا أي شيء من الإدارة. */
export default function TeacherHome() {
  const router = useRouter();
  const {ready, profile, theme} = useSchool();
  const manager = isManager(profile?.role);
  useEffect(() => { if (ready && manager) router.replace('/principal'); }, [ready, manager, router]);
  if (!ready || manager) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const girls = profile?.schools?.school_type === 'girls';
  return (
    <RoleHome
      title={girls ? 'مَدَار المعلمة' : 'مَدَار المعلم'}
      roleLabel={girls ? 'المعلمة' : 'المعلم'}
      schoolName={profile?.schools?.name}
      theme={theme}
      links={[{href: '/classes', label: 'فصولي وملاحظات الطلاب', primary: true}]}
      modules={modules}
    />
  );
}
