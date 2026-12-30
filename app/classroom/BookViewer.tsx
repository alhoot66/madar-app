'use client';
import {useEffect, useRef, useState} from 'react';
import type {PDFDocumentProxy, RenderTask} from 'pdfjs-dist';
import {localRead, localWrite} from '../../lib/classroom';
import type {Theme} from '../../lib/theme';
import {lightBtn, MUTED} from './ui';

const MAX_PIXELS = 16_000_000; // حد مساحة الرسم في متصفح الآيفون

export async function openPdf(file: Blob): Promise<PDFDocumentProxy> {
  // نسخة legacy للأجهزة الأقدم، وتُحمّل عند فتح الكتاب فقط. العامل ملف ثابت حتى يعمل التصدير المكتبي.
  const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdf.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  return pdf.getDocument({data: await file.arrayBuffer(), isEvalSupported: false}).promise;
}

/** عارض صفحات الكتاب: تكبير، وتنقل، وملء الشاشة للعرض على السبورة. */
export function BookViewer({t, doc, title, pageKey, onClose}: {
  t: Theme; doc: PDFDocumentProxy; title: string; pageKey: string; onClose: () => void;
}) {
  const [page, setPage] = useState(() => Math.min(Math.max(localRead<number>(pageKey) ?? 1, 1), doc.numPages));
  const [zoom, setZoom] = useState(1);
  const [full, setFull] = useState(false);
  const [error, setError] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), root = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(0);

  async function setBoard(on: boolean) {
    setFull(on);
    try {
      if (on) await (root.current ?? document.documentElement).requestFullscreen?.();
      else if (document.fullscreenElement) await document.exitFullscreen();
    } catch { /* بعض المتصفحات والتطبيقات تمنع ملء الشاشة، ويبقى العرض الموسّع داخل الصفحة. */ }
  }

  function go(n: number) {
    const next = Math.min(Math.max(Math.round(n) || 1, 1), doc.numPages);
    setPage(next); localWrite(pageKey, next); box.current?.scrollTo(0, 0);
  }

  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [full]);

  useEffect(() => {
    const sync = () => { if (!document.fullscreenElement) setFull(false); };
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  useEffect(() => {
    if (!width) return;
    let on = true, task: RenderTask | null = null;
    (async () => {
      const p = await doc.getPage(page);
      if (!on || !canvas.current) return;
      const css = width * zoom, base = p.getViewport({scale: 1}), fit = css / base.width;
      const ratio = Math.min(window.devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / (css * base.height * fit)));
      const view = p.getViewport({scale: fit * ratio});
      const draft = document.createElement('canvas');
      draft.width = Math.floor(view.width); draft.height = Math.floor(view.height);
      task = p.render({canvasContext: draft.getContext('2d')!, viewport: view});
      await task.promise;
      const c = canvas.current;
      if (!on || !c) return;
      c.width = draft.width; c.height = draft.height; c.style.width = `${css}px`;
      c.getContext('2d')!.drawImage(draft, 0, 0);
    })().catch(e => { if (on && (e as Error).name !== 'RenderingCancelledException') setError('تعذر عرض هذه الصفحة.'); });
    return () => { on = false; task?.cancel(); };
  }, [doc, page, width, zoom]);

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select')) return;
      if (e.key === 'ArrowLeft' || e.key === 'PageDown') { e.preventDefault(); go(page + 1); }
      if (e.key === 'ArrowRight' || e.key === 'PageUp') { e.preventDefault(); go(page - 1); }
      if (e.key === 'Escape') { if (full) setBoard(false); else onClose(); }
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  });

  return (
    <section ref={root} style={full
      ? {position: 'fixed', inset: 0, zIndex: 50, background: 'white', padding: 10, display: 'flex', flexDirection: 'column'}
      : {marginTop: 12}}>
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 8}}>
        <button type="button" disabled={page <= 1} onClick={() => go(page - 1)} style={{...lightBtn(t), opacity: page <= 1 ? .4 : 1}}>السابقة</button>
        <label style={{display: 'flex', alignItems: 'center', gap: 6}}>صفحة
          <input key={page} defaultValue={page} inputMode="numeric" onFocus={e => e.target.select()} onBlur={e => { if (Number(e.target.value) !== page) go(Number(e.target.value)); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
            style={{width: 58, minHeight: 44, boxSizing: 'border-box', textAlign: 'center', borderRadius: 12, border: '1.5px solid #d5dee7', fontFamily: 'inherit', fontSize: 16}}/>
          من {doc.numPages}
        </label>
        <button type="button" disabled={page >= doc.numPages} onClick={() => go(page + 1)} style={{...lightBtn(t, true), opacity: page >= doc.numPages ? .4 : 1}}>التالية</button>
        <button type="button" aria-label="تصغير" disabled={zoom <= 1} onClick={() => setZoom(z => Math.max(1, z - .5))} style={{...lightBtn(t), fontSize: 20, opacity: zoom <= 1 ? .4 : 1}}>−</button>
        <button type="button" aria-label="تكبير" disabled={zoom >= 3} onClick={() => setZoom(z => Math.min(3, z + .5))} style={{...lightBtn(t), fontSize: 20, opacity: zoom >= 3 ? .4 : 1}}>+</button>
        <button type="button" onClick={() => setBoard(!full)} style={lightBtn(t)}>{full ? 'إنهاء العرض' : 'عرض على السبورة'}</button>
        {!full && <button type="button" onClick={onClose} style={lightBtn(t)}>إغلاق الكتاب</button>}
      </div>
      {!full && <p style={{margin: '0 0 8px', color: MUTED}}>{title}</p>}
      <div ref={box} style={{overflow: 'auto', background: '#eef2f6', borderRadius: 12, ...(full ? {flex: 1, minHeight: 0} : {maxHeight: '80vh'})}}>
        <canvas ref={canvas} role="img" aria-label={`${title}، صفحة ${page}`} style={{display: 'block', margin: '0 auto'}}/>
      </div>
    </section>
  );
}
