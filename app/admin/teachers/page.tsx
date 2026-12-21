'use client';
import {useEffect, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../../lib/supabase';
import {useAdmin} from '../../../lib/useAdmin';
import {roleLabel, STAFF_ROLES, type StaffRole} from '../../../lib/roles';
import {invokeCreateStaff} from '../../../lib/create-staff';
import {BulkStaff} from './BulkStaff';

type Member = {user_id: string; full_name: string; role: string; active: boolean};
type Invite = {id: string; full_name: string; code: string; created_at: string; expires_at: string; role: string};

const card: React.CSSProperties = {background: 'white', borderRadius: 16, boxShadow: '0 4px 14px rgba(74,15,36,0.07)'};

const JOIN_URL = 'https://madar-teacher.vercel.app/join';

export default function Teachers() {
  const {ready, profile, theme: t} = useAdmin();
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [newCode, setNewCode] = useState<{full_name: string; code: string} | null>(null);
  const [created, setCreated] = useState<{full_name: string; email: string; password: string} | null>(null);
  const [role, setRole] = useState<StaffRole>('teacher');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState('');
  const girls = profile?.schools?.school_type === 'girls';
  const teacherWord = girls ? 'المعلمة' : 'المعلم';
  const roleWord = (r: string) => roleLabel(r, girls);
  const expired = (inv: Invite) => new Date(inv.expires_at).getTime() < Date.now();
  const expiryText = (inv: Invite) => expired(inv) ? 'انتهت صلاحيته' : `صالح حتى ${new Date(inv.expires_at).toLocaleDateString('ar-SA')}`;

  async function load() {
    const db = supabase();
    const [m, i] = await Promise.all([
      db.from('profiles').select('user_id,full_name,role,active').order('full_name'),
      db.from('teacher_invites').select('id,full_name,code,created_at,expires_at,role').is('used_by', null).order('created_at', {ascending: false}),
    ]);
    if (m.error || i.error) { setError('تعذر تحميل المعلمين. تأكد من تنفيذ ملفي 004 و005 في Supabase.'); return; }
    setMembers((m.data ?? []).filter(x => x.role !== 'admin'));
    setInvites(i.data ?? []);
  }
  useEffect(() => { if (ready) load(); }, [ready]);

  // إنشاء حساب واحد مباشرة بكلمة مرور مؤقتة (نفس دالة الإضافة الجماعية).
  async function createOne(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(''); setCreated(null); setNewCode(null);
    // بلا بريد: رمز دعوة من 6 حروف، وصاحبه ينشئ حسابه بنفسه ببريده.
    if (!email.trim()) {
      const {data: code, error: invErr} = await supabase().rpc('create_teacher_invite', {p_full_name: name.trim(), p_role: role});
      setBusy(false);
      if (invErr || !code) { setError(invErr?.message || 'تعذر إنشاء رمز الدعوة'); return; }
      setNewCode({full_name: name.trim(), code: code as string});
      setName(''); setRole('teacher'); load();
      return;
    }
    const {data, error} = await invokeCreateStaff({staff: [{full_name: name.trim(), email: email.trim(), role}]});
    setBusy(false);
    const r = (data?.results ?? [])[0] as {status: string; temp_password?: string; message?: string} | undefined;
    if (error || !r) {
      let msg = 'تعذر الاتصال بدالة الإنشاء. تأكد من نشر bulk-create-staff في Supabase.';
      try { const body = await (error as {context?: Response})?.context?.json(); if (body?.error) msg = body.error; } catch {}
      setError(msg); return;
    }
    if (r.status !== 'created' || !r.temp_password) { setError(r.message || 'تعذر إنشاء الحساب'); return; }
    setCreated({full_name: name.trim(), email: email.trim().toLowerCase(), password: r.temp_password});
    setName(''); setEmail(''); setRole('teacher'); load();
  }

  async function removeInvite(id: string) {
    if (!confirm('حذف هذه الدعوة؟ لن يعمل رمزها بعد الحذف.')) return;
    const {error} = await supabase().from('teacher_invites').delete().eq('id', id);
    if (error) setError('تعذر حذف الدعوة'); else load();
  }

  async function toggle(m: Member) {
    if (m.active && !confirm(`إيقاف حساب ${m.full_name}؟ لن يستطيع الدخول إلى بيانات المدرسة حتى تعيد تفعيله.`)) return;
    const {error} = await supabase().rpc('set_member_active', {p_user_id: m.user_id, p_active: !m.active});
    if (error) setError(error.message || 'تعذر تحديث الحساب'); else load();
  }

  async function removeMember(m: Member) {
    if (!confirm(`حذف ${m.full_name} نهائيًا من المدرسة؟ يُحذف حسابه وإسناده وجدوله، ولا يمكن التراجع.`)) return;
    const {error} = await supabase().rpc('remove_member', {p_user_id: m.user_id});
    if (error) setError(/function|schema/i.test(error.message) ? 'شغّل ملف madar-principal-all.sql في Supabase أولًا' : error.message || 'تعذر الحذف'); else load();
  }

  // رسالة الحساب الجديد: بلا روابط، لأن رابط برنامج سطح المكتب (tauri://) لا يفتح عند المعلم.
  function accountText(c: {full_name: string; email: string; password: string}) {
    return `السلام عليكم ${c.full_name}\nأُنشئ لك حساب في ${profile?.schools?.name ?? 'المدرسة'} على تطبيق مدار.\nالبريد: ${c.email}\nكلمة المرور المؤقتة: ${c.password}\nادخل بهما من شاشة الدخول في تطبيق مدار، وسيُطلب منك اختيار كلمة مرور جديدة.`;
  }
  function inviteText(c: {full_name: string; code: string}) {
    return `السلام عليكم ${c.full_name}\nرمز انضمامك إلى ${profile?.schools?.name ?? 'المدرسة'} في تطبيق مدار: ${c.code}\nافتح تطبيق مدار (أو ${JOIN_URL}) واضغط «انضم برمز الدعوة»، ثم سجّل ببريدك وكلمة مرور تختارها واكتب الرمز. الرمز صالح 7 أيام.`;
  }
  async function copyInvite(c: {full_name: string; code: string}, key: string) {
    try { await navigator.clipboard.writeText(inviteText(c)); setCopied(key); setTimeout(() => setCopied(''), 2500); }
    catch { setError('تعذر النسخ. انسخ الرمز يدويًا.'); }
  }
  async function copyAccount() {
    if (!created) return;
    try { await navigator.clipboard.writeText(accountText(created)); setCopied('new'); setTimeout(() => setCopied(''), 2500); }
    catch { setError('تعذر النسخ. انسخ البيانات يدويًا.'); }
  }

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const input: React.CSSProperties = {width: '100%', boxSizing: 'border-box', padding: 12, marginTop: 6, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16};
  const smallBtn: React.CSSProperties = {minHeight: 40, padding: '0 14px', borderRadius: 10, fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer'};

  return (
    <main style={{maxWidth: 620, margin: 'auto', padding: 20}}>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0, fontSize: 24}}>{girls ? 'المعلمات' : 'المعلمون'}</h1>
        <p style={{margin: '6px 0 0'}}>{profile?.schools?.name}</p>
      </div>

      <form onSubmit={createOne} style={{...card, marginTop: 18, padding: 16, display: 'grid', gap: 12}}>
        <b>إضافة {teacherWord}</b>
        <small style={{color: '#4a6072'}}>تعرف بريده؟ يُنشأ الحساب مباشرة بكلمة مرور مؤقتة. لا تعرفه؟ اترك البريد فارغًا ويظهر لك رمز دعوة ترسله له، وهو يسجل بنفسه.</small>
        <label>الاسم الكامل<input required value={name} onChange={e => setName(e.target.value)} style={input}/></label>
        <label>البريد الإلكتروني (اختياري)<input type="email" dir="ltr" value={email} onChange={e => setEmail(e.target.value)} style={input}/></label>
        <label>نوع الحساب
          <select value={role} onChange={e => setRole(e.target.value as StaffRole)} style={input}>
            {STAFF_ROLES.map(r => <option key={r} value={r}>{roleWord(r)}</option>)}
          </select>
        </label>
        <button disabled={busy} style={{padding: 14, border: 0, borderRadius: 12, background: t.primary, color: 'white', fontFamily: 'inherit', fontWeight: 700}}>{busy ? 'جارٍ الإنشاء' : email.trim() ? 'إنشاء الحساب' : 'إنشاء رمز دعوة'}</button>
      </form>
      {created && <div style={{...card, marginTop: 12, padding: 16, display: 'grid', gap: 8}}>
        <b>أُنشئ حساب {created.full_name}</b>
        <span>البريد: <span dir="ltr">{created.email}</span></span>
        <span>كلمة المرور المؤقتة: <b dir="ltr" style={{fontFamily: 'monospace', fontSize: 18}}>{created.password}</b></span>
        <small style={{color: '#7a4a00'}}>تظهر مرة واحدة فقط. انسخ الرسالة وأرسلها الآن.</small>
        <button type="button" onClick={copyAccount} style={{...smallBtn, border: 0, background: t.primary, color: 'white'}}>{copied === 'new' ? 'تم النسخ' : 'نسخ رسالة الحساب'}</button>
      </div>}
      {newCode && <div style={{...card, marginTop: 12, padding: 16, display: 'grid', gap: 8}}>
        <b>رمز دعوة {newCode.full_name}</b>
        <span dir="ltr" style={{fontSize: 30, letterSpacing: 6, fontWeight: 700, color: t.primary, textAlign: 'center'}}>{newCode.code}</span>
        <small style={{color: '#4a6072'}}>أرسل الرسالة له. يفتح تطبيق مدار ← «انضم برمز الدعوة» ← يسجل ببريده ويكتب الرمز. صالح 7 أيام.</small>
        <button type="button" onClick={() => copyInvite(newCode, 'code')} style={{...smallBtn, border: 0, background: t.primary, color: 'white'}}>{copied === 'code' ? 'تم النسخ' : 'نسخ رسالة الدعوة'}</button>
      </div>}
      <BulkStaff theme={t} girls={girls} onDone={load}/>
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}

      {invites.length > 0 && <>
        <h2 style={{fontSize: 15, color: '#4a6072', margin: '22px 4px 8px'}}>رموز دعوة لم تُستخدم بعد</h2>
        <div style={{display: 'grid', gap: 10}}>
          {invites.map(inv => (
            <div key={inv.id} style={{...card, padding: 14, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10}}>
              <span style={{flex: 1, minWidth: 140}}><b>{inv.full_name}</b> <small style={{color: '#4a6072'}}>({roleWord(inv.role)})</small><br/>
                <span style={{direction: 'ltr', display: 'inline-block', fontSize: 22, letterSpacing: 4, fontWeight: 700, color: expired(inv) ? '#9fb0c0' : t.primary, textDecoration: expired(inv) ? 'line-through' : 'none'}}>{inv.code}</span><br/>
                <small style={{color: expired(inv) ? '#a12222' : '#4a6072'}}>{expiryText(inv)}</small></span>
              {!expired(inv) && <button type="button" onClick={() => copyInvite(inv, inv.id)} style={{...smallBtn, border: 0, background: t.primary, color: 'white'}}>{copied === inv.id ? 'تم النسخ' : 'نسخ الرسالة'}</button>}
              <button type="button" onClick={() => removeInvite(inv.id)} style={{...smallBtn, border: '1px solid #d5dee7', background: 'white', color: '#a12222'}}>حذف</button>
            </div>
          ))}
        </div>
      </>}

      <h2 style={{fontSize: 15, color: '#4a6072', margin: '22px 4px 8px'}}>الحسابات</h2>
      <div style={{display: 'grid', gap: 10}}>
        {members.length === 0 && <p style={{color: '#4a6072', margin: 0}}>لم ينضم أحد بعد.</p>}
        {members.map(m => (
          <div key={m.user_id} style={{...card, padding: 14, display: 'flex', alignItems: 'center', gap: 10, opacity: m.active ? 1 : 0.65}}>
            <span style={{flex: 1}}><b>{m.full_name}</b> <small style={{color: '#4a6072'}}>({roleWord(m.role)})</small><br/>
              <small style={{color: m.active ? '#1d6f6b' : '#a12222'}}>{m.active ? 'نشط' : 'موقوف'}</small></span>
            <button type="button" onClick={() => toggle(m)} style={{...smallBtn, border: '1px solid #d5dee7', background: 'white', color: m.active ? '#a12222' : t.primary}}>{m.active ? 'إيقاف' : 'إعادة تفعيل'}</button>
            <button type="button" onClick={() => removeMember(m)} style={{...smallBtn, border: 0, background: '#a12222', color: 'white'}}>حذف</button>
          </div>
        ))}
      </div>

      <Link href="/admin" style={{display: 'block', marginTop: 24, textAlign: 'center', color: t.primary, fontWeight: 700}}>العودة إلى قسم الإدارة</Link>
    </main>
  );
}
