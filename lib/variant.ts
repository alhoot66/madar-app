// نسخة البرنامج تُحدَّد وقت البناء عبر NEXT_PUBLIC_APP_VARIANT:
// - بلا قيمة: «مدار» العام (الويب)، يفتح لكل دور واجهته.
// - teacher: «مدار للمعلمين»، للمعلم فقط؛ المدير والوكيل يرى رسالة توجّهه إلى برنامج الإدارة.
// - principal: «مدار للإدارة المدرسية»، للمدير والوكيل فقط؛ المعلم يرى رسالة توجّهه إلى برنامج المعلمين.
export const IS_PRINCIPAL_APP = process.env.NEXT_PUBLIC_APP_VARIANT === 'principal';
export const IS_TEACHER_APP = process.env.NEXT_PUBLIC_APP_VARIANT === 'teacher';

/** برنامج مخصص لدور واحد (المعلمين أو الإدارة): يفتح مباشرة على الدخول ثم واجهة الدور. */
export const IS_ROLE_APP = IS_PRINCIPAL_APP || IS_TEACHER_APP;

/** اسم البرنامج كما يظهر للمستخدم. */
export const APP_TITLE = IS_PRINCIPAL_APP ? 'مَدَار للإدارة المدرسية' : IS_TEACHER_APP ? 'مَدَار للمعلمين' : 'مَدَار';

/** الشعار الكامل (الرمز مع اسم البرنامج) لكل نسخة. */
export const LOGO_SRC = IS_PRINCIPAL_APP ? '/brand/logo-school-admin.png' : IS_TEACHER_APP ? '/brand/logo-teachers.png' : '/brand/logo.png';

/** رابط المعلمين على الإنترنت: يُبنى عليه رابط المدرسة الذي يرسله المدير. */
export const TEACHER_WEB = (process.env.NEXT_PUBLIC_TEACHER_WEB || 'https://madar-teacher.vercel.app').replace(/\/+$/, '');

/** رابط برنامج الإدارة على الإنترنت: يُبنى عليه رابط دخول الوكلاء والمرشدين. */
export const ADMIN_WEB = (process.env.NEXT_PUBLIC_ADMIN_WEB || 'https://madar-idara.vercel.app').replace(/\/+$/, '');

/** سطر حقوق التصميم. */
export const DESIGN_CREDIT = ['تصميم الأستاذ سعيد سعدي القرني', 'بإشراف الأستاذ محمد ال قريزيح'] as const;

/** رقم إصدار برنامج سطح المكتب (فارغ في نسخة الويب). */
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || '';
