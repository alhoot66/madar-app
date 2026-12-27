'use client';
import {useCallback, useEffect, useState} from 'react';
import Link from 'next/link';
import {PrincipalShell} from '../../_components/PrincipalShell';
import {JoinRequests, StaffJoinRequests, StaffSignupRequests} from '../../_components/JoinRequests';
import {supabase} from '../../../lib/supabase';
import {buildSchoolLink, buildStaffLink, linkError} from '../../../lib/school-link';
import {waLink} from '../../../lib/messages';

// «مشاركة بوابة مدار» كما صممها المستخدم (2026-12-20): رابط النظام وزر نسخ.
// الرابط خاص بالمدرسة ويُنشأ تلقائيًا: يختار منه المعلم اسمه، ويوافق المدير هنا مرة واحدة.
type Info = {token: string; names: number; joined: number};

export default function SharePage() {
  return <PrincipalShell title="مشاركة النظام">{({girls, profile}) => <Share girls={girls} school={profile.schools?.name ?? 'المدرسة'}/>}</PrincipalShell>;
}

function Share({girls, school}: {girls: boolean; school: string}) {
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const load = useCallback(async (renew = false) => {
    const {data, error} = await supabase().rpc('school_link', {p_renew: renew});
    if (error) { setError(/function|schema/i.test(error.message) ? 'شغّل ملف madar-principal-all.sql في Supabase أولًا (القسم 043)' : linkError(error)); return; }
    setError(''); setInfo(data as Info);
  }, []);
  useEffect(() => { load(); }, [load]);

  const link = info ? buildSchoolLink(info.token) : '';
  const text = `السلام عليكم\nرابط مدار لتحضير الطلاب في ${school}:\n${link}\n\nافتح الرابط من جوالك واضغط على اسمك. لا يحتاج كلمة مرور.\nاحفظ الرابط، فمنه تدخل كل يوم، ولا ترسله خارج المدرسة.`;
  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2500); }
    catch { setError('تعذر النسخ. انسخ الرابط يدويًا.'); }
  }
  async function renew() {
    if (!confirm('سيتوقف الرابط القديم وتُحذف الطلبات المعلقة. من وافقت عليهم من قبل لا يتأثرون. هل تريد رابطًا جديدًا؟')) return;
    setCopied(false);
    await load(true);
  }

  const btn: React.CSSProperties = {background: 'var(--d-main)', color: 'white', border: 'none', padding: '12px 20px', borderRadius: 8, cursor: 'pointer', textDecoration: 'none', display: 'inline-block', fontFamily: 'inherit', fontSize: 15, fontWeight: 700};
  return (
    <>
      <div style={{maxWidth: 700, margin: '16px auto 0', background: 'white', padding: 30, borderRadius: 12, boxShadow: '0 2px 10px rgba(0,0,0,0.06)', textAlign: 'center', boxSizing: 'border-box'}}>
        <h2 style={{color: 'var(--d-side)', margin: '0 0 10px'}}>مشاركة بوابة مدار</h2>
        <p style={{color: '#64748b', fontSize: 14, margin: '0 0 20px'}}>أرسل الرابط في {girls ? 'مجموعة المعلمات. كل معلمة تضغط على اسمها' : 'مجموعة المعلمين. كل معلم يضغط على اسمه'}، ثم توافق أنت بالأسفل مرة واحدة. بلا كلمة مرور.</p>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 12}}>
          <input readOnly value={link} onFocus={e => e.target.select()} aria-label="رابط المدرسة"
            style={{flex: 1, minWidth: 200, padding: 12, border: '1px solid #cbd5e1', borderRadius: 8, textAlign: 'left', direction: 'ltr', fontSize: 15}}/>
          <button type="button" onClick={copy} disabled={!info} style={btn}>نسخ</button>
          {info && <a href={waLink(text)} target="_blank" rel="noreferrer" style={{...btn, background: '#166534'}}>إرسال بالواتساب</a>}
        </div>
        {copied && <p role="status" style={{color: '#166534', fontWeight: 700, margin: '0 0 12px'}}>تم نسخ الرابط مع الرسالة!</p>}
        {error && <p role="alert" style={{color: '#a12222', margin: '0 0 12px'}}>{error}</p>}
        {info && <p style={{color: '#64748b', fontSize: 14, margin: '8px 0 20px'}}>
          {info.names === 0
            ? <b style={{color: '#a12222'}}>لا توجد أسماء في الرابط بعد.</b>
            : <>الأسماء في الرابط: {info.names}، دخل منهم {info.joined}.</>}{' '}
          <Link href="/admin/assignments" style={{color: 'var(--d-main)', fontWeight: 700}}>أضف أسماء</Link>
        </p>}
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center'}}>
          <Link href="/principal" style={{...btn, background: '#475569'}}>العودة للرئيسية</Link>
          {info && <button type="button" onClick={renew} style={{...btn, background: 'white', color: '#475569', border: '1px solid #cbd5e1'}}>تغيير الرابط</button>}
        </div>
      </div>
      <StaffSignupRequests girls={girls} onChange={() => load()}/>
      <StaffShare girls={girls} school={school}/>
      {info && <JoinRequests girls={girls} onChange={() => load()}/>}
    </>
  );
}

/** رابط دخول الوكلاء والمرشدين المضافين بالاسم (054). لا يظهر إلا إذا وُجد أحد منهم. */
function StaffShare({girls, school}: {girls: boolean; school: string}) {
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const load = useCallback(async (renew = false) => {
    const {data, error} = await supabase().rpc('staff_link', {p_renew: renew});
    if (error) { if (renew) setError(linkError(error)); return; } // قبل تنفيذ 054 لا يظهر القسم
    setError(''); setInfo(data as Info);
  }, []);
  useEffect(() => { load(); }, [load]);
  if (!info || info.names === 0) return null;

  const link = buildStaffLink(info.token);
  const text = `السلام عليكم\nرابط دخول الإدارة في مدار، ${school}:\n${link}\n\nافتح الرابط واضغط على اسمك، ثم أخبر ${girls ? 'المديرة' : 'المدير'} برقم الطلب الذي يظهر لك.\nالرابط خاص بك، لا ترسله لأحد.`;
  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2500); }
    catch { setError('تعذر النسخ. انسخ الرابط يدويًا.'); }
  }
  const btn: React.CSSProperties = {background: 'var(--d-main)', color: 'white', border: 'none', padding: '12px 20px', borderRadius: 8, cursor: 'pointer', textDecoration: 'none', display: 'inline-block', fontFamily: 'inherit', fontSize: 15, fontWeight: 700};
  return (
    <>
      <div style={{maxWidth: 700, margin: '16px auto 0', background: 'white', padding: 30, borderRadius: 12, boxShadow: '0 2px 10px rgba(0,0,0,0.06)', textAlign: 'center', boxSizing: 'border-box'}}>
        <h2 style={{color: 'var(--d-side)', margin: '0 0 10px', fontSize: 19}}>{girls ? 'رابط الوكيلات والموجهات' : 'رابط الوكلاء والمرشدين'}</h2>
        <p style={{color: '#64748b', fontSize: 14, margin: '0 0 20px'}}>أرسله لهم على الخاص، وليس في {girls ? 'مجموعة المعلمات' : 'مجموعة المعلمين'}. كل واحد يضغط على اسمه، ثم توافق عليه وحده.</p>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 12}}>
          <input readOnly value={link} onFocus={e => e.target.select()} aria-label="رابط الوكلاء والمرشدين"
            style={{flex: 1, minWidth: 200, padding: 12, border: '1px solid #cbd5e1', borderRadius: 8, textAlign: 'left', direction: 'ltr', fontSize: 15}}/>
          <button type="button" onClick={copy} style={btn}>نسخ</button>
          <a href={waLink(text)} target="_blank" rel="noreferrer" style={{...btn, background: '#166534'}}>إرسال بالواتساب</a>
        </div>
        {copied && <p role="status" style={{color: '#166534', fontWeight: 700, margin: '0 0 12px'}}>تم نسخ الرابط مع الرسالة!</p>}
        {error && <p role="alert" style={{color: '#a12222', margin: '0 0 12px'}}>{error}</p>}
        <p style={{color: '#64748b', fontSize: 14, margin: '8px 0 14px'}}>الأسماء في الرابط: {info.names}، دخل منهم {info.joined}.</p>
        <button type="button" onClick={() => { if (confirm('سيتوقف رابط الإدارة القديم وتُحذف طلباته المعلقة. من وافقت عليهم من قبل لا يتأثرون. هل تريد رابطًا جديدًا؟')) load(true); }}
          style={{...btn, background: 'white', color: '#475569', border: '1px solid #cbd5e1'}}>تغيير الرابط</button>
      </div>
      <StaffJoinRequests girls={girls} onChange={() => load()}/>
    </>
  );
}
