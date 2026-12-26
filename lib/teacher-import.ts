// قراءة ملف منسوبي المدرسة (معلمون ووكلاء ومرشدون) والتحقق من كل صف قبل الإضافة.
import {normalize} from './names';
import {normalizePhone} from './phone';
import {roleLabel, splitChoice, type StaffChoice} from './roles';
import {roleFromText} from './staff-paste';
import {isLoginEmail} from './login-number';

export const TEACHER_TEMPLATE_HEADERS = ['الاسم الكامل', 'نوع الحساب', 'البريد الإلكتروني', 'كلمة المرور', 'الفصل المسند', 'المادة', 'رقم الجوال'] as const;

export type ImportState = 'new' | 'existing' | 'invalid' | 'duplicate';

export type SchoolClass = {id: string; name: string};
export type SchoolSubject = {id: string; name: string};
export type SchoolTeacher = {user_id: string; full_name: string; role: string};

export type ParsedTeacherRow = {
  line: number;
  full_name: string;
  role: StaffChoice;
  email: string;
  password: string;
  phone: string;
  class_name: string;
  subject_name: string;
  class_id: string | null;
  subject_id: string | null;
  existing_id: string | null;
  state: ImportState;
  issues: string[];
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_HEADERS = ['الاسم الكامل', 'الاسم', 'اسم المعلم', 'اسم المعلمة', 'اسم الموظف', 'name', 'full name', 'full_name'];
const ROLE_HEADERS = ['نوع الحساب', 'الدور', 'الوظيفة', 'العمل الحالي', 'المسمى', 'role', 'job', 'position'];
const EMAIL_HEADERS = ['البريد الإلكتروني', 'البريد الالكتروني', 'البريد', 'الإيميل', 'الايميل', 'ايميل', 'email', 'e-mail', 'mail'];
const PASS_HEADERS = ['كلمة المرور', 'كلمة السر', 'password', 'pass'];
const CLASS_HEADERS = ['الفصل المسند', 'الفصل', 'الشعبة', 'class', 'section'];
const PHONE_HEADERS = ['رقم الجوال', 'الجوال', 'جوال', 'رقم الهاتف', 'الهاتف', 'phone', 'mobile'];
const SUBJECT_HEADERS = ['المادة', 'المادة المسندة', 'subject'];

export function latinDigits(s: string): string {
  return s.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06F0));
}

export function cellText(v: unknown): string {
  if (v == null || v === '') return '';
  if (typeof v === 'number' && Number.isFinite(v)) {
    // الأرقام الطويلة: نتجنّب الصيغة العلمية.
    if (Math.abs(v) >= 1e9 && Math.abs(v) < 1e12) return String(Math.round(v));
    return String(v);
  }
  if (v instanceof Date) return '';
  return latinDigits(String(v)).replace(/\s+/g, ' ').trim();
}

const normHeader = (s: string) => latinDigits(s).trim().toLowerCase().replace(/\s+/g, ' ');
const headerMatch = (cell: string, list: string[]) => {
  const c = normHeader(cell);
  return list.some(h => c === h || c.startsWith(h + ' ') || c.startsWith(h + '('));
};

export function findHeaderRow(grid: unknown[][]): number {
  const top = grid.slice(0, 15);
  return top.findIndex(r => r.some(c => headerMatch(cellText(c), NAME_HEADERS) || headerMatch(cellText(c), EMAIL_HEADERS)));
}

function colIndex(header: string[], list: string[], not?: string[]): number {
  return header.findIndex(c => headerMatch(c, list) && !(not && headerMatch(c, not)));
}

function matchNamed(name: string, items: {id: string; name: string}[]): {id: string; name: string} | 'ambiguous' | null {
  const raw = latinDigits(name).replace(/\s+/g, ' ').trim();
  if (!raw) return null;
  const exact = items.filter(x => x.name.trim() === raw);
  if (exact.length === 1) return exact[0];
  const n = normalize(raw);
  const loose = items.filter(x => normalize(latinDigits(x.name)) === n);
  if (loose.length === 1) return loose[0];
  if (loose.length > 1) return 'ambiguous';
  return null;
}

export function templateRows(girls: boolean): string[][] {
  return [
    [...TEACHER_TEMPLATE_HEADERS],
    ...(girls ? [
      ['نورة أحمد العتيبي', 'معلمة', 'noura@example.com', '', 'الأول المتوسط / أ', 'الرياضيات', '0500000001'],
      ['سارة علي الشهري', 'وكيلة', 'sara@example.com', '', '', '', ''],
      ['هند محمد الزهراني', 'موجهة طلابية', 'hind@example.com', '', '', '', ''],
    ] : [
      ['محمد أحمد العتيبي', 'معلم', 'mohammed@example.com', '', 'الأول المتوسط / أ', 'الرياضيات', '0500000001'],
      ['سعد علي الشهري', 'وكيل', 'saad@example.com', '', '', '', ''],
      ['فيصل محمد الزهراني', 'مرشد طلابي', 'faisal@example.com', '', '', '', ''],
    ]),
  ];
}

export function parseTeacherGrid(
  grid: unknown[][],
  ctx: {
    teachers: SchoolTeacher[];
    classes: SchoolClass[];
    subjects: SchoolSubject[];
  },
): ParsedTeacherRow[] {
  if (!grid.length) return [];
  let headerAt = findHeaderRow(grid);
  const header = headerAt >= 0 ? grid[headerAt].map(cellText) : [];
  let nameCol = 0, roleCol = 1, emailCol = 2, passCol = 3, classCol = 4, subjectCol = 5, phoneCol = 6;
  if (headerAt >= 0) {
    nameCol = colIndex(header, NAME_HEADERS);
    roleCol = colIndex(header, ROLE_HEADERS, NAME_HEADERS);
    emailCol = colIndex(header, EMAIL_HEADERS);
    passCol = colIndex(header, PASS_HEADERS);
    classCol = colIndex(header, CLASS_HEADERS);
    subjectCol = colIndex(header, SUBJECT_HEADERS);
    phoneCol = colIndex(header, PHONE_HEADERS);
  } else {
    headerAt = -1;
  }

  const teachersByName = new Map<string, SchoolTeacher[]>();
  for (const t of ctx.teachers) {
    const k = normalize(t.full_name);
    teachersByName.set(k, [...(teachersByName.get(k) ?? []), t]);
  }

  // من كُتب بريده في صف واحد وتكرر اسمه بلا بريد هو الشخص نفسه، فلا يُضاف مرتين.
  const emailsByName = new Map<string, Set<string>>();
  for (const r of grid.slice(headerAt + 1)) {
    const k = normalize(cellText(nameCol >= 0 ? r?.[nameCol] : '')), e = cellText(emailCol >= 0 ? r?.[emailCol] : '').toLowerCase();
    if (k && e) emailsByName.set(k, (emailsByName.get(k) ?? new Set()).add(e));
  }

  const seenEmail = new Map<string, number>();
  const seenRole = new Map<string, StaffChoice>();
  const seenAssign = new Set<string>();
  const seenNameOnly = new Map<string, number>();

  const rows: ParsedTeacherRow[] = [];
  for (let i = headerAt + 1; i < grid.length; i++) {
    const r = grid[i] ?? [];
    const full_name = cellText(nameCol >= 0 ? r[nameCol] : '');
    const role_text = cellText(roleCol >= 0 ? r[roleCol] : '');
    let email = cellText(emailCol >= 0 ? r[emailCol] : '').toLowerCase();
    const password = cellText(passCol >= 0 ? r[passCol] : '');
    const class_name = cellText(classCol >= 0 ? r[classCol] : '');
    const subject_name = cellText(subjectCol >= 0 ? r[subjectCol] : '');
    const phone_text = cellText(phoneCol >= 0 ? r[phoneCol] : '');
    if (!full_name && !phone_text && !email && !password && !class_name && !subject_name) continue;
    if (headerMatch(full_name, NAME_HEADERS)) continue;
    const nameKey = normalize(full_name);
    const known = emailsByName.get(nameKey);
    if (!email && known?.size === 1) email = [...known][0];
    const role = roleFromText(role_text);
    const base = splitChoice(role).role;

    const issues: string[] = [];
    if (!full_name || full_name.length < 3) issues.push('الاسم ناقص');
    if (full_name.length > 120) issues.push('الاسم أطول من المسموح');
    // الأرقام وحدها ملف قديم بلا عناوين كان عموده الثاني رقم الهوية: يُتجاهل.
    if (role_text && !/^\d+$/.test(role_text) && role === 'teacher' && !/معلم|مدرس|teacher/i.test(role_text)) issues.push('نوع الحساب غير معروف. اكتب: معلم أو وكيل أو مرشد');
    if (email && !EMAIL_RE.test(email)) issues.push('البريد غير صالح');
    if (isLoginEmail(email)) issues.push('هذا النطاق محجوز لأرقام الدخول');
    if (/@example\.com$/.test(email)) issues.push('هذا صف المثال. احذفه أو اكتب بريدًا حقيقيًا');
    const phone = phone_text ? normalizePhone(phone_text) ?? '' : '';
    if (phone_text && !/^9665\d{8}$/.test(phone)) issues.push('رقم الجوال غير صحيح. مثال: 0501234567');
    if (password && !email) issues.push('كلمة المرور تحتاج بريدًا');
    if (password && password.length < 8) issues.push('كلمة المرور 8 خانات على الأقل');
    if ((class_name && !subject_name) || (!class_name && subject_name)) issues.push('الفصل والمادة يُكتبان معًا');

    let class_id: string | null = null, subject_id: string | null = null;
    if (class_name) {
      const m = matchNamed(class_name, ctx.classes);
      if (m === 'ambiguous') issues.push('اسم الفصل يطابق أكثر من فصل');
      else if (!m) issues.push('الفصل غير موجود في المدرسة');
      else class_id = m.id;
    }
    if (subject_name) {
      const m = matchNamed(subject_name, ctx.subjects);
      if (m === 'ambiguous') issues.push('اسم المادة يطابق أكثر من مادة');
      else if (!m) issues.push('المادة غير موجودة في المدرسة');
      else subject_id = m.id;
    }

    const named = teachersByName.get(nameKey) ?? [];
    const sameRole = named.filter(t => t.role === base);
    const existing_id: string | null = sameRole.length === 1 ? sameRole[0].user_id : null;
    if (sameRole.length > 1) issues.push('الاسم يطابق أكثر من حساب في المدرسة');
    else if (!sameRole.length && named.length) issues.push(`الاسم مسجّل في المدرسة بنوع حساب آخر (${roleLabel(named[0].role, false)})`);

    if (base !== 'teacher' && (class_name || subject_name)) issues.push('الفصل والمادة للمعلم فقط. اتركهما فارغين');
    const personKey = email || nameKey;
    if (seenRole.has(personKey) && seenRole.get(personKey) !== role) issues.push('نوع الحساب مختلف عن صف سابق لنفس الشخص');

    const assignKey = `${personKey}|${class_id ?? class_name}|${subject_id ?? subject_name}`;
    let state: ImportState = issues.length ? 'invalid' : existing_id ? 'existing' : 'new';

    if (state !== 'invalid') {
      if (email && seenEmail.has(email) && seenEmail.get(email) !== i) {
        // نفس المعلم في صف لاحق لإسناد فصل آخر: ليس تكرارًا إن اختلف الفصل/المادة.
        const first = rows.find(x => x.email === email);
        if (first && normalize(first.full_name) !== nameKey) { state = 'duplicate'; issues.push('البريد مكرر لاسم مختلف'); }
      }
      if (base !== 'teacher' && seenRole.has(personKey) && state !== 'duplicate') {
        state = 'duplicate'; issues.push('الاسم مكرر في الملف');
      }
      if (base === 'teacher' && !email && seenNameOnly.has(nameKey) && !class_id) {
        state = 'duplicate'; issues.push('الاسم مكرر في الملف');
      }
      if (base === 'teacher' && seenAssign.has(assignKey) && (class_id || subject_id || (!email && !class_id))) {
        if (class_id || (!email && seenNameOnly.has(nameKey))) {
          state = 'duplicate'; issues.push(class_id ? 'الإسناد مكرر في الملف' : 'الصف مكرر في الملف');
        }
      }
    }

    if (email) seenEmail.set(email, i);
    if (!seenRole.has(personKey)) seenRole.set(personKey, role);
    if (!email) seenNameOnly.set(nameKey, i);
    seenAssign.add(assignKey);

    rows.push({
      line: i + 1, full_name, role, email, password, phone, class_name, subject_name,
      class_id, subject_id, existing_id, state, issues,
    });
  }
  return rows;
}

export function importable(rows: ParsedTeacherRow[]) {
  return rows.filter(r => r.state === 'new' || r.state === 'existing');
}
