'use client';
import {useState} from 'react';
import {SUPPORT_EMAIL} from '../../lib/support';
import {APP_TITLE, APP_VERSION} from '../../lib/variant';

const KINDS = ['مشكلة', 'اقتراح', 'سؤال'] as const;
const HINT: Record<(typeof KINDS)[number], string> = {
  'مشكلة': 'مثال: أضغط على زر الطباعة ولا يحصل شيء.',
  'اقتراح': 'مثال: أتمنى إضافة ...',
  'سؤال': 'مثال: كيف أضيف فصلًا جديدًا؟',
};

/** نموذج التواصل: يجهّز رسالة بريد فيها نوعها واسم المدرسة ونوع الحساب. لا يُحفظ شيء في مدار. */
export function ContactForm({school, account}: {school?: string | null; account?: string}) {
  const [kind, setKind] = useState<(typeof KINDS)[number]>('مشكلة');
  const [body, setBody] = useState('');
  const [typedSchool, setTypedSchool] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState<'' | 'mail' | 'message'>('');

  const card: React.CSSProperties = {marginTop: 18, background: 'white', borderRadius: 12, padding: 20, border: '1px solid #e2e8f0', color: '#1e293b'};

  const from = school || typedSchool.trim();
  const message = [
    'السلام عليكم',
    `نوع الرسالة: ${kind}`,
    from ? `المدرسة: ${from}` : null,
    account ? `الحساب: ${account}` : null,
    `البرنامج: ${APP_TITLE}${APP_VERSION ? ` ${APP_VERSION}` : ''}`,
    '',
    body.trim(),
  ].filter(l => l !== null).join('\n').trim();

  const mail = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`مدار: ${kind}`)}&body=${encodeURIComponent(message.replace(/\n/g, '\r\n'))}`;
  const needText = () => setError('اكتب رسالتك أولًا.');
  async function copy(text: string, what: 'mail' | 'message') {
    if (what === 'message' && !body.trim()) { needText(); return; }
    try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(''), 2500); }
    catch { setError('تعذر النسخ. حدد النص وانسخه يدويًا.'); }
  }

  const field: React.CSSProperties = {width: '100%', boxSizing: 'border-box', padding: 12, border: '1px solid #cbd5e1', borderRadius: 8, fontFamily: 'inherit', fontSize: 16};
  const label: React.CSSProperties = {display: 'block', margin: '16px 0 6px', fontWeight: 700};
  const send: React.CSSProperties = {display: 'block', width: '100%', boxSizing: 'border-box', padding: 14, border: 0, borderRadius: 8, background: '#166534', color: 'white', textAlign: 'center', textDecoration: 'none', fontFamily: 'inherit', fontSize: 17, fontWeight: 700, cursor: 'pointer'};
  const small: React.CSSProperties = {border: '1px solid #cbd5e1', background: 'white', borderRadius: 6, padding: '4px 10px', fontFamily: 'inherit', fontSize: 14, cursor: 'pointer'};
  return (
    <section style={card}>
      <div role="group" aria-label="نوع الرسالة" style={{display: 'flex', gap: 8}}>
        {KINDS.map(k => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
            style={{flex: 1, minHeight: 46, borderRadius: 8, border: '1.5px solid var(--d-main)', background: kind === k ? 'var(--d-main)' : 'white', color: kind === k ? 'white' : 'var(--d-main)', fontFamily: 'inherit', fontSize: 16, fontWeight: 700, cursor: 'pointer'}}>{k}</button>
        ))}
      </div>
      {!school && <>
        <label htmlFor="contact-school" style={label}>اسم المدرسة (اختياري)</label>
        <input id="contact-school" value={typedSchool} maxLength={100} onChange={e => setTypedSchool(e.target.value)} style={field}/>
      </>}
      <label htmlFor="contact-body" style={label}>رسالتك</label>
      <textarea id="contact-body" rows={5} maxLength={800} placeholder={HINT[kind]} value={body} onChange={e => { setBody(e.target.value); setError(''); }} style={{...field, resize: 'vertical'}}/>
      <p style={{margin: '10px 0 16px', padding: '10px 12px', borderRadius: 8, background: '#fef3c7', color: '#78350f', fontSize: 14, lineHeight: 1.8}}>
        لا تكتب أسماء الطلاب أو أي معلومات عنهم، ولا ترسل صورة تظهر فيها.
      </p>
      {/* رابط حقيقي ليفتحه تطبيق أندرويد (AndroidLinks) وسطح المكتب. برنامج سطح المكتب يلتقط روابط _blank فقط. */}
      {body.trim()
        ? <a href={mail} target={process.env.NEXT_PUBLIC_DESKTOP === '1' ? '_blank' : undefined} rel="noreferrer" style={send}>إرسال بالبريد</a>
        : <button type="button" onClick={needText} style={send}>إرسال بالبريد</button>}
      {error && <p role="alert" style={{color: '#a12222', margin: '10px 0 0'}}>{error}</p>}
      <p style={{margin: '16px 0 0', fontSize: 14, color: '#475569', lineHeight: 2}}>
        ما فتح البريد؟ انسخ الرسالة وأرسلها من بريدك إلى <b dir="ltr">{SUPPORT_EMAIL}</b><br/>
        <button type="button" onClick={() => copy(SUPPORT_EMAIL, 'mail')} style={small}>{copied === 'mail' ? 'تم النسخ' : 'نسخ البريد'}</button>{' '}
        <button type="button" onClick={() => copy(message, 'message')} style={small}>{copied === 'message' ? 'تم النسخ' : 'نسخ الرسالة'}</button>
      </p>
      {body.trim() && <details style={{marginTop: 10, fontSize: 14, color: '#475569'}}>
        <summary style={{cursor: 'pointer'}}>الرسالة كما ستُرسل</summary>
        <p style={{whiteSpace: 'pre-wrap', background: '#f8fafc', borderRadius: 8, padding: 12, margin: '8px 0 0', lineHeight: 1.8}}>{message}</p>
      </details>}
    </section>
  );
}
