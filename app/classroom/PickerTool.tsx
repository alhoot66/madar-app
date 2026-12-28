'use client';
import {usePicker} from './usePicker';
import {card, lightBtn, mainBtn, MUTED, type Tools} from './ui';

/** اختيار عشوائي: اسم من الحاضرين، بالدور. */
export function PickerTool({tools: {t, girls, room, store, today, addPoint, open}}: {tools: Tools}) {
  const {current, spinning, here, waiting, started, last, pick, restart} = usePicker(room, store);

  return (
    <section style={card(t)}>
      <b style={{fontSize: 18}}>اختيار {girls ? 'طالبة عشوائية' : 'طالب عشوائي'}</b>
      <div aria-live={spinning ? 'off' : 'polite'} style={{display: 'grid', placeItems: 'center', minHeight: 130, margin: '12px 0', padding: 12, borderRadius: 16, background: t.soft, border: `1.5px solid ${t.accent}`, textAlign: 'center', fontSize: 27, fontWeight: 800, lineHeight: 1.5, opacity: spinning ? .55 : 1}}>
        {current?.full_name ?? <span style={{fontSize: 16, fontWeight: 400, color: MUTED}}>اضغط الزر ليظهر اسم من الفصل</span>}
      </div>
      <button type="button" onClick={pick} disabled={!here.length} style={mainBtn(t, !here.length)}>{last ? 'اختيار اسم آخر' : 'اختيار اسم'}</button>
      {current && !spinning && (
        <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8}}>
          <button type="button" onClick={() => addPoint(current.id)} style={lightBtn(t)}>+ نقطة مشاركة ({today(current.id)})</button>
          <button type="button" onClick={() => open(current)} style={lightBtn(t)}>كتابة ملاحظة</button>
        </div>
      )}
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 12, color: MUTED}}>
        <span>{here.length ? `بقي في هذا الدور ${waiting.length} من ${here.length}` : 'لا يوجد حاضرون في الفصل اليوم'}{room.absent.length ? `، والغائبون (${room.absent.length}) لا يُختارون` : ''}</span>
        {started && <button type="button" onClick={restart} style={{...lightBtn(t), flex: 'none'}}>بدء دور جديد</button>}
      </div>
    </section>
  );
}
