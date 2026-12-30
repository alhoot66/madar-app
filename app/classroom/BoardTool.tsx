'use client';
import {useEffect, useRef, useState, type ReactNode} from 'react';
import {gradeOf} from '../../lib/books';
import {loadPictures, pageImage, readBoard, type Board} from '../../lib/board';
import type {Theme} from '../../lib/theme';
import {BoardScreen} from './BoardScreen';
import type {LessonTimer} from './TimerTool';
import {card, mainBtn, MUTED, type Tools} from './ui';

/** «السبورة»: بطاقة فتح السبورة، وفيها آخر ما كُتب لهذا الفصل. */
export function BoardTool({t, girls, userId, classId, className, subject, timer, tools, render}: {
  t: Theme; girls: boolean; userId: string; classId: string; className: string; subject: string; timer: LessonTimer; tools: Tools | null;
  /** أداة من أدوات الإدارة الصفية، تُعرض بجانب السبورة. */
  render: (id: string, tools: Tools) => ReactNode;
}) {
  const key = `${userId}|${classId}|${subject}`;
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState<Board | null>(null);
  const [ready, setReady] = useState(false);
  const thumb = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) return;
    let on = true;
    readBoard(key).then(b => { if (on) setLast(b); }).catch(() => {}).finally(() => { if (on) setReady(true); });
    return () => { on = false; };
  }, [key, open]);

  // الصفحة المفتوحة، أو آخر صفحة كُتب عليها.
  const page = last && (last.pages[last.at]?.items.length ? last.pages[last.at] : last.pages.findLast(p => p.items.length));
  useEffect(() => {
    if (!page || !thumb.current) return;
    let on = true;
    loadPictures(page).then(() => {
      if (!on || !thumb.current) return;
      const c = pageImage(page);
      c.style.cssText = 'display:block;width:100%';
      thumb.current.replaceChildren(c);
    });
    return () => { on = false; };
  }, [page, open]);

  async function start() {
    setOpen(true);
    // نكبّر الصفحة كلها لا السبورة وحدها، حتى تظهر فوقها عبارات التحفيز. بعض الأجهزة تمنع ذلك.
    try { await document.documentElement.requestFullscreen?.(); } catch { /* تبقى السبورة بعرض النافذة */ }
  }
  function close() {
    setOpen(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }

  return (
    <section style={card(t)}>
      <b style={{fontSize: 18}}>السبورة</b> <span style={{color: MUTED}}>{[subject, className].filter(Boolean).join('، ')}</span>
      <p style={{lineHeight: 1.8, margin: '8px 0 12px'}}>{girls ? 'اكتبي واشرحي' : 'اكتب واشرح'} بالإصبع أو القلم أو الفأرة، على ورقة فارغة أو فوق صفحة الكتاب.</p>
      {page && <div ref={thumb} role="img" aria-label="آخر ما كُتب على السبورة" style={{margin: '0 0 12px', borderRadius: 12, overflow: 'hidden', border: `1.5px solid ${t.accent}`, maxHeight: 260}}/>}
      <button type="button" disabled={!ready} onClick={start} style={mainBtn(t, !ready)}>{last?.pages.some(p => p.items.length || p.book) ? 'متابعة السبورة' : 'فتح السبورة'}</button>
      <small style={{display: 'block', marginTop: 10, color: MUTED, lineHeight: 1.7}}>الكتابة تُحفظ على هذا الجهاز فقط، ولا تُرفع إلى مدار.</small>
      {open && <BoardScreen t={t} girls={girls} boardKey={key} start={last} title={[subject, className].filter(Boolean).join('، ')} bookKey={`${userId}|${gradeOf(className)}|${subject}`} timer={timer} tools={tools} render={render} onClose={close}/>}
    </section>
  );
}
