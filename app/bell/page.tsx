'use client';
import {useEffect, useState} from 'react';
import Link from 'next/link';
import {useSchool} from '../../lib/useSchool';
import {activeStages, useBell} from '../../lib/bell';
import {BellBoard} from '../_components/BellBoard';
import {HomeLink} from '../_components/HomeLink';
import {appHome} from '../../lib/roles';

const STAGE_KEY = 'madar_bell_stage';

// «جرس الفصل»: يُفتح على جهاز الفصل أو جهاز المعلم، فيرنّ الجرس بصوت عالٍ عند بداية ونهاية كل حصة وفسحة
// حسب الأوقات التي ضبطتها الإدارة في «الجرس المدرسي».
export default function ClassBell() {
  const {ready, profile, theme: t} = useSchool();
  const {settings, loaded} = useBell();
  const stages = activeStages(settings);
  const [stage, setStage] = useState('');

  useEffect(() => { try { setStage(localStorage.getItem(STAGE_KEY) || ''); } catch {} }, []);
  const pick = (v: string) => { setStage(v); try { localStorage.setItem(STAGE_KEY, v); } catch {} };
  const shown = stages.some(s => s.name === stage) ? stage : '';

  if (!ready || !loaded) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  return (
    <main style={{maxWidth: 820, margin: 'auto', padding: 20}}>
      <HomeLink role={profile?.role} theme={t}/>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0}}>جرس الفصل</h1>
        <p style={{margin: '6px 0 0'}}>اضغط «تشغيل الجرس» واترك هذه الصفحة مفتوحة والسماعة مرتفعة، فيرنّ الجرس عند بداية ونهاية كل حصة وفسحة.</p>
      </div>
      {stages.length > 1 && (
        <label style={{display: 'block', marginTop: 16, fontWeight: 700}}>
          مرحلة هذا الفصل{' '}
          <select value={shown} onChange={e => pick(e.target.value)} style={{padding: 9, borderRadius: 10, fontFamily: 'inherit'}}>
            <option value="">كل المراحل</option>
            {stages.map(s => <option key={s.name} value={s.name}>{s.name}</option>)}
          </select>
        </label>
      )}
      <BellBoard theme={t} settings={settings} stageFilter={shown || undefined}/>
      <Link href={appHome(profile?.role, profile?.schools?.solo)} style={{display: 'block', marginTop: 24, padding: 14, textAlign: 'center', border: `1.5px solid ${t.primary}`, borderRadius: 14, color: t.primary, textDecoration: 'none', fontWeight: 700}}>العودة إلى لوحة التحكم</Link>
    </main>
  );
}
