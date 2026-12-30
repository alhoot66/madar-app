// تحليل النتائج: حساب داخل الجهاز من مجاميع الكشف نفسه، ولا يُرسل شيء إلى أي خدمة.

/** التصنيفات وحدودها (نسبة من الدرجة الكاملة) كما في ملف «تحليل النتائج» الذي يستخدمه المعلم. */
export const CATEGORIES: {name: string; from: number; group: string}[] = [
  {name: 'ممتاز مرتفع (أ+)', from: 95, group: 'ممتاز'},
  {name: 'ممتاز (أ)', from: 90, group: 'ممتاز'},
  {name: 'جيد جدًا مرتفع (ب+)', from: 85, group: 'جيد جدًا'},
  {name: 'جيد جدًا (ب)', from: 80, group: 'جيد جدًا'},
  {name: 'جيد مرتفع (ج+)', from: 75, group: 'جيد'},
  {name: 'جيد (ج)', from: 70, group: 'جيد'},
  {name: 'مقبول مرتفع (د+)', from: 60, group: 'مقبول'},
  {name: 'مقبول (د)', from: 50, group: 'مقبول'},
  {name: 'أقل من نصف الدرجة', from: 0, group: 'أقل من النصف'},
];

const round1 = (n: number) => Math.round(n * 10) / 10;

export type Slice = {name: string; count: number; percent: number};
export type Analysis = {
  count: number; average: number; averagePercent: number; high: number; low: number;
  /** من حصلوا على نصف الدرجة فأكثر. */
  half: Slice; categories: (Slice & {from: number})[]; groups: Slice[];
};

/** sums: مجاميع من اكتمل رصدهم فقط. max: الدرجة الكاملة. */
export function analyse(sums: number[], max: number): Analysis | null {
  if (!sums.length || !(max > 0)) return null;
  const n = sums.length;
  const slice = (name: string, count: number): Slice => ({name, count, percent: round1(count / n * 100)});
  // المقارنة بالضرب والتقريب: 85% من 60 = 51 تمامًا، دون فروق الكسور.
  const reaches = (s: number, from: number) => Math.round(s * 1e4) >= Math.round(from * max * 100);
  const counts = CATEGORIES.map(() => 0);
  for (const s of sums) counts[CATEGORIES.findIndex(c => reaches(s, c.from))]++;
  const names = [...new Set(CATEGORIES.map(c => c.group))];
  const avg = sums.reduce((a, b) => a + b, 0) / n;
  return {
    count: n, average: round1(avg), averagePercent: round1(avg / max * 100), high: Math.max(...sums), low: Math.min(...sums),
    half: slice('نصف الدرجة فأكثر', n - counts[counts.length - 1]),
    categories: CATEGORIES.map((c, i) => ({...slice(c.name, counts[i]), from: Math.round(c.from * max) / 100})),
    groups: names.map(g => slice(g, counts.reduce((a, x, i) => a + (CATEGORIES[i].group === g ? x : 0), 0))),
  };
}
