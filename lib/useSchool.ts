'use client';
import {useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import {supabase} from './supabase';
import {themeFor, type Theme} from './theme';
import {cacheProfile, readProfile, isOffline} from './offline';
import {applySchoolType} from './designTheme';

export type SchoolProfile = {role: string; school_id: string; schools: {name: string; school_type: string | null} | null};

/** يتحقق من الدخول ويعيد ملف المستخدم وألوان مدرسته. */
export function useSchool(): {ready: boolean; profile: SchoolProfile | null; theme: Theme} {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<SchoolProfile | null>(null);
  useEffect(() => {
    let active = true;
    // دون اتصال: نستخدم آخر ملف محفوظ لهذا الجهاز حتى يعمل التسجيل.
    const useCached = () => {
      const c = readProfile();
      if (!c || !isOffline()) return false;
      if (active) { applySchoolType(c.p.schools?.school_type); setProfile(c.p); setReady(true); }
      return true;
    };
    (async () => {
      try {
        const db = supabase();
        const {data: {user}} = await db.auth.getUser();
        if (!user) { router.replace('/login'); return; }
        if (user.user_metadata?.must_change_password) { router.replace('/change-password'); return; }
        const {data, error} = await db.from('profiles').select('role,school_id,active,schools(name,school_type)').eq('user_id', user.id).single();
        if (error && useCached()) return;
        if (error || !data || data.active === false) { router.replace('/dashboard'); return; }
        if (active) {
          const p = data as unknown as SchoolProfile;
          cacheProfile(user.id, p);
          applySchoolType(p.schools?.school_type);
          setProfile(p); setReady(true);
        }
      } catch { if (!useCached()) router.replace('/login'); }
    })();
    return () => { active = false; };
  }, [router]);
  return {ready, profile, theme: themeFor(profile?.schools?.school_type === 'girls' ? 'girls' : 'boys')};
}
