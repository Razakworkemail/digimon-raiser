// Lightweight procedural WebAudio synth for Digital World & V-Pet SFX (muted-safe, zero external files).
let ctx = null;
let muted = false;

function ensure() {
  if (muted || typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) { try { ctx = new AC(); } catch { return null; } }
  if (ctx.state === 'suspended') { try { ctx.resume(); } catch {} }
  return ctx;
}

function tone(freq, dur, type = 'triangle', gain = 0.08, delay = 0) {
  const c = ensure(); if (!c) return;
  const now = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, now);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(gain, now + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  o.connect(g); g.connect(c.destination);
  o.start(now); o.stop(now + dur + 0.02);
}

export const SFX = {
  get muted() { return muted; },
  setMuted(m) { muted = !!m; },
  toggle() { muted = !muted; return muted; },
  beep() { tone(660, 0.07, 'square', 0.04); },
  chat() { tone(520, 0.06, 'sine', 0.05); tone(740, 0.08, 'sine', 0.04, 0.06); },
  hit() { tone(190, 0.11, 'sawtooth', 0.07); tone(120, 0.12, 'square', 0.05, 0.05); },
  win() { tone(523, 0.1, 'triangle', 0.07, 0); tone(659, 0.1, 'triangle', 0.07, 0.09); tone(784, 0.18, 'triangle', 0.08, 0.18); },
  lose() { tone(330, 0.14, 'sawtooth', 0.05, 0); tone(240, 0.22, 'sawtooth', 0.05, 0.13); },
  warp() { tone(300, 0.12, 'sine', 0.06, 0); tone(520, 0.14, 'sine', 0.06, 0.08); tone(880, 0.22, 'triangle', 0.07, 0.17); },
  evolve() {
    const notes = [392, 494, 587, 784, 988, 1175];
    notes.forEach((f, i) => tone(f, 0.16, 'triangle', 0.08, i * 0.09));
  },
};
