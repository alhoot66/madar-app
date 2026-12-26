'use client';
import {useEffect} from 'react';
import {useRouter} from 'next/navigation';

/** كانت صفحة رموز الدعوة. أُوقفت الرموز (060)، ومن فتح رابطها القديم ينتقل إلى التسجيل باسم المدرسة. */
export default function Join() {
  const router = useRouter();
  useEffect(() => { router.replace('/register-staff'); }, [router]);
  return <main style={{padding: 28}}>جارٍ التحميل...</main>;
}
