'use client';
import {useEffect} from 'react';
import {useRouter} from 'next/navigation';

/** الجدول القديم القابل للتعديل أُغلق. المعلم يرى الجدول المعتمد فقط في «جدولي». */
export default function TimetableRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace('/my-timetable'); }, [router]);
  return <main style={{padding: 28}}>جارٍ فتح الجدول المعتمد...</main>;
}
