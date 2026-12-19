// صوت الجرس المدرسي: رنين جرس كهربائي تقليدي قوي «ترررر»، يُولَّد بالكامل في المتصفح بلا ملفات صوتية.
// المطرقة تضرب الجرس المعدني نحو 22 مرة في الثانية، وكل ضربة تُطلق نغمات معدنية متنافرة تخفت بسرعة.

const STRIKES_PER_SEC = 22;
// نغمات جرس معدني (غير متناسقة عمدًا) ومقدار كل منها.
const PARTIALS: [number, number][] = [[1180, 1], [2730, .55], [3960, .35], [5310, .2], [640, .25]];

let shared: AudioContext | null = null;

/** يجهّز الصوت. يجب استدعاؤه من ضغطة زر، فالمتصفح لا يسمح بالصوت قبلها. */
export function unlockBellAudio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext ?? (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
  if (!AC) return null;
  if (!shared) shared = new AC();
  shared.resume().catch(() => {});
  return shared;
}

/** يرنّ الجرس الكهربائي بالصوت العالي لعدد من الثواني (افتراضيًا 4). */
export function ringBell(seconds = 4): void {
  const ctx = shared;
  if (!ctx) return;
  const t0 = ctx.currentTime + .03;

  // ضاغط ثم تكبير: يرفع الصوت إلى أعلى ما يمكن دون تشويه.
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18; comp.knee.value = 6; comp.ratio.value = 8; comp.attack.value = .002; comp.release.value = .08;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0, t0);
  master.gain.linearRampToValueAtTime(1, t0 + .01);
  master.gain.setValueAtTime(1, t0 + seconds - .15);
  master.gain.linearRampToValueAtTime(0, t0 + seconds);
  comp.connect(master).connect(ctx.destination);

  // «الغلاف»: ضربة كل 1/22 ثانية؛ يرتفع بسرعة ثم يخفت قبل الضربة التالية.
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t0);
  const step = 1 / STRIKES_PER_SEC;
  for (let t = t0; t < t0 + seconds; t += step) {
    env.gain.setValueAtTime(.05, t);
    env.gain.linearRampToValueAtTime(1, t + .003);
    env.gain.exponentialRampToValueAtTime(.12, t + step * .9);
  }
  env.connect(comp);

  for (const [f, a] of PARTIALS) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = f < 1000 ? 'triangle' : 'sine';
    o.frequency.value = f;
    // اهتزاز خفيف في النغمة كما في الجرس الحقيقي
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 6 + f / 1000; lg.gain.value = f * .004;
    lfo.connect(lg).connect(o.frequency);
    g.gain.value = a * .5;
    o.connect(g).connect(env);
    o.start(t0); lfo.start(t0);
    o.stop(t0 + seconds + .05); lfo.stop(t0 + seconds + .05);
  }
}
