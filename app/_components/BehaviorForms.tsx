'use client';
import {useState} from 'react';
import type {Theme} from '../../lib/theme';
import {todayLocal} from '../../lib/dates';
import {
  ABSENCE_STEPS, DEGREES, DEGREE_COLOR, DEGREE_DEDUCTION_TEXT, DEGREE_LABEL, MERITS, RULE_NOTES, VIOLATIONS, type Degree, type Merit, type Stage,
} from '../../lib/violations';
import {PrintHeader, btnStyle, cardStyle, cellStyle, inputStyle, tableStyle} from './PrincipalShell';

// من ملفات المدرسة: نشرة «قواعد السلوك والمواظبة 1447هـ»، «نموذج الالتزام المدرسي»، و«إحالة طالب للموجه الطلابي».

const dots = '................................................';
const line: React.CSSProperties = {lineHeight: 2.4, margin: '4px 0'};
const box: React.CSSProperties = {border: '1.5px solid #333', borderRadius: 8, padding: '10px 14px', margin: '12px 0', color: 'black'};

/** ترويسة رسمية: المملكة/الوزارة/إدارة التعليم يمينًا، والمكتب والمدرسة يسارًا. */
export function OfficialHeader({school, eduOffice}: {school?: string | null; eduOffice?: string | null}) {
  return (
    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', color: 'black', fontSize: 14, lineHeight: 1.7, borderBottom: '2px solid #333', paddingBottom: 8, marginBottom: 14}}>
      <div>المملكة العربية السعودية<br/>وزارة التعليم<br/>{eduOffice ? `إدارة التعليم بـ${eduOffice}` : 'إدارة التعليم بـ.............'}</div>
      <div style={{textAlign: 'left'}}>{school ?? ''}</div>
    </div>
  );
}

/** «اللائحة»: نشرة القواعد كاملة للمرحلة المختارة، قابلة للطباعة. */
export function RulesView({theme: t, school}: {theme: Theme; school?: string | null}) {
  const [stage, setStage] = useState<Stage>('متوسط');
  const degrees = DEGREES.filter(d => VIOLATIONS[stage][d].length > 0);
  return (
    <section style={cardStyle}>
      <div className="no-print" style={{display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10}}>
        <h2 style={{margin: 0, fontSize: 20, flex: 1}}>قواعد السلوك والمواظبة 1447هـ</h2>
        {(['ابتدائي', 'متوسط'] as Stage[]).map(s => <button key={s} type="button" onClick={() => setStage(s)} style={btnStyle(t, stage === s)}>{s === 'ابتدائي' ? 'المرحلة الابتدائية' : 'المرحلة المتوسطة'}</button>)}
        <button type="button" onClick={() => window.print()} style={btnStyle(t)}>طباعة</button>
      </div>
      <PrintHeader school={school} title={`قواعد السلوك والمواظبة 1447هـ — المرحلة ${stage === 'ابتدائي' ? 'الابتدائية' : 'المتوسطة'}`}/>

      <h3>مشكلات السلوك ودرجاتها</h3>
      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))', gap: 10}}>
        {degrees.map(d => (
          <div key={d} style={{border: `1.5px solid ${DEGREE_COLOR[d]}`, borderRadius: 12, overflow: 'hidden', breakInside: 'avoid'}}>
            <div style={{background: DEGREE_COLOR[d], color: 'white', padding: '6px 10px', fontWeight: 800}}>مشكلات {DEGREE_LABEL[d]}</div>
            <ol style={{margin: 0, padding: '8px 28px 8px 10px', fontSize: 14, lineHeight: 1.7}}>{VIOLATIONS[stage][d].map(v => <li key={v}>{v}</li>)}</ol>
            <div style={{background: '#fff3c4', padding: '6px 10px', fontWeight: 800, textAlign: 'center'}}>{DEGREE_DEDUCTION_TEXT[d as Degree]} فقط</div>
          </div>
        ))}
      </div>
      <p style={{fontSize: 13, color: '#4a6072'}}>الدرجة الأولى: لا حسم في المرتين الأولى والثانية (تنبيه شفهي)، ويبدأ الحسم من المرة الثالثة.</p>

      <h3>ممارسات السلوك المتميز المقترحة</h3>
      <table style={tableStyle}>
        <thead><tr><th style={cellStyle}>م</th><th style={cellStyle}>الممارسة</th><th style={cellStyle}>الدرجة</th></tr></thead>
        <tbody>{MERITS.map(m => <tr key={m.id}><td style={cellStyle}>{m.id}</td><td style={cellStyle}>{m.text}</td><td style={{...cellStyle, whiteSpace: 'nowrap'}}>{m.label}</td></tr>)}</tbody>
      </table>

      <h3>التعامل مع الطلبة المتغيبين بدون عذر خلال العام الدراسي</h3>
      <table style={tableStyle}>
        <thead><tr><th style={cellStyle}>الغياب بدون عذر مقبول</th>{ABSENCE_STEPS.map(s => <th key={s.days} style={cellStyle}>{s.title}</th>)}</tr></thead>
        <tbody><tr>
          <td style={{...cellStyle, fontWeight: 800}}>حسم درجة عن كل يوم</td>
          {ABSENCE_STEPS.map(s => <td key={s.days} style={cellStyle}><ul style={{margin: 0, paddingInlineStart: 18}}>{s.steps.map(x => <li key={x}>{x}</li>)}</ul></td>)}
        </tr></tbody>
      </table>

      <h3>ملاحظات</h3>
      <ul style={{lineHeight: 1.9}}>{RULE_NOTES.map(n => <li key={n}>{n}</li>)}</ul>
    </section>
  );
}

/** نموذج إضافة سلوك متميز. */
export function MeritForm({theme: t, studentWord, onSave, onCancel}: {theme: Theme; studentWord: string; onSave: (m: {merit: string; points: number; day: string; notes: string | null}) => Promise<void>; onCancel: () => void}) {
  const [id, setId] = useState(MERITS[0].id);
  const [points, setPoints] = useState(MERITS[0].points);
  const [day, setDay] = useState(todayLocal());
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const m = MERITS.find(x => x.id === id) as Merit;
  return (
    <div style={{background: '#eef7f1', borderRadius: 12, padding: 12, margin: '12px 0', display: 'grid', gap: 10}}>
      <b>إضافة سلوك متميز لـ{studentWord}</b>
      <label>الممارسة<br/>
        <select value={id} onChange={e => { const x = MERITS.find(y => y.id === Number(e.target.value)) as Merit; setId(x.id); setPoints(x.points); }} style={{...inputStyle, width: '100%'}}>
          {MERITS.map(x => <option key={x.id} value={x.id}>{x.text} ({x.label})</option>)}
        </select>
      </label>
      <div style={{display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end'}}>
        <label>الدرجة<br/>
          {m.free
            ? <input type="number" min={1} max={6} value={points} onChange={e => setPoints(Math.min(6, Math.max(1, Number(e.target.value) || 1)))} style={{...inputStyle, width: 90}}/>
            : <input readOnly value={points} style={{...inputStyle, width: 90, background: '#f4f7f6'}}/>}
        </label>
        <label>التاريخ<br/><input type="date" value={day} onChange={e => setDay(e.target.value)} style={inputStyle}/></label>
        <label style={{flex: 1, minWidth: 200}}>ملاحظات<br/><input value={notes} maxLength={500} onChange={e => setNotes(e.target.value)} style={{...inputStyle, width: '100%'}}/></label>
      </div>
      <div style={{display: 'flex', gap: 8}}>
        <button type="button" disabled={busy} onClick={async () => { setBusy(true); await onSave({merit: m.text, points, day, notes: notes.trim() || null}); setBusy(false); }} style={btnStyle(t, true)}>{busy ? 'جارٍ الحفظ...' : 'حفظ'}</button>
        <button type="button" onClick={onCancel} style={btnStyle(t)}>إلغاء</button>
      </div>
    </div>
  );
}

type FormStudent = {name: string; stage?: string | null; className?: string | null};

/** «نموذج الالتزام المدرسي» معبأ باسم الطالب وصفه. */
export function CommitmentForm({s, school, eduOffice, girls}: {s: FormStudent; school?: string | null; eduOffice?: string | null; girls: boolean}) {
  const st = girls ? 'الطالبة' : 'الطالب';
  const child = girls ? 'ابنتي' : 'ابني';
  const bound = girls ? 'ملتزمة' : 'ملتزمًا';
  return (
    <div className="print-sheet" style={{color: 'black', fontSize: 16, background: 'white', padding: 8}}>
      <OfficialHeader school={school} eduOffice={eduOffice}/>
      <h2 style={{textAlign: 'center', margin: '6px 0 16px'}}>نموذج الالتزام المدرسي</h2>
      <div style={box}>
        <div style={{fontWeight: 800, marginBottom: 6}}>خاص بـ{st}</div>
        <p style={line}>الاسم: <b>{s.name}</b></p>
        <p style={line}>المرحلة: <b>{s.stage ?? ''}</b></p>
        <p style={line}>الصف: <b>{s.className ?? ''}</b></p>
        <p style={{lineHeight: 2}}>نعم أنا {st} الموضح اسمه وبياناته أعلاه، قد اطلعت على محتوى قواعد السلوك والمواظبة، وبناءً عليه أتعهد أن ألتزم بالأنظمة والتعليمات الخاصة بقواعد السلوك والمواظبة.</p>
        <div style={{display: 'flex', justifyContent: 'space-between', gap: 20}}><span>التوقيع: ....................</span><span>التاريخ: &nbsp;&nbsp;&nbsp;/&nbsp;&nbsp;&nbsp;&nbsp;/&nbsp;&nbsp;&nbsp;&nbsp;14هـ</span></div>
      </div>
      <div style={box}>
        <div style={{fontWeight: 800, marginBottom: 6}}>خاص بولي الأمر</div>
        <p style={{lineHeight: 2}}>نعم أنا ولي أمر {st} الموضح اسمه وبياناته أعلاه، قد اطلعت على محتوى قواعد السلوك والمواظبة، وبناءً عليه أتعهد أن أتعاون مع إدارة المدرسة في سبيل مصلحة {child}، ليكون {bound} بالأنظمة والتعليمات الخاصة بقواعد السلوك والمواظبة، وأتحمل مسؤولية صحة أرقام التواصل التالية:</p>
        <p style={line}>الاسم: {dots}</p>
        <div style={{display: 'flex', justifyContent: 'space-between', gap: 20}}><span>التوقيع: ....................</span><span>التاريخ: &nbsp;&nbsp;&nbsp;/&nbsp;&nbsp;&nbsp;&nbsp;/&nbsp;&nbsp;&nbsp;&nbsp;14هـ</span></div>
        <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 20px', marginTop: 8}}>
          <p style={line}>العمل: ....................</p><p style={line}>هاتف العمل: ....................</p>
          <p style={line}>هاتف المنزل: ....................</p><p style={line}>الجوال: ....................</p>
          <p style={line}>رقم آخر: ....................</p>
        </div>
      </div>
      <div style={{display: 'flex', justifyContent: 'space-around', marginTop: 24, fontWeight: 700}}>
        <span>قواعد السلوك والمواظبة — الإصدار الخامس</span><span>لائحة حماية الطفل</span>
      </div>
    </div>
  );
}

/** «إحالة طالب للموجه الطلابي» (سري). */
export function ReferralForm({s, degree, problem, school, eduOffice, girls}: {s: FormStudent; degree?: number | null; problem?: string | null; school?: string | null; eduOffice?: string | null; girls: boolean}) {
  const st = girls ? 'الطالبة' : 'الطالب';
  return (
    <div className="print-sheet" style={{color: 'black', fontSize: 17, background: 'white', padding: 8}}>
      <OfficialHeader school={school} eduOffice={eduOffice}/>
      <div style={{fontWeight: 800, color: '#a12222'}}>سري</div>
      <h2 style={{textAlign: 'center', margin: '6px 0 18px'}}>إحالة {st}</h2>
      <p style={line}>المكرم {girls ? 'الموجهة الطلابية' : 'الموجه الطلابي'} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;المحترم</p>
      <p style={line}>السلام عليكم ورحمة الله وبركاته،</p>
      <p style={line}>نحيل إليكم {st}: <b>{s.name}</b></p>
      <p style={line}>بالصف: <b>{[s.stage, s.className].filter(Boolean).join(' — ')}</b> &nbsp;&nbsp; {degree ? <>ذي المشكلة السلوكية من الدرجة: <b>{degree}</b></> : <>ذي المشكلة: </>} &nbsp;&nbsp; وهي: <b>{problem || dots}</b></p>
      <p style={{lineHeight: 2.2}}>يرجى منكم متابعة {st} ودراسة حالته، ووضع الحلول التربوية والعلاجية المناسبة.</p>
      <div style={{marginTop: 30, marginInlineStart: 'auto', width: 300, lineHeight: 2.4}}>
        <b>{girls ? 'وكيلة شؤون الطالبات' : 'وكيل شؤون الطلاب'}</b><br/>
        الاسم: ..............................<br/>
        التوقيع: ............................<br/>
        التاريخ: &nbsp;&nbsp;&nbsp;/&nbsp;&nbsp;&nbsp;&nbsp;/&nbsp;&nbsp;&nbsp;&nbsp;14هـ
      </div>
      <div style={{marginTop: 20, marginInlineStart: 40}}>الختم</div>
    </div>
  );
}
