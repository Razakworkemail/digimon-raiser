// Procedural ambient soundscapes per terminal (WebAudio only, no audio files).
import { SFX } from './sound.js';

let ctx = null, master = null, current = null, currentId = null;
let enabled = false;

function ac() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) { ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.0; master.connect(ctx.destination); }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function noiseBuffer(c, seconds = 3) {
  const buf = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
  return buf;
}

const PROFILES = {
  hub:      { drone: [55, 110.3, 164.8], type: 'sine',     noise: 900,  noiseGain: 0.05, lfo: 0.08, level: 0.16, blips: [880, 1320, 1760] },
  kingdom:  { drone: [98, 146.8, 196],   type: 'triangle', noise: 500,  noiseGain: 0.07, lfo: 0.05, level: 0.13, blips: [523, 659, 784] },
  iliad:    { drone: [130.8, 196, 261.6], type: 'sine',    noise: 2400, noiseGain: 0.025, lfo: 0.12, level: 0.13, blips: [1046, 1318, 1568] },
  shambala: { drone: [73.4, 110, 146.8], type: 'sine',     noise: 700,  noiseGain: 0.06, lfo: 0.04, level: 0.14, blips: [587, 880, 1174] },
  darkarea: { drone: [41.2, 43.7, 82.4], type: 'sawtooth', noise: 300,  noiseGain: 0.09, lfo: 0.2,  level: 0.12, blips: [155, 233, 311] },
};

function stopCurrent() {
  if (!current) return;
  const c = current; current = null;
  try { c.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.6); } catch {}
  setTimeout(() => { for (const n of c.nodes) { try { n.stop(); } catch {} try { n.disconnect(); } catch {} } }, 2500);
}

function startProfile(id) {
  const c = ac(); if (!c) return;
  stopCurrent();
  const p = PROFILES[id] || PROFILES.hub;
  const g = c.createGain(); g.gain.value = 0; g.connect(master);
  g.gain.setTargetAtTime(p.level, c.currentTime, 1.2);
  const nodes = [];
  const filt = c.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = id === 'darkarea' ? 420 : 1400; filt.connect(g);
  for (const f of p.drone) {
    const o = c.createOscillator(); o.type = p.type; o.frequency.value = f;
    const og = c.createGain(); og.gain.value = 0.22;
    o.connect(og); og.connect(filt); o.start(); nodes.push(o);
  }
  const lfo = c.createOscillator(); lfo.frequency.value = p.lfo;
  const lfoG = c.createGain(); lfoG.gain.value = 0.08; lfo.connect(lfoG); lfoG.connect(g.gain); lfo.start(); nodes.push(lfo);
  const n = c.createBufferSource(); n.buffer = noiseBuffer(c); n.loop = true;
  const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = p.noise; nf.Q.value = 0.7;
  const ng = c.createGain(); ng.gain.value = p.noiseGain;
  n.connect(nf); nf.connect(ng); ng.connect(g); n.start(); nodes.push(n);
  current = { gain: g, nodes, profile: p, blipTimer: 2 + Math.random() * 3 };
}

function blip(p) {
  if (!ctx || !current) return;
  const f = p.blips[Math.floor(Math.random() * p.blips.length)];
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.value = f;
  const t = ctx.currentTime;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
  o.connect(g); g.connect(current.gain); o.start(t); o.stop(t + 1);
}

export const Ambience = {
  get enabled() { return enabled; },
  setTerminal(id) {
    currentId = id;
    if (enabled) startProfile(id);
  },
  toggle() {
    enabled = !enabled;
    if (enabled) { ac(); if (master) master.gain.setTargetAtTime(SFX.muted ? 0 : 0.9, ctx.currentTime, 0.5); startProfile(currentId || 'hub'); }
    else { stopCurrent(); if (master) master.gain.setTargetAtTime(0, ctx.currentTime, 0.3); }
    return enabled;
  },
  syncMute() { if (master && ctx) master.gain.setTargetAtTime(enabled && !SFX.muted ? 0.9 : 0, ctx.currentTime, 0.2); },
  update(dt) {
    if (!enabled || !current) return;
    current.blipTimer -= dt;
    if (current.blipTimer <= 0) { current.blipTimer = 2.5 + Math.random() * 5; if (!SFX.muted) blip(current.profile); }
  },
};
