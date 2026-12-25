'use client';
import {PrincipalShell} from '../../_components/PrincipalShell';
import {ExamsPage} from '../../_components/exams/ExamsPage';

// قسم الاختبارات: الجدول، اللجان وأرقام الجلوس، الملاحظة، الغياب، والمحاضر.
export default function Page() {
  return <PrincipalShell title="الاختبارات">{({profile, theme, girls}) => <ExamsPage theme={theme} girls={girls} schoolId={profile.school_id} school={profile.schools?.name}/>}</PrincipalShell>;
}
