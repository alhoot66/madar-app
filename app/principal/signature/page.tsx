'use client';
import {useEffect, useRef, useState} from 'react';
import {supabase} from '../../../lib/supabase';
import {cleanMark, fileToCanvas, loadMyMarks, notInstalled, type MarkKind, type Marks} from '../../../lib/signature';
import {forgetMarks} from '../../_components/PrincipalMarks';
import {PrincipalShell, btnStyle, cardStyle} from '../../_components/PrincipalShell';
import type {Theme} from '../../../lib/theme';

export default function SignaturePage() {
  return <PrincipalShell title="التوقيع والختم">{({profile, theme, girls}) => profile.role === 'admin'
    ? <MyMarks theme={theme}/>
    : <p style={cardStyle}>هذه الصفحة لحساب {girls ? 'مديرة المدرسة' : 'مدير المدرسة'} فقط.</p>}</PrincipalShell>;
}

const box: React.CSSProperties = {background: 'white', border: '1px dashed #9fb0c0', borderRadius: 12, padding: 14, display: 'grid', placeItems: 'center', minHeight: 130};

const WORDS = {
  signature: {title: 'التوقيع', mine: 'توقيعك', pick: 'اختيار صورة التوقيع', save: 'حفظ التوقيع', remove: 'حذف التوقيع', saved: 'حُفظ توقيعك.', removed: 'حُذف توقيعك.',
    how: 'وقّع بقلم غامق على ورقة بيضاء، وصوّرها، ثم اختر الصورة من الجهاز. ننظّف الخلفية تلقائيًا.'},
  stamp: {title: 'الختم', mine: 'ختم المدرسة', pick: 'اختيار صورة الختم', save: 'حفظ الختم', remove: 'حذف الختم', saved: 'حُفظ الختم.', removed: 'حُذف الختم.',
    how: 'اختم على ورقة بيضاء فارغة، وصوّرها من فوق مباشرة، ثم اختر الصورة من الجهاز. ننظّف الخلفية ويبقى لون الختم.'},
};

function MyMarks({theme}: {theme: Theme}) {
  const [marks, setMarks] = useState<Marks>({});
  const [state, setState] = useState<'loading' | 'ready' | 'off' | 'failed'>('loading');
  useEffect(() => {
    loadMyMarks().then(({marks, error}) => { setMarks(marks); setState(!error ? 'ready' : notInstalled(error) ? 'off' : 'failed'); }, () => setState('failed'));
  }, []);
  if (state === 'loading') return <p>جارٍ التحميل...</p>;
  if (state === 'off') return <p style={cardStyle}>هذه الخدمة غير مفعّلة بعد.</p>;
  if (state === 'failed') return <p role="alert" style={{...cardStyle, color: '#a12222'}}>تعذر التحميل. تأكد من الإنترنت ثم أعد فتح الصفحة.</p>;
  const set = (kind: MarkKind) => (image?: string) => { setMarks(m => ({...m, [kind]: image})); forgetMarks(); };
  return <>
    <section style={{...cardStyle, lineHeight: 1.9}}>
      <b>التوقيع والختم لك وحدك.</b> لا يفتحهما حساب الوكيل ولا المعلم. وعند فتح أي ورقة فيها اسمك يظهر لك أسفل الشاشة زر «التوقيع» وزر «الختم»، فتختار أحدهما أو كليهما قبل الطباعة.
      <br/><small style={{color: '#4a6072'}}>هو توقيع داخلي لأوراق المدرسة، وليس توقيعًا رقميًا موثقًا من جهة رسمية.</small>
    </section>
    <MarkEditor kind="signature" saved={marks.signature} onSaved={set('signature')} theme={theme}/>
    <MarkEditor kind="stamp" saved={marks.stamp} onSaved={set('stamp')} theme={theme}/>
  </>;
}

function MarkEditor({kind, saved, onSaved, theme: t}: {kind: MarkKind; saved?: string; onSaved: (image?: string) => void; theme: Theme}) {
  const w = WORDS[kind];
  const [way, setWay] = useState<'file' | 'draw'>('file');
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [strength, setStrength] = useState(50);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!photo) return;
    const out = cleanMark(kind, photo, strength);
    setDraft(out); setError(out ? '' : 'الصورة غير واضحة. جرّب صورة أوضح على ورقة بيضاء.');
  }, [kind, photo, strength]);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    setMsg(''); setError('');
    try { setPhoto(await fileToCanvas(f)); }
    catch { setPhoto(null); setDraft(null); setError('تعذر فتح الصورة. احفظها بصيغة JPG أو PNG ثم أعد المحاولة (صور الآيفون HEIC لا تفتح هنا).'); }
  }
  const reset = () => { setPhoto(null); setDraft(null); setStrength(50); setError(''); };

  async function save() {
    if (!draft) return;
    if (saved && !confirm(`استبدال ${w.mine} المحفوظ؟`)) return;
    setBusy(true); setError('');
    const {error} = await supabase().rpc('save_my_mark', {p_kind: kind, p_image: draft});
    setBusy(false);
    if (error) { setError(error.code === '23514' ? 'الصورة كبيرة. قصّها حول المطلوب فقط ثم أعد المحاولة.' : error.message || 'تعذر الحفظ'); return; }
    onSaved(draft); reset(); setWay('file'); setMsg(w.saved);
  }
  async function remove() {
    if (!confirm(`حذف ${w.mine} من مدار؟ لن يظهر على أي ورقة بعد الآن.`)) return;
    setBusy(true); setError('');
    const {error} = await supabase().rpc('delete_my_mark', {p_kind: kind});
    setBusy(false);
    if (error) setError(error.message || 'تعذر الحذف'); else { onSaved(undefined); setMsg(w.removed); }
  }
  const tab = (k: typeof way, label: string) => <button type="button" aria-pressed={way === k} onClick={() => { setWay(k); reset(); }} style={btnStyle(t, way === k)}>{label}</button>;

  return <section style={cardStyle} aria-label={w.title}>
    <h2 style={{margin: '0 0 12px', fontSize: 20}}>{w.title}</h2>
    {msg && <p role="status" style={{color: '#1f6b45', fontWeight: 700}}>{msg}</p>}
    {saved && <div style={{marginBottom: 18}}>
      <div style={box}><img src={saved} alt={`${w.mine} المحفوظ`} style={{maxWidth: '100%', maxHeight: 150}}/></div>
      <button type="button" disabled={busy} onClick={remove} style={{...btnStyle(t), marginTop: 12, color: '#a12222', borderColor: '#a12222'}}>{w.remove}</button>
    </div>}
    {saved && <h3 style={{margin: '0 0 10px', fontSize: 16}}>تغييره</h3>}
    {kind === 'signature' && <div style={{display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14}}>{tab('file', 'صورة توقيعي')}{tab('draw', 'أرسمه هنا')}</div>}
    {way === 'file' ? <>
      <p style={{margin: '0 0 12px', lineHeight: 1.9}}>{w.how}</p>
      <label style={{...btnStyle(t, true), display: 'inline-flex', alignItems: 'center'}}>{w.pick}
        <input type="file" accept="image/png,image/jpeg,image/webp,image/*" onChange={pick} style={{position: 'absolute', opacity: 0, width: 1, height: 1}}/></label>
      {photo && <label style={{display: 'block', marginTop: 14}}>وضوح الحبر<br/>
        <input type="range" min={0} max={100} step={5} value={strength} onChange={e => setStrength(Number(e.target.value))} style={{width: 'min(320px,100%)'}}/></label>}
      {draft && <><p style={{margin: '14px 0 6px', fontWeight: 700}}>هكذا يظهر على الورقة:</p>
        <div style={box}><img src={draft} alt={`معاينة ${w.title}`} style={{maxWidth: '100%', maxHeight: 150}}/></div></>}
    </> : <DrawPad onChange={setDraft} theme={t}/>}
    {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
    {(draft || way === 'draw') && <button type="button" disabled={!draft || busy} onClick={save} style={{...btnStyle(t, true), display: 'block', marginTop: 14, minHeight: 46, padding: '0 26px', opacity: draft && !busy ? 1 : .5}}>{busy ? 'جارٍ الحفظ...' : w.save}</button>}
  </section>;
}

/** لوحة رسم بالماوس أو القلم أو الإصبع. الخط ينعّم لأن الماوس يرجف. */
function DrawPad({onChange, theme: t}: {onChange: (image: string | null) => void; theme: Theme}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<{x: number; y: number}[][]>([]);
  const drawing = useRef(false);

  function paint() {
    const c = ref.current!, x = c.getContext('2d')!;
    x.fillStyle = 'white'; x.fillRect(0, 0, c.width, c.height);
    x.strokeStyle = x.fillStyle = '#14307a'; x.lineWidth = 7; x.lineCap = x.lineJoin = 'round';
    for (const s of strokes.current) {
      if (s.length < 3) { x.beginPath(); x.arc(s[0].x, s[0].y, 5, 0, 7); x.fill(); continue; }
      x.beginPath(); x.moveTo(s[0].x, s[0].y);
      for (let i = 1; i < s.length - 1; i++) x.quadraticCurveTo(s[i].x, s[i].y, (s[i].x + s[i + 1].x) / 2, (s[i].y + s[i + 1].y) / 2);
      x.lineTo(s[s.length - 1].x, s[s.length - 1].y); x.stroke();
    }
  }
  useEffect(paint, []);
  const at = (e: React.PointerEvent) => { const c = ref.current!, r = c.getBoundingClientRect(); return {x: (e.clientX - r.left) / r.width * c.width, y: (e.clientY - r.top) / r.height * c.height}; };
  const done = () => { paint(); onChange(strokes.current.length ? cleanMark('signature', ref.current!, 50) : null); };
  function down(e: React.PointerEvent) { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); drawing.current = true; strokes.current.push([at(e)]); }
  function move(e: React.PointerEvent) {
    if (!drawing.current) return;
    const s = strokes.current[strokes.current.length - 1], last = s[s.length - 1], p = at(e);
    if (Math.hypot(p.x - last.x, p.y - last.y) < 4) return;
    s.push({x: last.x * .45 + p.x * .55, y: last.y * .45 + p.y * .55}); paint();
  }
  function up() { if (!drawing.current) return; drawing.current = false; done(); }
  return <>
    <p style={{margin: '0 0 12px', lineHeight: 1.9}}>وقّع داخل المربع بالماوس أو بالإصبع. وإذا ما ضبط بالماوس، فصورة التوقيع أجمل.</p>
    <canvas ref={ref} width={1000} height={400} aria-label="مربع رسم التوقيع" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      style={{width: '100%', maxWidth: 700, aspectRatio: '5/2', border: '1px dashed #9fb0c0', borderRadius: 12, touchAction: 'none', cursor: 'crosshair', display: 'block'}}/>
    <div style={{display: 'flex', gap: 10, marginTop: 10}}>
      <button type="button" onClick={() => { strokes.current.pop(); done(); }} style={btnStyle(t)}>تراجع</button>
      <button type="button" onClick={() => { strokes.current = []; done(); }} style={btnStyle(t)}>مسح</button>
    </div>
  </>;
}
