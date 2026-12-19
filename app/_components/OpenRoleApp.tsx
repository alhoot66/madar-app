'use client';
import {useEffect} from 'react';
import {useRouter} from 'next/navigation';

/** في برنامجَي المعلمين والإدارة لا صفحة ترحيب: يفتح البرنامج على الدخول ثم واجهة الدور مباشرة. */
export function OpenRoleApp() {
  const router = useRouter();
  useEffect(() => { router.replace('/dashboard'); }, [router]);
  return <main style={{padding: 28, textAlign: 'center'}}>جارٍ فتح البرنامج...</main>;
}
