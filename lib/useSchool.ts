'use client';
import {useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import {supabase} from './supabase';
import {themeFor, type Theme} from './theme';
import {cacheProfile} from './offline';
import {loadSession} from './session';
import {applySchoolType} from './designTheme';

export type SchoolProfile = {role: string; school_id: string; schools: {name: string; school_type: string | null; solo?: boolean} | null};

/** يتحقق من الدخول ويعيد ملف المستخدم وألوان مدرسته. */
export function useSchool(): {ready: boolean; profile: SchoolProfile | null; theme: Theme} {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<SchoolProfile | null>(null);
  useEffect(() => {
    let active = true;
    (async () => {
      const s = await loadSession(supabase());
      if (!active) return;
      if (s.state === 'signed-out') { router.replace('/login'); return; }
      if (s.state === 'password') { router.replace('/change-password'); return; }
      // بلا مدرسة أو تعذر الوصول إلى الخادم: لوحة الدخول توجّه المستخدم أو تعرض «حاول مرة أخرى».
      if (s.state === 'no-school' || s.state === 'unreachable' || (s.state === 'ok' && s.profile.active === false)) { router.replace('/dashboard'); return; }
      if (s.state === 'ok') cacheProfile(s.user.id, s.profile);
      applySchoolType(s.profile.schools?.school_type);
      setProfile(s.profile); setReady(true);
    })().catch(() => { if (active) router.replace('/dashboard'); });
    return () => { active = false; };
  }, [router]);
  return {ready, profile, theme: themeFor(profile?.schools?.school_type === 'girls' ? 'girls' : 'boys')};
}
