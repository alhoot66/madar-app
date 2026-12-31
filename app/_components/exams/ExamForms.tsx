'use client';
// نماذج الاختبارات للطباعة: محضر استلام وتسليم أوراق الإجابة، محضر غياب طالب عن اختبار، محضر حالة غش.
import {PrincipalMarks} from '../PrincipalMarks';
import {OfficialHeader} from '../BehaviorForms';
import {hijri} from '../CoverForms';
import {formatDay} from '../../../lib/dates';

const cell: React.CSSProperties = {border: '1.5px solid #333', padding: '7px 10px', textAlign: 'center', height: 32};
const th: React.CSSProperties = {...cell, background: '#e9eef2', fontWeight: 800};
const sheet: React.CSSProperties = {color: 'black', fontSize: 16, background: 'white', padding: 8, lineHeight: 2.1};
const dots = '..............................';

const dayName = (day?: string) => day ? formatDay(day).split('،')[0] : '............';
const dayHijri = (day?: string) => day ? hijri(day) : '....../....../......هـ';

/** خانات التوقيع، وآخرها دائمًا مدير المدرسة واسمه يُكتب تلقائيًا. */
function Sign({items, girls}: {items: string[]; girls: boolean}) {
  return (
    <div style={{display: 'flex', justifyContent: 'space-between', gap: 16, marginTop: 26, textAlign: 'center', flexWrap: 'wrap'}}>
      {items.map(x => <div key={x}><b>{x}</b><br/>الاسم: {dots}<br/>التوقيع: {dots}</div>)}
      <div><b>{girls ? 'مديرة المدرسة' : 'مدير المدرسة'}</b><br/><PrincipalMarks label="الاسم: " fallback={dots}><br/>التوقيع: {dots}</PrincipalMarks></div>
    </div>
  );
}

type Head = {school?: string | null; eduOffice?: string | null; term?: string; girls: boolean};

/** محضر استلام وتسليم أوراق الإجابة للجنة في فترة. */
export function AnswerSheetsForm({school, eduOffice, term, girls, day, slot, room, subjects, count, invigilators}: Head & {
  day?: string; slot?: string; room?: string; subjects?: {grade: string; subject: string; count: number}[]; count?: number; invigilators?: string[];
}) {
  const rows = subjects && subjects.length ? subjects : [{grade: '', subject: '', count: 0}, {grade: '', subject: '', count: 0}];
  return (
    <div style={sheet}>
      <OfficialHeader school={school} eduOffice={eduOffice}/>
      <h2 style={{textAlign: 'center', margin: '4px 0'}}>محضر استلام وتسليم أوراق الإجابة</h2>
      <div style={{textAlign: 'center'}}>{term}</div>
      <div style={{display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10}}>
        <span>اليوم: <b>{dayName(day)}</b></span><span>التاريخ: <b>{dayHijri(day)}</b></span><span>الفترة: <b>{slot ?? '..........'}</b></span><span>اللجنة: <b>{room ?? '..........'}</b></span>
      </div>
      <table style={{width: '100%', borderCollapse: 'collapse', margin: '10px 0'}}>
        <thead><tr><th style={th}>الصف</th><th style={th}>المادة</th><th style={th}>عدد {girls ? 'الطالبات' : 'الطلاب'} في اللجنة</th><th style={th}>الحاضرون</th><th style={th}>الغائبون</th><th style={th}>عدد أوراق الإجابة المسلّمة</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}><td style={cell}>{r.grade}</td><td style={cell}>{r.subject}</td><td style={cell}>{r.count || ''}</td><td style={cell}/><td style={cell}/><td style={cell}/></tr>)}</tbody>
      </table>
      {count !== undefined && <div>إجمالي {girls ? 'الطالبات' : 'الطلاب'} في اللجنة: <b>{count}</b></div>}
      <p style={{margin: '8px 0'}}>استلمتُ أسئلة الاختبار مغلّفة ومختومة، وبعد انتهاء الاختبار سُلِّمت أوراق الإجابة كاملة ومرتّبة حسب أرقام الجلوس إلى لجنة التحكم والضبط.</p>
      <table style={{width: '100%', borderCollapse: 'collapse'}}>
        <thead><tr><th style={th}>البيان</th><th style={th}>الاسم</th><th style={th}>الوقت</th><th style={th}>التوقيع</th></tr></thead>
        <tbody>
          {(invigilators && invigilators.length ? invigilators : ['']).map((n, i) => <tr key={i}><td style={cell}>{girls ? 'الملاحظة' : 'الملاحظ'} ({i + 1}) — استلام الأسئلة</td><td style={cell}>{n}</td><td style={cell}/><td style={cell}/></tr>)}
          <tr><td style={cell}>تسليم أوراق الإجابة</td><td style={cell}>{invigilators?.[0] ?? ''}</td><td style={cell}/><td style={cell}/></tr>
          <tr><td style={cell}>{girls ? 'المستلمة' : 'المستلم'} من لجنة التحكم والضبط</td><td style={cell}/><td style={cell}/><td style={cell}/></tr>
        </tbody>
      </table>
    </div>
  );
}

/** محضر غياب طالب عن اختبار. */
export function ExamAbsenceForm({school, eduOffice, term, girls, student, className, seat, room, day, slot, subject, reason}: Head & {
  student?: string; className?: string; seat?: number | string; room?: string; day?: string; slot?: string; subject?: string; reason?: string | null;
}) {
  const S = girls ? 'الطالبة' : 'الطالب';
  return (
    <div style={sheet}>
      <OfficialHeader school={school} eduOffice={eduOffice}/>
      <h2 style={{textAlign: 'center', margin: '4px 0'}}>محضر غياب {S} عن اختبار</h2>
      <div style={{textAlign: 'center'}}>{term}</div>
      <p style={{margin: '8px 0'}}>
        إنه في يوم <b>{dayName(day)}</b> الموافق <b>{dayHijri(day)}</b>، {slot ? <>في <b>{slot}</b>، </> : null}وأثناء اختبار مادة <b>{subject || dots}</b>،
        تغيّب{girls ? 'ت' : ''} {S}: <b>{student || dots}</b> من الصف/الفصل: <b>{className || dots}</b>، رقم الجلوس: <b>{seat ?? '........'}</b>، اللجنة: <b>{room || '........'}</b>،
        عن أداء الاختبار، وحُرّر هذا المحضر بذلك.
      </p>
      <div>سبب الغياب (إن وُجد): <b>{reason || '................................................................'}</b></div>
      <div>العذر: ○ مقبول (يُعاد له الاختبار) &nbsp;&nbsp; ○ غير مقبول</div>
      <Sign items={[girls ? 'الملاحظة' : 'الملاحظ', girls ? 'رئيسة لجنة الاختبارات' : 'رئيس لجنة الاختبارات']} girls={girls}/>
    </div>
  );
}

/** محضر إثبات حالة غش أو مخالفة لأنظمة الاختبار. */
export function CheatingForm({school, eduOffice, term, girls, student, className, seat, room, day, slot, subject}: Head & {
  student?: string; className?: string; seat?: number | string; room?: string; day?: string; slot?: string; subject?: string;
}) {
  const S = girls ? 'الطالبة' : 'الطالب';
  return (
    <div style={sheet}>
      <OfficialHeader school={school} eduOffice={eduOffice}/>
      <h2 style={{textAlign: 'center', margin: '4px 0'}}>محضر إثبات حالة غش في الاختبار</h2>
      <div style={{textAlign: 'center'}}>{term}</div>
      <p style={{margin: '8px 0'}}>
        إنه في يوم <b>{dayName(day)}</b> الموافق <b>{dayHijri(day)}</b>، {slot ? <>في <b>{slot}</b>، </> : null}وأثناء اختبار مادة <b>{subject || dots}</b> في اللجنة <b>{room || '........'}</b>،
        ضُبط{girls ? 'ت' : ''} {S}: <b>{student || dots}</b> من الصف/الفصل: <b>{className || dots}</b>، رقم الجلوس: <b>{seat ?? '........'}</b>، وهو{girls ? 'ي' : ''} في حالة غش أو محاولة غش، وذلك على النحو الآتي:
      </p>
      <div style={{border: '1.5px solid #333', borderRadius: 8, minHeight: 120, padding: 8}}>وصف الحالة والمضبوطات:</div>
      <div style={{marginTop: 8}}>أقوال {S}: ................................................................................................</div>
      <div>توقيع {S}: ....................</div>
      <div>الإجراء المتخذ حسب قواعد السلوك والمواظبة وتنظيم الاختبارات: ..............................................................</div>
      <Sign items={[girls ? 'الملاحظة' : 'الملاحظ', girls ? 'رئيسة لجنة الاختبارات' : 'رئيس لجنة الاختبارات']} girls={girls}/>
    </div>
  );
}
