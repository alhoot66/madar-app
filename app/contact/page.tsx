'use client';
import {useEffect, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {loadSession} from '../../lib/session';
import type {CachedProfile} from '../../lib/offline';
import {roleLabel} from '../../lib/roles';
import {applySchoolType} from '../../lib/designTheme';
import {IS_TEACHER_APP} from '../../lib/variant';
import {ContactForm} from '../_components/ContactForm';

// صفحة عامة: يفتحها أيضًا من تعذر عليه الدخول. من دخل بحسابه تُكتب مدرسته ونوع حسابه وحدها.
export default function Contact() {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [profile, setProfile] = useState<CachedProfile | null>(null);
  useEffect(() => {
    let active = true;
    (async () => {
      const s = await loadSession(supabase());
      if (!active) return;
      setSignedIn(s.state !== 'signed-out');
      if (s.state === 'ok' || s.state === 'cached') { setProfile(s.profile); applySchoolType(s.profile.schools?.school_type); }
    })().catch(() => {}).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);

  // المعلم بلا مدرسة (solo) دوره admin في مساحته، لكنه معلم.
  const solo = Boolean((profile?.schools as {solo?: boolean} | null | undefined)?.solo);
  const girls = profile?.schools?.school_type === 'girls';
  const account = !profile ? undefined : solo ? 'معلم بلا مدرسة' : roleLabel(profile.role, girls);
  return (
    <main className={IS_TEACHER_APP ? 'teacher-colors' : undefined} style={{maxWidth: 560, margin: 'auto', padding: 20}}>
      <div style={{background: 'var(--d-side)', color: 'white', borderRadius: 12, padding: '18px 22px'}}>
        <h1 style={{margin: 0, fontSize: 22}}>اتصل بنا والاقتراحات</h1>
        <p style={{margin: '6px 0 0', lineHeight: 1.7}}>واجهتك مشكلة أو عندك فكرة؟ اكتبها هنا وتصلنا على الواتساب.</p>
      </div>
      {ready ? <ContactForm school={solo ? null : profile?.schools?.name} account={account}/> : <p>جارٍ التحميل...</p>}
      <Link href={signedIn ? '/dashboard' : '/login'} style={{display: 'block', marginTop: 20, textAlign: 'center', color: 'var(--d-main)', fontWeight: 700}}>{signedIn ? 'العودة للرئيسية' : 'العودة إلى الدخول'}</Link>
    </main>
  );
}
