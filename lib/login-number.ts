// من ليس له بريد يدخل برقم من 6 أرقام. نظام الدخول يحتاج بريدًا، فيُحفظ الرقم داخليًا على نطاق محجوز
// (.invalid) لا يصل إليه بريد أبدًا. القيمة نفسها في supabase/functions/bulk-create-staff/index.ts.
const DOMAIN = '@login.madar.invalid';

/** رقم الدخول إن كان الحساب بلا بريد حقيقي، وإلا null. */
export function loginNumber(email: string | null | undefined): string | null {
  return email?.endsWith(DOMAIN) ? email.slice(0, -DOMAIN.length) : null;
}

/** ما يُعرض للمدير وصاحب الحساب: «رقم الدخول: 482915» أو «البريد: a@b.sa». */
export function loginLine(email: string): string {
  const n = loginNumber(email);
  return n ? `رقم الدخول: ${n}` : `البريد: ${email}`;
}

/** ما كُتب في خانة الدخول (بريد أو رقم، ولو بأرقام عربية) كما يحتاجه نظام الدخول. */
export function toLoginEmail(input: string): string {
  const v = input.trim().replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
  return /^\d{6}$/.test(v) ? v + DOMAIN : v;
}
