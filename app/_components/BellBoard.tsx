'use client';
import {useEffect, useMemo, useRef, useState} from 'react';
import {schoolWeekday} from '../../lib/schedule';
import type {Theme} from '../../lib/theme';
import {SEASON_LABEL, activeStages, eventAt, fromMin, stageEvents, toMin, type BellSettings} from '../../lib/bell';
import {ringBell, unlockBellAudio} from '../../lib/bell-sound';
import {keepScreenOn} from '../../lib/android';
import {cardStyle, cellStyle, tableStyle, btnStyle} from './PrincipalShell';

// شاشة الجرس: الساعة والحصة الجارية لكل مرحلة، ورنين جرس كهربائي قوي عند بداية ونهاية كل حصة وفسحة.
// تُستخدم في «الجرس المدرسي» عند الإدارة، وفي «جرس الفصل» على جهاز الفصل.

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

export function BellBoard({theme: t, settings, stageFilter}: {theme: Theme; settings: BellSettings; stageFilter?: string}) {
  const [now, setNow] = useState(() => new Date());
  const [on, setOn] = useState(false);
  const [alert, setAlert] = useState<{time: string; lines: string[]} | null>(null);
  const fired = useRef<Set<string>>(new Set());

  const all = activeStages(settings);
  const stages = useMemo(() => stageFilter ? all.filter(st => st.name === stageFilter) : all, [all, stageFilter]);
  const events = useMemo(() => stages.map(st => stageEvents(st)), [stages]);

  // ما يحدث عند كل دقيقة: «بدأت/انتهت» لكل مرحلة، مجمّعة حسب الوقت.
  const boundaries = useMemo(() => {
    const m = new Map<string, string[]>();
    const add = (time: string, line: string) => m.set(time, [...(m.get(time) ?? []), line]);
    stages.forEach((st, i) => {
      const prefix = stages.length > 1 ? `${st.name}: ` : '';
      for (const e of events[i]) {
        add(e.start, `${prefix}بدأت ${e.label}`);
        add(e.end, `${prefix}انتهت ${e.label}`);
      }
    });
    return m;
  }, [stages, events]);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  // يرنّ مرة واحدة عند كل حد، في أيام الدراسة فقط، وما دام الجرس مشغّلًا.
  useEffect(() => {
    if (!on || schoolWeekday(now) === null) return;
    const hhmm = fromMin(now.getHours() * 60 + now.getMinutes());
    const lines = boundaries.get(hhmm);
    const k = `${now.toDateString()}|${hhmm}`;
    if (!lines || fired.current.has(k) || now.getSeconds() > 30) return;
    fired.current.add(k);
    ringBell();
    setAlert({time: hhmm, lines});
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification('الجرس المدرسي', {body: lines.join('\n')});
  }, [now, on, boundaries]);

  // يبقي الشاشة مضاءة ما دام الجرس مشغّلًا (إن دعمه المتصفح).
  useEffect(() => {
    if (!on) return;
    let lock: {release: () => Promise<void>} | null = null;
    const nav = navigator as Navigator & {wakeLock?: {request: (k: 'screen') => Promise<{release: () => Promise<void>}>}};
    nav.wakeLock?.request('screen').then(l => { lock = l; }).catch(() => {});
    keepScreenOn(true); // تطبيق الجوال (أندرويد)
    return () => { lock?.release().catch(() => {}); keepScreenOn(false); };
  }, [on]);

  function start() {
    unlockBellAudio();
    ringBell(2);
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') Notification.requestPermission();
    setOn(true);
  }

  const secOfDay = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const schoolDay = schoolWeekday(now) !== null;

  return (
    <>
          <section style={{...cardStyle, textAlign: 'center'}}>
            <div style={{fontSize: 56, fontWeight: 800, letterSpacing: 2, color: t.primary, direction: 'ltr'}}>{now.toLocaleTimeString('en-GB')}</div>
            <div style={{color: '#4a6072'}}>{SEASON_LABEL[settings.active]}{schoolDay ? '' : ' — اليوم ليس يوم دراسة، فلا يرنّ الجرس'}</div>
            <div style={{marginTop: 12, display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap'}}>
              {on
                ? <button type="button" onClick={() => setOn(false)} style={{...btnStyle(t), borderColor: '#a12222', color: '#a12222'}}>إيقاف الجرس</button>
                : <button type="button" onClick={start} style={{...btnStyle(t, true), minHeight: 52, fontSize: 18}}>تشغيل الجرس</button>}
              {on && <button type="button" onClick={() => ringBell()} style={btnStyle(t)}>تجربة الصوت</button>}
            </div>
            <small style={{display: 'block', marginTop: 8, color: '#4a6072'}}>
              {on ? 'الجرس يعمل. أبقِ هذه الصفحة مفتوحة والصوت مرتفعًا.' : 'اضغط «تشغيل الجرس» مرة واحدة، فالمتصفح لا يسمح بالصوت قبل ضغطة.'}
            </small>
          </section>

          {alert && (
            <section role="alert" style={{...cardStyle, background: '#fff6e0', border: '2px solid #c98a1b', display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'start'}}>
              <div><b style={{fontSize: 20}}>🔔 {alert.time}</b>{alert.lines.map(l => <div key={l} style={{fontSize: 18}}>{l}</div>)}</div>
              <button type="button" onClick={() => setAlert(null)} style={btnStyle(t)}>تم</button>
            </section>
          )}

          <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12}}>
            {stages.map((st, i) => {
              const cur = eventAt(events[i], Math.floor(secOfDay / 60));
              const next = events[i].find(e => toMin(e.start) * 60 > secOfDay);
              return (
                <section key={st.name + i} style={cardStyle}>
                  <b style={{fontSize: 18}}>{st.name}</b>
                  <div style={{fontSize: 26, fontWeight: 800, margin: '8px 0', color: cur?.kind === 'break' ? '#c98a1b' : t.primary}}>
                    {cur ? cur.label : next ? 'خارج الحصص' : 'انتهى الدوام'}
                  </div>
                  {cur && <div>باقي <b style={{direction: 'ltr', display: 'inline-block'}}>{mmss(toMin(cur.end) * 60 - secOfDay)}</b> (حتى {cur.end})</div>}
                  {next && <div style={{color: '#4a6072'}}>التالي: {next.label} الساعة {next.start}</div>}
                  <table style={{...tableStyle, marginTop: 10}}>
                    <tbody>
                      {events[i].map(e => (
                        <tr key={e.label} style={{background: cur?.label === e.label ? t.soft : undefined, color: e.kind === 'break' ? '#8a5a00' : undefined}}>
                          <td style={cellStyle}>{e.label}</td><td style={{...cellStyle, direction: 'ltr', textAlign: 'end'}}>{e.start} – {e.end}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              );
            })}
          </div>
    </>
  );
}
