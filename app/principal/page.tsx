'use client';
import {useEffect} from 'react';
import {useRouter} from 'next/navigation';
import {useSchool} from '../../lib/useSchool';
import {isSchoolManager} from '../../lib/roles';
import {PrincipalOnePage} from '../_components/PrincipalOnePage';
import {PendingJoinsNotice} from '../_components/JoinRequests';
import {AttendanceTrend} from '../_components/AttendanceTrend';
import {LiveAbsences} from '../_components/LiveAbsences';
import {WrongApp} from '../_components/WrongApp';
import {IS_TEACHER_APP} from '../../lib/variant';


/** واجهة المدير والوكيل: إدارة المدرسة والمعلمين والفصول. */
export default function PrincipalHome() {
  const router = useRouter();
  const {ready, profile, theme} = useSchool();
  const manager = isSchoolManager(profile?.role, profile?.schools?.solo);
  useEffect(() => { if (ready && !manager) router.replace('/teacher'); }, [ready, manager, router]);
  if (!ready || !manager) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  if (IS_TEACHER_APP) return <WrongApp/>;
  const girls = profile?.schools?.school_type === 'girls';
  const deputy = profile?.role === 'deputy' || profile?.role === 'counselor';
  return (
    <PrincipalOnePage theme={theme} schoolId={profile!.school_id} schoolName={profile?.schools?.name} girls={girls} deputy={deputy}>
      {profile?.role === 'admin' && <PendingJoinsNotice girls={girls}/>}
      {profile && <AttendanceTrend theme={theme} schoolId={profile.school_id}/>}
      {profile && <div style={{marginTop: 22}}><LiveAbsences theme={theme} schoolId={profile.school_id}/></div>}
    </PrincipalOnePage>
  );
}
