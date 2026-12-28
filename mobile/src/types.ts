export type Profile = {
  role: string;
  school_id: string;
  full_name?: string | null;
  active?: boolean | null;
  schools: {name: string; school_type?: string | null} | null;
};

export type ClassRow = {id: string; name: string; stage: string | null};
export type Student = {id: string; full_name: string; guardian_phone?: string | null; class_id?: string};
export type Status = 'present' | 'absent' | 'late' | 'excused';
export type PeriodRow = {school_id: string; student_id: string; day: string; period: number; status: Status; recorded_by: string};

export type Screen =
  | {name: 'home'}
  | {name: 'classes'}
  | {name: 'class'; classId: string; className: string}
  | {name: 'pick'; target: 'attendance' | 'behavior' | 'report'}
  | {name: 'attendance'; classId: string; className: string; period?: number}
  | {name: 'behavior'; classId: string; className: string}
  | {name: 'report'; classId: string; className: string}
  | {name: 'notes'; classId: string; className: string; studentId: string; studentName: string}
  | {name: 'today'}
  | {name: 'approvals'}
  | {name: 'meetings'}
  | {name: 'account'};
