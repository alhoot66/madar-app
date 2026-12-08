'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {APP_TITLE, IS_PRINCIPAL_APP} from '../../lib/variant';
import {principalTheme} from '../../lib/theme';
// في «مدار للإدارة المدرسية» زر الدخول والروابط خضراء؛ وفي «مدار» العام تبقى كما هي.
const link = IS_PRINCIPAL_APP ? {color: principalTheme.primary} : undefined;
const submit: React.CSSProperties = IS_PRINCIPAL_APP ? {padding: 14, border: 0, borderRadius: 12, background: principalTheme.primary, color: 'white', fontFamily: 'inherit', fontWeight: 700} : {padding: 14};
export default function Login(){const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [error,setError]=useState('');const [busy,setBusy]=useState(false);const router=useRouter();async function login(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{const {error}=await supabase().auth.signInWithPassword({email,password});if(error)throw error;router.push('/dashboard');}catch(err){setError(err instanceof Error?err.message:'تعذر الدخول');}finally{setBusy(false)}}return <main style={{maxWidth:420,margin:'10vh auto',padding:28,background:'white',borderRadius:18}}><h1>دخول {APP_TITLE}</h1><form onSubmit={login} style={{display:'grid',gap:14}}><label>البريد الإلكتروني<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} style={{width:'100%',padding:12}}/></label><label>كلمة المرور<input type="password" required value={password} onChange={e=>setPassword(e.target.value)} style={{width:'100%',padding:12}}/></label><button disabled={busy} style={submit}>{busy?'جارٍ الدخول':'تسجيل الدخول'}</button>{error&&<p role="alert">{error}</p>}</form><p style={{textAlign:'center'}}>مدرسة جديدة؟ <Link href="/register" style={link}>سجّل مدرستك</Link></p><p style={{textAlign:'center'}}>وصلك رمز دعوة؟ <Link href="/join" style={link}>{IS_PRINCIPAL_APP?'انضمام وكيل':'انضمام معلم'}</Link></p></main>}
