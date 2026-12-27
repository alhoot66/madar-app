'use client';
import {Suspense, useRef} from 'react';
import {useRouter, useSearchParams} from 'next/navigation';
import {useSchool} from '../../../lib/useSchool';
import {currentYearTerm} from '../../../lib/grades';
import {GradeSheet} from '../../_components/grades/GradeSheet';
import {TermPicker, type YearTerm} from '../../_components/grades/TermPicker';
import {PRINT_CSS, btnStyle} from '../../_components/PrincipalShell';
import {HomeLink} from '../../_components/HomeLink';

// رصد درجات فصل في مادة: /grades/sheet?class=...&subject=...&year=1448&term=1
export default function Page() {
  return <Suspense fallback={null}><Sheet/></Suspense>;
}

function Sheet() {
  const q = useSearchParams();
  const router = useRouter();
  const {ready, profile, theme: t} = useSchool();
  const dirty = useRef(false);
  const now = currentYearTerm();
  const classId = q.get('class') ?? '', subjectId = q.get('subject') ?? '';
  const when: YearTerm = {year: Number(q.get('year')) || now.year, term: Number(q.get('term')) || now.term};
  const leave = () => !dirty.current || confirm('فيه درجات ما انحفظت. هل تخرج بدون حفظ؟');
  if (!ready || !profile) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  return (
    <main style={{maxWidth: 1000, margin: 'auto', padding: 16}}>
      <style>{PRINT_CSS}</style>
      <HomeLink role={profile.role} theme={t} className="no-print"/>
      <div className="no-print" style={{background: t.primary, color: 'white', borderRadius: 24, padding: '16px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12}}>
        <h1 style={{margin: 0, fontSize: 22}}>رصد الدرجات</h1>
        <button type="button" onClick={() => { if (leave()) router.push('/grades'); }} style={btnStyle(t)}>رجوع</button>
      </div>
      <div className="no-print" style={{display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 14}}>
        <TermPicker value={when} onChange={v => { if (leave()) router.replace(`/grades/sheet?class=${classId}&subject=${subjectId}&year=${v.year}&term=${v.term}`); }}/>
      </div>
      <GradeSheet classId={classId} subjectId={subjectId} when={when} theme={t} girls={profile.schools?.school_type === 'girls'} school={profile.schools?.name} onDirty={d => { dirty.current = d; }}/>
    </main>
  );
}
