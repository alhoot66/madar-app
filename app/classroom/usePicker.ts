'use client';
import {useEffect, useRef, useState} from 'react';
import {localRead, localWrite, shuffle, type Room} from '../../lib/classroom';

type Saved = {day: string; done: string[]; last: string | null};

/** دور الاختيار العشوائي، مشترك بين «اختيار عشوائي» و«سؤال وطالب»: من اختير لا يُعاد حتى يدور الدور على الجميع. الغائب لا يُختار. */
export function usePicker(room: Room, store: string) {
  const key = `madar_pick_${store}`;
  const [state, setState] = useState<Saved>(() => {
    const s = localRead<Saved>(key);
    return s?.day === room.day ? s : {day: room.day, done: [], last: null};
  });
  const [flash, setFlash] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  const absent = new Set(room.absent), done = new Set(state.done);
  const here = room.students.filter(s => !absent.has(s.id));
  const waiting = here.filter(s => !done.has(s.id));
  const current = room.students.find(s => s.id === (flash ?? state.last));

  function save(s: Saved) { setState(s); localWrite(key, s); }
  function pick() {
    if (!here.length || timer.current) return;
    // انتهى الدور: يبدأ دور جديد، ولا يتكرر آخر من اختير مباشرة.
    const fresh = !waiting.length;
    const pool = fresh ? here.filter(s => s.id !== state.last || here.length === 1) : waiting;
    const chosen = shuffle(pool)[0];
    const finish = () => { setFlash(null); save({day: room.day, done: [...(fresh ? [] : state.done), chosen.id], last: chosen.id}); };
    if (pool.length === 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }
    let n = 0;
    setFlash(pool[Math.floor(Math.random() * pool.length)].id);
    timer.current = setInterval(() => {
      if (++n > 11) { clearInterval(timer.current!); timer.current = null; finish(); return; }
      setFlash(pool[Math.floor(Math.random() * pool.length)].id);
    }, 80);
  }
  const restart = () => save({day: room.day, done: [], last: null});
  return {current, spinning: flash !== null, here, waiting, started: state.done.length > 0, last: state.last, pick, restart};
}
