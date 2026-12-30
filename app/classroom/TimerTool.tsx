'use client';
import {useEffect, useState} from 'react';
import {keepScreenOn} from '../../lib/android';
import {ringBell, unlockBellAudio} from '../../lib/bell-sound';
import type {Theme} from '../../lib/theme';
import {card, lightBtn, mainBtn, MUTED, RED} from './ui';

const PRESETS = [1, 3, 5, 10, 15, 20];
export const clock = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

export type LessonTimer = ReturnType<typeof useLessonTimer>;

/** حالة المؤقت في الصفحة نفسها، فيستمر العد عند التنقل بين الأدوات والفصول. */
export function useLessonTimer() {
  const [minutes, setMinutes] = useState(5);
  const [left, setLeft] = useState(300); // بالثواني
  const [endAt, setEndAt] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const running = endAt !== null;

  useEffect(() => {
    if (endAt === null) return;
    // نحسب من وقت الانتهاء لا من عدد الدقات، فلا يتأخر العد إذا خفّت الصفحة في الخلفية.
    const tick = () => {
      const s = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setLeft(s);
      if (s > 0) return;
      setEndAt(null); setDone(true);
      ringBell(3);
      navigator.vibrate?.([400, 200, 400, 200, 400]);
    };
    const id = setInterval(tick, 250);
    let lock: {release: () => Promise<void>} | null = null, stopped = false;
    const nav = navigator as Navigator & {wakeLock?: {request: (k: 'screen') => Promise<{release: () => Promise<void>}>}};
    const hold = () => { nav.wakeLock?.request('screen').then(l => { if (stopped) l.release().catch(() => {}); else lock = l; }).catch(() => {}); };
    const visible = () => { if (document.visibilityState === 'visible') { tick(); hold(); } };
    hold(); keepScreenOn(true);
    document.addEventListener('visibilitychange', visible);
    return () => {
      stopped = true; clearInterval(id); lock?.release().catch(() => {}); keepScreenOn(false);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [endAt]);

  return {
    minutes, left, running, done,
    set(m: number) { setMinutes(m); setLeft(m * 60); setEndAt(null); setDone(false); },
    start() {
      unlockBellAudio(); // المتصفح لا يسمح بالصوت إلا بعد ضغطة
      const s = left || minutes * 60;
      setLeft(s); setDone(false); setEndAt(Date.now() + s * 1000);
    },
    /** يبدأ مدة جديدة بضغطة واحدة (من السبورة). */
    begin(m: number) { unlockBellAudio(); setMinutes(m); setLeft(m * 60); setDone(false); setEndAt(Date.now() + m * 60_000); },
    pause() { setEndAt(null); },
  };
}

export function TimerTool({t, timer}: {t: Theme; timer: LessonTimer}) {
  const {minutes, left, running, done} = timer;
  const total = minutes * 60;
  return (
    <section style={{...card(t), textAlign: 'center'}}>
      <b style={{fontSize: 18}}>مؤقت الحصة</b>
      <div role="timer" style={{direction: 'ltr', fontSize: 'min(26vw, 150px)', lineHeight: 1.2, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: done || (running && left <= 10) ? RED : t.primary}}>{clock(left)}</div>
      <div aria-hidden="true" style={{height: 10, borderRadius: 999, background: '#e6edf4', overflow: 'hidden', margin: '4px 0 14px'}}>
        <div style={{height: '100%', width: `${Math.min(100, left / total * 100)}%`, background: left <= 10 ? RED : t.primary}}/>
      </div>
      {done && <p role="alert" style={{margin: '0 0 12px', fontSize: 22, fontWeight: 800, color: RED}}>انتهى الوقت</p>}
      <div style={{display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 8}}>
        <button type="button" onClick={running ? timer.pause : timer.start} style={mainBtn(t)}>{running ? 'إيقاف مؤقت' : !left ? 'إعادة التشغيل' : left < total ? 'متابعة' : 'ابدأ'}</button>
        <button type="button" onClick={() => timer.set(minutes)} style={lightBtn(t)}>من البداية</button>
      </div>
      <p style={{margin: '16px 0 8px', color: MUTED}}>المدة بالدقائق</p>
      <div style={{display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8}}>
        {PRESETS.map(m => <button key={m} type="button" aria-pressed={minutes === m} onClick={() => timer.set(m)} style={lightBtn(t, minutes === m)}>{m}</button>)}
      </div>
      <label style={{display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 12}}>مدة أخرى
        <input type="number" inputMode="numeric" min={1} max={90} placeholder="دقائق" onChange={e => { const m = Math.floor(Number(e.target.value)); if (m >= 1 && m <= 90) timer.set(m); }}
          style={{width: 90, padding: 10, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16, textAlign: 'center'}}/>
      </label>
      <p style={{margin: '12px 0 0', color: MUTED, lineHeight: 1.7}}>يرن الجوال عند انتهاء الوقت. ارفع الصوت، واترك هذه الصفحة مفتوحة.</p>
    </section>
  );
}
