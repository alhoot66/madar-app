// رموز قصيرة للفصول، حتى يتسع الجدول العام (35 حصة في الأسبوع) في ورقة واحدة.
// «الرابع الابتدائي / أ» ← «4/أ»، و«الأول المتوسط / أ» ← «1م/أ».

const GRADES: [RegExp, number][] = [
  [/^الاولى?(?= |$)/, 1], [/^الثانيه?(?= |$)/, 2], [/^الثالثه?(?= |$)/, 3],
  [/^الرابعه?(?= |$)/, 4], [/^الخامسه?(?= |$)/, 5], [/^السادسه?(?= |$)/, 6],
];
const norm = (s: string) => s.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();

function classCode(name: string, stage?: string | null): string {
  const [head, section, ...rest] = name.split('/').map(x => x.trim());
  if (rest.length) return name;
  const h = norm(head).replace(/^الصف /, '');
  const grade = GRADES.find(([re]) => re.test(h))?.[1];
  if (!grade) return name;
  const where = `${h} ${norm(stage ?? '')}`;
  const letter = /متوسط/.test(where) ? 'م' : /ثانوي/.test(where) ? 'ث' : '';
  return `${grade}${letter}${section ? `/${section}` : ''}`;
}

/** رمز كل فصل. إن تشابه رمزان يبقى الاسم الكامل للفصلين حتى لا يختلطا. */
export function classCodes(classes: {id: string; name: string; stage?: string | null}[]): Map<string, string> {
  const codes = classes.map(c => classCode(c.name, c.stage));
  return new Map(classes.map((c, i) => [c.id, codes.filter(x => x === codes[i]).length > 1 ? c.name : codes[i]]));
}
