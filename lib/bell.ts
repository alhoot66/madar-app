'use client';
// الجرس المدرسي: أوقات الحصص والفسح لكل مرحلة، بتوقيتين شتوي وصيفي، ويُحمَّل إعداد المدرسة من Supabase.
// المدير يضبط بداية ونهاية كل حصة وفسحة بنفسه (مثل المنبّه)، ويبدّل بين التوقيتين بضغطة.
// أرقام الحصص واحدة في كل المراحل (١ إلى ٧)، والذي يختلف هو مكان الفسحة، فيتغير وقت بعض الحصص.
// لذلك يكفي جدول الحصص أن يمنع تعارض المعلم برقم الحصة.
import {useEffect, useState} from 'react';
import {supabase} from './supabase';

export type BellRow = {kind: 'period' | 'break'; start: string; end: string};
export type BellStage = {name: string; rows: BellRow[]};
export type Season = 'winter' | 'summer';
export type BellSettings = {active: Season; winter: BellStage[]; summer: BellStage[]};
export type Period = {n: number; start: string; end: string};
export type BellEvent = {kind: 'period' | 'break'; n: number; label: string; start: string; end: string};

export const SEASON_LABEL: Record<Season, string> = {winter: 'التوقيت الشتوي', summer: 'التوقيت الصيفي'};

export const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const fromMin = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const isTime = (x: unknown): x is string => typeof x === 'string' && /^\d{2}:\d{2}$/.test(x);

/** يولّد صفوف يوم كامل: حصص متتالية بمدة ثابتة، وفسح بعد حصص محددة. */
export function generateRows(start: string, minutes: number, periods: number, breaks: {after: number; minutes: number}[]): BellRow[] {
  const rows: BellRow[] = [];
  let t = toMin(start);
  for (let n = 1; n <= periods; n++) {
    rows.push({kind: 'period', start: fromMin(t), end: fromMin(t + minutes)}); t += minutes;
    for (const b of breaks.filter(b => b.after === n)) { rows.push({kind: 'break', start: fromMin(t), end: fromMin(t + b.minutes)}); t += b.minutes; }
  }
  return rows;
}

// الافتراضي: ٧ حصص × ٤٥ دقيقة من ٧:٠٠. الابتدائي فسحته ١٥ دقيقة بعد الحصة الثانية، والمتوسط بعد الثالثة.
const defaultStages = (): BellStage[] => [
  {name: 'ابتدائي', rows: generateRows('07:00', 45, 7, [{after: 2, minutes: 15}])},
  {name: 'متوسط', rows: generateRows('07:00', 45, 7, [{after: 3, minutes: 15}])},
];
export const DEFAULT_BELL: BellSettings = {active: 'winter', winter: defaultStages(), summer: defaultStages()};

function normStages(x: unknown): BellStage[] | null {
  if (!Array.isArray(x)) return null;
  const out = x.filter(st => st && typeof st.name === 'string' && Array.isArray(st.rows)).slice(0, 4).map(st => ({
    name: String(st.name).trim().slice(0, 40) || 'مرحلة',
    rows: (st.rows as unknown[]).filter((r): r is BellRow => !!r && typeof r === 'object' && isTime((r as BellRow).start) && isTime((r as BellRow).end))
      .slice(0, 20).map(r => ({kind: r.kind === 'break' ? 'break' as const : 'period' as const, start: r.start, end: r.end})),
  }));
  return out.length ? out : null;
}

/** يتحقق من الإعداد ويكمل الناقص من الافتراضي. */
export function normalizeBell(x: unknown): BellSettings {
  const s = (x && typeof x === 'object' ? x : {}) as Partial<Record<keyof BellSettings, unknown>>;
  return {
    active: s.active === 'summer' ? 'summer' : 'winter',
    winter: normStages(s.winter) ?? defaultStages(),
    summer: normStages(s.summer) ?? defaultStages(),
  };
}

export const activeStages = (s: BellSettings) => s[s.active];

/** رقم المرحلة التي تناسب مرحلة الفصل (نص حر مثل «الأول المتوسط»)، والأولى إن لم تطابق. */
export function stageIndex(stages: BellStage[], classStage?: string | null): number {
  const norm = (x: string) => x.replace(/^ال/, '').replace(/[ةه]$/, '').trim();
  const c = (classStage ?? '').trim();
  if (!c) return 0;
  const i = stages.findIndex(st => c.includes(norm(st.name)) || st.name.includes(c));
  return i < 0 ? 0 : i;
}

/** أحداث اليوم لمرحلة بالترتيب، مرقّمة ومسمّاة. */
export function stageEvents(stage?: BellStage): BellEvent[] {
  if (!stage) return [];
  const breaks = stage.rows.filter(r => r.kind === 'break').length;
  let p = 0, b = 0;
  return stage.rows.map(r => r.kind === 'period'
    ? {kind: 'period' as const, n: ++p, label: `الحصة ${p}`, start: r.start, end: r.end}
    : {kind: 'break' as const, n: ++b, label: breaks > 1 ? `الفسحة ${b}` : 'الفسحة', start: r.start, end: r.end});
}

export const stagePeriods = (stage?: BellStage): Period[] =>
  stageEvents(stage).filter(e => e.kind === 'period').map(e => ({n: e.n, start: e.start, end: e.end}));

/** الحدث الجاري (حصة أو فسحة) في دقيقة من اليوم، أو null. */
export function eventAt(events: BellEvent[], minutes: number): BellEvent | null {
  return events.find(e => minutes >= toMin(e.start) && minutes < toMin(e.end)) ?? null;
}

/** إعداد جرس المدرسة الحالية؛ يرجع الافتراضي إن لم يُحفظ إعداد أو لم تُنفَّذ migration 026. */
export function useBell() {
  const [settings, setSettings] = useState<BellSettings>(DEFAULT_BELL);
  const [saved, setSaved] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    (async () => {
      const {data, error} = await supabase().from('school_bell').select('settings').maybeSingle();
      if (!error && data) { setSettings(normalizeBell(data.settings)); setSaved(true); }
      setLoaded(true);
    })();
  }, []);
  return {settings, setSettings, saved, loaded};
}
