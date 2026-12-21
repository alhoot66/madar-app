'use client';
// نموذجا المدرسة للانتظار: «جدول الانتظار اليومي لمعلم غائب» و«استمارة تأمين حصص» (خروج قبل نهاية الدوام).
// يُعبَّآن من جدول الحصص المعتمد وحصص الانتظار المسندة.
import {OfficialHeader} from './BehaviorForms';

export const PERIOD_NAMES = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة'];

/** التاريخ الهجري (أم القرى) بالأرقام، مثل 1448/7/1هـ. */
export function hijri(day: string) {
  try {
    const p = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {day: 'numeric', month: 'numeric', year: 'numeric'}).formatToParts(new Date(`${day}T12:00:00`));
    const g = (k: string) => p.find(x => x.type === k)?.value ?? '';
    return `${g('year')}/${g('month')}/${g('day')}هـ`;
  } catch { return ''; }
}

export type CoverRow = {period: number; className: string; cover?: string};
type Common = {teacher: string; weekday: string; day: string; rows: CoverRow[]; periods: number; school?: string | null; eduOffice?: string | null; girls: boolean};

const cell: React.CSSProperties = {border: '1.5px solid #333', padding: '8px 10px', textAlign: 'center', height: 34};
const th: React.CSSProperties = {...cell, background: '#e9eef2', fontWeight: 800};
const sheet: React.CSSProperties = {color: 'black', fontSize: 16, background: 'white', padding: 8, lineHeight: 2};

function PeriodTable({rows, periods, coverLabel, notes}: {rows: CoverRow[]; periods: number; coverLabel: string; notes?: boolean}) {
  return (
    <table style={{width: '100%', borderCollapse: 'collapse', margin: '10px 0'}}>
      <thead><tr><th style={th}>الحصة</th><th style={th}>الصف</th><th style={th}>{coverLabel}</th><th style={th}>التوقيع</th>{notes && <th style={th}>ملاحظات</th>}</tr></thead>
      <tbody>{Array.from({length: periods}, (_, i) => i + 1).map(p => {
        const r = rows.filter(x => x.period === p);
        return (
          <tr key={p}><td style={{...cell, fontWeight: 700}}>{PERIOD_NAMES[p - 1] ?? p}</td>
            <td style={cell}>{r.map(x => x.className).join('، ')}</td>
            <td style={cell}>{r.map(x => x.cover ?? '').filter(Boolean).join('، ')}</td>
            <td style={cell}/>{notes && <td style={cell}/>}</tr>
        );
      })}</tbody>
    </table>
  );
}

/** «جدول الانتظار اليومي لمعلم غائب». */
export function DailyCoverForm({teacher, weekday, day, rows, periods, reason, school, eduOffice, girls}: Common & {reason?: string | null}) {
  const T = girls ? 'المعلمة' : 'المعلم';
  return (
    <div style={sheet}>
      <OfficialHeader school={school} eduOffice={eduOffice}/>
      <h2 style={{textAlign: 'center', margin: '4px 0 10px'}}>جدول الانتظار اليومي {girls ? 'لمعلمة غائبة' : 'لمعلم غائب'}</h2>
      <div style={{display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12}}>
        <span>اسم {T} {girls ? 'الغائبة' : 'الغائب'}: <b>{teacher}</b></span><span>اليوم: <b>{weekday}</b></span><span>التاريخ: <b>{hijri(day)}</b> ({day})</span>
      </div>
      <div>أسباب الغياب: <b>{reason || '..............................................................'}</b></div>
      <PeriodTable rows={rows} periods={periods} coverLabel={girls ? 'معلمة الانتظار' : 'معلم الانتظار'}/>
      <div>{T} {girls ? 'المنتظرة' : 'المنتظر'} في المناوبة إذا كان لدى {T} {girls ? 'الغائبة' : 'الغائب'} مناوبة في هذا اليوم:</div>
      <div style={{display: 'flex', justifyContent: 'space-between', gap: 20}}><span>اسم {T}: ..............................................</span><span>التوقيع: ....................</span></div>
      <div style={{display: 'flex', justifyContent: 'space-between', marginTop: 24, textAlign: 'center'}}>
        <div><b>{girls ? 'وكيلة المدرسة' : 'وكيل المدرسة'}</b><br/>..............................</div>
        <div><b>{girls ? 'قائدة المدرسة' : 'قائد المدرسة'}</b><br/>..............................</div>
      </div>
    </div>
  );
}

/** «استمارة تأمين حصص»: طلب خروج قبل نهاية الدوام مع جدول من يؤمّن حصصه. */
export function LeaveCoverForm({teacher, weekday, day, rows, periods, school, eduOffice, girls}: Common) {
  const n = rows.length;
  return (
    <div style={sheet}>
      <OfficialHeader school={school} eduOffice={eduOffice}/>
      <h2 style={{textAlign: 'center', margin: '4px 0 10px'}}>استمارة تأمين حصص</h2>
      <p style={{margin: 0}}>المكرم {girls ? 'مديرة المدرسة' : 'مدير المدرسة'} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;وفقه الله</p>
      <p style={{margin: 0}}>السلام عليكم ورحمة الله وبركاته وبعد،</p>
      <p style={{margin: '6px 0'}}>نظرًا للظروف التي تستلزم خروجي من المدرسة قبل نهاية الدوام فإنني آمل منكم السماح لي بالخروج من المدرسة اليوم (<b> {weekday} </b>) الموافق <b>{hijri(day)}</b> علمًا بأن لدي عدد (<b> {n} </b>) من الحصص قمت بتأمينها لبعض الزملاء حسب الجدول المرفق:</p>
      <PeriodTable rows={rows} periods={periods} coverLabel={girls ? 'المعلمة' : 'المعلم'} notes/>
      <div style={{display: 'flex', justifyContent: 'space-between', gap: 20, marginTop: 10}}>
        <span>{girls ? 'المعلمة' : 'المعلم'}: <b>{teacher}</b></span><span>التوقيع: ....................</span>
      </div>
      <div style={{marginTop: 24, marginInlineStart: 'auto', width: 280, textAlign: 'center'}}>
        <div style={{display: 'flex', justifyContent: 'center', gap: 30}}><span>○ يسمح</span><span>○ لا يسمح</span></div>
        <b>{girls ? 'مديرة المدرسة' : 'مدير المدرسة'}</b><br/>..............................
      </div>
    </div>
  );
}
