'use client';
import {useEffect, useRef, useState} from 'react';
import type {PDFDocumentProxy, RenderTask} from 'pdfjs-dist';
import {localRead, localWrite} from '../../lib/classroom';
import {gradeOf, readBook, removeBook, saveBook, type Book} from '../../lib/books';
import type {Theme} from '../../lib/theme';
import {card, lightBtn, mainBtn, MUTED} from './ui';

const IEN = 'https://ien.edu.sa';
const MAX_PIXELS = 16_000_000; // حد مساحة الرسم في متصفح الآيفون

async function openPdf(file: Blob): Promise<PDFDocumentProxy> {
  // نسخة legacy لتعمل على الأجهزة والمتصفحات الأقدم، وتُحمّل عند فتح الكتاب فقط.
  const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdf.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();
  return pdf.getDocument({data: await file.arrayBuffer(), isEvalSupported: false}).promise;
}

/** «الكتاب»: يفتح الكتاب المدرسي الأصلي (ملف PDF من جهاز المعلم) داخل الحصة، على آخر صفحة وصل إليها. */
export function BookTool({t, girls, userId, className, subject}: {t: Theme; girls: boolean; userId: string; className: string; subject: string}) {
  const grade = gradeOf(className);
  const key = `${userId}|${grade}|${subject}`, pageKey = `madar_book_page_${key}`;
  const [state, setState] = useState<'loading' | 'none' | 'open'>('loading');
  const [name, setName] = useState('');
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [full, setFull] = useState(false);
  const [error, setError] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    let on = true;
    (async () => {
      const book = await readBook(key);
      if (!on) return;
      if (!book) { setState('none'); return; }
      const d = await openPdf(book.file);
      if (!on) { d.destroy(); return; }
      show(d, book.name);
    })().catch(() => { if (on) { setState('none'); setError('تعذر فتح الكتاب المحفوظ على هذا الجهاز. اختر الملف مرة أخرى.'); } });
    return () => { on = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- show تستخدم المفتاح نفسه

  useEffect(() => () => { doc?.destroy(); }, [doc]);

  function show(d: PDFDocumentProxy, title: string) {
    setName(title); setDoc(d); setState('open'); setZoom(1);
    setPage(Math.min(Math.max(localRead<number>(pageKey) ?? 1, 1), d.numPages));
  }
  function go(n: number) {
    if (!doc) return;
    const next = Math.min(Math.max(Math.round(n) || 1, 1), doc.numPages);
    setPage(next); localWrite(pageKey, next); box.current?.scrollTo(0, 0);
  }

  async function choose(file?: File) {
    if (!file) return;
    setError(''); setState('loading');
    let d: PDFDocumentProxy;
    try { d = await openPdf(file); } catch { setState(doc ? 'open' : 'none'); setError('هذا الملف لا يُفتح. اختر ملف الكتاب بصيغة PDF.'); return; }
    localWrite(pageKey, 1); show(d, file.name.replace(/\.pdf$/i, ''));
    const book: Book = {name: file.name.replace(/\.pdf$/i, ''), file};
    try { await saveBook(key, book); navigator.storage?.persist?.().catch(() => {}); }
    catch { setError('الكتاب مفتوح الآن، لكن مساحة الجهاز لا تكفي لحفظه. ستحتاج إلى اختياره مرة أخرى في المرة القادمة.'); }
  }
  async function remove() {
    if (!confirm('حذف الكتاب من هذا الجهاز؟ يمكنك إضافته مرة أخرى.')) return;
    try { await removeBook(key); } catch { setError('تعذر حذف الكتاب. حاول مرة أخرى.'); return; }
    setDoc(null); setFull(false); setState('none');
  }

  // عرض الصفحة يتبع عرض المكان، ومنه تدوير الجوال وملء الشاشة.
  useEffect(() => {
    if (state !== 'open' || !box.current) return;
    const watch = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [state]);

  useEffect(() => {
    if (!doc || !width || state !== 'open') return;
    let on = true, task: RenderTask | null = null;
    (async () => {
      const p = await doc.getPage(page);
      if (!on || !canvas.current) return;
      const css = width * zoom, base = p.getViewport({scale: 1}), fit = css / base.width;
      const ratio = Math.min(window.devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / (css * base.height * fit)));
      const view = p.getViewport({scale: fit * ratio});
      // نرسم على لوحة جانبية ثم ننقلها، فلا تومض الصفحة ولا تتداخل صفحتان.
      const draft = document.createElement('canvas');
      draft.width = Math.floor(view.width); draft.height = Math.floor(view.height);
      task = p.render({canvasContext: draft.getContext('2d')!, viewport: view});
      await task.promise;
      const c = canvas.current;
      if (!on || !c) return;
      c.width = draft.width; c.height = draft.height; c.style.width = `${css}px`;
      c.getContext('2d')!.drawImage(draft, 0, 0);
      c.dataset.page = String(page);
    })().catch(e => { if (on && (e as Error).name !== 'RenderingCancelledException') setError('تعذر عرض هذه الصفحة.'); });
    return () => { on = false; task?.cancel(); };
  }, [doc, page, width, zoom, state]);

  useEffect(() => {
    if (state !== 'open') return;
    const press = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select')) return;
      if (e.key === 'ArrowLeft' || e.key === 'PageDown') { e.preventDefault(); go(page + 1); }
      if (e.key === 'ArrowRight' || e.key === 'PageUp') { e.preventDefault(); go(page - 1); }
      if (e.key === 'Escape') setFull(false);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  });

  const picker = (label: string, main: boolean) => (
    <label style={{...(main ? mainBtn(t) : lightBtn(t)), display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box'}}>
      {label}
      <input type="file" accept="application/pdf,.pdf" onChange={e => { choose(e.target.files?.[0]); e.target.value = ''; }} style={{position: 'absolute', width: 1, height: 1, opacity: 0}}/>
    </label>
  );
  const title = [subject, grade].filter(Boolean).join('، ');

  return (
    <section style={full ? {position: 'fixed', inset: 0, zIndex: 50, background: 'white', padding: 10, display: 'flex', flexDirection: 'column'} : card(t)}>
      {!full && <><b style={{fontSize: 18}}>الكتاب</b> <span style={{color: MUTED}}>{title}</span></>}
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      {state === 'loading' && <p style={{color: MUTED}}>جارٍ فتح الكتاب...</p>}

      {state === 'none' && <>
        <p style={{lineHeight: 1.8}}>{girls ? 'أضيفي' : 'أضف'} الكتاب الأصلي مرة واحدة، ثم يفتح هنا في كل حصة على آخر صفحة {girls ? 'وصلتِ' : 'وصلت'} إليها.</p>
        <ol style={{lineHeight: 2, paddingInlineStart: 22}}>
          <li>{girls ? 'حمّلي' : 'حمّل'} الكتاب من <a href={IEN} target="_blank" rel="noreferrer" style={{color: t.primary, fontWeight: 700}}>بوابة عين الرسمية</a>.</li>
          <li>{girls ? 'اضغطي' : 'اضغط'} الزر التالي {girls ? 'واختاري' : 'واختر'} ملف الكتاب.</li>
        </ol>
        {picker('اختيار ملف الكتاب', true)}
        <small style={{display: 'block', marginTop: 10, color: MUTED, lineHeight: 1.7}}>الكتاب يُحفظ على هذا الجهاز فقط، ولا يُرفع إلى مدار. ويظهر لكل شعب {grade || 'هذا الصف'}.</small>
      </>}

      {state === 'open' && doc && <>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', margin: full ? '0 0 8px' : '10px 0'}}>
          <button type="button" disabled={page <= 1} onClick={() => go(page - 1)} style={{...lightBtn(t), opacity: page <= 1 ? .4 : 1}}>السابقة</button>
          <label style={{display: 'flex', alignItems: 'center', gap: 6}}>صفحة
            <input key={page} defaultValue={page} inputMode="numeric" onFocus={e => e.target.select()} onBlur={e => { if (Number(e.target.value) !== page) go(Number(e.target.value)); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
              style={{width: 58, minHeight: 44, boxSizing: 'border-box', textAlign: 'center', borderRadius: 12, border: '1.5px solid #d5dee7', fontFamily: 'inherit', fontSize: 16}}/>
            من {doc.numPages}
          </label>
          <button type="button" disabled={page >= doc.numPages} onClick={() => go(page + 1)} style={{...lightBtn(t, true), opacity: page >= doc.numPages ? .4 : 1}}>التالية</button>
          <button type="button" aria-label="تصغير" disabled={zoom <= 1} onClick={() => setZoom(z => Math.max(1, z - .5))} style={{...lightBtn(t), fontSize: 20, opacity: zoom <= 1 ? .4 : 1}}>−</button>
          <button type="button" aria-label="تكبير" disabled={zoom >= 3} onClick={() => setZoom(z => Math.min(3, z + .5))} style={{...lightBtn(t), fontSize: 20, opacity: zoom >= 3 ? .4 : 1}}>+</button>
          <button type="button" onClick={() => setFull(!full)} style={lightBtn(t)}>{full ? 'إغلاق ملء الشاشة' : 'ملء الشاشة'}</button>
        </div>
        <div ref={box} style={{overflow: 'auto', background: '#eef2f6', borderRadius: 12, ...(full ? {flex: 1, minHeight: 0} : {maxHeight: '80vh'})}}>
          <canvas ref={canvas} role="img" aria-label={`${name}، صفحة ${page}`} style={{display: 'block'}}/>
        </div>
        {!full && <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: 10}}>
          <span style={{flex: '1 1 160px', minWidth: 0, color: MUTED, overflowWrap: 'anywhere'}}>{name}</span>
          {picker('تغيير الكتاب', false)}
          <button type="button" onClick={remove} style={{...lightBtn(t), color: '#a12222'}}>حذف</button>
        </div>}
      </>}
    </section>
  );
}
