'use client';
import {useEffect, useState} from 'react';
import {supabase} from '../../lib/supabase';
import {lastSchoolDays} from '../../lib/dates';
import type {Theme} from '../../lib/theme';
import {Columns, type Column} from './charts';

const DAYS = 6;

/** نسبة الحضور في آخر ٦ أيام دراسية (الأحد–الخميس). اليوم بلا رصد يظهر «لم يُرصد» ولا يُحسب صفرًا. */
export function AttendanceTrend({theme: t, schoolId}: {theme: Theme; schoolId: string}) {
  const [cols, setCols] = useState<Column[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let on = true;
    (async () => {
      const db = supabase();
      const count = () => db.from('attendance').select('id', {count: 'exact', head: true}).eq('school_id', schoolId);
      const out = await Promise.all(lastSchoolDays(DAYS).map(async day => {
        const [all, here] = await Promise.all([count().eq('day', day), count().eq('day', day).in('status', ['present', 'late'])]);
        if (all.error || here.error) throw new Error('attendance');
        const rate = all.count ? Math.round((here.count ?? 0) / all.count * 100) : null;
        const d = new Date(`${day}T12:00:00`);
        return {
          key: day, value: rate, label: rate == null ? 'لم يُرصد' : `${rate}%`, color: t.primary,
          name: d.toLocaleDateString('ar-SA', {weekday: 'long'}),
          // عدد المرصودين ظاهر لأن نسبة يوم رُصد فيه عدد قليل لا تمثل المدرسة.
          note: `${d.toLocaleDateString('ar-SA-u-ca-gregory', {day: 'numeric', month: 'numeric'})}${all.count ? ` · رُصد ${all.count}` : ''}`,
        };
      }));
      if (on) setCols(out);
    })().catch(() => { if (on) setFailed(true); });
    return () => { on = false; };
  }, [schoolId, t.primary]);

  return (
    <section style={{background: 'white', borderRadius: 12, padding: 20, marginTop: 22, boxShadow: '0 2px 8px rgba(0,0,0,0.05)'}}>
      {failed ? <p role="alert" style={{margin: 0, color: '#a12222'}}>تعذر تحميل نسبة الحضور. حدّث الصفحة.</p>
        : !cols ? <p style={{margin: 0}}>جارٍ تحميل نسبة الحضور...</p>
        : <Columns title={`نسبة الحضور في آخر ${DAYS} أيام دراسية`} max={100} height={120} columns={cols}/>}
    </section>
  );
}
