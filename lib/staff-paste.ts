// قراءة قائمة المعلمين الملصوقة من Excel أو نور أو مدرستي (أعمدة مفصولة بـ Tab أو فاصلة).

import type {StaffChoice} from './roles';
import {isLoginEmail} from './login-number';
export type ParsedStaff = {full_name: string; email: string; role: StaffChoice; state: 'new' | 'invalid' | 'duplicate'};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_HEADERS = ['الاسم', 'اسم', 'الاسم الكامل', 'اسم المعلم', 'اسم المعلمة', 'اسم الموظف', 'name', 'full name', 'full_name', 'teacher'];
const EMAIL_HEADERS = ['البريد', 'البريد الإلكتروني', 'البريد الالكتروني', 'الإيميل', 'الايميل', 'ايميل', 'email', 'e-mail', 'mail'];
const ROLE_HEADERS = ['الدور', 'الوظيفة', 'العمل الحالي', 'المسمى', 'role', 'job', 'position'];

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const matches = (cell: string, list: string[]) => { const c = norm(cell); return list.some(h => c === h || c.includes(h)); };
// للعناوين فقط: مطابقة كاملة أو بداية الخلية، حتى لا يُحسب اسم مثل «قاسم» عنوانًا.
const isHeader = (cell: string, list: string[]) => { const c = norm(cell); return list.some(h => c === h || c.startsWith(h + ' ') || c.startsWith(h + '(')); };

export function roleFromText(s: string): StaffChoice {
  const role = /مرشد|موجه|counsel/i.test(s) ? 'counselor' : /وكيل|deputy|vice/i.test(s) ? 'deputy' : null;
  if (!role) return 'teacher';
  if (role === 'deputy' && /ش[ؤئ]ون/.test(s)) {
    if (/طلاب|طالب/.test(s)) return 'deputy:students';
    if (/معلم|مدرسين/.test(s)) return 'deputy:teachers';
    if (/مدرسي|تعليم/.test(s)) return 'deputy:school';
  }
  if (/ابتدائ/.test(s)) return `${role}:ابتدائي`;
  if (/متوسط/.test(s)) return `${role}:متوسط`;
  if (/ثانو/.test(s)) return `${role}:ثانوي`;
  return role;
}

function splitRow(line: string, delim: string): string[] {
  if (delim === '\t') return line.split('\t').map(c => c.trim());
  // فاصلة أو فاصلة منقوطة، مع دعم القيم بين علامتي تنصيص.
  const out: string[] = []; let cur = ''; let q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (!q && ch === delim) { out.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

export function parseStaff(text: string): ParsedStaff[] {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return [];
  const delim = lines.some(l => l.includes('\t')) ? '\t' : lines.some(l => l.includes(';')) && !lines.some(l => l.includes(',')) ? ';' : lines.some(l => l.includes(',')) ? ',' : '،';
  let rows = lines.map(l => splitRow(l, delim));

  // أعمدة الاسم والبريد والدور: من صف العناوين إن وجد، وإلا بالتخمين.
  let nameCol = -1, emailCol = -1, roleCol = -1;
  const head = rows[0];
  if (head.some(c => isHeader(c, EMAIL_HEADERS) || isHeader(c, NAME_HEADERS)) && !head.some(c => EMAIL_RE.test(c))) {
    emailCol = head.findIndex(c => matches(c, EMAIL_HEADERS));
    nameCol = head.findIndex((c, i) => i !== emailCol && matches(c, NAME_HEADERS));
    roleCol = head.findIndex((c, i) => i !== emailCol && i !== nameCol && matches(c, ROLE_HEADERS));
    rows = rows.slice(1);
  }
  const width = Math.max(...rows.map(r => r.length), 0);
  if (emailCol < 0) {
    let best = -1, bestCount = 0;
    for (let i = 0; i < width; i++) {
      const n = rows.filter(r => r[i]?.includes('@')).length;
      if (n > bestCount) { best = i; bestCount = n; }
    }
    emailCol = best;
  }
  if (nameCol < 0) {
    // أول عمود فيه حروف (عربية أو لاتينية) وليس بريدًا ولا رقمًا.
    for (let i = 0; i < width && nameCol < 0; i++) {
      if (i === emailCol) continue;
      if (rows.some(r => r[i] && /[؀-ۿa-zA-Z]/.test(r[i]) && !r[i].includes('@') && !/وكيل|معلم|مرشد|موجه/.test(r[i]))) nameCol = i;
    }
  }

  const seen = new Set<string>();
  return rows.map(r => {
    const full_name = (nameCol >= 0 ? r[nameCol] : '')?.replace(/\s+/g, ' ').trim() ?? '';
    const email = (emailCol >= 0 ? r[emailCol] : '')?.trim().toLowerCase() ?? '';
    const role = roleCol >= 0 ? roleFromText(r[roleCol] ?? '') : roleFromText(r.filter((_, i) => i !== nameCol && i !== emailCol).join(' '));
    // بلا بريد: يُضاف بالاسم فقط، ويدخل لاحقًا بالرابط (المعلم برابط المدرسة، والوكيل والمرشد برابط الإدارة).
    const key = email || `name:${full_name}`;
    let state: ParsedStaff['state'] = 'new';
    if (!full_name || (email && (!EMAIL_RE.test(email) || isLoginEmail(email)))) state = 'invalid';
    else if (seen.has(key)) state = 'duplicate';
    else seen.add(key);
    return {full_name, email, role, state};
  });
}
