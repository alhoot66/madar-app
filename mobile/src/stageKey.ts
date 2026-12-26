/** مرحلة لائحة السلوك من مرحلة الفصل. نفس lib/violations.ts حتى يتعرّف الجوال على الثانوي. */
export type Stage = 'ابتدائي' | 'متوسط' | 'ثانوي';

export function stageKey(classStage?: string | null): Stage {
  const s = classStage ?? '';
  if (s.includes('ابتدائ')) return 'ابتدائي';
  if (s.includes('ثانو')) return 'ثانوي';
  return 'متوسط';
}
