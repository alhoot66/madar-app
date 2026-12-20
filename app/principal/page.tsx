'use client';
import {useEffect} from 'react';
import {useRouter} from 'next/navigation';
import {useSchool} from '../../lib/useSchool';
import {isManager} from '../../lib/roles';
import {RoleHome} from '../_components/RoleHome';
import {LiveAbsences} from '../_components/LiveAbsences';
import {WrongApp} from '../_components/WrongApp';
import {APP_TITLE, IS_PRINCIPAL_APP, IS_TEACHER_APP} from '../../lib/variant';

// كل قسم جاهز له رابط؛ ما ليس له رابط يظهر «قيد التطوير».
const modules: {label: string; href?: string}[] = [
  {label: 'المتابعة الإدارية للمعلمين', href: '/principal/admin-followup'},
  {label: 'متابعة الطلاب والسلوك والمواظبة', href: '/principal/followup'},
  {label: 'الاعتمادات والتوقيعات', href: '/principal/approvals'},
  {label: 'التقارير والطباعة', href: '/principal/reports'},
];

/** واجهة المدير والوكيل: إدارة المدرسة والمعلمين والفصول. */
export default function PrincipalHome() {
  const router = useRouter();
  const {ready, profile, theme} = useSchool();
  const manager = isManager(profile?.role);
  useEffect(() => { if (ready && !manager) router.replace('/teacher'); }, [ready, manager, router]);
  if (!ready || !manager) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  if (IS_TEACHER_APP) return <WrongApp/>;
  const girls = profile?.schools?.school_type === 'girls';
  const deputy = profile?.role === 'deputy';
  const roleLabel = deputy ? (girls ? 'الوكيلة' : 'الوكيل') : (girls ? 'المديرة' : 'المدير');
  return (
    <RoleHome
      title={IS_PRINCIPAL_APP ? APP_TITLE : girls ? 'مَدَار المديرة' : 'مَدَار المدير'}
      roleLabel={roleLabel}
      schoolName={profile?.schools?.name}
      theme={theme}
      links={[
        {href: '/admin', label: 'قسم الإدارة: المدرسة والمعلمون وتوزيع الفصول', primary: true},
        {href: '/classes', label: 'الفصول والطلاب'},
        // المدير: الجدول وحصص الانتظار في صفحة واحدة. الوكيل: حصص الانتظار فقط (الجدول للمدير).
        deputy
          ? {href: '/principal/cover', label: 'حصص الانتظار: غياب المعلمين وتوزيع حصصهم'}
          : {href: '/admin/timetable', label: girls ? 'جدول المعلمات وحصص الانتظار' : 'جدول المعلمين وحصص الانتظار'},
        {href: '/principal/bell', label: 'الجرس المدرسي: ضبط أوقات الحصص والفسح، ورنين الجرس'},
      ]}
      modules={modules}
    >
      {profile && <LiveAbsences theme={theme} schoolId={profile.school_id}/>}
    </RoleHome>
  );
}
