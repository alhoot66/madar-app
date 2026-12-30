'use client';
import {useEffect, useState} from 'react';
import {TEACHER_WEB} from './variant';

/** off: لا يظهر المساعد إطلاقًا. ready: إجابات جاهزة من داخل البرنامج. ai: يجيب بالذكاء الاصطناعي، والجاهزة احتياط. */
export type AssistantMode = 'off' | 'ready' | 'ai';

/** حالة «مساعد مدار» من الموقع، فتتغير عند الجميع بلا نسخة جديدة. أي خطأ أو قيمة غير معروفة تعني أنه مطفأ. */
export function useAssistantMode(): AssistantMode {
  const [mode, setMode] = useState<AssistantMode>('off');
  useEffect(() => {
    let active = true;
    fetch(`${TEACHER_WEB}/assistant.json`, {cache: 'no-store'})
      .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((d: {mode?: unknown}) => { if (active && (d.mode === 'ready' || d.mode === 'ai')) setMode(d.mode); })
      .catch(() => {});
    return () => { active = false; };
  }, []);
  return mode;
}
