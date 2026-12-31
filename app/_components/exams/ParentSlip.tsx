'use client';
// بطاقة اختبار طالب واحد لولي الأمر: الجدول ورقم الجلوس واللجنة، بلا بيانات طلاب آخرين.
import {PrincipalMarks} from '../PrincipalMarks';
import {OfficialHeader} from '../BehaviorForms';
import type {ParentSlip} from '../../../lib/exam-parent';

const pcell: React.CSSProperties = {border: '1.5px solid #333', padding: '6px 8px', textAlign: 'center'};
const pth: React.CSSProperties = {...pcell, background: '#e9eef2', fontWeight: 800};
const box: React.CSSProperties = {border: '1.5px solid #333', borderRadius: 8, padding: '10px 12px'};

export function ParentSlipView({slip, girls, eduOffice}: {slip: ParentSlip; girls: boolean; eduOffice?: string | null}) {
  const S = girls ? 'الطالبة' : 'الطالب';
  const room = slip.roomNo != null ? `لجنة ${slip.roomNo}${slip.roomPlace ? ` — ${slip.roomPlace}` : ''}` : 'لم تُحدَّد بعد';
  const seat = slip.seatNo != null ? String(slip.seatNo) : 'لم يُوزَّع بعد';
  return (
    <article style={{color: 'black', background: 'white', breakInside: 'avoid'}}>
      <OfficialHeader school={slip.school} eduOffice={eduOffice}/>
      <h2 style={{textAlign: 'center', margin: '4px 0'}}>بطاقة اختبار {S}</h2>
      <div style={{textAlign: 'center', marginBottom: 12}}>{slip.term}</div>
      <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12}}>
        <div style={box}><b>اسم {S}:</b> {slip.studentName}</div>
        <div style={box}><b>الفصل:</b> {slip.className || slip.grade}</div>
        <div style={box}><b>رقم الجلوس:</b> {seat}</div>
        <div style={box}><b>اللجنة:</b> {room}</div>
      </div>
      <table style={{width: '100%', borderCollapse: 'collapse', fontSize: 14}}>
        <thead><tr>
          <th style={pth}>اليوم</th><th style={pth}>التاريخ الهجري</th><th style={pth}>الفترة</th><th style={pth}>المادة</th><th style={pth}>الوقت</th>
        </tr></thead>
        <tbody>
          {slip.lines.length === 0 && <tr><td style={pcell} colSpan={5}>لم يُضف جدول اختبارات هذا الصف بعد.</td></tr>}
          {slip.lines.map(l => (
            <tr key={`${l.day}|${l.slot}|${l.subject}`}>
              <td style={pcell}>{l.dayLabel}</td><td style={pcell}>{l.hijri}</td><td style={pcell}>{l.slot}</td><td style={pcell}><b>{l.subject}</b></td><td style={pcell}>{l.time || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p style={{marginTop: 14, fontSize: 13}}>هذه البطاقة خاصة بولي أمر {S} المذكور أعلاه، ولا تتضمن بيانات طلاب آخرين ولا الغياب ولا الأعذار.</p>
      <div style={{display: 'flex', justifyContent: 'space-between', marginTop: 24, textAlign: 'center'}}>
        <div>توقيع ولي الأمر<br/>........................</div>
        <div>{girls ? 'مديرة المدرسة' : 'مدير المدرسة'}<br/><PrincipalMarks><br/>........................</PrincipalMarks></div>
      </div>
    </article>
  );
}
