// نسخة البرنامج تُحدَّد وقت البناء عبر NEXT_PUBLIC_APP_VARIANT:
// - بلا قيمة: «مدار» العام، يفتح لكل دور واجهته.
// - principal: «مدار للإدارة المدرسية»، للمدير والوكيل فقط؛ المعلم يرى رسالة توجّهه إلى برنامجه.
export const IS_PRINCIPAL_APP = process.env.NEXT_PUBLIC_APP_VARIANT === 'principal';

/** اسم البرنامج كما يظهر للمستخدم. */
export const APP_TITLE = IS_PRINCIPAL_APP ? 'مَدَار للإدارة المدرسية' : 'مَدَار';
