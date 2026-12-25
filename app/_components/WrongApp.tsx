'use client';
import {useRouter} from 'next/navigation';
import {supabase} from '../../lib/supabase';
import {IS_TEACHER_APP} from '../../lib/variant';

/**
 * تظهر في برنامج مخصص لدور واحد إذا دخل حساب من الدور الآخر:
 * «مدار للإدارة المدرسية» للمدير والوكيل فقط، و«مدار للمعلمين» للمعلم فقط.
 */
export function WrongApp() {
  const router = useRouter();
  return (
    <main style={{maxWidth: 440, margin: '10vh auto', padding: 28, background: 'white', borderRadius: 18, textAlign: 'center'}}>
      <h1 style={{marginTop: 0}}>{IS_TEACHER_APP ? 'هذا برنامج المعلمين' : 'هذا برنامج الإدارة المدرسية'}</h1>
      <p style={{lineHeight: 1.9}}>
        {IS_TEACHER_APP
          ? '«مدار للمعلمين» مخصص للمعلمين، وحسابك حساب إدارة. استخدم برنامج «مدار للإدارة المدرسية» لتصل إلى إدارة مدرستك.'
          : '«مدار للإدارة المدرسية» مخصص للمدير والوكيل والمرشد الطلابي، وحسابك حساب معلم. استخدم برنامج «مدار للمعلمين» لتصل إلى فصولك وطلابك.'}
      </p>
      <button style={{padding: '12px 22px'}} onClick={async () => { await supabase().auth.signOut(); router.replace('/login'); }}>تسجيل الخروج</button>
    </main>
  );
}
