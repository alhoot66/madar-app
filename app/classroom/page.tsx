'use client';
import Link from 'next/link';
import {useSchool} from '../../lib/useSchool';

const PLANNED = [
  {title: 'مخطط جلوس الفصل', text: 'ترتيب مقاعد الطلاب كما في الفصل، مع إمكانية تبديل مقعدين بسحب الاسم.'},
  {title: 'اختيار طالب عشوائي', text: 'زر يختار طالبًا للمشاركة، مع استبعاد من شارك للتو حتى يدور الدور.'},
  {title: 'نقاط المشاركة في الحصة', text: 'تسجيل مشاركة كل طالب أثناء الحصة، ثم حفظ الملخص في نهاية اليوم.'},
  {title: 'مؤقت الحصة', text: 'عداد واضح لوقت النشاط أو الاختبار القصير، مع تنبيه عند انتهائه.'},
  {title: 'ملاحظة سريعة أثناء الحصة', text: 'ملاحظة قصيرة بجانب اسم الطالب دون مغادرة شاشة الفصل.'},
  {title: 'تكوين مجموعات', text: 'تقسيم الفصل إلى مجموعات متوازنة بعدد يحدده المعلم.'},
];

/** معاينة «الإدارة الصفية»: تعرض الفكرة فقط، ولا تحفظ بيانات ولا تستخدم أسماء طلاب حقيقية. */
export default function ClassroomPreview() {
  const {ready, profile, theme: t} = useSchool();
  const girls = profile?.schools?.school_type === 'girls';
  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  return (
    <main style={{maxWidth: 860, margin: 'auto', padding: '18px 14px 40px'}}>
      <div style={{background: t.primary, color: 'white', borderRadius: 22, padding: '18px 20px'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap'}}>
          <h1 style={{margin: 0, fontSize: 26}}>الإدارة الصفية</h1>
          <span style={{background: t.accent, color: t.primaryDark, borderRadius: 999, padding: '6px 12px', fontWeight: 800}}>قريبًا — معاينة</span>
        </div>
        <p style={{margin: '8px 0 0', lineHeight: 1.8}}>
          هذه معاينة لما سيظهر {girls ? 'للمعلمة' : 'للمعلم'} داخل الحصة. لا تُحفظ أي بيانات، والأسماء الظاهرة أمثلة فقط وليست طلابًا حقيقيين.
        </p>
      </div>

      <section style={{marginTop: 16, background: 'white', borderRadius: 16, padding: 14, border: `1.5px solid ${t.accent}`}}>
        <b>مثال توضيحي لمخطط الجلوس</b>
        <small style={{display: 'block', color: '#4a6072', margin: '4px 0 10px'}}>معاينة فقط — ليست قائمة فصل حقيقية</small>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8}}>
          {['مقعد ١', 'مقعد ٢', 'مقعد ٣', 'مقعد ٤', 'مقعد ٥', 'مقعد ٦', 'مقعد ٧', 'مقعد ٨'].map(seat => (
            <div key={seat} style={{minHeight: 54, borderRadius: 12, background: t.soft, display: 'grid', placeItems: 'center', fontWeight: 700, color: t.primary}}>{seat}</div>
          ))}
        </div>
      </section>

      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12, marginTop: 16}}>
        {PLANNED.map(item => (
          <section key={item.title} style={{background: 'white', borderRadius: 16, padding: 16, border: `1.5px solid ${t.accent}`}}>
            <b style={{color: t.primary, fontSize: 18}}>{item.title}</b>
            <p style={{margin: '8px 0 0', color: '#4a6072', lineHeight: 1.7}}>{item.text}</p>
          </section>
        ))}
      </div>

      <Link href="/teacher" style={{display: 'block', marginTop: 22, textAlign: 'center', color: t.primary, fontWeight: 700}}>العودة إلى الرئيسية</Link>
    </main>
  );
}
