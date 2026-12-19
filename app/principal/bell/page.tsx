'use client';
import {useEffect, useMemo, useRef, useState} from 'react';
import {supabase} from '../../../lib/supabase';
import {schoolWeekday} from '../../../lib/schedule';
import type {Theme} from '../../../lib/theme';
import {
  SEASON_LABEL, STAGE_PRESETS, activeStages, eventAt, fromMin, generateRows, shiftRows, stageEvents, stageTemplate, toMin, useBell,
  type BellRow, type BellSettings, type BellStage, type Season,
} from '../../../lib/bell';
import {PrincipalShell, cardStyle, cellStyle, tableStyle, btnStyle, inputStyle} from '../../_components/PrincipalShell';

// «الجرس المدرسي»: شاشة تعرض الحصة الجارية لكل مرحلة، وترنّ عند بداية ونهاية كل حصة وفسحة،
// وإعداد الأوقات (لكل مرحلة، بتوقيتين شتوي وصيفي).
export default function Page() {
  return <PrincipalShell title="الجرس المدرسي">{({profile, theme}) => <Bell theme={theme} schoolId={profile.school_id}/>}</PrincipalShell>;
}

// صوت الجرس: ثلاث نغمات متتالية، بلا ملفات صوتية.
function ring(ctx: AudioContext) {
  const now = ctx.currentTime;
  [0, 0.45, 0.9].forEach((dt, i) => {
    for (const [f, g] of [[880 - i * 110, 0.35], [1760 - i * 220, 0.12]] as const) {
      const o = ctx.createOscillator(), gain = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      gain.gain.setValueAtTime(0.0001, now + dt);
      gain.gain.exponentialRampToValueAtTime(g, now + dt + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dt + 1.2);
      o.connect(gain).connect(ctx.destination);
      o.start(now + dt); o.stop(now + dt + 1.25);
    }
  });
}

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

function Bell({theme: t, schoolId}: {theme: Theme; schoolId: string}) {
  const {settings, setSettings, loaded} = useBell();
  const [now, setNow] = useState(() => new Date());
  const [on, setOn] = useState(false);
  const [alert, setAlert] = useState<{time: string; lines: string[]} | null>(null);
  const [tab, setTab] = useState<'board' | 'settings'>('board');
  const ctxRef = useRef<AudioContext | null>(null);
  const fired = useRef<Set<string>>(new Set());

  const stages = activeStages(settings);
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
    if (ctxRef.current) ring(ctxRef.current);
    setAlert({time: hhmm, lines});
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification('الجرس المدرسي', {body: lines.join('\n')});
  }, [now, on, boundaries]);

  // يبقي الشاشة مضاءة ما دام الجرس مشغّلًا (إن دعمه المتصفح).
  useEffect(() => {
    if (!on) return;
    let lock: {release: () => Promise<void>} | null = null;
    const nav = navigator as Navigator & {wakeLock?: {request: (k: 'screen') => Promise<{release: () => Promise<void>}>}};
    nav.wakeLock?.request('screen').then(l => { lock = l; }).catch(() => {});
    return () => { lock?.release().catch(() => {}); };
  }, [on]);

  function start() {
    const AC = window.AudioContext ?? (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (!ctxRef.current) ctxRef.current = new AC();
    ctxRef.current.resume();
    ring(ctxRef.current);
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') Notification.requestPermission();
    setOn(true);
  }

  if (!loaded) return <p>جارٍ التحميل...</p>;
  const secOfDay = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const schoolDay = schoolWeekday(now) !== null;

  return (
    <>
      <div className="no-print" style={{display: 'flex', gap: 8, marginTop: 16}}>
        <button type="button" onClick={() => setTab('board')} style={btnStyle(t, tab === 'board')}>شاشة الجرس</button>
        <button type="button" onClick={() => setTab('settings')} style={btnStyle(t, tab === 'settings')}>ضبط الأوقات</button>
      </div>

      {tab === 'board' && (
        <>
          <section style={{...cardStyle, textAlign: 'center'}}>
            <div style={{fontSize: 56, fontWeight: 800, letterSpacing: 2, color: t.primary, direction: 'ltr'}}>{now.toLocaleTimeString('en-GB')}</div>
            <div style={{color: '#4a6072'}}>{SEASON_LABEL[settings.active]}{schoolDay ? '' : ' — اليوم ليس يوم دراسة، فلا يرنّ الجرس'}</div>
            <div style={{marginTop: 12, display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap'}}>
              {on
                ? <button type="button" onClick={() => setOn(false)} style={{...btnStyle(t), borderColor: '#a12222', color: '#a12222'}}>إيقاف الجرس</button>
                : <button type="button" onClick={start} style={{...btnStyle(t, true), minHeight: 52, fontSize: 18}}>تشغيل الجرس</button>}
              {on && <button type="button" onClick={() => ctxRef.current && ring(ctxRef.current)} style={btnStyle(t)}>تجربة الصوت</button>}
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
      )}

      {tab === 'settings' && <BellSettingsEditor theme={t} schoolId={schoolId} settings={settings} onSaved={setSettings}/>}
    </>
  );
}

function problems(rows: BellRow[]): string[] {
  const out: string[] = [];
  rows.forEach((r, i) => {
    if (toMin(r.end) <= toMin(r.start)) out.push(`الصف ${i + 1}: النهاية قبل البداية`);
    if (i > 0 && toMin(r.start) < toMin(rows[i - 1].end)) out.push(`الصف ${i + 1}: يبدأ قبل نهاية الذي قبله`);
  });
  return out;
}

function BellSettingsEditor({theme: t, schoolId, settings, onSaved}: {theme: Theme; schoolId: string; settings: BellSettings; onSaved: (s: BellSettings) => void}) {
  const [draft, setDraft] = useState<BellSettings>(settings);
  const [season, setSeason] = useState<Season>(settings.active);
  const [gen, setGen] = useState({start: '07:00', minutes: 45, periods: 7, after: '3', breakMinutes: 15});
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const stages = draft[season];
  const other: Season = season === 'winter' ? 'summer' : 'winter';

  const setStages = (fn: (s: BellStage[]) => BellStage[]) => { setDraft(d => ({...d, [season]: fn(d[season])})); setMsg(''); };
  const setRow = (si: number, ri: number, patch: Partial<BellRow>) =>
    setStages(ss => ss.map((st, i) => i !== si ? st : {...st, rows: st.rows.map((r, j) => j === ri ? {...r, ...patch} : r)}));
  const addRow = (si: number, kind: BellRow['kind']) => setStages(ss => ss.map((st, i) => {
    if (i !== si) return st;
    const last = st.rows[st.rows.length - 1];
    const s = last ? toMin(last.end) : toMin('07:00');
    return {...st, rows: [...st.rows, {kind, start: fromMin(s), end: fromMin(s + (kind === 'period' ? 45 : 15))}]};
  }));
  // حذف صف يقدّم ما بعده بمدته، وإضافة فسحة بعد حصة تؤخر ما بعدها
  const removeRow = (si: number, ri: number) => setStages(ss => ss.map((st, i) => {
    if (i !== si) return st;
    const r = st.rows[ri], d = toMin(r.end) - toMin(r.start);
    return {...st, rows: shiftRows(st.rows.filter((_, j) => j !== ri), ri, -d)};
  }));
  const addBreakAfter = (si: number, ri: number) => setStages(ss => ss.map((st, i) => {
    if (i !== si) return st;
    const at = toMin(st.rows[ri].end);
    const rows = shiftRows(st.rows, ri + 1, 15);
    rows.splice(ri + 1, 0, {kind: 'break', start: fromMin(at), end: fromMin(at + 15)});
    return {...st, rows};
  }));
  const toggleStage = (name: string) => setStages(ss => ss.some(x => x.name === name)
    ? (ss.length > 1 ? ss.filter(x => x.name !== name) : ss)
    : [...ss, stageTemplate(name)].sort((a, b) => STAGE_PRESETS.indexOf(a.name) - STAGE_PRESETS.indexOf(b.name)));
  const breakList = (txt: string) => [...new Set(txt.split(/[,،\s]+/).map(Number).filter(n => n >= 1 && n < gen.periods))];

  async function save() {
    const bad = stages.flatMap(st => problems(st.rows).map(p => `${st.name} — ${p}`));
    if (bad.length) { setError(bad.join('، ')); return; }
    setBusy(true); setError(''); setMsg('');
    const {error} = await supabase().from('school_bell').upsert({school_id: schoolId, settings: draft, updated_at: new Date().toISOString()}, {onConflict: 'school_id'});
    setBusy(false);
    if (error) { setError('تعذر الحفظ. تأكد من تنفيذ ملف 026_school_bell.sql في Supabase.'); return; }
    onSaved(draft);
    setMsg('حُفظت الأوقات، وتظهر في «اليوم» و«جدول حصصي» لكل المعلمين.');
  }

  return (
    <>
      <section style={cardStyle}>
        <div style={{display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center'}}>
          {(['winter', 'summer'] as Season[]).map(s => (
            <button key={s} type="button" onClick={() => setSeason(s)} style={btnStyle(t, season === s)}>
              {SEASON_LABEL[s]}{draft.active === s ? ' ✓' : ''}
            </button>
          ))}
        </div>
        <div style={{display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 10}}>
          {draft.active === season
            ? <b style={{color: '#1d6f6b'}}>هذا هو التوقيت المعمول به الآن</b>
            : <button type="button" onClick={() => { setDraft(d => ({...d, active: season})); setMsg(''); }} style={btnStyle(t, true)}>اعمل بـ{SEASON_LABEL[season]} من الآن</button>}
          <button type="button" onClick={() => setStages(() => structuredClone(draft[other]))} style={btnStyle(t)}>انسخ أوقات {SEASON_LABEL[other]} هنا</button>
        </div>
      </section>

      <section style={cardStyle}>
        <b>مراحل المدرسة</b>
        <p style={{margin: '4px 0 10px', color: '#4a6072', fontSize: 14}}>اختر المراحل الموجودة في مدرستك، ولكل مرحلة جدول جرس وفسح خاصة بها.</p>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8}}>
          {STAGE_PRESETS.map(n => {
            const has = stages.some(x => x.name === n);
            return <button key={n} type="button" onClick={() => toggleStage(n)} style={btnStyle(t, has)}>{has ? '✓ ' : '+ '}{n}</button>;
          })}
          {stages.length < 4 && <button type="button" onClick={() => setStages(ss => [...ss, stageTemplate('مرحلة أخرى')])} style={btnStyle(t)}>+ مرحلة أخرى</button>}
        </div>
      </section>

      <section style={cardStyle}>
        <b>ملء سريع</b>
        <p style={{margin: '4px 0 10px', color: '#4a6072', fontSize: 14}}>يكتب أوقات مرحلة كاملة دفعة واحدة، ثم عدّل أي وقت بيدك.</p>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'end'}}>
          <label>البداية<br/><input type="time" value={gen.start} onChange={e => setGen(g => ({...g, start: e.target.value}))} style={inputStyle}/></label>
          <label>مدة الحصة<br/><input type="number" min={10} max={90} value={gen.minutes} onChange={e => setGen(g => ({...g, minutes: Number(e.target.value)}))} style={{...inputStyle, width: 70}}/></label>
          <label>عدد الحصص<br/><input type="number" min={1} max={9} value={gen.periods} onChange={e => setGen(g => ({...g, periods: Number(e.target.value)}))} style={{...inputStyle, width: 60}}/></label>
          <label>الفسح بعد الحصص<br/><input inputMode="numeric" placeholder="مثل: 2 أو 2،4" value={gen.after} onChange={e => setGen(g => ({...g, after: e.target.value}))} style={{...inputStyle, width: 110}}/></label>
          <label>مدة الفسحة<br/><input type="number" min={0} max={90} value={gen.breakMinutes} onChange={e => setGen(g => ({...g, breakMinutes: Number(e.target.value)}))} style={{...inputStyle, width: 60}}/></label>
          {stages.map((st, si) => (
            <button key={si} type="button" onClick={() => setStages(ss => ss.map((x, i) => i !== si ? x : {...x, rows: generateRows(gen.start, gen.minutes, gen.periods, gen.breakMinutes ? breakList(gen.after).map(after => ({after, minutes: gen.breakMinutes})) : [])}))} style={btnStyle(t)}>
              املأ {st.name}
            </button>
          ))}
        </div>
      </section>

      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12}}>
        {stages.map((st, si) => {
          const evs = stageEvents(st);
          return (
            <section key={si} style={cardStyle}>
              <div style={{display: 'flex', gap: 8, alignItems: 'center'}}>
                <input aria-label="اسم المرحلة" value={st.name} onChange={e => setStages(ss => ss.map((x, i) => i === si ? {...x, name: e.target.value} : x))} style={{...inputStyle, flex: 1, fontWeight: 700}}/>
                {stages.length > 1 && <button type="button" onClick={() => setStages(ss => ss.filter((_, i) => i !== si))} style={{...btnStyle(t), color: '#a12222', borderColor: '#a12222'}}>حذف المرحلة</button>}
              </div>
              <table style={{...tableStyle, marginTop: 10}}>
                <tbody>
                  {st.rows.map((r, ri) => (
                    <tr key={ri} style={{background: r.kind === 'break' ? '#fff6e0' : undefined}}>
                      <td style={cellStyle}>{evs[ri]?.label}</td>
                      <td style={cellStyle}><input type="time" aria-label={`بداية ${evs[ri]?.label}`} value={r.start} onChange={e => setRow(si, ri, {start: e.target.value})} style={{...inputStyle, padding: 6}}/></td>
                      <td style={cellStyle}><input type="time" aria-label={`نهاية ${evs[ri]?.label}`} value={r.end} onChange={e => setRow(si, ri, {end: e.target.value})} style={{...inputStyle, padding: 6}}/></td>
                      <td style={{...cellStyle, whiteSpace: 'nowrap'}}>
                        {r.kind === 'period' && st.rows[ri + 1]?.kind !== 'break' && ri < st.rows.length - 1 &&
                          <button type="button" onClick={() => addBreakAfter(si, ri)} title="يضيف فسحة ١٥ دقيقة بعد هذه الحصة ويؤخر ما بعدها" style={{border: 0, background: 'none', color: '#8a5a00', cursor: 'pointer', fontFamily: 'inherit', fontSize: 12}}>+ فسحة بعدها</button>}
                        <button type="button" aria-label="حذف" title="حذف، وتقديم ما بعده" onClick={() => removeRow(si, ri)} style={{border: 0, background: 'none', color: '#a12222', fontSize: 18, cursor: 'pointer'}}>×</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{display: 'flex', gap: 8, marginTop: 8}}>
                <button type="button" onClick={() => addRow(si, 'period')} style={btnStyle(t)}>+ حصة</button>
                <button type="button" onClick={() => addRow(si, 'break')} style={btnStyle(t)}>+ فسحة</button>
              </div>
              {problems(st.rows).map(p => <small key={p} style={{display: 'block', color: '#a12222'}}>{p}</small>)}
            </section>
          );
        })}
      </div>

      <section style={{...cardStyle, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap'}}>
        <button type="button" disabled={busy} onClick={save} style={{...btnStyle(t, true), minHeight: 48}}>{busy ? 'جارٍ الحفظ...' : 'حفظ الأوقات'}</button>
        <small style={{color: '#4a6072'}}>اسم المرحلة يُطابَق مع مرحلة كل فصل (مثل «متوسط» مع «الأول المتوسط») لتظهر للمعلم أوقات فصله.</small>
        {error && <p role="alert" style={{color: '#a12222', margin: 0, width: '100%'}}>{error}</p>}
        {msg && <p role="status" style={{color: '#1d6f6b', margin: 0, width: '100%', fontWeight: 700}}>{msg}</p>}
      </section>
    </>
  );
}
