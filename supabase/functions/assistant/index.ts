// مساعد مدار: يجيب من يسأله عن طريقة استخدام البرنامج.
//
// مطفأ حتى يُضبط السر ASSISTANT_API_KEY في Supabase، ويتوقف فورًا بحذفه. ظهور الزر له مفتاح آخر في Vercel (SUPPORT_ASSISTANT).
// المفتاح هنا مستقل عن ANTHROPIC_API_KEY، حتى لا يشغّل المساعدُ صياغةَ ملاحظات الطلاب (student-comment) معه.
//
// الخصوصية: لا يقرأ المساعد أي بيانات من مدار: لا طلاب ولا مدارس ولا اسم السائل.
// يُرسل إلى Claude السؤال وما سبقه في المحادثة نفسها بعد حذف الأرقام الطويلة (6 خانات فأكثر) وأرقام الجوال والبريد والروابط، وواجهة السائل (معلم أو إدارة).
// ولا تُحفظ الأسئلة في مدار: الجدول assistant_usage فيه عدد الأسئلة فقط.
//
// قبل النشر نفّذ 070_assistant_usage.sql. وينشر بلا تحقق JWT لأن صفحة الدخول تستخدمه قبل تسجيل الدخول:
//   supabase functions deploy assistant --no-verify-jwt

import Anthropic from 'npm:@anthropic-ai/sdk@1.7.0';
import {createClient} from 'npm:@supabase/supabase-js@2.49.0';
import {redact} from '../student-comment/redact.ts';
import {helpText} from './help.ts';
import {parseChat} from './chat.ts';

// الحد اليومي: للشخص، ثم لكل مجموعة. من لم يدخل له حد منفصل، فلا يستهلك العابثُ حصةَ المعلمين.
const LIMITS = {
  user: {each: 20, all: 150},
  guest: {each: 8, all: 50},
};

const SYSTEM = `أنت «مساعد مدار»، تجيب مستخدمي برنامج مدار للإدارة المدرسية عن طريقة استخدامه.

- أجب من الدليل أدناه فقط. إن لم تجد الجواب فيه فقل إنك لا تعرفه، واقترح «اتصل بنا» لمراسلة الدعم. لا تخترع زرًا أو صفحة.
- اكتب بعربية سهلة وقصيرة. اذكر أسماء الأزرار والصفحات كما في الدليل بين «». إن كانت الإجابة خطوات فرقّمها. نص عادي بلا علامات تنسيق مثل ** أو #.
- يصلك مع السؤال نوع واجهة السائل: ابدأ بما يخصه. إن كان المطلوب من صلاحيات المدير وحده فأخبر السائل بذلك.
- ليس لديك وصول إلى بيانات المدرسة أو الطلاب أو الحسابات، ولا تستطيع تنفيذ أي شيء بدل المستخدم. إن سُئلت عن طالب أو درجة أو حساب بعينه فوضّح ذلك، ودلّ السائل على الصفحة التي يجدها فيها.
- إن كتب السائل اسم طالب أو معلومات عنه فلا تكررها، واطلب منه بلطف ألا يكتبها هنا.
- الأسئلة خارج استخدام مدار: اعتذر في جملة واحدة وقل إنك مخصص لمدار.
- مدار برنامج مستقل، وليس تابعًا رسميًا لوزارة التعليم.

<الدليل>
${helpText()}
</الدليل>`;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function reply(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {status, headers: {...cors, 'Content-Type': 'application/json'}});
}

/** بصمة لا تُعرف منها هوية صاحبها، وتتغير كل يوم. */
async function fingerprint(value: string, secret: string): Promise<string> {
  const day = new Date().toISOString().slice(0, 10);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${day}|${value}`));
  return [...new Uint8Array(sig)].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', {headers: cors});
  if (req.method !== 'POST') return reply({error: 'طريقة غير مدعومة'}, 405);

  const apiKey = Deno.env.get('ASSISTANT_API_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!apiKey || !serviceKey) return reply({error: 'المساعد غير مفعّل الآن.'}, 503);

  let input: unknown;
  try { input = await req.json(); } catch { return reply({error: 'طلب غير صالح'}, 400); }
  const chat = parseChat(input);
  if ('error' in chat) return reply({error: chat.error}, 400);

  // مفتاح الخدمة هنا لغرضين فقط: معرفة هل السائل داخل بحسابه، وعدّ الأسئلة.
  const db = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey, {auth: {persistSession: false}});
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const user = token ? (await db.auth.getUser(token)).data.user : null;
  const group = user ? 'user' : 'guest';
  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';
  const {data: verdict, error: limitError} = await db.rpc('assistant_take', {
    p_key: `${group}:${await fingerprint(user?.id ?? ip, serviceKey)}`, p_key_max: LIMITS[group].each,
    p_group: `all:${group}`, p_group_max: LIMITS[group].all,
  });
  // إن تعذر العدّ نرفض، حتى لا يعمل المساعد بلا حدود.
  if (limitError) { console.error('assistant_take failed', limitError.message); return reply({error: 'المساعد غير متاح الآن.'}, 503); }
  if (verdict === 'key') return reply({error: 'وصلت إلى حد الأسئلة لهذا اليوم. جرّب غدًا أو راسلنا من «اتصل بنا».'}, 429);
  if (verdict !== 'ok') return reply({error: 'المساعد مشغول اليوم. جرّب غدًا أو راسلنا من «اتصل بنا».'}, 429);

  const model = Deno.env.get('ASSISTANT_MODEL') || 'claude-haiku-5-5';
  const who = chat.audience === 'admin' ? 'واجهة الإدارة' : 'واجهة المعلم';
  const client = new Anthropic({apiKey, timeout: 40_000, maxRetries: 1});
  try {
    const res = await client.beta.messages.create({
      model,
      max_tokens: 3000, // سقف للتكلفة: الإجابات قصيرة
      // عند رفض الطلب لسبب أمني يُعاد تلقائيًا على نموذج بديل. Haiku لا يدعم ذلك.
      ...(model.includes('haiku') ? {} : {betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const}),
      output_config: {effort: 'low'},
      system: [{type: 'text', text: SYSTEM, cache_control: {type: 'ephemeral'}}],
      messages: chat.messages.map((m, i) => ({
        role: m.role,
        content: m.role === 'user'
          ? `${i === chat.messages.length - 1 ? `(السائل يستخدم ${who}${user ? '' : '، ولم يسجل دخوله بعد'})\n` : ''}${redact(m.text, '')}`
          : m.text,
      })),
    });
    if (res.stop_reason === 'refusal') return reply({error: 'لا أستطيع الإجابة عن هذا السؤال. جرّب صياغة أخرى.'}, 422);
    const text = res.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
      .map(b => b.text).join('').trim();
    if (!text || res.stop_reason === 'max_tokens') return reply({error: 'لم تكتمل الإجابة. حاول مرة أخرى.'}, 502);
    return reply({text});
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return reply({error: 'المساعد مشغول الآن. حاول بعد دقيقة.'}, 429);
    if (e instanceof Anthropic.APIError) console.error('Anthropic API error', e.status, e.message);
    else console.error('Unexpected error', e instanceof Error ? e.message : 'unknown');
    return reply({error: 'تعذر الوصول إلى المساعد الآن.'}, 502);
  }
});
