'use client';
import {useEffect, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../../lib/supabase';
import {useAdmin} from '../../../lib/useAdmin';
import {BulkStaff} from './BulkStaff';
import {showPhone} from '../../../lib/phone';
import {loginLine, loginNumber} from '../../../lib/login-number';
import {ExcelImport} from './ExcelImport';
import {addStaffByName} from '../../../lib/staff-records';
import {choiceLabel, roleLabel, splitChoice, STAFF_CHOICES, type StaffChoice} from '../../../lib/roles';

type Member = {user_id: string; full_name: string; role: string; active: boolean; staff_stage?: string | null; staff_duty?: string | null};
type Invite = {id: string; full_name: string; code: string; created_at: string; expires_at: string; role: string};

const card: React.CSSProperties = {background: 'white', borderRadius: 16, boxShadow: '0 4px 14px rgba(74,15,36,0.07)'};

export default function Teachers() {
  const {ready, profile, theme: t} = useAdmin();
  const [members, setMembers] = useState<Member[]>([]);
  const [phones, setPhones] = useState<Map<string, string>>(new Map()); // للمدير فقط (ملف 055)
  const [emails, setEmails] = useState<Map<string, string> | null>(null); // للمدير فقط (ملف 058)، وقبل تنفيذه لا تظهر أزرار البريد
  const [editing, setEditing] = useState<{id: string; email: string} | null>(null);
  const [notice, setNotice] = useState<{id: string; text: string; ok: boolean} | null>(null);
  const [login, setLogin] = useState<{id: string; full_name: string; email: string; password: string; isNew: boolean} | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [created, setCreated] = useState<{full_name: string; email: string; password: string} | null>(null);
  const [role, setRole] = useState<StaffChoice>('teacher');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState('');
  const [added, setAdded] = useState('');
  const girls = profile?.schools?.school_type === 'girls';
  const teacherWord = girls ? 'المعلمة' : 'المعلم';
  const expired = (inv: Invite) => new Date(inv.expires_at).getTime() < Date.now();
  const expiryText = (inv: Invite) => expired(inv) ? 'انتهت صلاحيته' : `صالح حتى ${new Date(inv.expires_at).toLocaleDateString('ar-SA')}`;

  // staff_stage من ملف 050 وstaff_duty من 052؛ قبل تنفيذهما تُقرأ القائمة بدونهما.
  async function loadMembers(): Promise<{data: Member[] | null; error: unknown}> {
    const db = supabase();
    const r = await db.from('profiles').select('user_id,full_name,role,active,staff_stage,staff_duty').order('full_name');
    return r.error ? db.from('profiles').select('user_id,full_name,role,active').order('full_name') : r;
  }

  async function load() {
    const db = supabase();
    const [m, i] = await Promise.all([
      loadMembers(),
      db.from('teacher_invites').select('id,full_name,code,created_at,expires_at,role').is('used_by', null).order('created_at', {ascending: false}),
    ]);
    if (m.error || i.error) { setError('تعذر تحميل المعلمين. تأكد من تنفيذ ملفي 004 و005 في Supabase.'); return; }
    setMembers((m.data ?? []).filter(x => x.role !== 'admin'));
    setInvites(i.data ?? []);
    const [{data: ph}, em] = await Promise.all([db.rpc('staff_phones'), db.rpc('staff_emails')]);
    setEmails(em.error ? null : new Map(((em.data ?? []) as {user_id: string; email: string}[]).map(x => [x.user_id, x.email])));
    setPhones(new Map(((ph ?? []) as {user_id: string; phone: string}[]).map(x => [x.user_id, x.phone])));
  }
  useEffect(() => { if (ready) load(); }, [ready]);

  // إنشاء حساب واحد مباشرة بكلمة مرور مؤقتة (نفس دالة الإضافة الجماعية).
  async function createOne(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(''); setCreated(null); setAdded('');
    if (!email.trim()) {
      // بلا بريد: يُضاف بالاسم فقط، ويدخل لاحقًا برابط المدرسة.
      if (role !== 'teacher') {
        const {results, error: e2} = await addStaffByName(supabase(), [{full_name: name.trim(), role}]);
        setBusy(false);
        if (e2 || !results[0]) { setError(e2 || 'تعذرت الإضافة. حاول مرة أخرى.'); return; }
        if (results[0].status === 'exists') { setError(`${name.trim()} موجود من قبل (${roleLabel(results[0].role, girls)}).`); return; }
        setAdded(`أُضيف ${name.trim()} (${choiceLabel(role, girls)}). ${girls ? 'تدخل' : 'يدخل'} من رابط الإدارة في صفحة «مشاركة النظام»، بعد موافقتك.`);
        setName(''); setRole('teacher'); load(); return;
      }
      const {data: n, error: e1} = await supabase().rpc('add_teacher_records', {p_names: [name.trim()]});
      setBusy(false);
      if (e1) { setError(/add_teacher_records|function/i.test(e1.message) ? 'نفّذ ملف 041 في Supabase أولًا.' : e1.message); return; }
      setAdded(n ? `أُضيف ${name.trim()}. ${girls ? 'تدخل' : 'يدخل'} لاحقًا برابط المدرسة.` : `${name.trim()} موجود من قبل.`);
      setName(''); load(); return;
    }
    const {data, error} = await supabase().functions.invoke('bulk-create-staff', {body: {staff: [{full_name: name.trim(), email: email.trim(), ...splitChoice(role)}]}});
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

  // كلمة مرور جديدة، أو إضافة البريد وتعديله (الدالة نفسها، وتتحقق أن المتصل مدير المدرسة).
  async function account(m: Member, body: {action: 'reset_password'} | {action: 'set_email'; email: string}) {
    setBusy(true); setNotice(null); setLogin(null);
    const isNew = !emails?.has(m.user_id);
    const {data, error} = await supabase().functions.invoke('bulk-create-staff', {body: {...body, user_id: m.user_id}});
    setBusy(false);
    if (error || !data?.email) {
      let text = 'تعذر الاتصال. حاول مرة أخرى.';
      try { const b = await (error as {context?: Response})?.context?.json(); if (b?.error) text = b.error; } catch {}
      setNotice({id: m.user_id, text, ok: false}); return;
    }
    setEditing(null);
    if (data.temp_password) setLogin({id: m.user_id, full_name: m.full_name, email: data.email, password: data.temp_password, isNew});
    else setNotice({id: m.user_id, text: 'تم تعديل البريد. كلمة المرور لم تتغير.', ok: true});
    load();
  }
  function resetPassword(m: Member) {
    if (!confirm(`كلمة مرور جديدة لـ ${m.full_name}؟ تتوقف كلمة المرور القديمة، وتظهر لك كلمة مؤقتة ترسلها له.`)) return;
    account(m, {action: 'reset_password'});
  }
  function saveEmail(e: React.FormEvent, m: Member) {
    e.preventDefault();
    const next = editing!.email.trim().toLowerCase();
    const old = emails?.get(m.user_id);
    if (next === old) { setEditing(null); return; }
    if (!confirm(`${m.full_name}\nالبريد: ${next}\n\n${old ? 'سيدخل بالبريد الجديد وكلمة مروره الحالية.' : 'سيصبح دخوله بهذا البريد وكلمة مرور مؤقتة تظهر لك.'} هل البريد صحيح؟`)) return;
    account(m, {action: 'set_email', email: next});
  }

  // رسالة الحساب الجديد: بلا روابط، لأن رابط برنامج سطح المكتب (tauri://) لا يفتح عند المعلم.
  function accountText(c: {full_name: string; email: string; password: string}) {
    return `السلام عليكم ${c.full_name}\nأُنشئ لك حساب في ${profile?.schools?.name ?? 'المدرسة'} على تطبيق مدار.\nالبريد: ${c.email}\nكلمة المرور المؤقتة: ${c.password}\nادخل بهما من شاشة الدخول في تطبيق مدار، وسيُطلب منك اختيار كلمة مرور جديدة.`;
  }
  function loginText(l: {full_name: string; email: string; password: string; isNew: boolean}) {
    if (l.isNew) return accountText(l);
    return `السلام عليكم ${l.full_name}\nهذه كلمة مرور جديدة لحسابك في تطبيق مدار.\n${loginLine(l.email)}\nكلمة المرور المؤقتة: ${l.password}\nادخل بهما من شاشة الدخول، وسيُطلب منك اختيار كلمة مرور جديدة.`;
  }
  async function copyText(text: string, key: string) {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(''), 2500); }
    catch { setError('تعذر النسخ. انسخ البيانات يدويًا.'); }
  }

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const input: React.CSSProperties = {width: '100%', boxSizing: 'border-box', padding: 12, marginTop: 6, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16};
  const smallBtn: React.CSSProperties = {minHeight: 40, padding: '0 14px', borderRadius: 10, fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer'};

  return (
    <main style={{maxWidth: 860, margin: 'auto', padding: 20}}>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0, fontSize: 24}}>{girls ? 'المعلمات' : 'المعلمون'}</h1>
        <p style={{margin: '6px 0 0'}}>{profile?.schools?.name}</p>
      </div>

      <Link href="/principal/share" style={{...card, display: 'block', marginTop: 18, padding: 16, color: t.primary, fontWeight: 700, textDecoration: 'none'}}>
        الأسهل: رابط واحد {girls ? 'لكل المعلمات' : 'لكل المعلمين'}، بلا رمز ولا بريد ←
      </Link>

      <Link href="/admin/logins" style={{...card, display: 'block', marginTop: 10, padding: 16, color: t.primary, fontWeight: 700, textDecoration: 'none'}}>
        بيانات الدخول {girls ? 'لكل المنسوبات' : 'لكل المنسوبين'}: رقم وكلمة مرور، للطباعة أو الواتساب ←
      </Link>

      <form onSubmit={createOne} style={{...card, marginTop: 18, padding: 16, display: 'grid', gap: 12}}>
        <b>إضافة {teacherWord}</b>
        <small style={{color: '#4a6072'}}>البريد اختياري: بدونه يُضاف بالاسم ويدخل لاحقًا بالرابط من صفحة «مشاركة النظام». ومع البريد يُنشأ حساب بكلمة مرور مؤقتة تظهر لك مرة واحدة.</small>
        <label>الاسم الكامل<input required value={name} onChange={e => setName(e.target.value)} style={input}/></label>
        <label>البريد الإلكتروني (اختياري)<input type="email" dir="ltr" value={email} onChange={e => setEmail(e.target.value)} style={input}/></label>
        <label>نوع الحساب
          <select value={role} onChange={e => setRole(e.target.value as StaffChoice)} style={input}>
            {STAFF_CHOICES.map(r => <option key={r} value={r}>{choiceLabel(r, girls)}</option>)}
          </select>
        </label>
        <button disabled={busy} style={{padding: 14, border: 0, borderRadius: 12, background: t.primary, color: 'white', fontFamily: 'inherit', fontWeight: 700}}>{busy ? 'جارٍ الإضافة' : 'إضافة'}</button>
      </form>
      {added && <p role="status" style={{color: '#1d6b3a', margin: '10px 4px 0'}}>{added}</p>}
      {created && <div style={{...card, marginTop: 12, padding: 16, display: 'grid', gap: 8}}>
        <b>أُنشئ حساب {created.full_name}</b>
        <span>البريد: <span dir="ltr">{created.email}</span></span>
        <span>كلمة المرور المؤقتة: <b dir="ltr" style={{fontFamily: 'monospace', fontSize: 18}}>{created.password}</b></span>
        <small style={{color: '#7a4a00'}}>تظهر مرة واحدة فقط. انسخ الرسالة وأرسلها الآن.</small>
        <button type="button" onClick={() => copyText(accountText(created), 'new')} style={{...smallBtn, border: 0, background: t.primary, color: 'white'}}>{copied === 'new' ? 'تم النسخ' : 'نسخ رسالة الحساب'}</button>
      </div>}
      <ExcelImport theme={t} girls={girls} schoolId={profile!.school_id} schoolName={profile?.schools?.name} onDone={load}/>
      <BulkStaff theme={t} girls={girls} onDone={load}/>
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}

      {invites.length > 0 && <>
        <h2 style={{fontSize: 15, color: '#4a6072', margin: '22px 4px 8px'}}>رموز دعوة قديمة (لم تعد مستخدمة — يمكنك حذفها)</h2>
        <div style={{display: 'grid', gap: 10}}>
          {invites.map(inv => (
            <div key={inv.id} style={{...card, padding: 14, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10}}>
              <span style={{flex: 1, minWidth: 140}}><b>{inv.full_name}</b> <small style={{color: '#4a6072'}}>({roleLabel(inv.role, girls)})</small><br/>
                <span style={{direction: 'ltr', display: 'inline-block', fontSize: 22, letterSpacing: 4, fontWeight: 700, color: expired(inv) ? '#9fb0c0' : t.primary, textDecoration: expired(inv) ? 'line-through' : 'none'}}>{inv.code}</span><br/>
                <small style={{color: expired(inv) ? '#a12222' : '#4a6072'}}>{expiryText(inv)}</small></span>
              <button type="button" onClick={() => removeInvite(inv.id)} style={{...smallBtn, border: '1px solid #d5dee7', background: 'white', color: '#a12222'}}>حذف</button>
            </div>
          ))}
        </div>
      </>}

      <h2 style={{fontSize: 15, color: '#4a6072', margin: '22px 4px 8px'}}>الحسابات</h2>
      <div style={{display: 'grid', gap: 10}}>
        {members.length === 0 && <p style={{color: '#4a6072', margin: 0}}>لم ينضم أحد بعد.</p>}
        {members.map(m => (
          <div key={m.user_id} style={{...card, padding: 14, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, opacity: m.active ? 1 : 0.65}}>
            <span style={{flex: 1, minWidth: 200}}><b>{m.full_name}</b> <small style={{color: '#4a6072'}}>({roleLabel(m.role, girls, m.staff_stage, m.staff_duty)})</small><br/>
              <small style={{color: m.active ? '#1d6f6b' : '#a12222'}}>{m.active ? 'نشط' : 'موقوف'}</small>
              {phones.has(m.user_id) && <a href={`tel:+${phones.get(m.user_id)}`} dir="ltr" style={{marginRight: 10, fontSize: 14, color: t.primary}}>{showPhone(phones.get(m.user_id)!)}</a>}
              {emails && <><br/>{emails.has(m.user_id)
                ? loginNumber(emails.get(m.user_id)) ? <small>{loginLine(emails.get(m.user_id)!)}</small>
                  : <small dir="ltr" style={{wordBreak: 'break-all'}}>{emails.get(m.user_id)}</small>
                : <small style={{color: '#4a6072'}}>بلا بريد</small>}</>}</span>
            {emails && <button type="button" disabled={busy} onClick={() => { setNotice(null); setEditing({id: m.user_id, email: loginNumber(emails.get(m.user_id)) ? '' : emails.get(m.user_id) ?? ''}); }} style={{...smallBtn, border: '1px solid #d5dee7', background: 'white', color: t.primary}}>{emails.has(m.user_id) && !loginNumber(emails.get(m.user_id)) ? 'تعديل البريد' : 'إضافة بريد'}</button>}
            {emails?.has(m.user_id) && <button type="button" disabled={busy} onClick={() => resetPassword(m)} style={{...smallBtn, border: '1px solid #d5dee7', background: 'white', color: t.primary}}>كلمة مرور جديدة</button>}
            <button type="button" onClick={() => toggle(m)} style={{...smallBtn, border: '1px solid #d5dee7', background: 'white', color: m.active ? '#a12222' : t.primary}}>{m.active ? 'إيقاف' : 'إعادة تفعيل'}</button>
            <button type="button" onClick={() => removeMember(m)} style={{...smallBtn, border: 0, background: '#a12222', color: 'white'}}>حذف</button>
            {editing?.id === m.user_id && <form onSubmit={e => saveEmail(e, m)} style={{flexBasis: '100%', display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center'}}>
              <input type="email" dir="ltr" required autoFocus aria-label={`بريد ${m.full_name}`} value={editing.email} onChange={e => setEditing({id: m.user_id, email: e.target.value})} style={{...input, marginTop: 0, flex: 1, minWidth: 200}}/>
              <button disabled={busy} style={{...smallBtn, border: 0, background: t.primary, color: 'white'}}>{busy ? 'جارٍ الحفظ' : 'حفظ'}</button>
              <button type="button" onClick={() => setEditing(null)} style={{...smallBtn, border: '1px solid #d5dee7', background: 'white', color: '#4a6072'}}>إلغاء</button>
            </form>}
            {notice?.id === m.user_id && <p role={notice.ok ? 'status' : 'alert'} style={{flexBasis: '100%', margin: 0, color: notice.ok ? '#1d6b3a' : '#a12222'}}>{notice.text}</p>}
            {login?.id === m.user_id && <div role="status" style={{flexBasis: '100%', display: 'grid', gap: 8}}>
              <span>كلمة المرور المؤقتة: <b dir="ltr" style={{fontFamily: 'monospace', fontSize: 18}}>{login.password}</b></span>
              <small style={{color: '#7a4a00'}}>تظهر مرة واحدة فقط. انسخ الرسالة وأرسلها الآن.</small>
              <button type="button" onClick={() => copyText(loginText(login), 'login')} style={{...smallBtn, border: 0, background: t.primary, color: 'white'}}>{copied === 'login' ? 'تم النسخ' : 'نسخ الرسالة'}</button>
            </div>}
          </div>
        ))}
      </div>

      <Link href="/admin" style={{display: 'block', marginTop: 24, textAlign: 'center', color: t.primary, fontWeight: 700}}>العودة إلى قسم الإدارة</Link>
    </main>
  );
}
