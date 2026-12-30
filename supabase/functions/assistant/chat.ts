// التحقق من المحادثة القادمة من المتصفح. الحدود هنا تحمي التكلفة أيضًا.
export const MAX_QUESTION = 500;
export const MAX_ANSWER = 2000;
/** السؤال الجديد ومعه آخر ثلاثة أسئلة وإجاباتها. */
export const MAX_MESSAGES = 7;

export type ChatMessage = {role: 'user' | 'assistant'; text: string};
export type Chat = {audience: 'teacher' | 'admin'; messages: ChatMessage[]};

export function parseChat(input: unknown): Chat | {error: string} {
  const bad = {error: 'طلب غير صالح'};
  if (!input || typeof input !== 'object') return bad;
  const {audience, messages} = input as {audience?: unknown; messages?: unknown};
  if (!Array.isArray(messages) || messages.length > MAX_MESSAGES || messages.length % 2 !== 1) return bad;
  const out: ChatMessage[] = [];
  for (const [i, m] of messages.entries()) {
    const role = i % 2 === 0 ? 'user' : 'assistant'; // سؤال ثم إجابة، والأخير سؤال
    if (!m || typeof m !== 'object' || m.role !== role || typeof m.text !== 'string') return bad;
    const text = m.text.trim();
    if (!text) return {error: 'اكتب سؤالك أولًا'};
    if (text.length > (role === 'user' ? MAX_QUESTION : MAX_ANSWER)) return {error: `السؤال طويل. الحد ${MAX_QUESTION} حرف.`};
    out.push({role, text});
  }
  return {audience: audience === 'admin' ? 'admin' : 'teacher', messages: out};
}
