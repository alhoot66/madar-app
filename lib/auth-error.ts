/** رسالة عربية مفهومة لأخطاء الدخول والتسجيل القادمة من Supabase بالإنجليزية. */
export function authError(err: unknown, fallback: string): string {
  const e = (err ?? {}) as {message?: string; code?: string; status?: number};
  const m = e.message ?? '', c = e.code ?? '';
  if (/[\u0600-\u06FF]/.test(m)) return m;
  if (c === 'invalid_credentials' || /invalid login credentials/i.test(m)) return 'بيانات الدخول غير صحيحة. تأكد من البريد أو الرقم، ومن كلمة المرور.';
  if (c === 'email_not_confirmed' || /not confirmed/i.test(m)) return 'فعّل حسابك أولًا من الرابط الذي وصلك في البريد.';
  if (c === 'user_already_exists' || c === 'email_exists' || /already (been )?registered/i.test(m)) return 'هذا البريد مسجّل من قبل. ادخل به من صفحة الدخول.';
  if (c === 'email_address_not_authorized' || /not authorized/i.test(m)) return 'إرسال البريد غير مفعّل بعد في النظام. تواصل مع مسؤول مدار.';
  if (c === 'weak_password' || /password should|weak password/i.test(m)) return 'كلمة المرور ضعيفة. اكتب 8 خانات على الأقل فيها حروف وأرقام.';
  if (c === 'same_password') return 'اختر كلمة مرور مختلفة عن السابقة.';
  if (c === 'email_address_invalid' || /invalid.*email|email.*invalid|validate email/i.test(m)) return 'البريد الإلكتروني غير صحيح.';
  if (e.status === 429 || /rate limit|too many|for security purposes/i.test(m)) return 'محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.';
  if ((e.status ?? 0) >= 500 || /fetch|network|timeout|load failed/i.test(m)) return 'تعذر الاتصال. تأكد من الإنترنت ثم حاول مرة أخرى.';
  return fallback;
}
