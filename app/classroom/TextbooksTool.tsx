'use client';
import {useEffect, useMemo, useState} from 'react';
import type {PDFDocumentProxy} from 'pdfjs-dist';
import type {VisibleClass} from '../../lib/my-classes';
import type {Theme} from '../../lib/theme';
import {stageKey, type Stage} from '../../lib/violations';
import {
  forgetBook, readBook, recentBooks, rememberBook, removeBook, saveBook, type RecentBook,
} from '../../lib/books';
import {
  CATALOG_NOTE, CATALOG_YEAR, GRADES, IEN_CATALOG_URL, MADRASATI_URL, MOE_COURSES_URL, STAGE_LABEL, STUDY_PLANS_URL, TERMS, TRACKS,
  catalogId, currentTerm, gradesOf, matchGrade, matchSubject, subjectsOf, type TermId, type TrackId,
} from '../../lib/textbooks';
import {BookGuide} from './BookGuide';
import {BookViewer, openPdf} from './BookViewer';
import {card, lightBtn, mainBtn, MUTED} from './ui';

type Assigned = {className: string; stage: string | null; subjects: string[]};

/** «الكتب الدراسية»: فهرس المراحل، وروابط عين الرسمية، وفتح ملف PDF من جهاز المعلم. */
export function TextbooksTool({t, girls, userId, classes, subjects, classId, subjectName}: {
  t: Theme; girls: boolean; userId: string;
  classes: VisibleClass[];
  subjects: Record<string, {id: string; name: string}[]>;
  classId: string;
  subjectName: string;
}) {
  const assigned: Assigned[] = classes.map(c => ({className: c.name, stage: c.stage, subjects: (subjects[c.id] ?? []).map(s => s.name)}));
  const current = classes.find(c => c.id === classId);
  const guessed = current ? matchGrade(current.name, current.stage) : assigned[0] ? matchGrade(assigned[0].className, assigned[0].stage) : null;

  const [stage, setStage] = useState<Stage>(guessed?.stage ?? (current?.stage ? stageKey(current.stage) : 'متوسط'));
  const [gradeId, setGradeId] = useState(guessed?.id ?? gradesOf(stage)[0].id);
  const [term, setTerm] = useState<TermId>(currentTerm());
  const [track, setTrack] = useState<TrackId>('عام');
  const [subjectId, setSubjectId] = useState('');
  const [recent, setRecent] = useState<RecentBook[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<{doc: PDFDocumentProxy; title: string; key: string} | null>(null);

  const grade = GRADES.find(g => g.id === gradeId) ?? gradesOf(stage)[0];
  const list = subjectsOf(grade, track);
  const chosen = list.find(s => s.id === subjectId) ?? matchSubject(list, subjectName) ?? list[0];

  useEffect(() => { setRecent(recentBooks()); }, []);
  useEffect(() => () => { open?.doc.destroy(); }, [open]);

  useEffect(() => {
    if (!guessed) return;
    setStage(guessed.stage); setGradeId(guessed.id);
    const books = subjectsOf(guessed, track);
    const hit = matchSubject(books, subjectName);
    if (hit) setSubjectId(hit.id);
  }, [classId, subjectName]); // eslint-disable-line react-hooks/exhaustive-deps -- نزامن الاختيار مع الفصل والمادة المفتوحين

  const mine = useMemo(() => {
    const seen = new Set<string>();
    return assigned.flatMap(a => {
      const g = matchGrade(a.className, a.stage);
      if (!g) return [];
      const books = subjectsOf(g);
      const names = a.subjects.length ? a.subjects : [subjectName].filter(Boolean);
      return names.flatMap(name => {
        const s = matchSubject(books, name);
        const key = `${g.id}|${s?.id ?? name}`;
        if (!s || seen.has(key)) return [];
        seen.add(key);
        return [{grade: g, subject: s, label: `${s.name} — ${g.name}`}];
      });
    });
  }, [assigned, subjectName]);

  function pickStage(next: Stage) {
    setStage(next);
    const first = gradesOf(next)[0];
    setGradeId(first.id); setSubjectId('');
  }
  function pickGrade(id: string) {
    setGradeId(id); setSubjectId('');
  }

  async function showFile(file: Blob, title: string, key: string, catalog?: string) {
    setBusy(true); setError('');
    try {
      const doc = await openPdf(file);
      setOpen(prev => { prev?.doc.destroy(); return {doc, title, key}; });
      rememberBook({key, name: title, openedAt: Date.now(), catalogId: catalog});
      setRecent(recentBooks());
      navigator.storage?.persist?.().catch(() => {});
    } catch {
      setError('هذا الملف لا يُفتح. اختر ملف الكتاب بصيغة PDF.');
    } finally { setBusy(false); }
  }

  async function choose(file?: File) {
    if (!file) return;
    const title = file.name.replace(/\.pdf$/i, '');
    const key = `${userId}|local|${catalogId(grade.id, term, chosen.id, grade.tracks ? track : undefined)}`;
    await showFile(file, title, key, catalogId(grade.id, term, chosen.id, grade.tracks ? track : undefined));
    try { await saveBook(key, {name: title, file}); }
    catch { setError('الكتاب مفتوح الآن، لكن مساحة الجهاز لا تكفي لحفظه. ستحتاج إلى اختياره مرة أخرى لاحقًا.'); }
  }

  async function openRecent(item: RecentBook) {
    const book = await readBook(item.key);
    if (!book) { forgetBook(item.key); setRecent(recentBooks()); setError('لم يعد هذا الكتاب محفوظًا على الجهاز. اختر الملف مرة أخرى.'); return; }
    await showFile(book.file, book.name, item.key, item.catalogId);
  }

  async function dropRecent(item: RecentBook) {
    if (!confirm('حذف هذا الكتاب من الجهاز؟')) return;
    try { await removeBook(item.key); } catch { setError('تعذر حذف الكتاب. حاول مرة أخرى.'); return; }
    forgetBook(item.key); setRecent(recentBooks());
    if (open?.key === item.key) { open.doc.destroy(); setOpen(null); }
  }

  const picker = (
    <label style={{...mainBtn(t), display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', position: 'relative'}}>
      {girls ? 'افتحي كتابًا من جهازك' : 'افتح كتابًا من جهازك'}
      <input type="file" accept="application/pdf,.pdf" onChange={e => { choose(e.target.files?.[0]); e.target.value = ''; }} style={{position: 'absolute', width: 1, height: 1, opacity: 0}}/>
    </label>
  );

  if (open) {
    return <BookViewer t={t} doc={open.doc} title={open.title} pageKey={`madar_book_page_${open.key}`} onClose={() => { open.doc.destroy(); setOpen(null); }}/>;
  }

  return (
    <section style={card(t)}>
      <b style={{fontSize: 18}}>الكتب الدراسية</b>
      <p style={{margin: '6px 0 0', color: MUTED, lineHeight: 1.7}}>فهرس التعليم العام لعام {CATALOG_YEAR}هـ. المصدر الرسمي: بوابة عين ووزارة التعليم. لا تُحفظ نسخ الكتب داخل مدار.</p>
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      {busy && <p style={{color: MUTED}}>جارٍ فتح الكتاب...</p>}

      {mine.length > 0 && <>
        <p style={{margin: '12px 0 6px', fontWeight: 700}}>مواد فصولك</p>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8}}>
          {mine.map(x => (
            <button key={`${x.grade.id}|${x.subject.id}`} type="button" onClick={() => { setStage(x.grade.stage); setGradeId(x.grade.id); setSubjectId(x.subject.id); }}
              style={lightBtn(t, grade.id === x.grade.id && chosen.id === x.subject.id)}>{x.label}</button>
          ))}
        </div>
      </>}

      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8, marginTop: 12}}>
        <label>المرحلة
          <select aria-label="المرحلة" value={stage} onChange={e => pickStage(e.target.value as Stage)} style={sel}>
            {(['ابتدائي', 'متوسط', 'ثانوي'] as Stage[]).map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label>الصف
          <select aria-label="الصف" value={grade.id} onChange={e => pickGrade(e.target.value)} style={sel}>
            {gradesOf(stage).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </label>
        <label>الفصل
          <select aria-label="الفصل الدراسي" value={term} onChange={e => setTerm(Number(e.target.value) as TermId)} style={sel}>
            {TERMS.map(x => <option key={x.id} value={x.id}>{x.short}</option>)}
          </select>
        </label>
        {grade.tracks && (
          <label>المسار
            <select aria-label="المسار" value={track} onChange={e => { setTrack(e.target.value as TrackId); setSubjectId(''); }} style={sel}>
              {TRACKS.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
            </select>
          </label>
        )}
        <label>المادة
          <select aria-label="المادة" value={chosen.id} onChange={e => setSubjectId(e.target.value)} style={sel}>
            {list.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      </div>

      <div style={{marginTop: 14, padding: 12, borderRadius: 14, background: t.soft, border: `1px solid ${t.accent}`}}>
        <b style={{fontSize: 17}}>{chosen.name}</b>
        <p style={{margin: '4px 0 10px', color: MUTED}}>{STAGE_LABEL[grade.stage]} — {grade.name}{grade.id === 's1' ? ' — السنة المشتركة' : ''} — {TERMS.find(x => x.id === term)?.label}{grade.tracks ? ` — ${TRACKS.find(x => x.id === track)?.label}` : ''}</p>
        <a href={IEN_CATALOG_URL} target="_blank" rel="noreferrer" style={{...mainBtn(t), display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', boxSizing: 'border-box'}}>
          فتح فهرس عين الرسمي
        </a>
        <p style={{margin: '10px 0 0', color: MUTED, lineHeight: 1.7, fontSize: 14}}>{CATALOG_NOTE}</p>
        <p style={{margin: '8px 0 0', fontSize: 14, lineHeight: 1.8}}>
          مصادر رسمية أخرى:{' '}
          <a href={MOE_COURSES_URL} target="_blank" rel="noreferrer" style={{color: t.primary, fontWeight: 700}}>خدمة مقرراتي</a>
          {' · '}
          <a href={MADRASATI_URL} target="_blank" rel="noreferrer" style={{color: t.primary, fontWeight: 700}}>منصة مدرستي</a>
          {' · '}
          <a href={STUDY_PLANS_URL} target="_blank" rel="noreferrer" style={{color: t.primary, fontWeight: 700}}>الخطط الدراسية</a>
        </p>
      </div>

      <div style={{marginTop: 14}}>
        <p style={{margin: '0 0 8px', lineHeight: 1.7}}>{girls ? 'حمّلي' : 'حمّل'} الكتاب من عين، ثم {girls ? 'افتحيه' : 'افتحه'} هنا للعرض في الحصة. الملف يبقى على هذا الجهاز ولا يُرفع إلى مدار.</p>
        {picker}
        <details style={{marginTop: 10}}>
          <summary style={{color: t.primary, fontWeight: 700, cursor: 'pointer', padding: '6px 0'}}>كيف أضيف الكتاب؟ شرح مصوّر</summary>
          <BookGuide t={t} girls={girls} site={IEN_CATALOG_URL} button={girls ? 'افتحي كتابًا من جهازك' : 'افتح كتابًا من جهازك'}/>
        </details>
      </div>

      {recent.length > 0 && <>
        <p style={{margin: '16px 0 6px', fontWeight: 700}}>كُتب فُتحت مؤخرًا على هذا الجهاز</p>
        <ul style={{listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8}}>
          {recent.map(item => (
            <li key={item.key} style={{display: 'flex', gap: 8, alignItems: 'center'}}>
              <button type="button" onClick={() => openRecent(item)} style={{...lightBtn(t), flex: 1, textAlign: 'right'}}>{item.name}</button>
              <button type="button" onClick={() => dropRecent(item)} style={{...lightBtn(t), color: '#a12222'}}>حذف</button>
            </li>
          ))}
        </ul>
      </>}
    </section>
  );
}

const sel: React.CSSProperties = {display: 'block', width: '100%', minHeight: 46, marginTop: 4, padding: '8px 10px', borderRadius: 12, border: '1.5px solid #d5dee7', background: 'white', color: '#0b2c3d', fontFamily: 'inherit', fontSize: 16, fontWeight: 700};
