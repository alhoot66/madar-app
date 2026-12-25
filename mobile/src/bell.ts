export type BellRow = {kind: 'period' | 'break'; start: string; end: string; label?: string};
export type BellStage = {name: string; rows: BellRow[]};
export type Season = 'winter' | 'summer';
export type BellSettings = {active: Season; winter: BellStage[]; summer: BellStage[]};
export type Period = {n: number; start: string; end: string};

export const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const isTime = (x: unknown): x is string => typeof x === 'string' && /^\d{2}:\d{2}$/.test(x);

export const ORDINALS = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة'];
export const periodName = (n: number) => ORDINALS[n - 1] ?? `${n}`;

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

export function normalizeBell(x: unknown): BellSettings | null {
  if (!x || typeof x !== 'object') return null;
  const s = x as Partial<Record<keyof BellSettings, unknown>>;
  const winter = normStages(s.winter);
  const summer = normStages(s.summer);
  if (!winter && !summer) return null;
  return {active: s.active === 'summer' ? 'summer' : 'winter', winter: winter ?? summer ?? [], summer: summer ?? winter ?? []};
}

export const activeStages = (s: BellSettings) => s[s.active];

export function stageIndex(stages: BellStage[], classStage?: string | null): number {
  const norm = (x: string) => x.replace(/^ال/, '').replace(/[ةه]$/, '').trim();
  const c = (classStage ?? '').trim();
  if (!c) return 0;
  const i = stages.findIndex(st => c.includes(norm(st.name)) || st.name.includes(c));
  return i < 0 ? 0 : i;
}

export function stagePeriods(stage?: BellStage): Period[] {
  if (!stage) return [];
  let p = 0;
  return stage.rows.filter(r => r.kind === 'period').map(r => ({n: ++p, start: r.start, end: r.end}));
}

export const DEFAULT_PERIODS: Period[] = Array.from({length: 7}, (_, i) => ({n: i + 1, start: '00:00', end: '00:00'}));
