'use client';
import {useRef, type CSSProperties, type ReactNode} from 'react';
import {inkColor, INKS, type Ink, type Paper} from '../../lib/board';
import type {Theme} from '../../lib/theme';
import {RED} from './ui';

export type Tool = 'pen' | 'mark' | 'shape' | 'rubber' | 'cover' | 'select' | 'hand';
export type HubPlace = {side: 'right' | 'left'; y: number};

const svg = (d: ReactNode) => <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
export const Icon = {
  pen: svg(<><path d="M4 20l1.2-4.6L16.6 4a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8z"/><path d="M14.5 6.1l3.4 3.4"/></>),
  mark: svg(<><path d="M9 11l5.5-6.5 5 4.3L14 15.5z"/><path d="M9 11l-1.6 4.2L10 17.5l4-2"/><path d="M4 21h13" strokeWidth="3.4" opacity=".5"/></>),
  shape: svg(<><circle cx="8.2" cy="8.2" r="4.7"/><path d="M12.5 20.5h8.4L16.7 13z"/></>),
  rubber: svg(<><path d="M8.5 19.5L3.8 14.8a1.6 1.6 0 0 1 0-2.3l8.3-8.3a1.6 1.6 0 0 1 2.3 0l5.4 5.4a1.6 1.6 0 0 1 0 2.3l-7.6 7.6z"/><path d="M8 8.3l7.7 7.7M8.5 19.5H20"/></>),
  cover: svg(<><path d="M3 12s3.4-6 9-6 9 6 9 6-3.4 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.6"/><path d="M4.5 20L19.5 4"/></>),
  hand: svg(<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>),
  select: svg(<><path d="M5 3.5l5.2 15 2.3-6 6-2.3z"/><path d="M13.5 13.5l6 6"/></>),
  add: svg(<><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/></>),
  room: svg(<><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><circle cx="17" cy="17" r="3.5"/></>),
  undo: svg(<><path d="M9 6L4.5 10.5 9 15"/><path d="M4.5 10.5H14a5 5 0 0 1 0 10h-2.5"/></>),
  redo: svg(<><path d="M15 6l4.5 4.5L15 15"/><path d="M19.5 10.5H10a5 5 0 0 0 0 10h2.5"/></>),
  bin: svg(<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10.3 11v5.5M13.7 11v5.5"/>),
  student: svg(<><circle cx="12" cy="8" r="3.6"/><path d="M5 20.5c.6-4 3.4-6 7-6s6.4 2 7 6"/><path d="M19 4.2l1.6-1.4M20 7.5h2"/></>),
  time: svg(<><circle cx="12" cy="13.2" r="7.8"/><path d="M12 9v4.4l2.8 1.8M9.5 2.5h5"/></>),
  book: svg(<><path d="M12 6.4C9.8 4.8 6.6 4.4 3 4.8v13.6c3.6-.4 6.8 0 9 1.6 2.2-1.6 5.4-2 9-1.6V4.8c-3.6-.4-6.8 0-9 1.6z"/><path d="M12 6.4V20"/></>),
  paper: svg(<><rect x="4" y="3.5" width="16" height="17" rx="2.5"/><path d="M4 9.2h16M4 14.8h16M9.5 3.5v17M14.8 3.5v17"/></>),
  replay: svg(<><path d="M4 12a8 8 0 1 0 2.6-5.9L4 8.5"/><path d="M4 4v4.5h4.5"/><path d="M10.2 9l5 3-5 3z"/></>),
  zoom: svg(<><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M10.5 7.8v5.4M7.8 10.5h5.4"/></>),
  save: svg(<><path d="M12 3.5v11M7.5 10.5L12 15l4.5-4.5M4 17v3.5h16V17"/></>),
};
const TOOLS: {id: Tool; label: string}[] = [
  {id: 'pen', label: 'قلم'}, {id: 'mark', label: 'تظليل'}, {id: 'shape', label: 'شكل مرتب'}, {id: 'cover', label: 'غطاء'}, {id: 'rubber', label: 'ممحاة'}, {id: 'select', label: 'تحديد'},
];

/**
 * «مدار الأدوات»: زر واحد على حافة السبورة، تدور حوله الأدوات ثم الألوان، ويُسحب إلى أي جهة يقف عندها المعلم.
 * يُغلق وحده عند بدء الكتابة. ويحيط به المؤقت حلقةً تتناقص.
 */
export function BoardHub({t, u, size, place, setPlace, open, setOpen, quiet, tool, setTool, ink, setInk, thick, setThick, color, paper, undo, redo, clear, timer, onTimer}: {
  t: Theme; u: number; size: {w: number; h: number}; place: HubPlace; setPlace: (p: HubPlace) => void; open: boolean; setOpen: (o: boolean) => void; quiet: CSSProperties;
  tool: Tool; setTool: (x: Tool) => void; ink: Ink; setInk: (i: Ink) => void; thick: number; setThick: (n: number) => void; color: string; paper: Paper;
  undo: (() => void) | null; redo: (() => void) | null; clear: (() => void) | null;
  timer: {text: string; part: number; hot: boolean} | null; onTimer: () => void;
}) {
  const box = useRef<HTMLDivElement>(null), drag = useRef<{x: number; y: number; moved: boolean} | null>(null);
  const dragged = useRef(false); // السحب ينتهي بضغطة أيضًا: لا نفتح الأدوات بعده
  const R1 = u * 1.8, R2 = u * 2.95, reach = R2 + u * .4;
  const inX = u * .5 + 16;
  const cx = place.side === 'right' ? size.w - inX : inX;
  const cy = Math.min(Math.max(place.y * size.h, Math.min(reach + 6, size.h / 2)), Math.max(size.h - reach - 6, size.h / 2));
  const sign = place.side === 'right' ? -1 : 1;
  /** موضع على نصف المدار: من الأعلى (0) إلى الأسفل (1). */
  const spot = (r: number, part: number, d: number): CSSProperties => {
    const a = -Math.PI / 2 + Math.PI * part;
    return {position: 'absolute', width: d, height: d, left: open ? sign * r * Math.cos(a) - d / 2 : -d / 2, top: open ? r * Math.sin(a) - d / 2 : -d / 2, transition: 'left .22s ease-out, top .22s ease-out, opacity .18s', opacity: open ? 1 : 0, visibility: open ? 'visible' : 'hidden'};
  };
  const disc: CSSProperties = {borderRadius: '50%', border: `2px solid ${t.accent}`, background: 'white', color: t.primaryDark, fontFamily: 'inherit', cursor: 'pointer', display: 'grid', placeItems: 'center', alignContent: 'center', padding: 0, boxSizing: 'border-box', boxShadow: '0 3px 10px rgba(9,40,50,.16)'};
  const colored = tool === 'pen' || tool === 'mark' || tool === 'shape';
  const tint = colored ? color : t.primaryDark, ringR = u * .5 + 6, girth = 2 * Math.PI * ringR;
  const side = u * .74;

  function down(e: React.PointerEvent) { e.currentTarget.setPointerCapture(e.pointerId); dragged.current = false; drag.current = {x: e.clientX, y: e.clientY, moved: false}; }
  function move(e: React.PointerEvent) {
    const d = drag.current; if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) { d.moved = dragged.current = true; setOpen(false); }
    if (d.moved && box.current) box.current.style.transform = `translate(${e.clientX - d.x}px, ${e.clientY - d.y}px)`;
  }
  function up(e: React.PointerEvent) {
    const d = drag.current; drag.current = null;
    if (box.current) box.current.style.transform = '';
    if (d?.moved && e.type === 'pointerup') setPlace({side: e.clientX > size.w / 2 ? 'right' : 'left', y: Math.min(.95, Math.max(.05, (cy + e.clientY - d.y) / size.h))});
  }

  return (
    <div ref={box} style={{position: 'absolute', left: cx, top: cy, width: 0, height: 0, zIndex: 2, ...quiet}}>
      <svg aria-hidden="true" width={reach * 2} height={reach * 2} viewBox={`${-reach} ${-reach} ${reach * 2} ${reach * 2}`} style={{position: 'absolute', left: -reach, top: -reach, pointerEvents: 'none', opacity: open ? 1 : 0, scale: open ? '1' : '.3', transition: 'opacity .18s, scale .22s ease-out'}}>
        <circle r={reach} fill="rgba(255,255,255,.88)" stroke={t.accent} strokeWidth="1.5"/>
        <circle r={R1} fill="none" stroke={t.accent} strokeWidth="2"/>
        <circle r={R2} fill="none" stroke={t.accent} strokeWidth="2" strokeDasharray="3 8" strokeLinecap="round"/>
      </svg>

      {TOOLS.map((x, i) => (
        <button key={x.id} type="button" aria-pressed={tool === x.id} tabIndex={open ? 0 : -1} onClick={() => setTool(x.id)}
          style={{...disc, ...spot(R1, i / (TOOLS.length - 1), u * .98), ...(tool === x.id ? {background: t.primary, border: `2px solid ${t.primary}`, color: 'white'} : {}), fontSize: Math.max(10.5, u * .165), fontWeight: 700, whiteSpace: 'nowrap'}}>
          <span style={{width: u * .4, height: u * .4}}>{Icon[x.id]}</span>{x.label}
        </button>
      ))}

      {colored && INKS.map((x, i) => (
        <button key={x.id} type="button" aria-label={x.label} aria-pressed={ink === x.id} tabIndex={open ? 0 : -1} onClick={() => setInk(x.id)}
          style={{...disc, ...spot(R2, i / 6, u * .62), background: inkColor(x.id, paper), border: ink === x.id ? `4px solid ${t.primaryDark}` : '3px solid white', outline: ink === x.id ? '3px solid white' : 'none', outlineOffset: -7}}/>
      ))}
      {(colored || tool === 'rubber') && (
        <button type="button" aria-label="سماكة الخط" tabIndex={open ? 0 : -1} onClick={() => setThick((thick + 1) % 3)} style={{...disc, ...spot(R2, tool === 'rubber' ? .4 : 1, u * .68)}}>
          <i style={{display: 'block', width: u * [.12, .24, .4][thick], height: u * [.12, .24, .4][thick], borderRadius: '50%', background: tool === 'rubber' ? '#8a9aa5' : color}}/>
        </button>
      )}
      {tool === 'rubber' && clear && (
        <button type="button" tabIndex={open ? 0 : -1} onClick={clear} style={{...disc, ...spot(R2, .7, u * .8), color: RED, fontSize: Math.max(10, u * .15), fontWeight: 700, whiteSpace: 'nowrap'}}>
          <span style={{width: u * .32, height: u * .32}}>{Icon.bin}</span>مسح الكل
        </button>
      )}

      {timer && <svg aria-hidden="true" width={ringR * 2 + 12} height={ringR * 2 + 12} viewBox={`${-ringR - 6} ${-ringR - 6} ${ringR * 2 + 12} ${ringR * 2 + 12}`} style={{position: 'absolute', left: -ringR - 6, top: -ringR - 6, pointerEvents: 'none', transform: 'rotate(-90deg)'}}>
        <circle r={ringR} fill="white" stroke="#dfe8ee" strokeWidth="9"/>
        <circle r={ringR} fill="none" stroke={timer.hot ? RED : t.primary} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${girth * (timer.hot && !timer.part ? 1 : timer.part)} ${girth}`}/>
      </svg>}

      <button type="button" aria-expanded={open} aria-label={open ? 'إغلاق الأدوات' : 'فتح الأدوات'} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={() => { if (!dragged.current) setOpen(!open); }}
        style={{...disc, position: 'absolute', width: u, height: u, left: -u / 2, top: -u / 2, border: `${Math.max(4, u * .07)}px solid ${tint}`, color: tint === '#ffffff' ? t.primaryDark : tint, touchAction: 'none', boxShadow: '0 5px 18px rgba(9,40,50,.3)'}}>
        <span style={{width: u * .46, height: u * .46}}>{Icon[tool]}</span>
      </button>

      {!open && <>
        <button type="button" aria-label="تراجع" disabled={!undo} onClick={() => undo?.()} style={{...disc, position: 'absolute', width: side, height: side, left: -side / 2, top: u * .5 + (timer ? 50 : 14), opacity: undo ? 1 : .35}}><span style={{width: side * .5, height: side * .5}}>{Icon.undo}</span></button>
        {redo && <button type="button" aria-label="إعادة" onClick={redo} style={{...disc, position: 'absolute', width: side, height: side, left: -side / 2, top: u * .5 + (timer ? 50 : 14) + side + 8}}><span style={{width: side * .5, height: side * .5}}>{Icon.redo}</span></button>}
      </>}
      {timer && !open && <button type="button" role="timer" onClick={onTimer} style={{position: 'absolute', top: u * .5 + 14, [place.side]: -u * .5 - 8, minHeight: 30, padding: '2px 12px', borderRadius: 999, border: 0, background: timer.hot ? RED : t.primary, color: 'white', fontFamily: 'inherit', fontWeight: 800, fontSize: 17, whiteSpace: 'nowrap', cursor: 'pointer'}}><bdi dir={/\d/.test(timer.text) ? 'ltr' : 'rtl'}>{timer.text}</bdi></button>}
    </div>
  );
}
