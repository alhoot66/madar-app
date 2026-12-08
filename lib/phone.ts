/** يحوّل رقم جوال سعودي أو دولي إلى أرقام فقط بصيغة دولية، أو null إن لم يكن صالحًا. */
export function normalizePhone(input: string): string | null {
  const ar = '٠١٢٣٤٥٦٧٨٩';
  let d = input.replace(/[٠-٩]/g, c => String(ar.indexOf(c))).replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (/^05\d{8}$/.test(d)) d = '966' + d.slice(1);
  else if (/^5\d{8}$/.test(d)) d = '966' + d;
  return /^\d{9,15}$/.test(d) ? d : null;
}

/** يعرضه للمستخدم بالصيغة المحلية إن كان سعوديًا: 0501234567 */
export function showPhone(p: string): string {
  return /^9665\d{8}$/.test(p) ? '0' + p.slice(3) : '+' + p;
}
