'use client';
import {useRouter} from 'next/navigation';
import {supabase} from '../../lib/supabase';

/** تظهر في «مدار للإدارة المدرسية» إذا دخل حساب معلم: البرنامج للمدير والوكيل فقط. */
export function WrongApp() {
  const router = useRouter();
  return (
    <main style={{maxWidth: 440, margin: '10vh auto', padding: 28, background: 'white', borderRadius: 18, textAlign: 'center'}}>
      <h1 style={{marginTop: 0}}>هذا برنامج الإدارة المدرسية</h1>
      <p style={{lineHeight: 1.9}}>
        «مدار للإدارة المدرسية» مخصص للمدير والوكيل فقط، وحسابك حساب معلم.
        استخدم برنامج «مدار» لتصل إلى فصولك وطلابك.
      </p>
      <button style={{padding: '12px 22px'}} onClick={async () => { await supabase().auth.signOut(); router.replace('/login'); }}>تسجيل الخروج</button>
    </main>
  );
}
