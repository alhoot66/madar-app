'use client';
import {PrincipalShell} from '../../_components/PrincipalShell';
import {CoverLessons} from '../../_components/CoverLessons';

// حصص الانتظار: سجّل غياب المعلم، فتظهر حصصه في اليوم، ولكل حصة المعلمون المتفرغون مرتّبين بالأقل انتظارًا.
export default function Page() {
  return <PrincipalShell title="حصص الانتظار">{({profile, theme, girls}) => <CoverLessons theme={theme} girls={girls} schoolId={profile.school_id} school={profile.schools?.name}/>}</PrincipalShell>;
}

