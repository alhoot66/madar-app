'use client';
// ٢. اللجان وأرقام الجلوس: إنشاء اللجان، توزيع الطلاب تلقائيًا (منفصل أو خلط صفين)،
// وطباعة بطاقات الجلوس وكشوف اللجان وملصقات الأبواب.
import {useMemo, useState} from 'react';
import {supabase} from '../../../lib/supabase';
import {distributeSeats, sortGrades} from '../../../lib/exams';
import {downloadXlsx} from '../../../lib/xlsx';
import {seatingExport} from '../../../lib/exam-export';
import {OfficialHeader} from '../BehaviorForms';
import {btnStyle, cardStyle, cellStyle, inputStyle, tableStyle} from '../PrincipalShell';
import type {TabProps} from './ExamsPage';
import type {Room} from './data';

const pcell: React.CSSProperties = {border: '1.5px solid #333', padding: '5px 8px', textAlign: 'center'};
const pth: React.CSSProperties = {...pcell, background: '#e9eef2', fontWeight: 800};

type PrintKind = 'cards' | 'lists' | 'doors';

export function RoomsTab({d, t, girls, school}: TabProps) {
  const [count, setCount] = useState(4);
  const [cap, setCap] = useState(20);
  const [mode, setMode] = useState<'separate' | 'mixed'>('mixed');
  const [busy, setBusy] = useState(false);
  const [print, setPrint] = useState<{kind: PrintKind; room: string} | null>(null);
  const S = girls ? 'الطالبة' : 'الطالب';
  const SS = girls ? 'الطالبات' : 'الطلاب';

  const seatsOf = (roomId: string) => d.seats.filter(s => s.room_id === roomId).sort((a, b) => a.seat_no - b.seat_no);
  const totalCap = d.rooms.reduce((n, r) => n + r.capacity, 0);
  const unseated = useMemo(() => d.students.filter(s => !d.seatByStudent.has(s.id)), [d.students, d.seatByStudent]);

  async function addRooms() {
    if (count < 1) return;
    setBusy(true); d.setError('');
    const from = Math.max(0, ...d.rooms.map(r => r.number)) + 1;
    const rows = Array.from({length: count}, (_, i) => ({school_id: d.schoolId, term_id: d.termId, number: from + i, capacity: cap}));
    const {error} = await supabase().from('exam_rooms').insert(rows);
    setBusy(false);
    if (error) d.setError(`تعذر إنشاء اللجان: ${error.message}`); else d.loadTerm();
  }

  async function updateRoom(r: Room, patch: Partial<Room>) {
    const {error} = await supabase().from('exam_rooms').update(patch).eq('id', r.id);
    if (error) d.setError(`تعذر الحفظ: ${error.message}`); else d.loadTerm();
  }

  async function removeRoom(r: Room) {
    if (seatsOf(r.id).length > 0 && !window.confirm(`في اللجنة ${r.number} ${SS}. حذفها يحذف أرقام جلوسهم وملاحظيها. متابعة؟`)) return;
    const {error} = await supabase().from('exam_rooms').delete().eq('id', r.id);
    if (error) d.setError(`تعذر الحذف: ${error.message}`); else d.loadTerm();
  }

  async function distribute() {
    if (d.rooms.length === 0) { d.setError('أنشئ اللجان أولًا'); return; }
    if (d.seats.length > 0 && !window.confirm('سيُعاد توزيع كل الطلاب وتتغير أرقام الجلوس. متابعة؟')) return;
    const {seats, leftover} = distributeSeats(d.students, d.rooms, mode, d.term?.start_seat ?? 1);
    setBusy(true); d.setError('');
    const {error} = await supabase().rpc('replace_exam_seats', {
      p_term_id: d.termId,
      p_seats: seats.map(s => ({room_id: s.room_id, student_id: s.student_id, seat_no: s.seat_no})),
    });
    setBusy(false);
    if (error) d.setError(/replace_exam_seats|schema cache|Could not find the function/i.test(error.message)
      ? 'تعذر التوزيع. نفّذ ملف 065_exam_rls_and_seats.sql في Supabase أولًا.'
      : `تعذر التوزيع: ${error.message}`);
    else if (leftover > 0) d.setError(`بقي ${leftover} من ${SS} بلا لجنة: زد عدد اللجان أو سعتها ثم أعد التوزيع.`);
    d.loadTerm();
  }

  // إضافة من أُضيف بعد التوزيع إلى أماكن فارغة، بأرقام جلوس بعد آخر رقم.
  async function seatNew() {
    let no = Math.max((d.term?.start_seat ?? 1) - 1, ...d.seats.map(s => s.seat_no)) + 1;
    const rows: Record<string, unknown>[] = [];
    const free = new Map(d.rooms.map(r => [r.id, r.capacity - seatsOf(r.id).length]));
    for (const st of unseated) {
      const room = d.rooms.find(r => (free.get(r.id) ?? 0) > 0);
      if (!room) break;
      free.set(room.id, (free.get(room.id) ?? 0) - 1);
      rows.push({school_id: d.schoolId, term_id: d.termId, room_id: room.id, student_id: st.id, seat_no: no++});
    }
    if (rows.length === 0) { d.setError('لا توجد أماكن فارغة في اللجان'); return; }
    const {error} = await supabase().from('exam_seats').insert(rows);
    if (error) d.setError(`تعذر الإضافة: ${error.message}`); else d.loadTerm();
  }

  async function moveSeat(seatId: string, roomId: string) {
    const {error} = await supabase().from('exam_seats').update({room_id: roomId}).eq('id', seatId);
    if (error) d.setError(`تعذر النقل: ${error.message}`); else d.loadTerm();
  }

  if (print) {
    const rooms = print.room ? d.rooms.filter(r => r.id === print.room) : d.rooms.filter(r => seatsOf(r.id).length > 0);
    return (
      <section style={cardStyle}>
        <div className="no-print" style={{display: 'flex', gap: 8, marginBottom: 12}}>
          <button type="button" onClick={() => setPrint(null)} style={btnStyle(t)}>رجوع</button>
          <button type="button" onClick={() => window.print()} style={btnStyle(t, true)}>طباعة</button>
        </div>
        {print.kind === 'cards' && <SeatCards d={d} rooms={rooms} school={school} S={S}/>}
        {print.kind === 'doors' && rooms.map((r, i) => {
          const ss = seatsOf(r.id);
          const grades = sortGrades(ss.map(s => d.studentById.get(s.student_id)?.grade ?? ''));
          return (
            <div key={r.id} className={i > 0 ? 'page-break' : ''} style={{color: 'black', textAlign: 'center', border: '4px solid #333', borderRadius: 16, padding: 40, margin: '10px 0', minHeight: 500}}>
              <div style={{fontSize: 20}}>{school}</div>
              <div style={{fontSize: 22, margin: '10px 0'}}>{d.term?.title}</div>
              <div style={{fontSize: 90, fontWeight: 900, lineHeight: 1.3}}>لجنة {r.number}</div>
              {r.place && <div style={{fontSize: 26}}>{r.place}</div>}
              <div style={{fontSize: 30, marginTop: 20}}>أرقام الجلوس: <b>{ss[0]?.seat_no ?? '—'}</b> إلى <b>{ss[ss.length - 1]?.seat_no ?? '—'}</b></div>
              <div style={{fontSize: 24, marginTop: 10}}>{grades.join(' + ')}</div>
              <div style={{fontSize: 22, marginTop: 10}}>عدد {SS}: {ss.length}</div>
            </div>
          );
        })}
        {print.kind === 'lists' && rooms.map((r, i) => (
          <div key={r.id} className={i > 0 ? 'page-break' : ''} style={{color: 'black', background: 'white'}}>
            <OfficialHeader school={school} eduOffice={d.eduOffice}/>
            <h2 style={{textAlign: 'center', margin: '4px 0'}}>كشف لجنة رقم ({r.number}){r.place ? ` — ${r.place}` : ''}</h2>
            <div style={{textAlign: 'center', marginBottom: 8}}>{d.term?.title} — اليوم: ............ التاريخ: ....../....../......هـ المادة: ....................</div>
            <table style={{width: '100%', borderCollapse: 'collapse', fontSize: 13}}>
              <thead><tr><th style={pth}>م</th><th style={pth}>رقم الجلوس</th><th style={pth}>اسم {S}</th><th style={pth}>الفصل</th><th style={pth}>حاضر/غائب</th><th style={pth}>توقيع {S}</th></tr></thead>
              <tbody>{seatsOf(r.id).map((s, k) => {
                const st = d.studentById.get(s.student_id);
                return <tr key={s.id}><td style={pcell}>{k + 1}</td><td style={{...pcell, fontWeight: 800}}>{s.seat_no}</td><td style={{...pcell, textAlign: 'start'}}>{st?.full_name}</td><td style={pcell}>{st?.class_name}</td><td style={pcell}/><td style={pcell}/></tr>;
              })}</tbody>
            </table>
            <div style={{display: 'flex', justifyContent: 'space-between', marginTop: 14}}>
              <span>عدد الحاضرين: ........ عدد الغائبين: ........</span>
            </div>
            <div style={{display: 'flex', justifyContent: 'space-between', marginTop: 16}}>
              <span>{girls ? 'الملاحظة' : 'الملاحظ'} (١): ................................ التوقيع: ..........</span>
              <span>{girls ? 'الملاحظة' : 'الملاحظ'} (٢): ................................ التوقيع: ..........</span>
            </div>
          </div>
        ))}
      </section>
    );
  }

  return (
    <>
      <section className="no-print" style={cardStyle}>
        <b>اللجان</b> <small style={{color: '#4a6072'}}>(عدد {SS}: {d.students.length} — مجموع سعة اللجان: {totalCap})</small>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginTop: 10}}>
          <label>عدد اللجان: <input type="number" min={1} max={50} value={count} onChange={e => setCount(Number(e.target.value))} style={{...inputStyle, width: 80}}/></label>
          <label>سعة كل لجنة: <input type="number" min={1} max={200} value={cap} onChange={e => setCap(Number(e.target.value))} style={{...inputStyle, width: 80}}/></label>
          <button type="button" disabled={busy} onClick={addRooms} style={btnStyle(t, true)}>إضافة اللجان</button>
          {d.students.length > 0 && <small style={{color: '#4a6072'}}>تحتاج تقريبًا {Math.ceil(d.students.length / Math.max(1, cap))} لجنة بهذه السعة.</small>}
        </div>
        {d.rooms.length > 0 && (
          <div style={{overflowX: 'auto', marginTop: 12}}>
            <table style={tableStyle}>
              <thead><tr><th style={cellStyle}>اللجنة</th><th style={cellStyle}>المكان</th><th style={cellStyle}>السعة</th><th style={cellStyle}>{SS}</th><th style={cellStyle}>أرقام الجلوس</th><th style={cellStyle}>الصفوف</th><th style={cellStyle}/></tr></thead>
              <tbody>{d.rooms.map(r => {
                const ss = seatsOf(r.id);
                return (
                  <tr key={r.id}>
                    <td style={cellStyle}><b>{r.number}</b></td>
                    <td style={cellStyle}><input aria-label={`مكان اللجنة ${r.number}`} defaultValue={r.place ?? ''} placeholder="مثال: فصل الرابع أ" onBlur={e => e.target.value !== (r.place ?? '') && updateRoom(r, {place: e.target.value.trim() || null})} style={{...inputStyle, width: 160}}/></td>
                    <td style={cellStyle}><input aria-label={`سعة اللجنة ${r.number}`} type="number" min={1} defaultValue={r.capacity} onBlur={e => Number(e.target.value) > 0 && Number(e.target.value) !== r.capacity && updateRoom(r, {capacity: Number(e.target.value)})} style={{...inputStyle, width: 70}}/></td>
                    <td style={cellStyle}>{ss.length}</td>
                    <td style={cellStyle}>{ss.length ? `${ss[0].seat_no} - ${ss[ss.length - 1].seat_no}` : '—'}</td>
                    <td style={cellStyle}><small>{sortGrades(ss.map(s => d.studentById.get(s.student_id)?.grade ?? '')).join('، ')}</small></td>
                    <td style={cellStyle}>
                      <span style={{display: 'inline-flex', gap: 6, flexWrap: 'wrap'}}>
                        {ss.length > 0 && <button type="button" onClick={() => setPrint({kind: 'lists', room: r.id})} style={{...btnStyle(t), minHeight: 32}}>الكشف</button>}
                        {ss.length > 0 && <button type="button" onClick={() => setPrint({kind: 'cards', room: r.id})} style={{...btnStyle(t), minHeight: 32}}>البطاقات</button>}
                        <button type="button" onClick={() => removeRoom(r)} style={{border: 0, background: 'none', color: '#a12222', cursor: 'pointer', fontFamily: 'inherit'}}>حذف</button>
                      </span>
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
      </section>

      {d.rooms.length > 0 && (
        <section className="no-print" style={cardStyle}>
          <b>توزيع {SS} على اللجان وأرقام الجلوس</b>
          <div style={{display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', marginTop: 10}}>
            <label><input type="radio" checked={mode === 'mixed'} onChange={() => setMode('mixed')}/> خلط صفّين في كل لجنة ({S} بجانب {S} من صف آخر، للحد من الغش)</label>
            <label><input type="radio" checked={mode === 'separate'} onChange={() => setMode('separate')}/> كل صف وحده</label>
          </div>
          <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12}}>
            <button type="button" disabled={busy || d.students.length === 0} onClick={distribute} style={btnStyle(t, true)}>{d.seats.length ? 'إعادة التوزيع' : 'وزّع تلقائيًا'}</button>
            {d.seats.length > 0 && unseated.length > 0 && <button type="button" onClick={seatNew} style={btnStyle(t)}>إضافة {unseated.length} من {SS} الجدد بلا لجنة</button>}
          </div>
          <small style={{display: 'block', marginTop: 8, color: '#4a6072'}}>أرقام الجلوس تبدأ من {d.term?.start_seat} (تغييرها من «الإعدادات»). الترتيب: حسب الصف ثم الفصل ثم الاسم.</small>
        </section>
      )}

      {d.seats.length > 0 && (
        <section className="no-print" style={cardStyle}>
          <b>الطباعة</b>
          <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10}}>
            <button type="button" onClick={() => setPrint({kind: 'cards', room: ''})} style={btnStyle(t, true)}>بطاقات الجلوس (تُلصق على الطاولات)</button>
            <button type="button" onClick={() => setPrint({kind: 'lists', room: ''})} style={btnStyle(t, true)}>كشوف اللجان (حضور وتوقيع)</button>
            <button type="button" onClick={() => setPrint({kind: 'doors', room: ''})} style={btnStyle(t, true)}>ملصقات أبواب اللجان</button>
            <button type="button" onClick={() => { const x = seatingExport({school, term: d.term?.title, girls, seats: d.seats, rooms: d.rooms, students: d.students}); downloadXlsx(x.filename, x.rows, x.sheet, x.widths); }} style={btnStyle(t, true)}>تصدير كشف الجلوس لنور (Excel)</button>
          </div>
        </section>
      )}

      {d.seats.length > 0 && (
        <section className="no-print" style={cardStyle}>
          <details>
            <summary style={{cursor: 'pointer', fontWeight: 700}}>نقل {S} إلى لجنة أخرى</summary>
            <MoveList d={d} onMove={moveSeat} S={S}/>
          </details>
        </section>
      )}
    </>
  );
}

function MoveList({d, onMove, S}: {d: TabProps['d']; onMove: (seatId: string, roomId: string) => void; S: string}) {
  const [q, setQ] = useState('');
  const list = d.seats.filter(s => !q || (d.studentById.get(s.student_id)?.full_name ?? '').includes(q.trim()) || String(s.seat_no) === q.trim()).slice(0, 30);
  return (
    <div style={{marginTop: 10}}>
      <input placeholder={`ابحث باسم ${S} أو رقم الجلوس`} value={q} onChange={e => setQ(e.target.value)} style={{...inputStyle, width: '100%', maxWidth: 360}}/>
      <table style={{...tableStyle, marginTop: 8}}>
        <tbody>{list.map(s => {
          const st = d.studentById.get(s.student_id);
          return (
            <tr key={s.id}>
              <td style={cellStyle}>{s.seat_no}</td><td style={cellStyle}>{st?.full_name}</td><td style={cellStyle}>{st?.class_name}</td>
              <td style={cellStyle}>
                <select aria-label="اللجنة" value={s.room_id} onChange={e => onMove(s.id, e.target.value)} style={inputStyle}>
                  {d.rooms.map(r => <option key={r.id} value={r.id}>لجنة {r.number}</option>)}
                </select>
              </td>
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}

/** بطاقات الجلوس: ٨ بطاقات في الصفحة. */
function SeatCards({d, rooms, school, S}: {d: TabProps['d']; rooms: Room[]; school?: string | null; S: string}) {
  const cards = rooms.flatMap(r => d.seats.filter(s => s.room_id === r.id).sort((a, b) => a.seat_no - b.seat_no).map(s => ({s, r})));
  return (
    <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, color: 'black'}}>
      {cards.map(({s, r}, i) => {
        const st = d.studentById.get(s.student_id);
        return (
          <div key={s.id} style={{border: '2px dashed #333', borderRadius: 10, padding: 12, textAlign: 'center', breakInside: 'avoid', ...(i > 0 && i % 8 === 0 ? {breakBefore: 'page'} : {})}}>
            <div style={{fontSize: 12}}>{school} — {d.term?.title}</div>
            <div style={{fontSize: 40, fontWeight: 900, lineHeight: 1.4}}>{s.seat_no}</div>
            <div style={{fontSize: 17, fontWeight: 800}}>{st?.full_name}</div>
            <div style={{fontSize: 14}}>{st?.class_name} — لجنة {r.number}{r.place ? ` (${r.place})` : ''}</div>
            <div style={{fontSize: 11, marginTop: 4}}>رقم جلوس {S}</div>
          </div>
        );
      })}
    </div>
  );
}
