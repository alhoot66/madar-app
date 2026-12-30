'use client';
import {useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode} from 'react';
import type {PDFDocumentProxy} from 'pdfjs-dist';
import {readBook, recentBooks, rememberBook, saveBook} from '../../lib/books';
import {localRead, localWrite} from '../../lib/classroom';
import {
  boxOf, coverAt, dense, drawCover, drawItem, drawItems, drawPaper, drawStroke, erase, FIGURES, inkColor, inOrder, isGuide, isStroke, itemAt, loadPictures, local, moveItem, newPage, newText,
  pageImage, pagesPdf, PAPER_W, PAPERS, readPicture, rulerEdge, saveBoard, shapeItem, tidy, toBlob, world,
  type Board, type Cover, type Figure, type FigureKind, type Ink, type Item, type Page, type Paper, type Picture, type Stroke, type Text,
} from '../../lib/board';
import {riyadhClock} from '../../lib/riyadh';
import type {Theme} from '../../lib/theme';
import {openPdf} from './BookViewer';
import {BoardHub, Icon, type HubPlace, type Tool} from './BoardHub';
import {BoardRoom, Spotlight} from './BoardRoom';
import {clock, type LessonTimer} from './TimerTool';
import {lightBtn, mainBtn, MUTED, RED, type Tools} from './ui';
import {usePicker} from './usePicker';

const PEN = [5, 9, 16], MARK = [26, 40, 60], RUBBER = [22, 42, 75];
const MAX_PIXELS = 16_000_000; // حد مساحة الرسم في متصفح الآيفون
const TIMES = [1, 3, 5, 10, 15, 20];
type Panel = 'time' | 'book' | 'paper' | 'save' | 'add' | 'text' | null;
type View = {s: number; x: number; y: number};
type Live = {kind: 'draw'; stroke: Stroke; edge: ((x: number, y: number) => [number, number]) | null}
  | {kind: 'move' | 'size' | 'turn'; n: number; item: Item; x: number; y: number; before: Item[]}
  | {kind: 'rub'; x: number; y: number; before: Item[]} | {kind: 'cover'; cover: Cover} | {kind: 'pan'; x: number; y: number; view: View};
type BookItem = {key: string; name: string};
const HOME: View = {s: 1, x: 0, y: 0};

/** سبورة ملء الشاشة. الأدوات كلها في زر واحد يدور حوله القلم والألوان (BoardHub)، وأدوات الحصة في شريط أسفل الشاشة. */
export function BoardScreen({t, girls, boardKey, start, title, bookKey, timer, tools, render, onClose}: {
  t: Theme; girls: boolean; boardKey: string; start: Board | null; title: string; bookKey: string; timer: LessonTimer; tools: Tools | null; render: (id: string, tools: Tools) => ReactNode; onClose: () => void;
}) {
  const root = useRef<HTMLDivElement>(null), base = useRef<HTMLCanvasElement>(null), top = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({w: 0, h: 0});
  const [board, setBoard] = useState<Board | null>(start);
  const latest = useRef(board);
  const [tool, setTool] = useState<Tool>('pen');
  const [ink, setInk] = useState<Ink>('ink');
  const [thick, setThick] = useState(0);
  const [hubOpen, setHubOpen] = useState(true);
  const [place, setPlace] = useState<HubPlace>(() => localRead<HubPlace>('madar_board_hub') ?? {side: 'right', y: .42});
  const [view, setView] = useState<View>(HOME);
  const [panel, setPanel] = useState<Panel>(null);
  const [calling, setCalling] = useState(false);
  const [busy, setBusy] = useState(false); // اليد تكتب الآن: الأدوات تخفت ولا تعترض
  const [replay, setReplay] = useState(false);
  const [notice, setNotice] = useState('');
  const [room, setRoom] = useState(false);
  const [spot, setSpot] = useState(false);
  const [sel, setSel] = useState<number | null>(null); // العنصر المحدد في الصفحة
  const [words, setWords] = useState('');
  const [asking, setAsking] = useState(false);
  const [books, setBooks] = useState<BookItem[]>([]);
  const [tick, redraw] = useState(0);
  const history = useRef(new Map<string, {past: Item[][]; future: Item[][]}>());
  const docs = useRef(new Map<string, PDFDocumentProxy>()), shots = useRef(new Map<string, HTMLCanvasElement>());
  const live = useRef<Live | null>(null), fingers = useRef(new Map<number, {x: number; y: number}>()), pinch = useRef<{d: number; cx: number; cy: number; view: View} | null>(null);
  const penAt = useRef(0), dirty = useRef(false);

  const page = board?.pages[board.at] ?? null;
  const fit = page && size.w ? Math.min(size.w / PAPER_W, size.h / page.h) : 1;

  // ---------- الحالة والحفظ ----------
  const change = useCallback((fn: (b: Board) => Board) => {
    if (!latest.current) return;
    latest.current = fn(latest.current); dirty.current = true;
    setBoard(latest.current);
  }, []);
  const save = useCallback(async () => {
    if (!dirty.current || !latest.current) return;
    dirty.current = false;
    try { await saveBoard(boardKey, {...latest.current, saved: Date.now()}); }
    catch { dirty.current = true; setNotice('تعذر حفظ السبورة على هذا الجهاز. احفظها ملفًا قبل الخروج.'); }
  }, [boardKey]);
  useEffect(() => { const id = setTimeout(save, 700); return () => clearTimeout(id); }, [board, save]);
  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden') save(); };
    document.addEventListener('visibilitychange', hide); window.addEventListener('pagehide', save);
    return () => { document.removeEventListener('visibilitychange', hide); window.removeEventListener('pagehide', save); };
  }, [save]);
  useEffect(() => { if (!notice) return; const id = setTimeout(() => setNotice(''), 6000); return () => clearTimeout(id); }, [notice]);
  useEffect(() => { const d = docs.current; return () => { d.forEach(x => x.destroy()); d.clear(); }; }, []);

  const swap = useCallback((items: Item[]) => change(b => ({...b, pages: b.pages.map((p, i) => i === b.at ? {...p, items} : p)})), [change]);
  /** تعديل قابل للتراجع. */
  const commit = useCallback((items: Item[], before?: Item[]) => {
    const b = latest.current; if (!b) return;
    const p = b.pages[b.at], h = history.current.get(p.id) ?? {past: [], future: []};
    history.current.set(p.id, {past: [...h.past.slice(-60), before ?? p.items], future: []});
    swap(items);
  }, [swap]);
  function step(back: boolean) {
    const h = page && history.current.get(page.id); if (!h || !page) return;
    const from = back ? h.past : h.future, items = from.pop(); if (!items) return;
    (back ? h.future : h.past).push(page.items); setSel(null); swap(items);
  }
  const hist = page ? history.current.get(page.id) : undefined;

  useEffect(() => { setSel(null); }, [page?.id, tool]);
  useEffect(() => { if (!page) return; let on = true; loadPictures(page).then(n => { if (on && n) redraw(x => x + 1); }); return () => { on = false; }; }, [page]);

  // ---------- المقاس ----------
  useEffect(() => {
    if (!root.current) return;
    const watch = new ResizeObserver(([e]) => {
      const w = Math.floor(e.contentRect.width), h = Math.floor(e.contentRect.height);
      if (!w || !h) return;
      setSize({w, h}); setView(HOME);
      const ph = Math.round(PAPER_W * h / w);
      if (!latest.current) { latest.current = {pages: [newPage(ph)], at: 0, saved: 0}; setBoard(latest.current); }
      // الصفحات الفارغة تأخذ مقاس الشاشة الجديد (مثل بعد ملء الشاشة).
      else if (latest.current.pages.some(p => !p.items.length && p.h !== ph)) {
        latest.current = {...latest.current, pages: latest.current.pages.map(p => p.items.length ? p : {...p, h: ph})}; setBoard(latest.current);
      }
    });
    watch.observe(root.current);
    return () => watch.disconnect();
  }, []);

  // ---------- الكتاب ----------
  const bookShot = useCallback(async (b: {key: string; page: number}): Promise<HTMLCanvasElement | null> => {
    const id = `${b.key}#${b.page}`, had = shots.current.get(id);
    if (had) return had;
    let doc = docs.current.get(b.key);
    if (!doc) {
      const file = await readBook(b.key); if (!file) return null;
      doc = await openPdf(file.file); docs.current.set(b.key, doc);
    }
    const p = await doc.getPage(Math.min(b.page, doc.numPages)), one = p.getViewport({scale: 1});
    const v = p.getViewport({scale: 2400 / Math.max(one.width, one.height)}), c = document.createElement('canvas');
    c.width = Math.floor(v.width); c.height = Math.floor(v.height);
    await p.render({canvasContext: c.getContext('2d')!, viewport: v}).promise;
    if (shots.current.size > 4) shots.current.delete(shots.current.keys().next().value!);
    shots.current.set(id, c);
    return c;
  }, []);
  const shot = page?.book ? shots.current.get(`${page.book.key}#${page.book.page}`) ?? null : null;
  useEffect(() => {
    if (!page?.book || shot) return;
    let on = true;
    bookShot(page.book).then(c => { if (!on) return; if (c) redraw(n => n + 1); else setNotice('ملف الكتاب لم يعد محفوظًا على هذا الجهاز.'); }).catch(() => { if (on) setNotice('تعذر عرض صفحة الكتاب.'); });
    return () => { on = false; };
  }, [page?.book, shot, bookShot]);

  async function openBooks() {
    setPanel(panel === 'book' ? null : 'book');
    const list: BookItem[] = [];
    try {
      const main = await readBook(bookKey); if (main) list.push({key: bookKey, name: main.name});
      const owner = `${bookKey.split('|')[0]}|`;
      for (const r of recentBooks()) if (r.key.startsWith(owner) && r.key !== bookKey && await readBook(r.key)) list.push({key: r.key, name: r.name});
    } catch { /* القائمة فارغة، ويمكن إضافة ملف */ }
    setBooks(list);
  }
  const lastPage = (key: string) => Math.max(1, localRead<number>(`madar_book_page_${key}`) ?? 1);
  function showBook(key: string, n: number) {
    const max = docs.current.get(key)?.numPages ?? Infinity, at = Math.min(Math.max(1, Math.round(n) || 1), max);
    localWrite(`madar_book_page_${key}`, at);
    change(b => {
      const had = b.pages.findIndex(p => p.book?.key === key && p.book.page === at);
      if (had >= 0) return {...b, at: had};
      const cur = b.pages[b.at], fresh: Page = {...newPage(Math.round(PAPER_W * size.h / size.w)), book: {key, page: at}};
      if (!cur.items.length) return {...b, pages: b.pages.map((p, i) => i === b.at ? fresh : p)};
      return {...b, pages: [...b.pages.slice(0, b.at + 1), fresh, ...b.pages.slice(b.at + 1)], at: b.at + 1};
    });
    setView(HOME); setPanel(null); if (tool === 'hand') setTool('pen');
  }
  async function addBook(file?: File) {
    if (!file) return;
    const name = file.name.replace(/\.pdf$/i, '');
    try {
      const doc = await openPdf(file);
      // كتاب المادة المحفوظ لا يُستبدل: الملف الجديد يُضاف بجانبه.
      const key = await readBook(bookKey).catch(() => null) ? `${bookKey.split('|')[0]}|local|board-${crypto.randomUUID()}` : bookKey;
      docs.current.set(key, doc);
      try { await saveBook(key, {name, file}); if (key !== bookKey) rememberBook({key, name, openedAt: Date.now()}); }
      catch { setNotice('الكتاب مفتوح الآن، لكن مساحة الجهاز لا تكفي لحفظه.'); }
      showBook(key, 1);
    } catch { setNotice('هذا الملف لا يُفتح. اختر ملفًا بصيغة PDF.'); }
  }

  // ---------- الرسم ----------
  const ox = page ? (size.w - PAPER_W * fit) / 2 : 0, oy = page ? (size.h - page.h * fit) / 2 : 0;
  const grow = Math.max(1, .55 / (fit || 1)); // على الجوال الورقة صغيرة، فنزيد السماكة لتبقى واضحة
  const ratio = typeof window === 'undefined' ? 1 : Math.min(window.devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / Math.max(1, size.w * size.h)));
  const aim = useCallback((c: HTMLCanvasElement | null, wipe: string | null) => {
    if (!c || !size.w) return null;
    const w = Math.round(size.w * ratio), h = Math.round(size.h * ratio);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (wipe) { g.fillStyle = wipe; g.fillRect(0, 0, w, h); } else g.clearRect(0, 0, w, h);
    const k = fit * view.s * ratio;
    g.setTransform(k, 0, 0, k, (ox * view.s + view.x) * ratio, (oy * view.s + view.y) * ratio);
    return g;
  }, [size, ratio, fit, view, ox, oy]);

  useEffect(() => {
    if (!page || replay) return;
    const id = requestAnimationFrame(() => {
      const g = aim(base.current, '#e3ebee'); if (!g) return;
      drawPaper(g, page, shot); drawItems(g, page, t.primary);
    });
    return () => cancelAnimationFrame(id);
  }, [page, shot, aim, replay, tick, t.primary]);

  // «إعادة الشرح»: تُكتب الصفحة من جديد أمام الطلاب بترتيب الكتابة.
  useEffect(() => {
    if (!replay || !page) return;
    const steps = inOrder(page.items.filter(i => !isGuide(i))).map(x => x.i);
    const count = (i: Item) => isStroke(i) ? i.p.length / 2 : 40;
    const all = steps.reduce((n, i) => n + count(i), 0), speed = Math.max(170, all / 25), from = performance.now();
    let id = 0;
    const frame = (now: number) => {
      const g = aim(base.current, '#e3ebee');
      let left = (now - from) / 1000 * speed;
      if (g) {
        drawPaper(g, page, shot);
        for (const i of steps) {
          if (left <= 0) break;
          drawItem(g, i, page.paper, t.primary, Math.ceil(left));
          left -= count(i);
        }
      }
      if ((now - from) / 1000 * speed >= all) setReplay(false); else id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [replay]); // eslint-disable-line react-hooks/exhaustive-deps -- تعمل على الصفحة كما كانت عند الضغط

  const at = (e: {clientX: number; clientY: number}) => {
    const r = base.current!.getBoundingClientRect(), k = fit * view.s;
    return {x: (e.clientX - r.left - ox * view.s - view.x) / k, y: (e.clientY - r.top - oy * view.s - view.y) / k};
  };
  /** لا يخرج المعلم بالورقة من الشاشة. */
  const hold = (v: View): View => v.s <= 1.02 ? HOME : {s: v.s, x: Math.min(0, Math.max(size.w * (1 - v.s), v.x)), y: Math.min(0, Math.max(size.h * (1 - v.s), v.y))};
  const zoomAt = (from: View, s: number, cx: number, cy: number, nx = cx, ny = cy) => { const k = Math.min(4, Math.max(1, s)); return hold({s: k, x: nx - (cx - from.x) * k / from.s, y: ny - (cy - from.y) * k / from.s}); };

  function preview() {
    const g = aim(top.current, null), l = live.current; if (!g || !page) return;
    const chosen = sel === null ? null : page.items[sel];
    if (chosen) drawFrame(g, chosen);
    if (l?.kind === 'draw') drawStroke(g, l.stroke, page.paper);
    if (l?.kind === 'cover') drawCover(g, l.cover, t.primary);
    if (l?.kind === 'rub') { g.beginPath(); g.arc(l.x, l.y, RUBBER[thick] * grow, 0, 7); g.lineWidth = 2; g.fillStyle = 'rgba(120,140,150,.25)'; g.strokeStyle = '#7b8d98'; g.fill(); g.stroke(); }
  }
  const handle = 22 * Math.max(1, .6 / (fit * view.s)); // نصف قطر مقبض التحديد بوحدات الورقة
  const knobs = (i: Item) => { const b = boxOf(i); return {size: world(b, b.w / 2 + 14, b.h / 2 + 14), turn: isStroke(i) || i.k === 'cover' ? null : world(b, 0, -b.h / 2 - handle * 2.4)}; };
  function drawFrame(g: CanvasRenderingContext2D, i: Item) {
    const b = boxOf(i), k = knobs(i);
    g.save(); g.strokeStyle = g.fillStyle = '#1668c7'; g.lineWidth = 3;
    g.save(); g.translate(b.x + b.w / 2, b.y + b.h / 2); g.rotate(b.r); g.setLineDash([12, 9]); g.strokeRect(-b.w / 2 - 8, -b.h / 2 - 8, b.w + 16, b.h + 16);
    g.setLineDash([]); if (k.turn) { g.beginPath(); g.moveTo(0, -b.h / 2 - 8); g.lineTo(0, -b.h / 2 - handle * 2.4); g.stroke(); } g.restore();
    for (const [p, mark] of [[k.size, '⤡'], [k.turn, '↻']] as const) if (p) {
      g.beginPath(); g.arc(p[0], p[1], handle, 0, 7); g.fillStyle = '#1668c7'; g.fill(); g.lineWidth = 4; g.strokeStyle = 'white'; g.stroke();
      g.fillStyle = 'white'; g.font = `700 ${handle * 1.2}px system-ui, Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(mark, p[0], p[1]);
    }
    g.restore();
  }
  useEffect(() => { preview(); }, [sel, page, view, size]); // eslint-disable-line react-hooks/exhaustive-deps -- إطار التحديد يتبع العنصر
  /** يبدأ تحريك عنصر أو تكبيره أو تدويره. */
  function grab(kind: 'move' | 'size' | 'turn', n: number, p: {x: number; y: number}) {
    live.current = {kind, n, item: page!.items[n], x: p.x, y: p.y, before: page!.items};
    setSel(n); setBusy(true);
  }
  /** يضيف عنصرًا في وسط ما يراه المعلم، جاهزًا للتحريك. */
  function placeItem(make: (cx: number, cy: number) => Item) {
    if (!page) return;
    const c = {x: (size.w / 2 - ox * view.s - view.x) / (fit * view.s), y: (size.h * .42 - oy * view.s - view.y) / (fit * view.s)};
    const n = page.items.length;
    commit([...page.items, make(c.x, c.y)]); setPanel(null); setTool('select');
    setTimeout(() => setSel(n)); // بعد أن يمسح تغيير الأداة التحديد السابق
  }
  const addFigure = (f: FigureKind) => placeItem((cx, cy) => {
    const b = FIGURES[f], k = Math.min(1, PAPER_W * .92 / b.w, page!.h * .8 / b.h), w = b.w * k, h = b.h * k;
    return {k: 'fig', f, x: cx - w / 2, y: cy - h / 2, w, h, r: 0} satisfies Figure;
  });
  async function addPicture(file?: Blob | null) {
    if (!file) return;
    try {
      const m = await readPicture(file), k = Math.min(PAPER_W * .55 / m.w, page!.h * .6 / m.h), w = m.w * k, h = m.h * k;
      placeItem((cx, cy) => ({k: 'image', src: m.src, x: cx - w / 2, y: cy - h / 2, w, h, r: 0} satisfies Picture));
    } catch { setNotice('هذه الصورة لا تُفتح. اختر صورة أخرى.'); }
  }
  function addText() {
    const text = words.trim(); if (!text || !page) return;
    const old = sel === null ? null : page.items[sel];
    if (old?.k === 'text') { commit(page.items.map((x, i) => i === sel ? newText(text, old.c, old.size, old.x + old.w / 2, old.y + old.h / 2, old.r) : x)); setPanel(null); }
    else placeItem((cx, cy) => newText(text, ink, 56 * grow, cx, cy) satisfies Text);
    setWords('');
  }

  function cancel() {
    const l = live.current;
    if (l && 'before' in l) swap(l.before);
    live.current = null; setBusy(false); preview();
  }

  function down(e: React.PointerEvent) {
    if (!page || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (replay) { setReplay(false); return; }
    if (e.pointerType === 'pen') penAt.current = Date.now();
    // القلم يكتب الآن: راحة اليد على الشاشة لا تكتب.
    else if (e.pointerType === 'touch' && Date.now() - penAt.current < 1500) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, {x: e.clientX, y: e.clientY});
    setPanel(null); setAsking(false);
    if (fingers.current.size === 2) {
      cancel();
      const [a, b] = [...fingers.current.values()];
      pinch.current = {d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, view};
      return;
    }
    if (fingers.current.size > 2) return;
    const spotAt = at(e), slack = 14 / (fit * view.s);
    const chosen = sel === null ? null : page.items[sel];
    if (chosen && sel !== null) {
      const k = knobs(chosen), near = (q: [number, number] | null) => !!q && Math.hypot(q[0] - spotAt.x, q[1] - spotAt.y) < handle * 1.5;
      if (near(k.turn)) { grab('turn', sel, spotAt); return; }
      if (near(k.size)) { grab('size', sel, spotAt); return; }
    }
    if (tool === 'select') {
      const n = itemAt(page.items, spotAt.x, spotAt.y, slack);
      if (n < 0) setSel(null); else grab('move', n, spotAt);
      setHubOpen(false); return;
    }
    // المسطرة والمنقلة تُمسكان من وسطهما بأي أداة، والكتابة عند الحافة تبقى كتابة.
    if (tool !== 'hand' && tool !== 'rubber') {
      const n = page.items.findLastIndex(i => { if (!isGuide(i)) return false; const [lx, ly] = local(i, spotAt.x, spotAt.y); return Math.abs(lx) < i.w / 2 && Math.abs(ly) < i.h * (i.f === 'ruler' ? .22 : .5) && (i.f === 'ruler' || Math.hypot(lx, ly - i.h * .4) < i.w * .5); });
      if (n >= 0) { grab('move', n, spotAt); return; }
    }
    if (sel !== null) setSel(null);
    const p = spotAt, c = coverAt(page.items, p.x, p.y), cover = page.items[c] as Cover | undefined;
    if (tool !== 'hand' && cover && (!cover.open || tool === 'cover')) {
      if (tool === 'rubber') commit(page.items.filter((_, i) => i !== c));
      else commit(page.items.map((x, i) => i === c ? {...cover, open: !cover.open} : x));
      return;
    }
    setBusy(true); if (tool !== 'hand') setHubOpen(false);
    if (tool === 'hand') live.current = {kind: 'pan', x: e.clientX, y: e.clientY, view};
    else if (tool === 'rubber') { live.current = {kind: 'rub', x: p.x, y: p.y, before: page.items}; rub(p.x, p.y, p.x, p.y); }
    else if (tool === 'cover') live.current = {kind: 'cover', cover: {k: 'cover', x: p.x, y: p.y, w: 0, h: 0, open: false}};
    else {
      const w = (tool === 'mark' ? MARK : PEN)[thick] * grow, edge = rulerEdge(page.items, p.x, p.y, w);
      live.current = {kind: 'draw', edge, stroke: {k: tool === 'mark' ? 'mark' : 'pen', c: ink, w, p: edge ? edge(p.x, p.y) : [p.x, p.y]}};
    }
    preview();
  }
  function rub(ax: number, ay: number, bx: number, by: number) {
    const b = latest.current; if (!b) return;
    const items = b.pages[b.at].items, next = erase(items, ax, ay, bx, by, RUBBER[thick] * grow);
    if (next !== items) swap(next);
  }
  const corner = useRef({x: 0, y: 0});
  function move(e: React.PointerEvent) {
    if (e.pointerType === 'pen') penAt.current = Date.now();
    if (!fingers.current.has(e.pointerId)) return;
    fingers.current.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (pinch.current) {
      if (fingers.current.size < 2) return;
      const [a, b] = [...fingers.current.values()], q = pinch.current;
      setView(zoomAt(q.view, q.view.s * Math.hypot(a.x - b.x, a.y - b.y) / q.d, q.cx, q.cy, (a.x + b.x) / 2, (a.y + b.y) / 2));
      return;
    }
    const l = live.current; if (!l) return;
    if (l.kind === 'pan') { setView(hold({s: l.view.s, x: l.view.x + e.clientX - l.x, y: l.view.y + e.clientY - l.y})); return; }
    const p = at(e);
    if (l.kind === 'move' || l.kind === 'size' || l.kind === 'turn') {
      const b = boxOf(l.item), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const next = l.kind === 'move' ? moveItem(l.item, p.x - l.x, p.y - l.y)
        : l.kind === 'size' ? shapeItem(l.item, Math.hypot(p.x - cx, p.y - cy) / (Math.hypot(l.x - cx, l.y - cy) || 1), 0)
        : shapeItem(l.item, 1, Math.atan2(p.y - cy, p.x - cx) - Math.atan2(l.y - cy, l.x - cx));
      swap(l.before.map((x, i) => i === l.n ? next : x));
      return;
    }
    if (l.kind === 'draw' && l.edge) l.stroke.p = [...l.stroke.p.slice(0, 2), ...l.edge(p.x, p.y)];
    else if (l.kind === 'draw') {
      const list = e.nativeEvent.getCoalescedEvents?.() ?? [], s = l.stroke.p;
      for (const q of list.length ? list : [e.nativeEvent]) { const z = at(q); if (Math.hypot(z.x - s[s.length - 2], z.y - s[s.length - 1]) > 1.2) s.push(z.x, z.y); }
    } else if (l.kind === 'rub') { rub(l.x, l.y, p.x, p.y); l.x = p.x; l.y = p.y; }
    else if (l.kind === 'cover') {
      if (!l.cover.w && !l.cover.h) corner.current = {x: l.cover.x, y: l.cover.y};
      const o = corner.current;
      Object.assign(l.cover, {x: Math.min(o.x, p.x), y: Math.min(o.y, p.y), w: Math.abs(p.x - o.x) || .1, h: Math.abs(p.y - o.y) || .1});
    }
    preview();
  }
  function up(e: React.PointerEvent) {
    fingers.current.delete(e.pointerId);
    if (pinch.current) { if (!fingers.current.size) pinch.current = null; return; }
    const l = live.current; if (!l || !page) return;
    if (e.type === 'pointercancel') { cancel(); return; }
    live.current = null; setBusy(false);
    if (l.kind === 'draw') commit([...page.items, {...l.stroke, p: tool === 'shape' && !l.edge ? tidy(l.stroke.p) : dense(l.stroke.p)}]);
    if (l.kind === 'cover' && l.cover.w > 20 && l.cover.h > 14) commit([...page.items, l.cover]);
    if ('before' in l) { const now = latest.current!.pages[latest.current!.at].items; if (now !== l.before) commit(now, l.before); }
    preview();
  }

  function go(n: number) {
    const b = latest.current; if (!b || busy) return;
    setReplay(false); setView(HOME); setPanel(null); if (tool === 'hand') setTool('pen'); live.current = null; preview();
    if (n >= b.pages.length) change(x => ({...x, pages: [...x.pages, newPage(Math.round(PAPER_W * size.h / size.w), x.pages[x.at].paper)], at: x.pages.length}));
    else change(x => ({...x, at: Math.max(0, n)}));
  }
  function setPaper(paper: Paper) { change(b => ({...b, pages: b.pages.map((p, i) => i === b.at ? {...p, paper} : p)})); }
  function fresh() { history.current.clear(); setView(HOME); change(() => ({pages: [newPage(Math.round(PAPER_W * size.h / size.w))], at: 0, saved: 0})); setPanel(null); setAsking(false); }

  useEffect(() => { if (panel) setHubOpen(false); }, [panel]);

  // ---------- الحفظ ملفًا ----------
  async function give(blob: Blob, ext: string) {
    const file = new File([blob], `${['سبورة', title.replace(/\s*[\\/:*?"<>|]+\s*/g, ' '), riyadhClock().day].filter(Boolean).join(' ')}.${ext}`, {type: blob.type});
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({files: [file]})) {
      try { await navigator.share({files: [file]}); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  }
  const picture = async (p: Page) => (await loadPictures(p), pageImage)(p, p.book ? await bookShot(p.book).catch(() => null) : null);
  async function exportPdf() {
    setPanel(null); setNotice('جارٍ تجهيز الملف...');
    const pages = board!.pages.filter(p => p.items.length || p.book);
    async function* all() { for (const p of pages.length ? pages : board!.pages) yield await picture(p); }
    try { await give(await pagesPdf(all()), 'pdf'); setNotice(''); } catch { setNotice('تعذر حفظ الملف.'); }
  }
  async function exportPng() {
    setPanel(null);
    try { await give(await toBlob(await picture(page!), 'image/png'), 'png'); } catch { setNotice('تعذر حفظ الصورة.'); }
  }

  async function leave() { await save(); onClose(); }
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = e => {
    if ((e.target as HTMLElement).closest('input,textarea,select')) return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); step(!e.shiftKey); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && sel !== null) drop();
    else if (e.key === 'ArrowLeft' || e.key === 'PageDown') { if (board!.at < board!.pages.length - 1) go(board!.at + 1); }
    else if (e.key === 'ArrowRight' || e.key === 'PageUp') go(board!.at - 1);
    else if (e.key === 'Escape') { setPanel(null); setCalling(false); setSpot(false); setSel(null); }
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);
  function drop() { if (page && sel !== null) { const n = sel; setSel(null); commit(page.items.filter((_, i) => i !== n)); } }
  function copy() { if (page && sel !== null && page.items[sel]) { const n = page.items.length; commit([...page.items, moveItem(page.items[sel], 40, 40)]); setSel(n); } }
  // لصق صورة منسوخة مباشرة على السبورة.
  const paste = useRef<(e: ClipboardEvent) => void>(() => {});
  paste.current = e => { const f = [...(e.clipboardData?.files ?? [])].find(x => x.type.startsWith('image/')); if (f) { e.preventDefault(); addPicture(f); } };
  useEffect(() => { const f = (e: ClipboardEvent) => paste.current(e); window.addEventListener('paste', f); return () => window.removeEventListener('paste', f); }, []);
  // الآيفون والآيباد: يمنع التحديد والتمرير أثناء الكتابة.
  useEffect(() => { const c = top.current, stop = (e: TouchEvent) => e.preventDefault(); c?.addEventListener('touchstart', stop, {passive: false}); return () => c?.removeEventListener('touchstart', stop); }, []);

  const u = Math.round(Math.min(92, Math.max(56, Math.min(size.w, size.h) * .085)));
  const slim = size.w < 480; // جوال: الأدوات في سطر كامل تحت الصفحات
  const quiet: CSSProperties = {opacity: busy || replay ? .18 : 1, pointerEvents: busy || replay ? 'none' : 'auto', transition: 'opacity .2s'};
  const float: CSSProperties = {background: 'rgba(255,255,255,.96)', borderRadius: 22, boxShadow: '0 6px 26px rgba(9,40,50,.2)', border: `1.5px solid ${t.accent}`};
  const bar = (id: string, icon: ReactNode, label: string, press: () => void, on = false) => (
    <button key={id} type="button" aria-pressed={on} onClick={press} style={{...(slim ? {flex: '1 1 0', minWidth: 0} : {flex: 'none', width: Math.max(62, u * 1.08)}), height: u, border: 0, borderRadius: 16, background: on ? t.primary : 'transparent', color: on ? 'white' : t.primaryDark, fontFamily: 'inherit', fontWeight: 700, fontSize: slim ? 11 : Math.max(12, u * .19), whiteSpace: 'nowrap', cursor: 'pointer', display: 'grid', placeItems: 'center', alignContent: 'center', gap: 3, padding: 0}}>
      <span style={{width: u * .38, height: u * .38}}>{icon}</span>{label}
    </button>
  );
  const round: CSSProperties = {flex: 'none', height: u * .72, minWidth: u * .72, borderRadius: 999, border: `2px solid ${t.accent}`, background: 'white', color: t.primaryDark, fontFamily: 'inherit', fontWeight: 800, fontSize: u * .3, cursor: 'pointer', padding: 0, display: 'grid', placeItems: 'center'};
  const at0 = board?.at ?? 0, count = board?.pages.length ?? 1;
  // الصفحات كواكب على خط واحد: خمس ظاهرة حول الصفحة المفتوحة.
  const first = Math.max(0, Math.min(at0 - 2, count - 5)), shown = Array.from({length: Math.min(5, count)}, (_, i) => first + i);

  return (
    <div ref={root} dir="rtl" className="madar-board" style={{position: 'fixed', inset: 0, zIndex: 60, background: '#e3ebee', overflow: 'hidden', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', color: '#1b2733'} as CSSProperties}>
      <style>{`.madar-board input, .madar-board textarea { user-select: text; -webkit-user-select: text; }`}</style>
      <canvas ref={base} style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}}/>
      <canvas ref={top} role="img" aria-label="سبورة الكتابة" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onWheel={e => { if (e.ctrlKey || view.s > 1) setView(v => e.ctrlKey ? zoomAt(v, v.s * Math.exp(-e.deltaY / 300), e.clientX, e.clientY) : hold({...v, x: v.x - e.deltaX, y: v.y - e.deltaY})); }}
        style={{position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none', cursor: tool === 'hand' ? 'grab' : tool === 'select' ? 'default' : 'crosshair'}}/>

      {/* أعلى الشاشة: الخروج، والتكبير، وصفحة الكتاب */}
      <div style={{position: 'absolute', top: 'calc(12px + env(safe-area-inset-top, 0px))', left: 12, right: 12, display: 'flex', flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, pointerEvents: 'none'}}>
        <button type="button" onClick={leave} style={{...float, ...quiet, minHeight: 50, padding: '0 20px', fontFamily: 'inherit', fontSize: 16, fontWeight: 700, color: t.primaryDark, cursor: 'pointer'}}>إنهاء</button>
        {page?.book && <div style={{...float, ...quiet, display: 'flex', alignItems: 'center', gap: 8, padding: 5}}>
          <button type="button" aria-label="صفحة الكتاب السابقة" disabled={page.book.page <= 1} onClick={() => showBook(page.book!.key, page.book!.page - 1)} style={{...lightBtn(t), fontSize: 20}}>‹</button>
          <b style={{whiteSpace: 'nowrap'}}>الكتاب ص {page.book.page}</b>
          <button type="button" aria-label="صفحة الكتاب التالية" disabled={page.book.page >= (docs.current.get(page.book.key)?.numPages ?? Infinity)} onClick={() => showBook(page.book!.key, page.book!.page + 1)} style={{...lightBtn(t), fontSize: 20}}>›</button>
        </div>}
        <div style={{...float, ...quiet, display: 'flex', alignItems: 'center', gap: 4, padding: 5}}>
          <button type="button" onClick={() => setView(v => zoomAt(v, v.s + .5, size.w / 2, size.h / 3))} style={{...lightBtn(t), display: 'flex', alignItems: 'center', gap: 6}}><span style={{width: 24, height: 24}}>{Icon.zoom}</span>تكبير</button>
          {view.s > 1 && <>
            <button type="button" aria-label="تصغير" onClick={() => { if (view.s - .5 <= 1 && tool === 'hand') setTool('pen'); setView(v => zoomAt(v, v.s - .5, size.w / 2, size.h / 3)); }} style={{...lightBtn(t), fontSize: 22}}>−</button>
            <button type="button" aria-pressed={tool === 'hand'} onClick={() => setTool(tool === 'hand' ? 'pen' : 'hand')} style={lightBtn(t, tool === 'hand')}>تحريك</button>
          </>}
        </div>
      </div>

      {size.w > 0 && <BoardHub t={t} u={u} size={size} place={place} setPlace={p => { setPlace(p); localWrite('madar_board_hub', p); }} open={hubOpen} setOpen={setHubOpen} quiet={quiet}
        tool={tool} setTool={setTool} ink={ink} setInk={setInk} thick={thick} setThick={setThick} color={inkColor(ink, page?.paper ?? 'plain')} paper={page?.paper ?? 'plain'}
        undo={hist?.past.length ? () => step(true) : null} redo={hist?.future.length ? () => step(false) : null} clear={page?.items.length ? () => commit([]) : null}
        timer={timer.running || timer.done ? {text: timer.done ? 'انتهى الوقت' : clock(timer.left), part: timer.left / (timer.minutes * 60), hot: timer.done || timer.left <= 10} : null}
        onTimer={() => { if (timer.done) timer.set(timer.minutes); else setPanel('time'); }}/>}

      {/* أسفل الشاشة: الصفحات وأدوات الحصة */}
      <div style={{position: 'absolute', bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))', left: 8, right: 8, zIndex: 3, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', justifyItems: 'center', gap: 10, pointerEvents: 'none'}}>
        {notice && <div role="status" style={{...float, padding: '12px 18px', fontWeight: 700, lineHeight: 1.6}}>{notice}</div>}
        {panel && <div style={{...float, ...quiet, padding: 16, width: 'min(520px, 100%)', boxSizing: 'border-box', maxHeight: '55vh', overflow: 'auto'}}>
          {panel === 'time' && <>
            <b style={{fontSize: 18}}>كم دقيقة؟</b>
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 8, marginTop: 12}}>{TIMES.map(m => <button key={m} type="button" onClick={() => { timer.begin(m); setPanel(null); }} style={{...lightBtn(t), minHeight: 58, padding: 0, fontSize: 21}}>{m}</button>)}</div>
            {timer.running && <button type="button" onClick={() => { timer.set(timer.minutes); setPanel(null); }} style={{...lightBtn(t), color: RED, width: '100%', marginTop: 10}}>إيقاف المؤقت</button>}
          </>}
          {panel === 'add' && <>
            <b style={{fontSize: 18}}>إضافة إلى السبورة</b>
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginTop: 12}}>
              <label style={{...lightBtn(t), minHeight: 56, display: 'grid', placeItems: 'center', position: 'relative', background: t.soft}}>صورة من الجهاز
                <input type="file" accept="image/*" onChange={e => { addPicture(e.target.files?.[0]); e.target.value = ''; }} style={{position: 'absolute', width: 1, height: 1, opacity: 0}}/>
              </label>
              <button type="button" onClick={() => { setSel(null); setWords(''); setPanel('text'); }} style={{...lightBtn(t), minHeight: 56, background: t.soft}}>نص مكتوب</button>
              {(Object.keys(FIGURES) as FigureKind[]).map(f => <button key={f} type="button" onClick={() => addFigure(f)} style={{...lightBtn(t), minHeight: 56}}>{FIGURES[f].label}</button>)}
            </div>
            <small style={{display: 'block', marginTop: 10, color: MUTED, lineHeight: 1.7}}>القلم عند حافة المسطرة يرسم خطًا مستقيمًا. والمسطرة والمنقلة لا تظهران في الملف المحفوظ.</small>
          </>}
          {panel === 'text' && <form onSubmit={e => { e.preventDefault(); addText(); }}>
            <label htmlFor="board-text" style={{fontWeight: 700, fontSize: 18}}>النص</label>
            <textarea id="board-text" autoFocus rows={3} maxLength={400} value={words} onChange={e => setWords(e.target.value)} style={{display: 'block', width: '100%', boxSizing: 'border-box', margin: '10px 0', padding: 12, borderRadius: 12, border: '1.5px solid #b9cbd8', fontFamily: 'inherit', fontSize: 20, resize: 'vertical'}}/>
            <button type="submit" disabled={!words.trim()} style={mainBtn(t, !words.trim())}>وضعه على السبورة</button>
          </form>}
          {panel === 'book' && <>
            <b style={{fontSize: 18}}>{girls ? 'اشرحي' : 'اشرح'} فوق صفحة الكتاب</b>
            {books.map(b => <form key={b.key} onSubmit={e => { e.preventDefault(); showBook(b.key, Number(new FormData(e.currentTarget).get('n'))); }} style={{display: 'flex', alignItems: 'center', gap: 8, marginTop: 12}}>
              <span style={{flex: 1, minWidth: 0, overflowWrap: 'anywhere', fontWeight: 700}}>{b.name}</span>
              <label style={{display: 'flex', alignItems: 'center', gap: 6}}>صفحة <input name="n" inputMode="numeric" defaultValue={lastPage(b.key)} onFocus={e => e.target.select()} style={{width: 60, minHeight: 46, boxSizing: 'border-box', textAlign: 'center', borderRadius: 12, border: '1.5px solid #b9cbd8', fontFamily: 'inherit', fontSize: 17}}/></label>
              <button type="submit" style={lightBtn(t, true)}>فتح</button>
            </form>)}
            <label style={{...(books.length ? lightBtn(t) : mainBtn(t)), display: 'grid', placeItems: 'center', marginTop: 12, position: 'relative'}}>{books.length ? 'ملف PDF آخر' : 'اختيار ملف الكتاب (PDF)'}
              <input type="file" accept="application/pdf,.pdf" onChange={e => { addBook(e.target.files?.[0]); e.target.value = ''; }} style={{position: 'absolute', width: 1, height: 1, opacity: 0}}/>
            </label>
            <small style={{display: 'block', marginTop: 10, color: MUTED}}>الكتاب يبقى على هذا الجهاز فقط.</small>
          </>}
          {panel === 'paper' && <>
            <b style={{fontSize: 18}}>الورقة</b>
            {page?.book ? <p style={{color: MUTED, margin: '8px 0 0'}}>هذه صفحة كتاب. {girls ? 'أضيفي' : 'أضف'} صفحة جديدة لاختيار نوع الورقة.</p>
              : <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(84px, 1fr))', gap: 8, marginTop: 12}}>{PAPERS.map(p => (
                <button key={p.id} type="button" aria-pressed={page?.paper === p.id} onClick={() => setPaper(p.id)} style={{border: `3px solid ${page?.paper === p.id ? t.primary : '#d5dee7'}`, borderRadius: 14, background: 'white', padding: 4, fontFamily: 'inherit', fontWeight: 700, fontSize: 14, color: t.primaryDark, cursor: 'pointer'}}>
                  <PaperThumb paper={p.id}/>{p.label}
                </button>))}</div>}
            {!asking ? <button type="button" onClick={() => setAsking(true)} style={{...lightBtn(t), width: '100%', marginTop: 12}}>سبورة جديدة لدرس آخر</button>
              : <div role="alert" style={{marginTop: 12, lineHeight: 1.7}}>ستُحذف كل صفحات هذه السبورة من الجهاز، ولا يمكن استرجاعها.
                <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8}}><button type="button" onClick={fresh} style={{...lightBtn(t), color: RED}}>حذف والبدء من جديد</button><button type="button" onClick={() => setAsking(false)} style={lightBtn(t)}>تراجع</button></div></div>}
          </>}
          {panel === 'save' && <>
            <b style={{fontSize: 18}}>حفظ الشرح</b>
            <p style={{color: MUTED, margin: '6px 0 12px', lineHeight: 1.7}}>ملف {girls ? 'ترسلينه لمن غابت' : 'ترسله لمن غاب'} عن الحصة. الإجابات المغطاة تظهر فيه.</p>
            <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8}}>
              <button type="button" onClick={exportPdf} style={lightBtn(t, true)}>كل الصفحات (PDF)</button>
              <button type="button" onClick={exportPng} style={lightBtn(t)}>هذه الصفحة (صورة)</button>
            </div>
          </>}
        </div>}
        <div style={{...float, ...quiet, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 4, padding: slim ? '6px 4px' : '6px 12px', maxWidth: '100%', boxSizing: 'border-box'}}>
          <div style={{display: 'flex', alignItems: 'center', padding: '0 6px'}}>
            {shown.map((n, i) => <span key={n} style={{display: 'flex', alignItems: 'center'}}>
              {i > 0 && <i style={{width: 10, height: 2, background: t.accent}}/>}
              <button type="button" aria-label={`الصفحة ${n + 1}`} aria-current={n === at0 ? 'page' : undefined} onClick={() => go(n)} style={{...round, ...(n === at0 ? {background: t.primary, border: `2px solid ${t.primary}`, color: 'white'} : {})}}>{n + 1}</button>
            </span>)}
            <i style={{width: 10, height: 2, background: t.accent}}/>
            <button type="button" aria-label="صفحة جديدة" onClick={() => go(count)} style={{...round, border: `2px dashed ${t.accent}`, color: t.primary}}>+</button>
          </div>
          <div style={{display: 'flex', gap: 2, ...(slim ? {width: '100%'} : {})}}>
            {bar('room', Icon.room, slim ? 'الفصل' : 'أدوات الفصل', () => { setPanel(null); setRoom(!room); }, room)}
            {bar('add', Icon.add, 'إضافة', () => setPanel(panel === 'add' ? null : 'add'), panel === 'add' || panel === 'text')}
            {bar('book', Icon.book, 'الكتاب', openBooks, panel === 'book')}
            {bar('paper', Icon.paper, 'الورقة', () => { setAsking(false); setPanel(panel === 'paper' ? null : 'paper'); }, panel === 'paper')}
            {bar('replay', Icon.replay, 'إعادة الشرح', () => { setPanel(null); if (page?.items.length) setReplay(true); else setNotice(girls ? 'اكتبي شيئًا أولًا، ثم أعيدي عرضه خطوة خطوة.' : 'اكتب شيئًا أولًا، ثم أعد عرضه خطوة خطوة.'); })}
            {bar('save', Icon.save, 'حفظ', () => setPanel(panel === 'save' ? null : 'save'), panel === 'save')}
          </div>
        </div>
      </div>
      {sel !== null && page?.items[sel] && !busy && !panel && (() => {
        const i = page.items[sel], b = boxOf(i), half = (Math.abs(b.w * Math.sin(b.r)) + Math.abs(b.h * Math.cos(b.r))) / 2, k = fit * view.s;
        const y = (b.y + b.h / 2 + half) * k + oy * view.s + view.y + 44, x = (b.x + b.w / 2) * k + ox * view.s + view.x;
        return <div style={{...float, position: 'absolute', zIndex: 2, display: 'flex', gap: 6, padding: 6, left: Math.min(size.w - 130, Math.max(130, x)), top: Math.min(size.h - u - 100, Math.max(80, y)), transform: 'translateX(-50%)'}}>
          {i.k === 'text' && <button type="button" onClick={() => { setWords(i.text); setPanel('text'); }} style={lightBtn(t)}>تعديل</button>}
          <button type="button" onClick={copy} style={lightBtn(t)}>نسخة</button>
          <button type="button" onClick={drop} style={{...lightBtn(t), color: RED}}>حذف</button>
        </div>;
      })()}
      {room && <BoardRoom t={t} girls={girls} side={place.side === 'right' ? 'left' : 'right'} bottom={(slim ? u * 1.9 : u) + 44} tools={tools} render={render} close={() => setRoom(false)}
        onCall={() => setCalling(true)} onTime={() => { if (slim) setRoom(false); setPanel('time'); }} onSpot={() => { setRoom(false); setSpot(true); }}/>}
      {spot && <Spotlight t={t} size={size} close={() => setSpot(false)}/>}
      {replay && <button type="button" onClick={() => setReplay(false)} style={{...float, position: 'absolute', bottom: 28, left: '50%', transform: 'translateX(-50%)', minHeight: 58, padding: '0 28px', fontFamily: 'inherit', fontSize: 18, fontWeight: 700, color: t.primaryDark, cursor: 'pointer'}}>إيقاف الإعادة</button>}
      {calling && tools && <StudentCall tools={tools} close={() => setCalling(false)}/>}
    </div>
  );
}

function PaperThumb({paper}: {paper: Paper}) {
  const c = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const g = c.current?.getContext('2d'); if (!g) return; g.setTransform(.3, 0, 0, .3, 0, 0); drawPaper(g, {...newPage(700, paper)}); }, [paper]);
  return <canvas ref={c} width={200} height={130} style={{display: 'block', width: '100%', borderRadius: 8, marginBottom: 4, border: '1px solid #e2e9ee', boxSizing: 'border-box'}}/>;
}

/** نداء طالب: أسماء الفصل تدور في مدارين، ويستقر اسم واحد في الوسط. نفس دور «اختيار عشوائي». */
function StudentCall({tools, close}: {tools: Tools; close: () => void}) {
  const {t, girls, room, store, short, today, addPoint} = tools;
  const {current, spinning, here, pick} = usePicker(room, store);
  const [called, setCalled] = useState(false);
  const go = useRef(pick); go.current = pick;
  useEffect(() => { const id = setTimeout(() => { go.current(); setCalled(true); }, 350); return () => clearTimeout(id); }, []);
  const orbit = here.slice(0, 14), inner = orbit.slice(0, 5), outer = orbit.slice(5);
  const ring = (list: typeof orbit, r: number, sec: number, back: boolean) => (
    <div aria-hidden="true" style={{position: 'absolute', inset: `${50 - r}%`, borderRadius: '50%', border: `2px dashed ${t.accent}66`, animation: `board-spin ${sec}s linear infinite ${back ? 'reverse' : ''}`}}>
      {list.map((s, i) => { const a = i / list.length * 2 * Math.PI; return (
        <span key={s.id} style={{position: 'absolute', left: `${50 + 50 * Math.cos(a)}%`, top: `${50 + 50 * Math.sin(a)}%`, translate: '-50% -50%'}}>
          <span style={{display: 'block', animation: `board-spin ${sec}s linear infinite ${back ? '' : 'reverse'}`, padding: '6px 14px', borderRadius: 999, background: 'rgba(255,255,255,.14)', color: 'white', fontWeight: 700, fontSize: 'clamp(12px, 2vmin, 21px)', whiteSpace: 'nowrap', opacity: spinning || !called ? 1 : .45}}>{short.get(s.id) ?? s.full_name}</span>
        </span>); })}
    </div>
  );
  return (
    <div role="dialog" aria-label={girls ? 'نداء طالبة' : 'نداء طالب'} style={{position: 'absolute', inset: 0, zIndex: 4, background: `${t.primaryDark}ee`, display: 'grid', placeItems: 'center', alignContent: 'center', gap: 10, overflow: 'hidden'}}>
      <style>{`@keyframes board-spin { to { transform: rotate(360deg); } } @media (prefers-reduced-motion: reduce) { .madar-board * { animation: none !important; } }`}</style>
      <div style={{position: 'relative', width: 'min(78vmin, 96vw)', aspectRatio: '1'}}>
        {ring(outer, 47, 26, false)}{ring(inner, 33, 18, true)}
        <div aria-live={spinning ? 'off' : 'polite'} style={{position: 'absolute', inset: '30%', borderRadius: '50%', background: 'white', color: t.primaryDark, display: 'grid', placeItems: 'center', textAlign: 'center', padding: '4%', boxSizing: 'border-box', fontWeight: 800, fontSize: 'clamp(17px, 4.2vmin, 44px)', lineHeight: 1.4, opacity: spinning ? .8 : 1, boxShadow: `0 0 0 10px ${t.accent}44, 0 0 60px ${t.accent}88`}}>
          {!here.length ? 'لا يوجد حاضرون اليوم' : called ? current?.full_name : ''}
        </div>
      </div>
      <div style={{display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 10, minHeight: 58}}>
        {current && called && !spinning && <button type="button" onClick={() => addPoint(current.id)} style={{...lightBtn(t), minHeight: 58, fontSize: 18, padding: '0 22px'}}>+ نقطة مشاركة ({today(current.id)})</button>}
        <button type="button" disabled={spinning || !here.length} onClick={pick} style={{...lightBtn(t), minHeight: 58, fontSize: 18, padding: '0 22px'}}>اسم آخر</button>
        <button type="button" onClick={close} style={{...lightBtn(t), minHeight: 58, fontSize: 18, padding: '0 22px'}}>العودة للسبورة</button>
      </div>
    </div>
  );
}
