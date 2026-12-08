// audio.js — tiny synthesised match sounds (WebAudio, no assets).
// Whistle, kick thump and crowd swell. Everything is guarded: if the
// browser has no AudioContext (or it is suspended), calls are no-ops.

let ctx = null;
let crowdGain = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    // Looping crowd bed: filtered noise, very quiet, swells on goals.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass'; filt.frequency.value = 700; filt.Q.value = 0.4;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.012;
    src.connect(filt).connect(crowdGain).connect(ctx.destination);
    src.start();
  } catch { ctx = null; }
}

function tone(freq, dur, type, vol, when = 0) {
  if (!ctx) return;
  try {
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  } catch { /* silent */ }
}

export function whistle(times = 1) {
  ensureAudio();
  for (let i = 0; i < times; i++) tone(2350, 0.28, 'square', 0.05, i * 0.34);
}

export function kickThump() {
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(55, t + 0.12);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + 0.16);
  } catch { /* silent */ }
}

export function crowdCheer() {
  if (!ctx || !crowdGain) return;
  try {
    const t = ctx.currentTime;
    crowdGain.gain.cancelScheduledValues(t);
    crowdGain.gain.setValueAtTime(crowdGain.gain.value, t);
    crowdGain.gain.linearRampToValueAtTime(0.11, t + 0.25);
    crowdGain.gain.exponentialRampToValueAtTime(0.02, t + 3.2);
  } catch { /* silent */ }
}
