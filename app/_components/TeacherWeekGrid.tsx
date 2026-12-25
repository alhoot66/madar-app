'use client';
import {WEEKDAYS} from '../../lib/schedule';
import {periodName} from '../../lib/bell';
import type {Theme} from '../../lib/theme';
import {timetableSlotKey, type TeacherSlot} from '../../lib/teacher-timetable';

export type SlotLabel = {className: string; subjectName: string};

/** خانة الحصة كما تظهر في جدول المعلم: اسم الفصل ثم المادة. */
export function TimetableSlotLabel({label, blocked}: {label: SlotLabel | null; blocked?: boolean}) {
  if (label) return <><b>{label.className}</b>{label.subjectName ? <><br/><small>{label.subjectName}</small></> : null}{blocked ? <small style={{display: 'block', color: '#a12222'}}>محجوز!</small> : null}</>;
  if (blocked) return <b style={{color: '#666'}}>محجوز</b>;
  return <span style={{color: '#b5c2cc'}}>—</span>;
}

export const TIMETABLE_PRINT_CSS = `.print-only{display:none}@media print{@page{size:A4 landscape;margin:10mm}.no-print{display:none!important}.print-only{display:block!important}main{max-width:none!important;padding:0!important}table{min-width:0!important}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}`;

/** جدول أسبوعي للقراءة فقط: الأيام × الحصص، مع اسم الفصل والمادة. */
export function TeacherWeekGrid({
  slots, classes, subjects, blocked, periods, periodTimes, today, theme: t, title,
}: {
  slots: TeacherSlot[];
  classes: Map<string, {name: string}>;
  subjects: Map<string, string>;
  blocked: Set<string>;
  periods: number[];
  periodTimes: (period: number) => string;
  today: number | null;
  theme: Theme;
  title: string;
}) {
  const at = new Map(slots.map(s => [timetableSlotKey(s.weekday, s.period), s]));
  const labelOf = (slot?: TeacherSlot): SlotLabel | null => {
    if (!slot) return null;
    return {
      className: classes.get(slot.class_id)?.name ?? 'فصل',
      subjectName: slot.subject_id ? subjects.get(slot.subject_id) ?? '' : '',
    };
  };
  const th: React.CSSProperties = {padding: '8px 6px', background: t.soft, fontSize: 14};

  return (
    <div>
      <h2 className="print-only" style={{textAlign: 'center', margin: '0 0 8px'}}>{title}</h2>
      <div style={{overflowX: 'auto', background: 'white', borderRadius: 16, padding: 8}}>
        <table style={{borderCollapse: 'separate', borderSpacing: 4, width: '100%', minWidth: 640}}>
          <thead>
            <tr>
              <th style={th}>الحصة</th>
              {WEEKDAYS.map((day, di) => (
                <th key={day} style={{...th, background: di === today ? t.primary : t.soft, color: di === today ? 'white' : undefined}}>{day}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {periods.map(period => (
              <tr key={period}>
                <th scope="row" style={{...th, whiteSpace: 'nowrap'}}>
                  {periodName(period)}
                  <br/>
                  <small style={{fontWeight: 400, direction: 'ltr', display: 'inline-block'}}>{periodTimes(period)}</small>
                </th>
                {WEEKDAYS.map((day, di) => {
                  const key = timetableSlotKey(di, period);
                  const label = labelOf(at.get(key));
                  const isBlocked = blocked.has(key);
                  return (
                    <td key={day} style={{padding: 8, borderRadius: 10, textAlign: 'center', fontSize: 14, background: label ? t.soft : isBlocked ? '#e9e9e9' : '#f6f8fa', outline: di === today ? `1px solid ${t.accent}` : undefined}}>
                      <TimetableSlotLabel label={label} blocked={isBlocked}/>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
