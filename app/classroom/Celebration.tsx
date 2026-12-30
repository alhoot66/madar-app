'use client';
import {useEffect, useRef} from 'react';
import type {Theme} from '../../lib/theme';

export type Cheer = {title: string; names: string[]; sound: boolean};

const COLORS = ['#f2b632', '#e4572e', '#2e86ab', '#3bb273', '#a45ee5', '#ff7eb6'];
const LASTS = 5000;

/** فرقعات قصيرة ثم نغمة صاعدة، تُولَّد في الجهاز فلا تحتاج ملف صوت ولا اتصالًا. */
function playCheer(): () => void {
  try {
    const ctx = new AudioContext(), start = ctx.currentTime + .02;
    const noise = ctx.createBuffer(1, ctx.sampleRate * .12, ctx.sampleRate), data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
    for (const at of [0, .16, .27, .5, .62, .9]) {
      const pop = ctx.createBufferSource(), g = ctx.createGain();
      pop.buffer = noise; g.gain.value = .35; pop.connect(g).connect(ctx.destination); pop.start(start + at);
    }
    [523, 659, 784, 1047].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), at = start + i * .13;
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(.22, at + .02); g.gain.exponentialRampToValueAtTime(.0001, at + (i === 3 ? .8 : .25));
      o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + .9);
    });
    return () => { ctx.close().catch(() => {}); };
  } catch { return () => {}; }
}

/** مفرقعات من جانبي الشاشة، على دفعتين. */
function fireworks(canvas: HTMLCanvasElement): () => void {
  const w = canvas.width = innerWidth, h = canvas.height = innerHeight, c = canvas.getContext('2d')!;
  const bits = Array.from({length: 180}, (_, i) => {
    const left = i % 2 === 0, speed = h * (.75 + Math.random() * .75), angle = Math.PI * (.32 + Math.random() * .16);
    return {x: left ? 0 : w, y: h * .85, vx: Math.cos(angle) * speed * (left ? 1 : -1), vy: -Math.sin(angle) * speed, r: 5 + Math.random() * 7, spin: Math.random() * 9, color: COLORS[i % COLORS.length], wait: i < 110 ? 0 : 900};
  });
  let frame = 0;
  const begin = performance.now();
  const draw = (now: number) => {
    c.clearRect(0, 0, w, h);
    for (const b of bits) {
      const s = (now - begin - b.wait) / 1000;
      if (s < 0) continue;
      const y = b.y + b.vy * s + h * .55 * s * s;
      if (y > h + 20) continue;
      c.save(); c.translate(b.x + b.vx * s * .55, y); c.rotate(b.spin * s); c.fillStyle = b.color; c.fillRect(-b.r / 2, -b.r / 4, b.r, b.r / 2 * Math.abs(Math.cos(b.spin * s)) + 1); c.restore();
    }
    if (now - begin < LASTS) frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}

/** احتفال بملء الشاشة: عبارة كبيرة واسم الطالب ومفرقعات. يختفي وحده أو بلمسة. */
export function Celebration({t, cheer, close}: {t: Theme; cheer: Cheer; close: () => void}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const quiet = cheer.sound ? playCheer() : () => {};
    const stop = canvas.current && !matchMedia('(prefers-reduced-motion: reduce)').matches ? fireworks(canvas.current) : () => {};
    const timer = setTimeout(close, LASTS);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', key);
    return () => { quiet(); stop(); clearTimeout(timer); removeEventListener('keydown', key); };
  }, [cheer, close]);
  return (
    <div role="status" onClick={close} style={{position: 'fixed', inset: 0, zIndex: 80, display: 'grid', placeItems: 'center', padding: 20, background: `${t.primaryDark}f2`, color: 'white', textAlign: 'center', cursor: 'pointer', overflow: 'hidden'}}>
      <canvas ref={canvas} aria-hidden="true" style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}}/>
      <div style={{position: 'relative', maxWidth: 900, overflowWrap: 'anywhere'}}>
        <div aria-hidden="true" style={{fontSize: 'clamp(60px, 14vw, 120px)', lineHeight: 1.2}}>🏆</div>
        <div style={{fontSize: 'clamp(34px, 8vw, 76px)', fontWeight: 800, lineHeight: 1.4, color: '#ffd666'}}>{cheer.title}</div>
        {cheer.names.map(n => <div key={n} style={{fontSize: 'clamp(26px, 6vw, 56px)', fontWeight: 700, lineHeight: 1.5}}>{n}</div>)}
        <small style={{display: 'block', marginTop: 18, opacity: .8}}>المس الشاشة للإغلاق</small>
      </div>
    </div>
  );
}
