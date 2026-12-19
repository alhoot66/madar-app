// نسخة البرنامج تُحدَّد وقت البناء عبر NEXT_PUBLIC_APP_VARIANT:
// - بلا قيمة: «مدار» العام، يفتح لكل دور واجهته.
// - principal: «مدار للإدارة المدرسية»، للمدير والوكيل فقط؛ المعلم يرى رسالة توجّهه إلى برنامجه.
export const IS_PRINCIPAL_APP = process.env.NEXT_PUBLIC_APP_VARIANT === 'principal';

/** اسم البرنامج كما يظهر للمستخدم. */
export const APP_TITLE = IS_PRINCIPAL_APP ? 'مَدَار للإدارة المدرسية' : 'مَدَار';

/** مجلد أيقونات النسخة: «مدار للإدارة المدرسية» لها أيقونة بمدار أخضر. */
export const ICON_DIR = IS_PRINCIPAL_APP ? '/icons-principal' : '';

/** الشعار الكامل (الرمز مع اسم البرنامج) لكل نسخة. */
export const LOGO_SRC = IS_PRINCIPAL_APP ? '/brand/logo-school-admin.svg' : '/brand/logo.svg';

/** سطر حقوق التصميم. */
export const DESIGN_CREDIT = ['تصميم الأستاذ سعيد سعدي القرني', 'بإشراف الأستاذ محمد المقريزي'] as const;
