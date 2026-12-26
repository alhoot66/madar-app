// إنشاء حسابات المعلمين والوكلاء دفعة واحدة (حتى 200 حساب في الطلب).
//
// يستدعيها المدير من صفحة «المعلمون» (الويب وبرنامج سطح المكتب) بجلسته نفسها.
// مفتاح الخدمة SUPABASE_SERVICE_ROLE_KEY يبقى هنا على خادم Supabase ولا يصل إلى أي جهاز.
//
// الأمان:
//   - نتحقق من رمز دخول المتصل (JWT) ثم من أن حسابه في profiles مدير (role = 'admin') ونشط.
//   - رقم المدرسة يؤخذ من قاعدة البيانات، لا من الطلب، فلا يمكن الإضافة إلى مدرسة أخرى.
//   - البريد المسجّل مسبقًا لا يُلمس: يعود بالحالة 'exists'.
//
// وللمدير أيضًا على حساب واحد في مدرسته (action): كلمة مرور جديدة، أو إضافة البريد وتعديله.
//
// ولكل المنسوبين (action): حالة الدخول، وإصدار رقم دخول وكلمة مرور مؤقتة لمن لم يدخل بعد.
//
// النشر: انظر README.md في هذا المجلد.

import {createClient, type SupabaseClient} from 'npm:@supabase/supabase-js@2.49.0';

const MAX_ROWS = 200;
const MAX_LOGINS = 40;
// مراحل الوكيل والمرشد الطلابي (profiles.staff_stage، ملف 050).
const STAGES = ['ابتدائي', 'متوسط', 'ثانوي'];
// اختصاص الوكيل: شؤون الطلاب، أو شؤون المعلمين، أو الشؤون المدرسية والتعليمية (profiles.staff_duty، ملفا 052 و053).
const DUTIES = ['students', 'teachers', 'school'];
const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
// من ليس له بريد يدخل برقم من 6 أرقام، محفوظ بريدًا على نطاق مدار (انظر lib/login-number.ts).
// لا تُضبط سجلات بريد لـ login.madarschool.net. النطاق القديم .invalid يُقبل للقراءة فقط.
const LOGIN_DOMAIN = '@login.madarschool.net';
const LEGACY_LOGIN_DOMAIN = '@login.madar.invalid';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const reservedLoginEmail = (email: string) => {
  const e = email.trim().toLowerCase();
  return e.endsWith(LOGIN_DOMAIN) || e.endsWith(LEGACY_LOGIN_DOMAIN);
};

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function reply(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {status, headers: {...cors, 'Content-Type': 'application/json'}});
}

// كلمة مرور مؤقتة من 10 خانات، بلا الحروف المتشابهة (0/O و1/l/I).
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
function tempPassword(len = 10): string {
  const bytes = new Uint32Array(len);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => ALPHABET[b % ALPHABET.length]).join('');
}

function loginNumber(): string {
  // 20 بتًا عشوائيًا (حتى 1048575)، ونعيد إن لم يكن من 6 أرقام، فتتساوى فرص كل الأرقام.
  for (;;) {
    const n = crypto.getRandomValues(new Uint32Array(1))[0] >>> 12;
    if (n >= 100000 && n <= 999999) return String(n);
  }
}

const isTaken = (e: {code?: string; message: string}) => e.code === 'email_exists' || /already (been )?registered|already exists/i.test(e.message);

/** ينفّذ العمل على القائمة، خمسة في كل مرة، ويحفظ الترتيب. */
async function inBatches<T, R>(list: T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < list.length; i += 5) out.push(...await Promise.all(list.slice(i, i + 5).map(work)));
  return out;
}

type Row = {full_name: string; email: string; role: 'teacher' | 'deputy' | 'counselor'};
type Result = {email: string; full_name: string; role: string; stage?: string; duty?: string; status: 'created' | 'exists' | 'invalid' | 'duplicate' | 'error'; temp_password?: string; user_id?: string; message?: string};

async function linkAccount(admin: SupabaseClient, schoolId: string, id: string): Promise<boolean> {
  const {error} = await admin.from('profiles').update({no_account: false}).eq('user_id', id).eq('school_id', schoolId);
  return !error;
}

/** عملية على حساب واحد: reset_password أو set_email. حساب المدير نفسه لا يُغيَّر من هنا. */
async function accountAction(admin: SupabaseClient, schoolId: string, input: Record<string, unknown>): Promise<Response> {
  const id = typeof input.user_id === 'string' ? input.user_id : '';
  if (!UUID_RE.test(id)) return reply({error: 'طلب غير صالح'}, 400);
  const {data: target, error: tErr} = await admin.from('profiles').select('user_id,full_name,role,no_account').eq('user_id', id).eq('school_id', schoolId).maybeSingle();
  if (tErr) return reply({error: 'تعذرت قراءة الحساب. حاول مرة أخرى'}, 500);
  if (!target) return reply({error: 'الاسم غير موجود في مدرستك'}, 404);
  if (target.role === 'admin') return reply({error: 'حساب المدير لا يُغيَّر من هنا'}, 403);

  // الاسم المضاف بلا بريد (no_account) ليس له حساب دخول بعد.
  const {data: found, error: gErr} = await admin.auth.admin.getUserById(id);
  if (gErr && gErr.status !== 404) return reply({error: 'تعذرت قراءة الحساب. حاول مرة أخرى'}, 500);
  const account = found?.user ?? null;
  const password = tempPassword();

  if (input.action === 'reset_password') {
    if (!account?.email) return reply({error: 'لا يوجد بريد لهذا الحساب. أضف البريد أولًا'}, 400);
    const {error} = await admin.auth.admin.updateUserById(id, {password, user_metadata: {must_change_password: true}});
    if (error) return reply({error: 'تعذر تغيير كلمة المرور. حاول مرة أخرى'}, 500);
    if (target.no_account && !await linkAccount(admin, schoolId, id)) return reply({error: 'لم يكتمل ربط الحساب. حاول مرة أخرى'}, 500);
    return reply({email: account.email, temp_password: password});
  }

  if (input.action !== 'set_email') return reply({error: 'طلب غير صالح'}, 400);
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!EMAIL_RE.test(email) || reservedLoginEmail(email)) return reply({error: 'البريد غير صالح'}, 400);
  // من له بريد من قبل تبقى كلمة مروره كما هي. وغيره يحتاج كلمة مرور مؤقتة.
  const first = !account?.email;
  const login = first ? {password, user_metadata: {must_change_password: true, full_name: target.full_name}} : {};
  // الحساب الجديد يأخذ رقم الاسم نفسه، فيبقى إسناده وجدوله كما هما.
  const {error} = account
    ? await admin.auth.admin.updateUserById(id, {email, email_confirm: true, ...login})
    : await admin.auth.admin.createUser({id, email, email_confirm: true, ...login});
  if (error) {
    return isTaken(error) ? reply({error: 'هذا البريد مسجّل لحساب آخر'}, 409) : reply({error: 'تعذر حفظ البريد. حاول مرة أخرى'}, 500);
  }
  if (target.no_account && !await linkAccount(admin, schoolId, id)) {
    // لا نحذف حساب الدخول عند الفشل: حذفه يحذف الاسم وجدوله (041).
    return reply({error: 'حُفظ البريد ولم يكتمل ربط الحساب. اضغط «كلمة مرور جديدة» للمحاولة مرة أخرى'}, 500);
  }
  return reply(first ? {email, temp_password: password} : {email});
}

type Member = {user_id: string; full_name: string; role: string; no_account: boolean};
type LoginState = 'none' | 'waiting' | 'entered' | 'phone' | 'error';

/** none بلا حساب، waiting له حساب ولم يدخل، entered دخل من قبل، phone يدخل من جواله برابط المدرسة. */
async function loginState(admin: SupabaseClient, m: Member): Promise<{state: LoginState; email?: string}> {
  const {data, error} = await admin.auth.admin.getUserById(m.user_id);
  if (error && error.status !== 404) return {state: 'error'};
  const user = data?.user;
  if (!user) return {state: 'none'};
  if (!user.email) return {state: 'phone'};
  return {state: user.last_sign_in_at ? 'entered' : 'waiting', email: user.email};
}

/** logins_status لكل المدرسة، أو issue_logins لقائمة محددة. من دخل من قبل لا يُلمس حسابه أبدًا. */
async function loginsAction(admin: SupabaseClient, schoolId: string, input: Record<string, unknown>): Promise<Response> {
  let query = admin.from('profiles').select('user_id,full_name,role,no_account')
    .eq('school_id', schoolId).neq('role', 'admin').eq('active', true).order('full_name');
  if (input.action === 'issue_logins') {
    const raw = input.user_ids;
    if (!Array.isArray(raw) || !raw.length || raw.length > MAX_LOGINS || !raw.every(x => typeof x === 'string' && UUID_RE.test(x))) return reply({error: 'طلب غير صالح'}, 400);
    const ids = [...new Set(raw)];
    query = query.in('user_id', ids);
  }
  const {data: members, error} = await query;
  if (error) return reply({error: 'تعذرت قراءة الأسماء. حاول مرة أخرى'}, 500);

  const results = await inBatches((members ?? []) as Member[], async m => {
    const now = await loginState(admin, m);
    if (input.action === 'logins_status') return {user_id: m.user_id, state: now.state};
    if (now.state !== 'none' && now.state !== 'waiting') return {user_id: m.user_id, state: now.state};

    const password = tempPassword();
    const user_metadata = {must_change_password: true, full_name: m.full_name};
    let email = now.email;
    if (email) {
      const {error} = await admin.auth.admin.updateUserById(m.user_id, {password, user_metadata});
      if (error) return {user_id: m.user_id, state: 'error'};
    } else {
      // الرقم العشوائي قد يكون مستخدمًا، فنجرب غيره.
      for (let i = 0; i < 5 && !email; i++) {
        const next = loginNumber() + LOGIN_DOMAIN;
        const {error} = await admin.auth.admin.createUser({id: m.user_id, email: next, email_confirm: true, password, user_metadata});
        if (!error) email = next;
        else if (!isTaken(error)) break;
      }
      if (!email) return {user_id: m.user_id, state: 'error'};
    }
    // عند الفشل يبقى الحساب بحالة waiting، فتكفي إعادة الإصدار.
    if (m.no_account && !await linkAccount(admin, schoolId, m.user_id)) return {user_id: m.user_id, state: 'error'};
    return {user_id: m.user_id, state: 'waiting', email, temp_password: password};
  });
  return reply({results});
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', {headers: cors});
  if (req.method !== 'POST') return reply({error: 'طريقة غير مدعومة'}, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return reply({error: 'الدالة غير مهيأة على الخادم'}, 500);
  const admin = createClient(url, serviceKey, {auth: {persistSession: false, autoRefreshToken: false}});

  // 1) من المتصل؟
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!jwt) return reply({error: 'سجّل الدخول أولًا'}, 401);
  const {data: {user}, error: userErr} = await admin.auth.getUser(jwt);
  if (userErr || !user) return reply({error: 'سجّل الدخول أولًا'}, 401);

  // 2) هل هو مدير نشط؟ ومن أي مدرسة؟
  const {data: me} = await admin.from('profiles').select('school_id,role,active').eq('user_id', user.id).maybeSingle();
  if (!me || me.role !== 'admin' || me.active === false) return reply({error: 'هذه العملية للمدير فقط'}, 403);
  const schoolId: string = me.school_id;

  // 3) قراءة الطلب
  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return reply({error: 'طلب غير صالح'}, 400); }
  if (!input || typeof input !== 'object') return reply({error: 'طلب غير صالح'}, 400);
  if (input.action === 'logins_status' || input.action === 'issue_logins') return loginsAction(admin, schoolId, input);
  if (input.action !== undefined) return accountAction(admin, schoolId, input);
  if (!Array.isArray(input.staff) || input.staff.length === 0) return reply({error: 'لا توجد أسماء'}, 400);
  if (input.staff.length > MAX_ROWS) return reply({error: `الحد ${MAX_ROWS} حساب في المرة الواحدة`}, 400);

  const results: Result[] = [];
  const seen = new Set<string>();
  for (const raw of input.staff as Record<string, unknown>[]) {
    const full_name = typeof raw?.full_name === 'string' ? raw.full_name.trim().slice(0, 120) : '';
    const email = typeof raw?.email === 'string' ? raw.email.trim().toLowerCase() : '';
    const role: Row['role'] = raw?.role === 'deputy' || raw?.role === 'counselor' ? raw.role : 'teacher';
    // المرحلة للوكيل والمرشد فقط، ولا تُرسل إلى الجدول إلا إذا اختيرت.
    const stage = role !== 'teacher' && STAGES.includes(raw?.stage as string) ? raw.stage as string : undefined;
    const duty = role === 'deputy' && DUTIES.includes(raw?.duty as string) ? raw.duty as string : undefined;
    const base = {email, full_name, role, ...(stage ? {stage} : {}), ...(duty ? {duty} : {})};
    if (!full_name || !EMAIL_RE.test(email) || reservedLoginEmail(email)) { results.push({...base, status: 'invalid', message: 'الاسم أو البريد غير صالح'}); continue; }
    if (seen.has(email)) { results.push({...base, status: 'duplicate', message: 'مكرر في القائمة'}); continue; }
    seen.add(email);

    const given = typeof raw?.password === 'string' ? raw.password : '';
    if (given && given.length < 8) { results.push({...base, status: 'invalid', message: 'كلمة المرور 8 خانات على الأقل'}); continue; }
    const generated = !given;
    const password = given || tempPassword();
    const {data: created, error} = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: {must_change_password: generated, full_name},
    });
    if (error || !created?.user) {
      const msg = error?.message ?? '';
      const exists = (error as {code?: string} | null)?.code === 'email_exists' || /already (been )?registered|already exists/i.test(msg);
      results.push(exists ? {...base, status: 'exists', message: 'البريد مسجّل مسبقًا، لم يُغيَّر'} : {...base, status: 'error', message: msg || 'تعذر الإنشاء'});
      continue;
    }

    const {error: pErr} = await admin.from('profiles').insert({user_id: created.user.id, school_id: schoolId, full_name, role, ...(stage ? {staff_stage: stage} : {}), ...(duty ? {staff_duty: duty} : {})});
    if (pErr) {
      // لا نترك حسابًا بلا ملف في المدرسة.
      await admin.auth.admin.deleteUser(created.user.id);
      results.push({...base, status: 'error', message: /staff_stage|staff_duty/.test(pErr.message) ? 'نفّذ ملفات 050 و052 و053 في Supabase أولًا' : 'تعذر ربط الحساب بالمدرسة'});
      continue;
    }
    results.push({...base, status: 'created', temp_password: password, user_id: created.user.id});
  }

  return reply({results});
});
