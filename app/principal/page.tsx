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
      groups={deputy ? [] : [{
        title: girls ? 'جدول المعلمات' : 'جدول المعلمين',
        icon: '🗓️',
        items: [
          {href: '/admin/teachers', label: girls ? 'إضافة المعلمات' : 'إضافة المعلمين'},
          {href: '/admin/assignments', label: 'توزيع الفصول والمواد'},
          {href: '/admin/timetable', label: 'الجدول'},
          {href: '/admin/timetable?tab=cover', label: 'الانتظار'},
        ],
      }]}
      links={[
        {href: '/classes', label: girls ? 'الطالبات: الفصول وأسماء الطالبات' : 'الطلاب: الفصول وأسماء الطلاب'},
        // الوكيل: حصص الانتظار فقط (الجدول للمدير).
        ...(deputy ? [{href: '/principal/cover', label: 'حصص الانتظار: غياب المعلمين وتوزيع حصصهم'}] : []),
        {href: '/principal/bell', label: 'الجرس المدرسي: ضبط أوقات الحصص والفسح، ورنين الجرس'},
        {href: '/admin', label: 'قسم الإدارة: بيانات المدرسة والنسخة الاحتياطية', primary: true},
      ]}
      modules={modules}
    >
      {profile && <LiveAbsences theme={theme} schoolId={profile.school_id}/>}
    </RoleHome>
  );
}
