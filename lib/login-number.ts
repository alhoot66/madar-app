// من ليس له بريد يدخل برقم من 6 أرقام. نظام الدخول يحتاج بريدًا، فيُحفظ الرقم داخليًا
// على login.madarschool.net (نطاق يملكه مدار). لا تُضبط له سجلات بريد حتى لا تصل رسائل.
// القيمة نفسها في supabase/functions/bulk-create-staff/index.ts.
// login.madar.invalid يُقبل عند القراءة والدخول فقط: Auth المستضاف يرفض نطاق .invalid
// عند إرسال أي رسالة، لذلك الإصدار الجديد لا يستخدمه.
const ISSUE_DOMAIN = '@login.madarschool.net';
const LEGACY_DOMAIN = '@login.madar.invalid';
const DOMAINS = [ISSUE_DOMAIN, LEGACY_DOMAIN];

function latinDigits(s: string): string {
  return s.replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
    .replace(/[۰-۹]/g, c => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)));
}

function localLoginNumber(email: string): string | null {
  const lower = email.trim().toLowerCase();
  for (const domain of DOMAINS) {
    if (!lower.endsWith(domain)) continue;
    const n = lower.slice(0, -domain.length);
    return /^\d{6}$/.test(n) ? n : null;
  }
  return null;
}

/** رقم الدخول إن كان الحساب بلا بريد حقيقي، وإلا null. */
export function loginNumber(email: string | null | undefined): string | null {
  return email ? localLoginNumber(email) : null;
}

/** بريد داخلي لرقم دخول، وليس بريدًا حقيقيًا يكتبه المدير. */
export function isLoginEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const lower = email.trim().toLowerCase();
  return DOMAINS.some(domain => lower.endsWith(domain));
}

/** ما يُعرض للمدير وصاحب الحساب: «رقم الدخول: 482915» أو «البريد: a@b.sa». */
export function loginLine(email: string): string {
  const n = loginNumber(email);
  return n ? `رقم الدخول: ${n}` : `البريد: ${email}`;
}

/** ما كُتب في خانة الدخول (بريد أو رقم، ولو بأرقام عربية) كما يحتاجه نظام الدخول. */
export function toLoginEmail(input: string): string {
  const v = latinDigits(input.trim());
  if (/^\d{6}$/.test(v)) return v + ISSUE_DOMAIN;
  const n = localLoginNumber(v);
  return n ? n + (v.toLowerCase().endsWith(LEGACY_DOMAIN) ? LEGACY_DOMAIN : ISSUE_DOMAIN) : v;
}

/** رقم الدخول من جزء الرابط بعد #، إن وُجد. */
export function loginNumberFromHash(hash: string): string | null {
  const n = latinDigits(hash.replace(/^#/, '').trim());
  return /^\d{6}$/.test(n) ? n : null;
}
