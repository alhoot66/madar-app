// جسر تطبيق أندرويد «مدار للمعلمين» (MainActivity.kt). في الويب وسطح المكتب لا يوجد، فلا تفعل الدوال شيئًا.
type Bridge = {keepScreenOn: (on: boolean) => void; openExternal: (url: string) => void};
const bridge = (): Bridge | undefined =>
  typeof window === 'undefined' ? undefined : (window as unknown as {MadarAndroid?: Bridge}).MadarAndroid;

export const isAndroidApp = () => !!bridge();

/** يبقي شاشة الجوال مضاءة (لجرس الفصل). */
export function keepScreenOn(on: boolean) {
  try { bridge()?.keepScreenOn(on); } catch {}
}

/** يفتح رابطًا خارجيًا (واتساب، اتصال) في تطبيقه. يرجع false خارج تطبيق أندرويد. */
export function openExternal(url: string): boolean {
  const b = bridge();
  if (!b) return false;
  try { b.openExternal(url); return true; } catch { return false; }
}
