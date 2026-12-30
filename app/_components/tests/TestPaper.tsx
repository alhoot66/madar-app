'use client';
import {termLabel} from '../../../lib/grades';
import {LETTERS, ORDINALS, kindLabel, sectionsOf, sumMarks, type Question, type TeacherTest} from '../../../lib/tests';
import {formatDay} from '../../../lib/dates';

const PAPER_CSS = `
.test-paper{background:white;color:black;max-width:800px;margin:16px auto 0;padding:24px;box-sizing:border-box;border-radius:12px;font-size:16px;line-height:1.8}
.test-paper *{color:black;overflow-wrap:anywhere}
.test-paper table{width:100%;border-collapse:collapse;font-size:15px}
.test-paper td{border:1px solid #444;padding:6px 9px}
.test-paper .q{break-inside:avoid;margin:10px 0}
.test-paper .q p{margin:0;white-space:pre-wrap}
.test-paper .head{break-after:avoid;break-inside:avoid;display:flex;gap:12px;justify-content:space-between;align-items:center;border:1px solid #444;padding:5px 10px;margin:18px 0 8px;font-weight:700}
.test-paper .opts{display:grid;grid-template-columns:1fr 1fr;gap:2px 20px;padding-inline-start:26px}
.test-paper .line{border-bottom:1px dotted #555;height:30px}
@media print{@page{size:A4;margin:12mm}.test-paper{margin:0;padding:0;max-width:none;border-radius:0;font-size:14px}.test-paper table{font-size:13px}}
`;

/** ورقة الاختبار كما تُطبع. answers = نموذج الإجابة للمعلم. */
export function TestPaper({test, girls, school, teacher, answers}: {test: TeacherTest; girls: boolean; school?: string | null; teacher: string; answers: boolean}) {
  const total = sumMarks(test.questions);
  const dots = '....................';
  return (
    <div className="test-paper">
      <style>{PAPER_CSS}</style>
      <div style={{display: 'flex', justifyContent: 'space-between', gap: 16, fontSize: 14, lineHeight: 1.7}}>
        <div>المملكة العربية السعودية<br/>وزارة التعليم<br/><b>{school}</b></div>
        <div>المادة: <b>{test.subject || dots}</b><br/>الصف: <b>{test.grade || dots}</b><br/>الزمن: <b>{test.minutes ? `${test.minutes} دقيقة` : dots}</b></div>
      </div>
      <h2 style={{textAlign: 'center', fontSize: 20, margin: '12px 0', lineHeight: 1.6}}>{answers && 'نموذج إجابة '}{kindLabel(test.kind)}{test.subject && ` في مادة ${test.subject}`}<br/><span style={{fontSize: 15, fontWeight: 400}}>{termLabel(test.term)} {test.school_year}هـ</span></h2>
      {!answers && <table><tbody>
        <tr><td colSpan={2}>{girls ? 'اسم الطالبة' : 'اسم الطالب'}:</td><td style={{width: '30%'}}>{girls ? 'رقم الطالبة' : 'رقم الطالب'}:</td></tr>
        <tr><td>الفصل:</td><td>اليوم والتاريخ: {test.test_day && formatDay(test.test_day)}</td><td style={{whiteSpace: 'nowrap'}}>الدرجة: <span style={{display: 'inline-block', minWidth: 50}}/> من {total}</td></tr>
      </tbody></table>}
      {test.note.trim() && <p style={{margin: '12px 0 0', whiteSpace: 'pre-wrap'}}>{test.note}</p>}

      {sectionsOf(test.questions, girls).map((s, i) => (
        <div key={s.type}>
          <div className="head"><span>السؤال {ORDINALS[i]}: {s.head}</span><span style={{whiteSpace: 'pre'}}>{answers ? s.marks : `(      / ${s.marks})`}</span></div>
          {s.questions.map((q, n) => <Item key={q.id} q={q} n={n + 1} answers={answers}/>)}
        </div>
      ))}
      <div style={{breakInside: 'avoid', marginTop: 24}}>
        {!answers && <p style={{textAlign: 'center', margin: 0, fontWeight: 700}}>انتهت الأسئلة، مع تمنياتي {girls ? 'لكنّ' : 'لكم'} بالتوفيق والنجاح</p>}
        <p style={{margin: '10px 0 0', textAlign: 'end'}}>{girls ? 'معلمة المادة' : 'معلم المادة'}: {teacher || dots}</p>
      </div>
    </div>
  );
}

function Item({q, n, answers}: {q: Question; n: number; answers: boolean}) {
  const text = typeof q.answer === 'string' ? q.answer.trim() : '';
  return (
    <div className="q">
      <div style={{display: 'flex', gap: 8}}>
        <b>{n}.</b><p style={{flex: 1}}>{q.text}</p>
        {q.type === 'tf' && <b style={{whiteSpace: 'pre'}}>({answers && typeof q.answer === 'boolean' ? q.answer ? ' ✓ ' : ' ✗ ' : '      '})</b>}
        {q.type === 'essay' && <small style={{whiteSpace: 'nowrap'}}>({q.marks})</small>}
      </div>
      {q.type === 'mcq' && <div className="opts">
        {(q.options ?? []).map((o, i) => ({o, i})).filter(x => x.o.trim()).map(({o, i}, k) => {
          const right = answers && q.answer === i;
          return <span key={i} style={right ? {fontWeight: 700, textDecoration: 'underline'} : undefined}>{LETTERS[k]}) {o}{right && ' ✓'}</span>;
        })}
      </div>}
      {(q.type === 'fill' || q.type === 'essay') && answers && <p style={{paddingInlineStart: 26}}><b>الإجابة:</b> {text || 'لم تُكتب'}</p>}
      {q.type === 'essay' && !answers && Array.from({length: q.lines ?? 4}, (_, i) => <div key={i} className="line"/>)}
    </div>
  );
}
