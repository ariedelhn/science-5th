// Sound effects for the 5th Grade Science app (Web Audio API, no external libraries).
// Right: bright ascending marimba/bell chime (+ sparkle on a 3+ streak).
// Wrong: a playful, curious "hmmm..." (bundled neural voice clip, with a vocal-formant synth fallback).
// Win: short victory fanfare. SoftDone: gentle encouraging chime (exam under 70).

const SOUND_KEY = "sci5-sound-v1";
const HMM_URL = import.meta.env.BASE_URL + "sounds/hmm.mp3";

type Win = Window & { webkitAudioContext?: typeof AudioContext; __sciSoundLog?: string[] };

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let hmmBuf: AudioBuffer | null = null;
let hmmLoading: Promise<void> | null = null;
let enabled = loadEnabled();

function loadEnabled(): boolean {
  try {
    return window.localStorage.getItem(SOUND_KEY) !== "off";
  } catch (_e) {
    return true;
  }
}

function log(name: string) {
  const w = window as Win;
  if (!w.__sciSoundLog) w.__sciSoundLog = [];
  w.__sciSoundLog.push(name);
}

function getCtx(): AudioContext | null {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || (window as Win).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -8;
    comp.ratio.value = 4;
    master.connect(comp).connect(ctx.destination);
  } catch (_e) {
    ctx = null;
  }
  return ctx;
}

function loadHmm(c: AudioContext): Promise<void> {
  if (hmmBuf) return Promise.resolve();
  if (!hmmLoading) {
    hmmLoading = fetch(HMM_URL)
      .then((r) => r.arrayBuffer())
      .then((b) => new Promise<AudioBuffer>((res, rej) => c.decodeAudioData(b, res, rej)))
      .then((buf) => {
        hmmBuf = buf;
      })
      .catch(() => {
        hmmLoading = null; // retry next time; synth fallback meanwhile
      });
  }
  return hmmLoading;
}

// Call on any user gesture so phones (Android Chrome / iOS Safari) allow sound right away.
export function unlockAudio() {
  const c = getCtx();
  if (!c) return;
  if (c.state !== "running") void c.resume().catch(() => undefined);
  void loadHmm(c);
}

export function installAudioUnlock() {
  const h = () => unlockAudio();
  window.addEventListener("pointerdown", h, true);
  window.addEventListener("touchend", h, true);
  window.addEventListener("keydown", h, true);
}

export function isSoundOn(): boolean {
  return enabled;
}

export function setSoundOn(on: boolean) {
  enabled = on;
  try {
    window.localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  } catch (_e) {
    // no storage
  }
}

// ---------- building blocks (mirrored by scripts/render_sounds.py for the preview file) ----------

// A marimba/bell note: fundamental + soft 2nd and 4th partials, quick attack, natural decay.
function note(c: AudioContext, t: number, freq: number, dur: number, vol: number, bright = 1) {
  if (!master) return;
  const partials: [number, number, number][] = [
    [1, 1, 1],
    [2, 0.28 * bright, 0.55],
    [4.02, 0.1 * bright, 0.3],
  ];
  for (const [mult, amp, decay] of partials) {
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.value = freq * mult;
    const g = c.createGain();
    const d = dur * decay;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * amp), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + d + 0.02);
  }
}

// A tiny high "sparkle" ping.
function sparkle(c: AudioContext, t: number, freq: number, vol: number) {
  if (!master) return;
  const o = c.createOscillator();
  o.type = "triangle";
  o.frequency.value = freq;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + 0.25);
}

const N: Record<string, number> = {
  C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880.0,
  C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98, A6: 1760.0, C7: 2093.0, E7: 2637.02, G7: 3135.96,
};

function right(c: AudioContext, t0: number, streak: number) {
  // Cheerful ascending "ding-ding-ding": C6 – E6 – G6
  note(c, t0, N.C6, 0.35, 0.32);
  note(c, t0 + 0.09, N.E6, 0.35, 0.32);
  note(c, t0 + 0.18, N.G6, 0.55, 0.36);
  if (streak >= 3) {
    // Extra rising sparkle on a streak
    const s = [N.C7, N.E7, N.G7];
    s.forEach((f, i) => sparkle(c, t0 + 0.3 + i * 0.06, f, 0.14));
  }
}

function win(c: AudioContext, t0: number) {
  // Short joyful fanfare: G5 C6 E6 – G6 (held) + sparkles, then a bright chord
  note(c, t0, N.G5, 0.25, 0.3);
  note(c, t0 + 0.13, N.C6, 0.25, 0.3);
  note(c, t0 + 0.26, N.E6, 0.25, 0.3);
  note(c, t0 + 0.39, N.G6, 0.7, 0.34);
  [N.C7, N.E7, N.G7, N.C7].forEach((f, i) => sparkle(c, t0 + 0.5 + i * 0.07, f, 0.12));
  const t1 = t0 + 0.85;
  [N.C6, N.E6, N.G6, N.C7].forEach((f) => note(c, t1, f, 1.1, 0.2, 0.8));
}

function softDone(c: AudioContext, t0: number) {
  // Gentle, encouraging: E5 – G5 – C6, soft and slower
  note(c, t0, N.E5, 0.5, 0.24, 0.6);
  note(c, t0 + 0.2, N.G5, 0.5, 0.24, 0.6);
  note(c, t0 + 0.4, N.C6, 0.9, 0.26, 0.6);
}

// Fallback "hmmm...": voiced buzz through nasal/vocal formants, pitch rising then falling, soft breath.
function hmmSynth(c: AudioContext, t0: number) {
  if (!master) return;
  const dur = 0.72;
  const o = c.createOscillator();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(220, t0);
  o.frequency.linearRampToValueAtTime(250, t0 + dur * 0.35);
  o.frequency.linearRampToValueAtTime(210, t0 + dur);
  const env = c.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(0.5, t0 + 0.09);
  env.gain.setValueAtTime(0.5, t0 + dur * 0.55);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  const mix = c.createGain();
  o.connect(mix);
  // nasal murmur ~250 Hz, plus weak formants for an "mmm" colour
  const bands: [number, number, number][] = [
    [260, 4, 1.0],
    [1100, 8, 0.18],
    [2400, 10, 0.05],
  ];
  for (const [f, q, g] of bands) {
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = f;
    bp.Q.value = q;
    const bg = c.createGain();
    bg.gain.value = g;
    mix.connect(bp).connect(bg).connect(env);
  }
  // gentle breathiness
  const len = Math.floor(c.sampleRate * dur);
  const nb = c.createBuffer(1, len, c.sampleRate);
  const d = nb.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.02;
  const ns = c.createBufferSource();
  ns.buffer = nb;
  const nf = c.createBiquadFilter();
  nf.type = "bandpass";
  nf.frequency.value = 1800;
  ns.connect(nf).connect(env);
  env.connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
  ns.start(t0);
}

function playHmm(c: AudioContext) {
  if (!master) return;
  if (hmmBuf) {
    const s = c.createBufferSource();
    s.buffer = hmmBuf;
    const g = c.createGain();
    g.gain.value = 1.0;
    s.connect(g).connect(master);
    s.start(c.currentTime + 0.01);
  } else {
    hmmSynth(c, c.currentTime + 0.01);
    void loadHmm(c);
  }
}

function run(name: string, fn: (c: AudioContext, t0: number) => void) {
  log(name + (enabled ? "" : " (muted)"));
  if (!enabled) return;
  const c = getCtx();
  if (!c) return;
  const go = () => {
    try {
      fn(c, c.currentTime + 0.02);
    } catch (_e) {
      // never break the game because of sound
    }
  };
  if (c.state !== "running") c.resume().then(go, () => undefined);
  else go();
}

export function playRight(streak: number) {
  run(streak >= 3 ? "right+sparkle" : "right", (c, t0) => right(c, t0, streak));
}

export function playWrong() {
  run("hmm", (c) => playHmm(c));
}

export function playWin() {
  run("win", (c, t0) => win(c, t0));
}

export function playSoftDone() {
  run("softDone", (c, t0) => softDone(c, t0));
}
