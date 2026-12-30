import {supabase} from './supabase';

/** «توقيعي» (ملف 071): قراءة التوقيع وكتابته لحساب المدير نفسه فقط، ومفروض ذلك في قاعدة البيانات. */
export type SheetSignature = {image: string; signed_at: string};

/** الجداول أو الدوال غير موجودة بعد (لم يُنفّذ ملف 071). */
export const notInstalled = (e: {code?: string} | null) => Boolean(e?.code && ['42P01', '42883', 'PGRST202', 'PGRST205'].includes(e.code));

/** بصمة محتوى الورقة: أي تغيّر فيها يلغي ظهور التوقيع حتى تُعتمد من جديد. */
export async function sheetHash(content: unknown): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(content)));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function loadMySignature() {
  return supabase().from('principal_signatures').select('image,updated_at').maybeSingle();
}

const MAX_SIDE = 1400;
const OUT_WIDTH = 700;

export async function fileToCanvas(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('empty');
    const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const x = c.getContext('2d')!;
    x.fillStyle = 'white'; x.fillRect(0, 0, c.width, c.height); // الصورة الشفافة أصلًا تصبح على أبيض
    x.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}

/** أكبر قيمة (أو أصغرها) في نافذة نصف قطرها r على طول صف أو عمود، بزمن لا يعتمد على r. */
function slide(a: Float32Array, start: number, step: number, n: number, r: number, max: boolean) {
  const k = 2 * r + 1, m = n + 2 * r, pick = max ? Math.max : Math.min;
  const v = new Float32Array(m), left = new Float32Array(m), right = new Float32Array(m);
  for (let i = 0; i < m; i++) v[i] = a[start + Math.min(n - 1, Math.max(0, i - r)) * step];
  for (let i = 0; i < m; i++) left[i] = i % k ? pick(left[i - 1], v[i]) : v[i];
  for (let i = m - 1; i >= 0; i--) right[i] = i === m - 1 || (i + 1) % k === 0 ? v[i] : pick(right[i + 1], v[i]);
  for (let i = 0; i < n; i++) a[start + i * step] = pick(right[i], left[i + k - 1]);
}

/** سطوع الورقة تحت الحبر: «إغلاق» يمحو الخطوط الرفيعة ويُبقي حدود الظل في مكانها. */
function paperLight(lum: Float32Array, w: number, h: number): Float32Array {
  const p = new Float32Array(lum.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // تنعيم خفيف حتى لا يرفع التشويشُ السطوع
    let s = 0, n = 0;
    for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) { s += lum[j * w + i]; n++; }
    p[y * w + x] = s / n;
  }
  const r = Math.max(6, Math.round(Math.max(w, h) * .025));
  for (const max of [true, false]) {
    for (let y = 0; y < h; y++) slide(p, y * w, 1, w, r, max);
    for (let x = 0; x < w; x++) slide(p, x, w, h, r, max);
  }
  for (let i = 0; i < p.length; i++) p[i] = Math.max(40, p[i]);
  return p;
}

/**
 * يزيل خلفية الورقة ويقص حول التوقيع. إضاءة الورقة تُقدَّر حول كل نقطة، فلا يظهر ظل الجوال كحبر.
 * strength من 0 إلى 100: الأعلى يُبقي الحبر الخفيف. يعيد null إن لم يوجد حبر.
 */
export function cleanSignature(src: HTMLCanvasElement, strength: number): string | null {
  const w = src.width, h = src.height;
  const px = src.getContext('2d')!.getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < lum.length; i++) lum[i] = .3 * px[i * 4] + .59 * px[i * 4 + 1] + .11 * px[i * 4 + 2];

  const paper = paperLight(lum, w, h);
  const hi = .72 + strength / 100 * .22, lo = hi - .28; // نسبة سطوع النقطة إلى الورقة
  const alpha = new Uint8ClampedArray(w * h);
  const rows = new Uint32Array(h), cols = new Uint32Array(w);
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x, a = Math.min(1, Math.max(0, (hi - lum[i] / paper[i]) / (hi - lo)));
      alpha[i] = a * 255;
      if (a > .5) { rows[y]++; cols[x]++; }
      if (a > .95) { r += px[i * 4]; g += px[i * 4 + 1]; b += px[i * 4 + 2]; n++; }
    }
  }
  const ink = rows.reduce((s, v) => s + v, 0);
  if (ink < 60) return null;
  // حدود التوقيع: نتجاهل النقاط المتناثرة (أقل من 0.2% من الحبر على كل طرف).
  const edge = (a: Uint32Array) => { const cut = ink * .002; let s = 0, i = 0, j = a.length - 1; while (i < j && (s += a[i]) <= cut) i++; s = 0; while (j > i && (s += a[j]) <= cut) j--; return [i, j]; };
  const pad = Math.round(Math.max(w, h) * .012);
  const [t, bt] = edge(rows), [l, rt] = edge(cols);
  const x0 = Math.max(0, l - pad), y0 = Math.max(0, t - pad), cw = Math.min(w, rt + pad + 1) - x0, ch = Math.min(h, bt + pad + 1) - y0;

  const color = n ? [r / n, g / n, b / n] : [20, 40, 100];
  const cut = document.createElement('canvas'); cut.width = cw; cut.height = ch;
  const out = new ImageData(cw, ch);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const o = (y * cw + x) * 4;
    out.data[o] = color[0]; out.data[o + 1] = color[1]; out.data[o + 2] = color[2]; out.data[o + 3] = alpha[(y + y0) * w + x + x0];
  }
  cut.getContext('2d')!.putImageData(out, 0, 0);
  const k = Math.min(1, OUT_WIDTH / Math.max(cw, ch));
  const small = document.createElement('canvas'); small.width = Math.max(1, Math.round(cw * k)); small.height = Math.max(1, Math.round(ch * k));
  const sx = small.getContext('2d')!; sx.imageSmoothingQuality = 'high'; sx.drawImage(cut, 0, 0, small.width, small.height);
  return small.toDataURL('image/png');
}
