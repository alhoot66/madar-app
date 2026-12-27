// اختبار قراءة ملف المعلمين والتحقق من الصفوف، بلا قاعدة بيانات.
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {writeFileSync, mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

const require = createRequire(import.meta.url);
const root = new URL('..', import.meta.url);

async function loadTs(rel) {
  const ts = require('typescript');
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL(rel, root), 'utf8');
  const out = ts.transpileModule(src, {compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020, moduleResolution: ts.ModuleResolutionKind.Bundler}}).outputText;
  const dest = new URL(`../.tmp-test/${rel.replace(/[\\/]/g, '_')}.mjs`, import.meta.url);
  mkdirSync(new URL('../.tmp-test/', import.meta.url), {recursive: true});
  // rewrite relative imports to the transpiled siblings
  const rewritten = out.replace(/from '\.\/([^']+)'/g, (_, name) => `from './lib_${name}.ts.mjs'`).replace(/from '\.\.\/lib\/([^']+)'/g, (_, name) => `from './lib_${name}.ts.mjs'`);
  writeFileSync(dest, rewritten);
  return dest;
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const namesUrl = await loadTs('lib/names.ts');
await loadTs('lib/phone.ts');
await loadTs('lib/variant.ts');
await loadTs('lib/roles.ts');
await loadTs('lib/login-number.ts');
await loadTs('lib/staff-paste.ts');
const xlsxUrl = await loadTs('lib/xlsx.ts');
const importUrl = await loadTs('lib/teacher-import.ts');
const {buildXlsx, decodeCsv, parseCsv} = await import(xlsxUrl.href);
const {parseTeacherGrid, templateRows, latinDigits} = await import(importUrl.href);
void namesUrl;

assert(latinDigits('١٠٩٨٧٦٥٤٣٢') === '1098765432', 'الأرقام العربية');

const ctx = {
  teachers: [{user_id: 't1', full_name: 'سالم محمد', role: 'teacher'}],
  classes: [{id: 'c1', name: 'الأول المتوسط / أ'}, {id: 'c2', name: 'الثاني المتوسط / ب'}],
  subjects: [{id: 's1', name: 'الرياضيات'}, {id: 's2', name: 'العلوم'}],
};

const grid = [
  ['الاسم الكامل', 'نوع الحساب', 'البريد الإلكتروني', 'كلمة المرور', 'الفصل المسند', 'المادة', 'رقم الجوال'],
  ['نورة أحمد العتيبي', 'معلمة', 'noura@school.sa', '', 'الأول المتوسط / أ', 'الرياضيات', '٠٥٠١٢٣٤٥٦٧'],
  ['نورة أحمد العتيبي', 'معلمة', 'noura@school.sa', '', 'الثاني المتوسط / ب', 'العلوم', ''],
  ['سالم محمد', 'معلم', '', '', 'الأول المتوسط / أ', 'الرياضيات', ''],
  ['فهد سعد', 'معلم', 'not-an-email', '', '', '', ''],
  ['منى خالد', 'معلمة', '', '', 'فصل غير موجود', 'الرياضيات', ''],
  ['نورة أحمد العتيبي', 'معلمة', 'noura@school.sa', '', 'الأول المتوسط / أ', 'الرياضيات', ''],
  ['ريم يوسف', 'معلمة', 'noura@school.sa', '', '', '', ''],
  ['هند علي', 'معلمة', '482915@login.madarschool.net', '', '', '', ''],
];

const rows = parseTeacherGrid(grid, ctx);
assert(rows[0].state === 'new' && rows[0].class_id === 'c1' && rows[0].phone === '966501234567', 'صف جديد صالح مع أرقام عربية');
assert(rows[1].state === 'new' && rows[1].class_id === 'c2', 'صف ثان لنفس المعلمة بإسناد آخر');
assert(rows[2].state === 'existing', 'معلم موجود');
assert(rows[3].state === 'invalid' && rows[3].issues.some(x => x.includes('البريد')), 'بريد غير صالح');
assert(rows[4].state === 'invalid' && rows[4].issues.some(x => x.includes('الفصل')), 'فصل غير معروف');
assert(rows[5].state === 'duplicate', 'إسناد مكرر');
assert(rows[6].state === 'duplicate' || rows[6].state === 'invalid', 'بريد مكرر لاسم مختلف');
assert(rows[7].state === 'invalid' && rows[7].issues.some(x => x.includes('أرقام الدخول')), 'بريد رقم الدخول مرفوض');

const xlsx = buildXlsx(templateRows(true));
writeFileSync(new URL('../.tmp-test/template.xlsx', import.meta.url), xlsx);
const readExcel = (await import('read-excel-file/node')).default;
const sheets = await readExcel(Buffer.from(xlsx));
const parsed = parseTeacherGrid(sheets[0].data, {...ctx, teachers: []});
assert(parsed.length === 3 && parsed[0].full_name.includes('نورة') && parsed[0].issues.some(x => x.includes('المثال')), 'قراءة ملف النموذج');

const csvUtf = 'الاسم الكامل,نوع الحساب,البريد الإلكتروني,كلمة المرور,الفصل المسند,المادة,رقم الجوال\nنورة أحمد العتيبي,معلمة,,,الأول المتوسط / أ,الرياضيات,\n';
const csvRows = parseTeacherGrid(parseCsv(csvUtf), ctx);
assert(csvRows[0].state === 'new', 'CSV UTF-8');

mkdirSync(new URL('../.tmp-test/', import.meta.url), {recursive: true});
const csvPath = new URL('../.tmp-test/win1256.csv', import.meta.url);
const py = spawnSync('python3', ['-c', 'import pathlib,sys; pathlib.Path(sys.argv[1]).write_bytes(sys.argv[2].encode("cp1256"))', csvPath.pathname, csvUtf], {encoding: 'utf8'});
assert(py.status === 0, 'تعذر إنشاء CSV بترميز 1256: ' + py.stderr);
const buf = (await import('node:fs')).readFileSync(csvPath);
const decoded = decodeCsv(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
assert(decoded.includes('الاسم الكامل'), 'فك ترميز Windows-1256');
const winRows = parseTeacherGrid(parseCsv(decoded), ctx);
assert(winRows[0].full_name.includes('نورة') && winRows[0].class_id === 'c1', 'استيراد CSV ويندوز');

console.log('ok', {rows: rows.map(r => [r.full_name, r.state, r.issues.join('|')]), template: parsed[0].full_name});
