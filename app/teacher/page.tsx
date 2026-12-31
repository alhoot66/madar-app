'use client';
import {useEffect} from 'react';
import {useRouter} from 'next/navigation';
import {useSchool} from '../../lib/useSchool';
import {isSchoolManager} from '../../lib/roles';
import {RoleHome} from '../_components/RoleHome';
import {CurrentPeriodCard} from '../_components/CurrentPeriodCard';
import {MyCoversCard} from '../_components/MyCoversCard';
import {WrongApp} from '../_components/WrongApp';
import {APP_TITLE, IS_PRINCIPAL_APP, IS_TEACHER_APP} from '../../lib/variant';

// كل قسم جاهز له رابط؛ ما ليس له رابط يظهر «قيد التطوير».
const modules: {label: string; href?: string}[] = [
  {label: 'الحضور والغياب', href: '/classes/pick?to=attendance'},
  {label: 'التقارير والطباعة', href: '/classes/pick?to=report'},
  {label: 'الدرجات والكشوف', href: '/grades'},
  {label: 'الاختبارات: نماذج جاهزة وبنك أسئلة', href: '/tests'},
  {label: 'الإدارة الصفية: الكتب والسلوك والمشاركة والمقاعد والمؤقت', href: '/classroom'},
  // رابط فقط: العروض ملك «تحضيري» وليست شريكة لمدار، فلا ننسخ منها شيئًا ولا نستعمل شعارها.
  {label: 'عروض الدروس: يفتح موقع «تحضيري» خارج مدار، وقد يطلب حسابًا واشتراكًا فيه', href: 'https://q.tahdiri.com/powerpoint/library'},
];

/** واجهة المعلم: فصوله وطلابه فقط، بلا أي شيء من الإدارة. */
export default function TeacherHome() {
  const router = useRouter();
  const {ready, profile, theme} = useSchool();
  const solo = Boolean(profile?.schools?.solo); // معلم بلا مدرسة: لا جدول معتمد ولا طلبات ولا اختبارات من إدارة
  const manager = isSchoolManager(profile?.role, solo);
  useEffect(() => { if (ready && manager) router.replace('/principal'); }, [ready, manager, router]);
  if (!ready || manager) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  if (IS_PRINCIPAL_APP) return <WrongApp/>;
  const girls = profile?.schools?.school_type === 'girls';
  return (
    <RoleHome
      title={IS_TEACHER_APP ? APP_TITLE : girls ? 'مَدَار المعلمة' : 'مَدَار المعلم'}
      roleLabel={girls ? 'المعلمة' : 'المعلم'}
      schoolName={profile?.schools?.name}
      theme={theme}
      links={solo ? [{href: '/classes', label: 'فصولي وطلابي: إضافة وتعديل', primary: true}, {href: '/bell', label: 'جرس الفصل: يرنّ بصوت عالٍ عند كل حصة'}] : [{href: '/my-timetable', label: 'جدولي: حصصي هذا الأسبوع', primary: true}, {href: '/classes', label: 'فصولي وملاحظات الطلاب', primary: true}, {href: '/bell', label: 'جرس الفصل: يرنّ بصوت عالٍ عند كل حصة'}, {href: '/meetings', label: 'قاعة الاجتماعات'}, {href: '/requests', label: 'طلب اعتماد'}, {href: '/my-exams', label: 'ملاحظتي في الاختبارات'}]}
      modules={solo ? [...modules, {label: 'حسابي: حذف الحساب', href: '/account'}] : modules}
    >
      {!solo && <MyCoversCard theme={theme}/>}
      {!solo && <CurrentPeriodCard theme={theme}/>}
    </RoleHome>
  );
}
