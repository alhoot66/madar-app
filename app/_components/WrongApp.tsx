'use client';
import {useRouter} from 'next/navigation';
import {supabase} from '../../lib/supabase';

/** تظهر في «مدار المدير» إذا دخل حساب معلم: البرنامج للمدير والوكيل فقط. */
export function WrongApp() {
  const router = useRouter();
  return (
    <main style={{maxWidth: 440, margin: '10vh auto', padding: 28, background: 'white', borderRadius: 18, textAlign: 'center'}}>
      <h1 style={{marginTop: 0}}>هذا برنامج المدير</h1>
      <p style={{lineHeight: 1.9}}>
        «مدار المدير» مخصص للمدير والوكيل فقط، وحسابك حساب معلم.
        استخدم برنامج «مدار» لتصل إلى فصولك وطلابك.
      </p>
      <button style={{padding: '12px 22px'}} onClick={async () => { await supabase().auth.signOut(); router.replace('/login'); }}>تسجيل الخروج</button>
    </main>
  );
}
