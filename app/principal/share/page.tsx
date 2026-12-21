'use client';
import {useEffect, useState} from 'react';
import Link from 'next/link';
import {PrincipalShell} from '../../_components/PrincipalShell';

// «مشاركة بوابة مدار» كما صممها المستخدم (2026-12-20): رابط النظام وزر نسخ.
// الرابط يكتبه المدير مرة ويُحفظ على جهازه، لأن رابط النسخة على الإنترنت لم يُعتمد بعد.
const KEY = 'madar_share_link';

export default function SharePage() {
  return <PrincipalShell title="مشاركة النظام">{() => <Share/>}</PrincipalShell>;
}

function Share() {
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => { try { setLink(localStorage.getItem(KEY) ?? ''); } catch {} }, []);
  const save = (v: string) => { setLink(v); setCopied(false); try { localStorage.setItem(KEY, v); } catch {} };
  async function copy() {
    if (!link.trim()) return;
    try { await navigator.clipboard.writeText(link.trim()); setCopied(true); } catch { setCopied(false); }
  }
  const btn: React.CSSProperties = {background: 'var(--d-main)', color: 'white', border: 'none', padding: '12px 20px', borderRadius: 8, cursor: 'pointer', textDecoration: 'none', display: 'inline-block', fontFamily: 'inherit', fontWeight: 700};
  return (
    <div style={{maxWidth: 700, margin: '16px auto 0', background: 'white', padding: 30, borderRadius: 12, boxShadow: '0 2px 10px rgba(0,0,0,0.06)', textAlign: 'center'}}>
      <h2 style={{color: 'var(--d-side)', margin: '0 0 10px'}}>مشاركة بوابة مدار</h2>
      <p style={{color: '#64748b', fontSize: 14, margin: '0 0 20px'}}>يمكنك نسخ رابط النظام ومشاركته مع المعلمين أو الإدارة</p>
      <div style={{display: 'flex', gap: 10, marginBottom: 12}}>
        <input value={link} onChange={e => save(e.target.value)} placeholder="الصق رابط النظام هنا مرة واحدة" aria-label="رابط النظام"
          style={{flex: 1, padding: 12, border: '1px solid #cbd5e1', borderRadius: 8, textAlign: 'left', direction: 'ltr', fontSize: 15}}/>
        <button type="button" onClick={copy} style={btn}>نسخ</button>
      </div>
      {copied && <p role="status" style={{color: '#166534', fontWeight: 700, margin: '0 0 12px'}}>تم نسخ الرابط!</p>}
      <p style={{color: '#64748b', fontSize: 14, margin: '8px 0 20px'}}>ولإضافة معلم إلى مدرستك أرسل له رمز دعوة من <Link href="/admin/teachers" style={{color: 'var(--d-main)', fontWeight: 700}}>إضافة المعلمين</Link>.</p>
      <Link href="/principal" style={{...btn, background: '#475569'}}>العودة للرئيسية</Link>
    </div>
  );
}
