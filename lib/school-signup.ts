// تسجيل المدارس الجديدة متوقف حتى توافق إدارة التعليم على مدار (قاعدة البيانات توقفه أيضًا: 064).
// لإعادة فتحه: اجعل القيمة true، وأعد تنفيذ 002_register_school.sql.
export const SCHOOL_SIGNUP_OPEN: boolean = false;
export const SCHOOL_SIGNUP_CLOSED = 'تسجيل المدارس الجديدة متوقف حاليًا.';

// تسجيل المعلم بدون مدرسة متوقف كذلك حتى ترد إدارة التعليم.
// لفتحه: نفّذ 061_solo_teacher.sql أولًا، ثم اجعل القيمة true.
export const SOLO_SIGNUP_OPEN: boolean = false;
export const SOLO_SIGNUP_CLOSED = 'تسجيل المعلم بدون مدرسة متوقف حاليًا.';
