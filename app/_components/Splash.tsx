'use client';
import {useEffect, useRef, useState} from 'react';
import {IS_PRINCIPAL_APP} from '../../lib/variant';

// الشاشة الافتتاحية لبرنامجَي سطح المكتب: كرة زجاجية تدور فيها نجمة ذهبية وحولها حلقتان،
// ثم اسم البرنامج وسطر الحقوق. تظهر عند فتح البرنامج مرة في كل جلسة، وتختفي وحدها أو بالنقر.
const SHOW_MS = 3200;
const FADE_MS = 500;
const SEEN_KEY = 'madar_splash_seen';
// النص كما اختاره صاحب البرنامج للشاشة الافتتاحية (الصورتان المرجعيتان).
const SPLASH_TITLE = IS_PRINCIPAL_APP ? 'مدار الإدارة المدرسية' : 'مدار المعلمين';
const SPLASH_CREDIT = ['برمجة وتطوير سعيد سعدي القرني', 'بإشراف محمد ال قريزيح'] as const;

export function Splash() {
  const [phase, setPhase] = useState<'show' | 'fade' | 'gone'>('show');
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SEEN_KEY)) { setPhase('gone'); return; }
      sessionStorage.setItem(SEEN_KEY, '1');
    } catch {}
    const t1 = setTimeout(() => setPhase('fade'), SHOW_MS);
    const t2 = setTimeout(() => setPhase('gone'), SHOW_MS + FADE_MS);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv || phase === 'gone') return;
    return animate(cv);
  }, [phase === 'gone']); // eslint-disable-line react-hooks/exhaustive-deps

  if (phase === 'gone') return null;
  const skip = () => { setPhase('fade'); setTimeout(() => setPhase('gone'), FADE_MS); };
  return (
    <div onClick={skip} role="presentation" style={{
      position: 'fixed', inset: 0, zIndex: 9999, display: 'grid', placeItems: 'center', overflow: 'hidden', cursor: 'pointer',
      background: 'radial-gradient(circle at 50% 38%,#1f4a46 0%,#12302f 45%,#0a1c1e 100%)', color: '#fff',
      opacity: phase === 'fade' ? 0 : 1, transition: `opacity ${FADE_MS}ms ease`,
    }}>
      <main style={{width: 'min(94vw,640px)', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center'}}>
        <canvas ref={canvas} role="img" aria-label="شعار مدار: كرة زجاجية تدور وحولها حلقتان" style={{width: '100%', aspectRatio: '512/380', display: 'block'}}/>
        <h1 style={{margin: '-6px 0 0', fontWeight: 700, fontSize: 'clamp(34px,8vw,60px)', lineHeight: 1.25, background: 'linear-gradient(180deg,#f1dcae,#c9a469)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent'}}>{SPLASH_TITLE}</h1>
        {IS_PRINCIPAL_APP ? <div aria-hidden="true" style={{display: 'flex', alignItems: 'center', gap: 8, width: 'min(70%,380px)', margin: '14px 0 16px'}}>
          <i style={{flex: 1, height: 1, background: 'linear-gradient(90deg,transparent,#c9a469,transparent)'}}/>
          <b style={{width: 7, height: 7, transform: 'rotate(45deg)', background: '#c9a469'}}/>
          <b style={{width: 7, height: 7, transform: 'rotate(45deg)', background: '#c9a469'}}/>
          <i style={{flex: 1, height: 1, background: 'linear-gradient(90deg,transparent,#c9a469,transparent)'}}/>
        </div> : <div style={{height: 18}}/>}
        <p style={{margin: 0, fontWeight: 600, fontSize: 'clamp(15px,3.4vw,21px)', lineHeight: 1.8, color: '#e9e4d6'}}>{SPLASH_CREDIT[0]}<br/>{SPLASH_CREDIT[1]}</p>
      </main>
    </div>
  );
}

/** يرسم الشعار المتحرك على اللوحة ويعيد دالة الإيقاف. */
function animate(cv: HTMLCanvasElement): () => void {
  const ctx = cv.getContext('2d');
  if (!ctx) return () => {};
  const W = 512, H = 380, CX = 256, CY = 190, R = 96, D = Math.PI / 180;
  let scale = 1;
  const resize = () => {
    const w = cv.clientWidth || W;
    scale = Math.min(3, Math.max(1, (window.devicePixelRatio || 1) * w / W));
    cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
  };
  resize();

  type Ring = {ax: number; az: number; r: number; stops: [number, string][]; bead: {t: number; s: number}[]; rgb: string};
  type P = {x: number; y: number; z: number};
  const rings: Ring[] = [
    {ax: 62 * D, az: -24 * D, r: 152, stops: [[0, '#9be8ff'], [.35, '#3f80e2'], [.65, '#c3eaff'], [1, '#4f9bff']], bead: [{t: 4.0, s: .22}, {t: 2.6, s: .22}], rgb: '110,185,255'},
    {ax: -62 * D, az: 26 * D, r: 150, stops: [[0, '#ffd884'], [.4, '#d9963a'], [.7, '#a5d3ff'], [1, '#ffd98a']], bead: [{t: 5.6, s: -.18}], rgb: '255,200,110'},
  ];
  const pt = (rg: Ring, t: number): P => {
    const x = rg.r * Math.cos(t), y = rg.r * Math.sin(t);
    const y1 = y * Math.cos(rg.ax), z1 = y * Math.sin(rg.ax);
    const c = Math.cos(rg.az), s = Math.sin(rg.az);
    return {x: CX + x * c - y1 * s, y: CY + x * s + y1 * c, z: z1};
  };
  const path = (l: P[]) => { ctx.beginPath(); l.forEach((p, j) => j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); };
  const strokeRing = (rg: Ring, front: boolean) => {
    const N = 360, lines: P[][] = [];
    let cur: P[] | null = null, prev: P | null = null;
    for (let i = 0; i <= N; i++) {
      const p = pt(rg, i / N * Math.PI * 2);
      if ((p.z >= 0) === front) { if (!cur) { cur = []; if (prev) cur.push(prev); lines.push(cur); } cur.push(p); } else cur = null;
      prev = p;
    }
    const g = ctx.createLinearGradient(CX - 170, CY - 90, CX + 170, CY + 90);
    rg.stops.forEach(s => g.addColorStop(s[0], s[1]));
    const k = front ? 1 : .55;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [w, a] of [[16, .28], [11, .5], [6, .55]]) { ctx.strokeStyle = g; ctx.lineWidth = w; ctx.globalAlpha = a * k; lines.forEach(path); }
    ctx.save(); ctx.translate(-2.5, -2.5);
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2.2; ctx.globalAlpha = .55 * k; lines.forEach(path);
    ctx.restore(); ctx.globalAlpha = 1;
  };
  const bead = (p: P, rgb: string, k: number) => {
    const r = 8.5 * (1 + p.z / 900);
    ctx.globalAlpha = k;
    const g = ctx.createRadialGradient(p.x - 2.5, p.y - 3, .5, p.x, p.y, r);
    g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.45, `rgba(${rgb},.75)`); g.addColorStop(1, 'rgba(20,40,90,.85)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  };
  const beads = (front: boolean, t: number) => rings.forEach(rg => rg.bead.forEach(b => {
    const p = pt(rg, b.t + t * b.s);
    if ((p.z >= 0) === front) bead(p, rg.rgb, front ? 1 : .6);
  }));

  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const dots = Array.from({length: 70}, () => ({lat: Math.asin(rnd() * 2 - 1), lon: rnd() * Math.PI * 2, s: .6 + rnd() * 1.4}));
  const tilt = -16 * D, ct = Math.cos(tilt), st = Math.sin(tilt);
  const sph = (lat: number, lon: number, th: number, rad: number): P => {
    const x = Math.cos(lat) * Math.sin(lon + th), y = -Math.sin(lat), z = Math.cos(lat) * Math.cos(lon + th);
    return {x: CX + rad * x, y: CY + rad * (y * ct - z * st), z: y * st + z * ct};
  };
  const frontLine = (fn: (u: number) => P, n: number) => {
    ctx.beginPath(); let pen = false;
    for (let i = 0; i <= n; i++) { const p = fn(i / n); if (p.z > 0) { if (pen) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); pen = true; } else pen = false; }
    ctx.stroke();
  };
  const star = (th: number, sc: number, alpha: number) => {
    const g = ctx.createRadialGradient(CX, CY, 0, CX, CY, 68 * sc);
    g.addColorStop(0, '#ffffff'); g.addColorStop(.22, '#ffeab0'); g.addColorStop(.65, '#f5b04a'); g.addColorStop(1, 'rgba(240,150,40,0)');
    ctx.globalAlpha = alpha; ctx.fillStyle = g; ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = i * 22.5 * D - Math.PI / 2, rad = i % 2 ? 7 : (i % 4 === 0 ? 68 : 36);
      const x = rad * Math.cos(a) * sc, y = rad * Math.sin(a) * sc;
      const f = 1 + x * Math.sin(th) / 420, px = CX + x * Math.cos(th) * f, py = CY + y * f;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
  };
  const fillBox = (g: CanvasGradient) => { ctx.fillStyle = g; ctx.fillRect(CX - R, CY - R, R * 2, R * 2); };
  const sphere = (t: number) => {
    const th = t * .9;
    let g = ctx.createRadialGradient(CX, CY, R * .6, CX, CY, R * 1.9);
    g.addColorStop(0, 'rgba(120,170,255,.22)'); g.addColorStop(1, 'rgba(120,170,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(CX, CY, R * 1.9, 0, 7); ctx.fill();
    g = ctx.createRadialGradient(CX - 28, CY - 34, 4, CX, CY, R);
    g.addColorStop(0, 'rgba(205,228,255,.42)'); g.addColorStop(.6, 'rgba(110,150,215,.3)'); g.addColorStop(1, 'rgba(60,95,165,.5)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(CX, CY, R, 0, 7); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(CX, CY, R, 0, 7); ctx.clip();
    const pulse = 1 + .06 * Math.sin(t * 2.2);
    g = ctx.createRadialGradient(CX, CY, 0, CX, CY, R * .85 * pulse);
    g.addColorStop(0, 'rgba(255,225,160,.95)'); g.addColorStop(.35, 'rgba(255,190,100,.35)'); g.addColorStop(1, 'rgba(255,170,80,0)');
    fillBox(g);
    ctx.strokeStyle = 'rgba(190,220,255,.15)'; ctx.lineWidth = 1;
    for (let k = 0; k < 12; k++) { const lon = k * 30 * D; frontLine(u => sph((u - .5) * Math.PI, lon, th, R * .985), 40); }
    for (const la of [-60, -30, 0, 30, 60]) frontLine(u => sph(la * D, u * Math.PI * 2, th, R * .985), 60);
    for (const d of dots) {
      const p = sph(d.lat, d.lon, th, R * .96);
      if (p.z > 0) { ctx.fillStyle = `rgba(255,255,255,${.15 + .5 * p.z})`; ctx.beginPath(); ctx.arc(p.x, p.y, d.s * (.6 + p.z * .6), 0, 7); ctx.fill(); }
    }
    ctx.globalCompositeOperation = 'lighter';
    star(th, 1, 1); star(th + Math.PI / 2, .82, .8);
    ctx.globalCompositeOperation = 'source-over';
    g = ctx.createRadialGradient(CX, CY, R * .68, CX, CY, R);
    g.addColorStop(0, 'rgba(150,200,255,0)'); g.addColorStop(.8, 'rgba(150,200,255,.12)'); g.addColorStop(1, 'rgba(205,232,255,.5)');
    fillBox(g);
    g = ctx.createRadialGradient(CX + 46, CY + 56, 0, CX + 46, CY + 56, 56);
    g.addColorStop(0, 'rgba(255,190,100,.3)'); g.addColorStop(1, 'rgba(255,190,100,0)');
    fillBox(g);
    g = ctx.createRadialGradient(CX - 40, CY - 50, 0, CX - 40, CY - 50, 44);
    g.addColorStop(0, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    fillBox(g);
    ctx.restore();
    g = ctx.createLinearGradient(CX - R, CY - R, CX + R, CY + R);
    g.addColorStop(0, 'rgba(255,255,255,.85)'); g.addColorStop(.5, 'rgba(170,210,255,.35)'); g.addColorStop(1, 'rgba(255,200,120,.6)');
    ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(CX, CY, R, 0, 7); ctx.stroke();
  };
  const draw = (t: number) => {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, W, H);
    rings.forEach(rg => strokeRing(rg, false));
    beads(false, t); sphere(t);
    rings.forEach(rg => strokeRing(rg, true));
    beads(true, t);
  };

  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let T = 0, last = 0, raf = 0;
  const frame = (now: number) => {
    if (last) T += Math.min(.05, (now - last) / 1000);
    last = now; draw(T); raf = requestAnimationFrame(frame);
  };
  draw(0);
  if (!still) raf = requestAnimationFrame(frame);
  window.addEventListener('resize', resize);
  return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
}
