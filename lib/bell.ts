'use client';
// الجرس المدرسي: أوقات الحصص والفسح لكل مرحلة، بتوقيتين شتوي وصيفي، ويُحمَّل إعداد المدرسة من Supabase.
// المدير يضبط بداية ونهاية كل حصة وفسحة بنفسه (مثل المنبّه)، ويبدّل بين التوقيتين بضغطة.
// أرقام الحصص واحدة في كل المراحل (١ إلى ٧)، والذي يختلف هو مكان الفسحة، فيتغير وقت بعض الحصص.
// لذلك يكفي جدول الحصص أن يمنع تعارض المعلم برقم الحصة.
import {useEffect, useState} from 'react';
import {supabase} from './supabase';

/** label اختياري لفسحة لها اسم خاص مثل «الطابور» أو «الصلاة». */
export type BellRow = {kind: 'period' | 'break'; start: string; end: string; label?: string};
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

// المراحل الشائعة. كل مدرسة تختار مراحلها، ولكل مرحلة جدول جرس وفسح خاصة بها.
export const STAGE_PRESETS = ['ابتدائي', 'متوسط', 'ثانوي'];

/** قالب مرحلة: ٧ حصص × ٤٥ دقيقة من ٧:٠٠ وفسحة ١٥ دقيقة (بعد الثانية للابتدائي، وبعد الثالثة لغيره). يعدّله المدير. */
export const stageTemplate = (name: string): BellStage =>
  ({name, rows: generateRows('07:00', 45, 7, [{after: name.includes('ابتدائ') ? 2 : 3, minutes: 15}])});

/** المراحل من مراحل فصول المدرسة (مثل «الأول المتوسط»)، وإلا مرحلة واحدة لكل المدرسة. */
export function stagesFromClasses(classStages: (string | null | undefined)[]): BellStage[] {
  const found = STAGE_PRESETS.filter(p => classStages.some(c => (c ?? '').includes(p.slice(0, 5))));
  return found.length ? found.map(stageTemplate) : [stageTemplate('كل المدرسة')];
}

/** يزيح أوقات الصفوف من رقم معيّن فصاعدًا بعدد من الدقائق (عند إضافة أو حذف فسحة أو حصة). */
export const shiftRows = (rows: BellRow[], from: number, delta: number): BellRow[] =>
  rows.map((r, i) => i < from ? r : {...r, start: fromMin(toMin(r.start) + delta), end: fromMin(toMin(r.end) + delta)});

// توقيت المدرسة لعام ١٤٤٨هـ كما في جدولها الورقي: الطابور، ٧ حصص، والحصة الثالثة والفسحة تختلفان بين الابتدائي والمتوسط.
// في الشتوي الصلاة قبل السابعة، وفي الصيفي بعدها. نهاية الخامسة صيفًا غير واضحة في الصورة فأُخذت من بداية السادسة (١١:٠٥).
type Slot = [string, string, string?];
const rowsOf = (list: Slot[]): BellRow[] => list.map(([start, end, name]) =>
  name === undefined ? {kind: 'period' as const, start, end}
    : name ? {kind: 'break' as const, start, end, label: name} : {kind: 'break' as const, start, end});
const school1448 = (season: Season, stage: 'ابتدائي' | 'متوسط'): BellStage => {
  const elem = stage === 'ابتدائي';
  const w: Slot[] = [['07:15', '07:20', 'الطابور'], ['07:20', '08:05'], ['08:05', '08:50'],
    ...(elem ? [['08:50', '09:10', ''], ['09:10', '09:55']] as Slot[] : [['08:50', '09:35'], ['09:35', '09:55', '']] as Slot[]),
    ['09:55', '10:40'], ['10:40', '11:20'], ['11:20', '12:00'], ['12:00', '12:15', 'الصلاة'], ['12:15', '12:55']];
  const s: Slot[] = [['06:45', '07:00', 'الطابور'], ['07:00', '07:45'], ['07:45', '08:30'],
    ...(elem ? [['08:30', '08:50', ''], ['08:50', '09:35']] as Slot[] : [['08:30', '09:15'], ['09:15', '09:35', '']] as Slot[]),
    ['09:35', '10:20'], ['10:20', '11:05'], ['11:05', '11:50'], ['11:50', '12:35'], ['12:35', '13:00', 'الصلاة']];
  return {name: stage, rows: rowsOf(season === 'winter' ? w : s)};
};
export const SCHOOL_1448 = (): BellSettings => ({
  active: 'winter',
  winter: [school1448('winter', 'ابتدائي'), school1448('winter', 'متوسط')],
  summer: [school1448('summer', 'ابتدائي'), school1448('summer', 'متوسط')],
});

const defaultStages = (season: Season = 'winter'): BellStage[] => SCHOOL_1448()[season];
export const DEFAULT_BELL: BellSettings = SCHOOL_1448();

function normStages(x: unknown): BellStage[] | null {
  if (!Array.isArray(x)) return null;
  const out = x.filter(st => st && typeof st.name === 'string' && Array.isArray(st.rows)).slice(0, 4).map(st => ({
    name: String(st.name).trim().slice(0, 40) || 'مرحلة',
    rows: (st.rows as unknown[]).filter((r): r is BellRow => !!r && typeof r === 'object' && isTime((r as BellRow).start) && isTime((r as BellRow).end))
      .slice(0, 20).map(r => {
        const kind = r.kind === 'break' ? 'break' as const : 'period' as const;
        const label = kind === 'break' && typeof r.label === 'string' ? r.label.trim().slice(0, 20) : '';
        return label ? {kind, start: r.start, end: r.end, label} : {kind, start: r.start, end: r.end};
      }),
  }));
  return out.length ? out : null;
}

/** يتحقق من الإعداد ويكمل الناقص من الافتراضي. */
export function normalizeBell(x: unknown): BellSettings {
  const s = (x && typeof x === 'object' ? x : {}) as Partial<Record<keyof BellSettings, unknown>>;
  return {
    active: s.active === 'summer' ? 'summer' : 'winter',
    winter: normStages(s.winter) ?? defaultStages(),
    summer: normStages(s.summer) ?? defaultStages('summer'),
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
  // الفسح بلا اسم تُرقّم (الفسحة ١، ٢) إن كانت أكثر من واحدة، وذات الاسم (الطابور، الصلاة) تظهر باسمها
  const breaks = stage.rows.filter(r => r.kind === 'break' && !r.label).length;
  let p = 0, b = 0;
  return stage.rows.map(r => r.kind === 'period'
    ? {kind: 'period' as const, n: ++p, label: `الحصة ${p}`, start: r.start, end: r.end}
    : {kind: 'break' as const, n: ++b, label: r.label || (breaks > 1 ? `الفسحة ${b}` : 'الفسحة'), start: r.start, end: r.end});
}

export const stagePeriods = (stage?: BellStage): Period[] =>
  stageEvents(stage).filter(e => e.kind === 'period').map(e => ({n: e.n, start: e.start, end: e.end}));

export const ORDINALS = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة'];
export const periodName = (n: number) => ORDINALS[n - 1] ?? `${n}`;

/** وقت الحصة (بداية – نهاية) في المراحل المعطاة؛ إن اختلف بين المراحل يُذكر لكل مرحلة وقتها. */
export function periodTime(stages: BellStage[], n: number): string {
  const list = stages.map(st => ({name: st.name, p: stagePeriods(st).find(x => x.n === n)})).filter(x => x.p);
  const uniq = [...new Set(list.map(x => `${x.p!.start} – ${x.p!.end}`))];
  if (uniq.length <= 1) return uniq[0] ?? '';
  return list.map(x => `${x.name}: ${x.p!.start} – ${x.p!.end}`).join(' | ');
}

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
      else {
        // لم يُحفظ إعداد بعد: نبدأ بمراحل فصول المدرسة نفسها
        const c = await supabase().from('classes').select('stage');
        if (!c.error && c.data?.length) {
          // مراحل المدرسة من فصولها؛ إن كانت ابتدائي/متوسط فتوقيت المدرسة ١٤٤٨ جاهز لها
          const st = stagesFromClasses(c.data.map(x => x.stage));
          const def = SCHOOL_1448();
          const pick = (season: Season) => st.map(x => def[season].find(d => d.name === x.name) ?? x);
          setSettings({active: 'winter', winter: pick('winter'), summer: pick('summer')});
        }
      }
      setLoaded(true);
    })();
  }, []);
  return {settings, setSettings, saved, loaded};
}
