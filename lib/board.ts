// «السبورة»: صفحات الكتابة ورسمها وحفظها. كل شيء يبقى على هذا الجهاز (IndexedDB) ولا يُرفع إلى مدار.

/** عرض الورقة ثابت بالوحدات، والارتفاع من نسبة الشاشة عند إنشاء الصفحة، فلا تتشوه الكتابة على شاشة أخرى. */
export const PAPER_W = 1600;
const STEP = 6; // أقصى مسافة بين نقطتين، ليكون المسح الجزئي دقيقًا

export type Paper = 'plain' | 'lines' | 'grid' | 'dots' | 'chalk';
export type Ink = 'ink' | 'blue' | 'red' | 'green' | 'orange' | 'violet';
/** نقاط متتابعة: x ثم y. */
export type Stroke = {k: 'pen' | 'mark'; c: Ink; w: number; p: number[]};
/** غطاء يخفي الإجابة حتى يكشفها المعلم. */
export type Cover = {k: 'cover'; x: number; y: number; w: number; h: number; open: boolean};
type Box = {x: number; y: number; w: number; h: number; r: number}; // r: الدوران بالراديان حول الوسط
export type Picture = {k: 'image'; src: string} & Box;
export type Text = {k: 'text'; text: string; c: Ink; size: number} & Box;
export type FigureKind = 'ruler' | 'protractor' | 'line' | 'line0' | 'axes';
export type Figure = {k: 'fig'; f: FigureKind} & Box;
export type Item = Stroke | Cover | Picture | Text | Figure;
export const isStroke = (i: Item): i is Stroke => i.k === 'pen' || i.k === 'mark';
/** المسطرة والمنقلة أدوات قياس: لا تظهر في الملف المحفوظ ولا في إعادة الشرح. */
export const isGuide = (i: Item): i is Figure => i.k === 'fig' && (i.f === 'ruler' || i.f === 'protractor');
export type Page = {id: string; paper: Paper; h: number; items: Item[]; book?: {key: string; page: number}};
export type Board = {pages: Page[]; at: number; saved: number};

export const PAPERS: {id: Paper; label: string}[] = [
  {id: 'plain', label: 'بيضاء'}, {id: 'lines', label: 'مسطرة'}, {id: 'grid', label: 'مربعات'}, {id: 'dots', label: 'منقطة'}, {id: 'chalk', label: 'سبورة خضراء'},
];
export const INKS: {id: Ink; label: string; light: string; chalk: string}[] = [
  {id: 'ink', label: 'أسود', light: '#1b2733', chalk: '#ffffff'},
  {id: 'blue', label: 'أزرق', light: '#1668c7', chalk: '#8fd0ff'},
  {id: 'red', label: 'أحمر', light: '#d32f2f', chalk: '#ff9c94'},
  {id: 'green', label: 'أخضر', light: '#17823f', chalk: '#9be8a8'},
  {id: 'orange', label: 'برتقالي', light: '#ee8100', chalk: '#ffd166'},
  {id: 'violet', label: 'بنفسجي', light: '#8a3fb0', chalk: '#e0b3ff'},
];
export const inkColor = (c: Ink, paper: Paper) => { const i = INKS.find(x => x.id === c) ?? INKS[0]; return paper === 'chalk' ? i.chalk : i.light; };

export const newPage = (h: number, paper: Paper = 'plain'): Page => ({id: crypto.randomUUID(), paper, h, items: []});

// ---------- الأشكال ----------
/** يملأ الفراغ بين النقاط المتباعدة. */
export function dense(p: number[]): number[] {
  const out = p.slice(0, 2);
  for (let i = 2; i < p.length; i += 2) {
    const x0 = p[i - 2], y0 = p[i - 1], dx = p[i] - x0, dy = p[i + 1] - y0;
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / STEP));
    for (let j = 1; j <= n; j++) out.push(x0 + dx * j / n, y0 + dy * j / n);
  }
  return out;
}

const segDist = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const t = l ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};
type P = [number, number];
/** تبسيط الخط إلى زواياه الأساسية (دوغلاس-بوكر). */
function corners(pts: P[], tol: number): P[] {
  let far = 0, at = 0;
  const a = pts[0], b = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) { const d = segDist(pts[i][0], pts[i][1], a[0], a[1], b[0], b[1]); if (d > far) { far = d; at = i; } }
  return far <= tol ? [a, b] : [...corners(pts.slice(0, at + 1), tol).slice(0, -1), ...corners(pts.slice(at), tol)];
}

/** «الشكل المرتب»: رسم تقريبي باليد يصير خطًا أو مثلثًا أو مستطيلًا أو دائرة. */
export function tidy(raw: number[]): number[] {
  const pts: P[] = [];
  for (let i = 0; i < raw.length; i += 2) pts.push([raw[i], raw[i + 1]]);
  if (pts.length < 2) return raw;
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), size = Math.hypot(x1 - x0, y1 - y0);
  const a = pts[0], b = pts[pts.length - 1];
  if (size < 24) return raw;
  if (Math.hypot(a[0] - b[0], a[1] - b[1]) > size * .25) {
    // خط: يستوي أفقيًا أو رأسيًا إذا كان قريبًا من ذلك.
    const flat = Math.abs(b[1] - a[1]) < Math.abs(b[0] - a[0]) * .07, up = Math.abs(b[0] - a[0]) < Math.abs(b[1] - a[1]) * .07;
    return dense([a[0], a[1], up ? a[0] : b[0], flat ? a[1] : b[1]]);
  }
  // شكل مغلق: نبدأ من أبعد نقطة عن المركز، فهي زاوية إن كان للشكل زوايا.
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  let s = 0, best = 0;
  pts.forEach((p, i) => { const d = Math.hypot(p[0] - cx, p[1] - cy); if (d > best) { best = d; s = i; } });
  const ring = [...pts.slice(s), ...pts.slice(0, s + 1)];
  let c = corners(ring, size * .09).slice(0, -1);
  // زاويتان متقاربتان زاوية واحدة.
  c = c.filter((p, i) => { const q = c[(i + 1) % c.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > size * .14; });
  // بُعد الرسم عن البيضاوي: الدائرة قريبة منه، والمستطيل والمثلث بعيدان.
  const rx = (x1 - x0) / 2 || 1, ry = (y1 - y0) / 2 || 1;
  const off = pts.reduce((n, p) => n + Math.abs(Math.hypot((p[0] - cx) / rx, (p[1] - cy) / ry) - 1), 0) / pts.length;
  if (off < .1 || c.length < 3 || c.length > 4) {
    const round = Math.abs(rx - ry) < Math.max(rx, ry) * .18, r = (rx + ry) / 2, out: number[] = [];
    for (let i = 0; i <= 72; i++) out.push(cx + Math.cos(i * Math.PI / 36) * (round ? r : rx), cy + Math.sin(i * Math.PI / 36) * (round ? r : ry));
    return dense(out);
  }
  if (c.length === 4) {
    const level = c.every((p, i) => { const q = c[(i + 1) % 4], dx = Math.abs(p[0] - q[0]), dy = Math.abs(p[1] - q[1]); return Math.min(dx, dy) < Math.max(dx, dy) * .3; });
    if (level) c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  }
  return dense([...c, c[0]].flat());
}

/** يمسح ما تحت الممحاة فقط، فينقسم الخط إلى جزأين. يعيد نفس القائمة إن لم يُمسح شيء. */
export function erase(items: Item[], ax: number, ay: number, bx: number, by: number, r: number): Item[] {
  let hit = false;
  const out: Item[] = [];
  for (const it of items) {
    if (!isStroke(it)) { out.push(it); continue; }
    const reach = r + it.w / 2;
    let run: number[] = [], cut = false;
    const parts: number[][] = [];
    for (let i = 0; i < it.p.length; i += 2) {
      if (segDist(it.p[i], it.p[i + 1], ax, ay, bx, by) <= reach) { cut = true; if (run.length) parts.push(run); run = []; }
      else run.push(it.p[i], it.p[i + 1]);
    }
    if (!cut) { out.push(it); continue; }
    hit = true;
    if (run.length) parts.push(run);
    for (const p of parts) if (p.length >= 4) out.push({...it, p});
  }
  return hit ? out : items;
}

export const coverAt = (items: Item[], x: number, y: number) =>
  items.findLastIndex(i => i.k === 'cover' && x >= i.x && x <= i.x + i.w && y >= i.y && y <= i.y + i.h);

// ---------- الرسم ----------
type Ctx = CanvasRenderingContext2D;
/** صفحة الكتاب تأخذ يمين الورقة، ويبقى يسارها فراغًا للشرح. وعلى الشاشة الطولية تأخذ العرض كله. */
export function bookRect(img: {width: number; height: number}, h: number) {
  const s = Math.min(PAPER_W / img.width, h / img.height), w = img.width * s, ph = img.height * s;
  return {x: Math.max(0, PAPER_W - w - Math.min(130, (PAPER_W - w) / 2)), y: 0, w, h: ph};
}

export function drawPaper(g: Ctx, page: Page, book?: HTMLCanvasElement | null) {
  const {paper, h} = page;
  g.fillStyle = paper === 'chalk' ? '#1f4d3f' : '#ffffff';
  g.fillRect(0, 0, PAPER_W, h);
  g.strokeStyle = g.fillStyle = paper === 'chalk' ? 'rgba(255,255,255,.16)' : '#b3cedb';
  g.lineWidth = 1.5;
  g.beginPath();
  if (paper === 'lines') for (let y = 110; y < h - 20; y += 84) { g.moveTo(40, y); g.lineTo(PAPER_W - 40, y); }
  if (paper === 'grid') {
    for (let y = 50; y < h; y += 50) { g.moveTo(0, y); g.lineTo(PAPER_W, y); }
    for (let x = 50; x < PAPER_W; x += 50) { g.moveTo(x, 0); g.lineTo(x, h); }
  }
  g.stroke();
  if (paper === 'dots') for (let y = 50; y < h; y += 50) for (let x = 50; x < PAPER_W; x += 50) { g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); }
  if (book) {
    const r = bookRect(book, h);
    g.drawImage(book, r.x, r.y, r.w, r.h);
    g.strokeStyle = '#c9d6df'; g.strokeRect(r.x, r.y, r.w, r.h);
  }
}

/** upTo: يرسم أول عدد من النقاط فقط (لإعادة الشرح). */
export function drawStroke(g: Ctx, s: Stroke, paper: Paper, upTo = s.p.length / 2) {
  const p = s.p, n = Math.min(upTo, p.length / 2);
  if (n < 1) return;
  g.save();
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = g.fillStyle = inkColor(s.c, paper);
  g.lineWidth = s.w;
  if (s.k === 'mark') { g.globalAlpha = .34; if (paper !== 'chalk') g.globalCompositeOperation = 'multiply'; }
  g.beginPath();
  if (n === 1) { g.arc(p[0], p[1], s.w / 2, 0, 7); g.fill(); }
  else {
    g.moveTo(p[0], p[1]);
    for (let i = 1; i < n - 1; i++) g.quadraticCurveTo(p[i * 2], p[i * 2 + 1], (p[i * 2] + p[i * 2 + 2]) / 2, (p[i * 2 + 1] + p[i * 2 + 3]) / 2);
    g.lineTo(p[n * 2 - 2], p[n * 2 - 1]);
    g.stroke();
  }
  g.restore();
}

export function drawCover(g: Ctx, c: Cover, color: string) {
  g.save();
  g.beginPath(); g.roundRect(c.x, c.y, c.w, c.h, 14);
  if (c.open) { g.setLineDash([10, 10]); g.lineWidth = 2; g.strokeStyle = color; g.globalAlpha = .55; g.stroke(); }
  else {
    g.fillStyle = color; g.fill();
    if (c.w > 90 && c.h > 34) {
      g.fillStyle = 'white'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
      g.font = `700 ${Math.min(30, c.h * .5, c.w / 7.5)}px system-ui, Arial`;
      g.fillText('المس للكشف', c.x + c.w / 2, c.y + c.h / 2);
    }
  }
  g.restore();
}

// ---------- الصور والنصوص وأدوات القياس ----------
const pics = new Map<string, HTMLImageElement>();
/** يحمّل صور الصفحة، ثم ينادي ready إن كان بعضها جديدًا. */
export async function loadPictures(page: Page): Promise<boolean> {
  const fresh = page.items.filter((i): i is Picture => i.k === 'image' && !pics.has(i.src));
  await Promise.all(fresh.map(async i => { const m = new Image(); m.src = i.src; try { await m.decode(); pics.set(i.src, m); } catch { /* صورة تالفة: لا تُرسم */ } }));
  return fresh.length > 0;
}
/** يصغّر الصورة قبل حفظها، حتى لا تمتلئ ذاكرة الجهاز. */
export async function readPicture(file: Blob): Promise<{src: string; w: number; h: number}> {
  const url = URL.createObjectURL(file);
  try {
    const m = new Image(); m.src = url; await m.decode();
    const k = Math.min(1, 1600 / Math.max(m.naturalWidth, m.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(m.naturalWidth * k)); c.height = Math.max(1, Math.round(m.naturalHeight * k));
    const g = c.getContext('2d')!; g.fillStyle = 'white'; g.fillRect(0, 0, c.width, c.height); g.drawImage(m, 0, 0, c.width, c.height);
    return {src: c.toDataURL('image/jpeg', .86), w: c.width, h: c.height};
  } finally { URL.revokeObjectURL(url); }
}

const textFont = (size: number) => `700 ${size}px system-ui, Arial`;
let ruler2d: Ctx | null = null;
function textLines(text: string, size: number, w: number): string[] {
  ruler2d ??= document.createElement('canvas').getContext('2d')!;
  ruler2d.font = textFont(size);
  const out: string[] = [];
  for (const row of text.split('\n')) {
    let line = '';
    for (const word of row.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && ruler2d.measureText(next).width > w) { out.push(line); line = word; } else line = next;
    }
    out.push(line);
  }
  return out;
}
/** نص جديد حول نقطة، بعرض يناسبه. */
export function newText(text: string, c: Ink, size: number, cx: number, cy: number, r = 0): Text {
  const max = PAPER_W * .7, w = Math.min(max, Math.max(...textLines(text, size, Infinity).map(l => ruler2d!.measureText(l).width)) + 4);
  const h = textLines(text, size, w).length * size * 1.5;
  return {k: 'text', text, c, size, x: cx - w / 2, y: cy - h / 2, w, h, r};
}

export const FIGURES: Record<FigureKind, {label: string; w: number; h: number}> = {
  ruler: {label: 'مسطرة', w: 860, h: 110}, protractor: {label: 'منقلة', w: 640, h: 350},
  line: {label: 'خط أعداد −١٠ إلى ١٠', w: 1200, h: 110}, line0: {label: 'خط أعداد ٠ إلى ١٠', w: 1100, h: 110}, axes: {label: 'مستوى إحداثي', w: 640, h: 640},
};
const digits = (n: number) => `${n < 0 ? '\u2212' : ''}${String(Math.abs(n)).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[+d])}`;

function drawFigure(g: Ctx, i: Figure, dark: boolean) {
  const base = FIGURES[i.f], main = dark ? '#e8f4f0' : '#1b4a5c', w = base.w, h = base.h;
  g.scale(i.w / w, i.h / h); g.translate(-w / 2, -h / 2);
  g.strokeStyle = g.fillStyle = main; g.lineWidth = 3; g.lineCap = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'ltr'; g.font = '700 26px system-ui, Arial';
  const seg = (a: number, b: number, c: number, d: number) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); };
  const glass = () => { g.save(); g.fillStyle = 'rgba(190,226,240,.72)'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#3f88a5'; g.stroke(); g.restore(); g.strokeStyle = g.fillStyle = '#1b4a5c'; };
  if (i.f === 'ruler') {
    g.beginPath(); g.roundRect(0, 0, w, h, 10); glass(); g.lineWidth = 2;
    for (let n = 0; n <= 80; n++) { const x = 30 + n * 10; seg(x, 0, x, n % 10 ? n % 5 ? 14 : 22 : 32); if (n % 10 === 0) g.fillText(digits(n / 10), x, 50); }
  } else if (i.f === 'protractor') {
    const R = 310, cx = w / 2, cy = h - 32;
    g.beginPath(); g.arc(cx, cy, R, Math.PI, 0); g.lineTo(cx + R, h - 2); g.lineTo(cx - R, h - 2); g.closePath(); glass();
    g.lineWidth = 2; g.font = '700 20px system-ui, Arial';
    for (let a = 0; a <= 180; a += 2) {
      const t = -a * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), l = a % 10 ? 12 : 24;
      seg(cx + c * R, cy + s * R, cx + c * (R - l), cy + s * (R - l));
      if (a % 10 === 0) g.fillText(digits(a), cx + c * (R - 44), cy + s * (R - 44) - (a % 180 ? 0 : 8));
    }
    seg(cx - R, cy, cx + R, cy); seg(cx, cy, cx, cy - 60); g.beginPath(); g.arc(cx, cy, 6, 0, 7); g.fill();
  } else if (i.f === 'axes') {
    const u = w / 12, c = w / 2;
    g.save(); g.globalAlpha = .25; g.lineWidth = 1.5; for (let n = 1; n < 12; n++) { seg(n * u, u / 2, n * u, h - u / 2); seg(u / 2, n * u, w - u / 2, n * u); } g.restore();
    seg(6, c, w - 6, c); seg(c, 6, c, h - 6);
    seg(w - 6, c, w - 20, c - 9); seg(w - 6, c, w - 20, c + 9); seg(c, 6, c - 9, 20); seg(c, 6, c + 9, 20);
    g.font = '700 20px system-ui, Arial';
    for (let n = -5; n <= 5; n++) if (n) { seg(c + n * u, c - 6, c + n * u, c + 6); g.fillText(digits(n), c + n * u, c + 24); seg(c - 6, c - n * u, c + 6, c - n * u); g.fillText(digits(n), c - 26, c - n * u); }
    g.font = '700 28px system-ui, Arial'; g.fillText('س', w - 18, c - 30); g.fillText('ص', c + 32, 20);
  } else {
    const from = i.f === 'line' ? -10 : 0, u = (w - 100) / (10 - from), y = 36;
    seg(12, y, w - 12, y); seg(w - 12, y, w - 28, y - 10); seg(w - 12, y, w - 28, y + 10); seg(12, y, 28, y - 10); seg(12, y, 28, y + 10);
    for (let n = from; n <= 10; n++) { const x = 50 + (n - from) * u; seg(x, y - 13, x, y + 13); g.fillText(digits(n), x, y + 42); }
  }
}

function drawBox(g: Ctx, i: Picture | Text | Figure, paper: Paper) {
  g.save();
  g.translate(i.x + i.w / 2, i.y + i.h / 2); g.rotate(i.r);
  if (i.k === 'image') { const m = pics.get(i.src); if (m) g.drawImage(m, -i.w / 2, -i.h / 2, i.w, i.h); }
  else if (i.k === 'fig') drawFigure(g, i, paper === 'chalk');
  else {
    g.font = textFont(i.size); g.fillStyle = inkColor(i.c, paper); g.textBaseline = 'middle';
    const rtl = /[\u0600-\u06ff]/.test(i.text) || !/[a-z]/i.test(i.text);
    g.direction = rtl ? 'rtl' : 'ltr'; g.textAlign = rtl ? 'right' : 'left';
    textLines(i.text, i.size, i.w + 2).forEach((l, n) => g.fillText(l, rtl ? i.w / 2 : -i.w / 2, -i.h / 2 + (n + .5) * i.size * 1.5));
  }
  g.restore();
}

/** عنصر واحد كما يظهر على السبورة. */
export function drawItem(g: Ctx, i: Item, paper: Paper, coverColor: string, upTo?: number) {
  if (isStroke(i)) drawStroke(g, i, paper, upTo); else if (i.k === 'cover') drawCover(g, i, coverColor); else drawBox(g, i, paper);
}
/** ترتيب الرسم: الصور تحت الكتابة، والأغطية ثم أدوات القياس فوقها. */
const layer = (i: Item) => i.k === 'image' ? 0 : isGuide(i) ? 3 : i.k === 'cover' ? 2 : 1;
export const inOrder = (items: Item[]) => items.map((i, n) => ({i, n})).sort((a, b) => layer(a.i) - layer(b.i) || a.n - b.n);
/** coverColor: لون الأغطية، أو null للملف المحفوظ (بلا أغطية ولا أدوات قياس). */
export function drawItems(g: Ctx, page: Page, coverColor: string | null) {
  for (const {i} of inOrder(page.items)) if (coverColor || (i.k !== 'cover' && !isGuide(i))) drawItem(g, i, page.paper, coverColor ?? '');
}

// ---------- التحديد والتحريك ----------
export function boxOf(i: Item): Box {
  if (i.k === 'cover') return {x: i.x, y: i.y, w: i.w, h: i.h, r: 0};
  if (!isStroke(i)) return i;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let n = 0; n < i.p.length; n += 2) { x0 = Math.min(x0, i.p[n]); x1 = Math.max(x1, i.p[n]); y0 = Math.min(y0, i.p[n + 1]); y1 = Math.max(y1, i.p[n + 1]); }
  return {x: x0 - i.w / 2, y: y0 - i.w / 2, w: x1 - x0 + i.w, h: y1 - y0 + i.w, r: 0};
}
/** نقطة الشاشة كما يراها العنصر: من وسطه، وبعد إلغاء دورانه. */
export function local(b: Box, x: number, y: number): [number, number] {
  const dx = x - b.x - b.w / 2, dy = y - b.y - b.h / 2, c = Math.cos(b.r), s = Math.sin(b.r);
  return [dx * c + dy * s, dy * c - dx * s];
}
export function world(b: Box, lx: number, ly: number): [number, number] {
  const c = Math.cos(b.r), s = Math.sin(b.r);
  return [b.x + b.w / 2 + lx * c - ly * s, b.y + b.h / 2 + lx * s + ly * c];
}
/** أعلى عنصر تحت النقطة، أو ‎-1. */
export function itemAt(items: Item[], x: number, y: number, slack: number): number {
  for (const {i, n} of inOrder(items).reverse()) {
    if (isStroke(i)) {
      for (let q = 0; q < i.p.length; q += 2) if (Math.hypot(i.p[q] - x, i.p[q + 1] - y) < slack + i.w / 2) return n;
    } else { const b = boxOf(i), [lx, ly] = local(b, x, y); if (Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2) return n; }
  }
  return -1;
}
export function moveItem<T extends Item>(i: T, dx: number, dy: number): T {
  return isStroke(i) ? {...i, p: i.p.map((v, n) => v + (n % 2 ? dy : dx))} : {...i, x: (i as Cover).x + dx, y: (i as Cover).y + dy};
}
/** تكبير حول الوسط ثم دوران. */
export function shapeItem(i: Item, k: number, turn: number): Item {
  const b = boxOf(i), cx = b.x + b.w / 2, cy = b.y + b.h / 2, z = Math.min(8, Math.max(30 / Math.max(b.w, b.h), k));
  if (isStroke(i)) return {...i, p: dense(i.p.map((v, n) => n % 2 ? cy + (v - cy) * z : cx + (v - cx) * z))};
  const box = {x: cx - b.w * z / 2, y: cy - b.h * z / 2, w: b.w * z, h: b.h * z};
  if (i.k === 'cover') return {...i, ...box};
  const r = Math.round((b.r + turn) * 180 / Math.PI) * Math.PI / 180, snap = Math.round(r / (Math.PI / 2)) * Math.PI / 2;
  return {...i, ...box, r: Math.abs(r - snap) < .05 ? snap : r, ...(i.k === 'text' ? {size: i.size * z} : {})} as Item;
}
/** حافة مسطرة قريبة من بداية الخط: يعيد دالة تُلصق النقطة بالحافة. */
export function rulerEdge(items: Item[], x: number, y: number, pen: number): ((x: number, y: number) => [number, number]) | null {
  for (const i of items) if (i.k === 'fig' && i.f === 'ruler') {
    const [lx, ly] = local(i, x, y), off = Math.abs(ly) - i.h / 2;
    if (off > -i.h * .28 && off < 34 && Math.abs(lx) < i.w / 2 + 20) {
      const edge = Math.sign(ly || 1) * (i.h / 2 + pen / 2 + 1);
      return (px, py) => world(i, Math.min(i.w / 2, Math.max(-i.w / 2, local(i, px, py)[0])), edge);
    }
  }
  return null;
}

/** صورة الصفحة للحفظ. الأغطية لا تُطبع، فتظهر الإجابات لمن يراجع. */
export function pageImage(page: Page, book?: HTMLCanvasElement | null): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = PAPER_W; c.height = Math.round(page.h);
  const g = c.getContext('2d')!;
  drawPaper(g, page, book); drawItems(g, page, null);
  return c;
}

// ---------- الحفظ في ملف ----------
export const toBlob = (c: HTMLCanvasElement, type: string) => new Promise<Blob>((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('image')), type, .9));

/** ملف PDF بسيط: صورة JPEG في كل صفحة. */
export async function pagesPdf(shots: AsyncIterable<HTMLCanvasElement>): Promise<Blob> {
  const enc = new TextEncoder(), parts: BlobPart[] = [], at: number[] = [];
  let size = 0, next = 3;
  const kids: number[] = [];
  const add = (x: string | Uint8Array<ArrayBuffer>) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); size += b.length; };
  const obj = (n: number, body: () => void) => { at[n] = size; add(`${n} 0 obj\n`); body(); add('\nendobj\n'); };
  add('%PDF-1.4\n');
  for await (const c of shots) {
    const jpg = new Uint8Array(await (await toBlob(c, 'image/jpeg')).arrayBuffer());
    const w = 842, h = Math.round(842 * c.height / c.width), page = next, img = next + 1, draw = next + 2, ops = `q ${w} 0 0 ${h} 0 0 cm /I Do Q`;
    next += 3; kids.push(page);
    obj(page, () => add(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]/Resources<</XObject<</I ${img} 0 R>>>>/Contents ${draw} 0 R>>`));
    obj(img, () => { add(`<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>stream\n`); add(jpg); add('\nendstream'); });
    obj(draw, () => add(`<</Length ${ops.length}>>stream\n${ops}\nendstream`));
  }
  obj(1, () => add('<</Type/Catalog/Pages 2 0 R>>'));
  obj(2, () => add(`<</Type/Pages/Count ${kids.length}/Kids[${kids.map(k => `${k} 0 R`).join(' ')}]>>`));
  const xref = size;
  add(`xref\n0 ${next}\n0000000000 65535 f \n`);
  for (let i = 1; i < next; i++) add(`${String(at[i]).padStart(10, '0')} 00000 n \n`);
  add(`trailer<</Size ${next}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts, {type: 'application/pdf'});
}

// ---------- الحفظ على الجهاز ----------
function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('madar-boards', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('boards');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction('boards', mode), req = run(tx.objectStore('boards'));
      tx.oncomplete = () => { db.close(); resolve(req.result as T); };
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}
export const readBoard = async (key: string) => (await store<Board | undefined>('readonly', s => s.get(key))) ?? null;
export const saveBoard = (key: string, b: Board) => store<unknown>('readwrite', s => s.put(b, key));
