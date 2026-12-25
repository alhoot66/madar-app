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
// النشر: انظر README.md في هذا المجلد.

import {createClient} from 'npm:@supabase/supabase-js@2.49.0';

const MAX_ROWS = 200;
// مراحل الوكيل والمرشد الطلابي (profiles.staff_stage، ملف 050).
const STAGES = ['ابتدائي', 'متوسط', 'ثانوي'];
// اختصاص الوكيل: شؤون الطلاب، أو شؤون المعلمين، أو الشؤون المدرسية والتعليمية (profiles.staff_duty، ملفا 052 و053).
const DUTIES = ['students', 'teachers', 'school'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

type Row = {full_name: string; email: string; role: 'teacher' | 'deputy' | 'counselor'};
type Result = {email: string; full_name: string; role: string; stage?: string; duty?: string; status: 'created' | 'exists' | 'invalid' | 'duplicate' | 'error'; temp_password?: string; user_id?: string; message?: string};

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
  let input: {staff?: unknown};
  try { input = await req.json(); } catch { return reply({error: 'طلب غير صالح'}, 400); }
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
    if (!full_name || !EMAIL_RE.test(email)) { results.push({...base, status: 'invalid', message: 'الاسم أو البريد غير صالح'}); continue; }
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
