// Engine sound, made from the spool speeds in code. The sound runs at real
// speed even when the picture is slowed, so the pitch follows N1 and N2.
//   fan blade-pass tone: 24 blades x N1 rev/s (about 2,070 Hz at 100%)
//   buzz-saw: shaft-order tones that appear once the fan tips pass sound speed
//   core whine: compressor blade-pass from N2, quiet and high
//   roar: low-passed noise that grows with thrust
import { FACTS } from './sim.js';

const SOUND = 340; // m/s at sea level

/** Offline synthesis for the video. frames: [{ n1, n2, burn }] at fps; clicks: [seconds]. */
export function synthTrack(frames, fps, sr = 48000, clicks = []) {
  const n = Math.ceil(frames.length / fps * sr);
  const out = new Float32Array(n);
  let ph = new Float64Array(16), lp1 = 0, lp2 = 0, seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
  for (let i = 0; i < n; i++) {
    const ft = i / sr * fps, f0 = Math.min(frames.length - 1, Math.floor(ft)), f1 = Math.min(frames.length - 1, f0 + 1), u = ft - f0;
    const n1 = frames[f0].n1 + (frames[f1].n1 - frames[f0].n1) * u;
    const n2 = frames[f0].n2 + (frames[f1].n2 - frames[f0].n2) * u;
    const vol = frames[f0].vol ?? 1;
    const shaft = n1 / 100 * FACTS.n1Max / 60, core = n2 / 100 * FACTS.n2Max / 60;
    const tip = Math.PI * FACTS.fanInches * 0.0254 * shaft;
    const load = Math.pow(n1 / 100, 2.2);
    let s = 0;
    // fan blade pass and its second harmonic
    ph[0] += 24 * shaft / sr; s += Math.sin(2 * Math.PI * ph[0]) * 0.12 * (0.25 + load);
    ph[1] += 48 * shaft / sr; s += Math.sin(2 * Math.PI * ph[1]) * 0.035 * load;
    // buzz-saw once the tips go supersonic
    const buzz = Math.max(0, Math.min(1, (tip - SOUND) / 60));
    for (let k = 2; k < 10; k++) { ph[k] += k * shaft / sr; s += Math.sin(2 * Math.PI * ph[k] + k) * 0.03 * buzz / Math.sqrt(k); }
    // shaft rumble
    ph[10] += shaft / sr; s += Math.sin(2 * Math.PI * ph[10]) * 0.05 * (0.3 + load);
    // core whine
    ph[11] += 38 * core / sr; s += Math.sin(2 * Math.PI * ph[11]) * 0.018 * (0.4 + load);
    // roar: two one-pole low-passes over white noise
    const cut = 300 + 2600 * load, a = 1 - Math.exp(-2 * Math.PI * cut / sr);
    const w = rnd();
    lp1 += (w - lp1) * a; lp2 += (lp1 - lp2) * a;
    s += lp2 * (0.25 + 1.4 * load);
    out[i] = s * vol;
  }
  // soft clip, clicks, normalise
  for (const c of clicks) {
    const i0 = Math.floor(c * sr);
    for (let k = 0; k < sr * 0.03 && i0 + k < n; k++) out[i0 + k] += Math.sin(k / sr * 2 * Math.PI * 1800) * Math.exp(-k / (sr * 0.004)) * 0.25;
  }
  let peak = 0;
  for (let i = 0; i < n; i++) { out[i] = Math.tanh(out[i] * 1.3); peak = Math.max(peak, Math.abs(out[i])); }
  const g = 0.8 / (peak || 1);
  // fade in and out
  for (let i = 0; i < n; i++) out[i] *= g * Math.min(1, i / (sr * 0.3), (n - i) / (sr * 0.6));
  return out;
}

export function wavBytes(samples, sr) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(samples[i] * 32767))), 44 + i * 2);
  return b;
}

/** Live sound for the page (Web Audio). Call update(eng) every frame. */
export function createPlayer() {
  let ctx = null, nodes = null;
  function start() {
    if (ctx) return;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    const master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor(); comp.connect(master);
    const osc = (type, g) => { const o = ctx.createOscillator(); o.type = type; const gn = ctx.createGain(); gn.gain.value = g; o.connect(gn).connect(comp); o.start(); return { o, gn }; };
    const bpf = osc('sine', 0.05), bpf2 = osc('sine', 0.015), shaft = osc('sawtooth', 0.0), whine = osc('sine', 0.008);
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.4;
    const ng = ctx.createGain(); ng.gain.value = 0.1;
    noise.connect(lp).connect(ng).connect(comp); noise.start();
    nodes = { master, bpf, bpf2, shaft, whine, lp, ng };
  }
  return {
    get on() { return !!ctx && ctx.state === 'running' && nodes.master.gain.value > 0.01; },
    enable(on) {
      if (on) { start(); if (ctx) { ctx.resume(); nodes.master.gain.setTargetAtTime(0.5, ctx.currentTime, 0.2); } }
      else if (ctx) nodes.master.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    },
    update(eng) {
      if (!ctx || !nodes) return;
      const t = ctx.currentTime, st = eng.st;
      const shaft = eng.n1Rpm() / 60, core = eng.n2Rpm() / 60;
      const load = Math.pow(st.n1 / 100, 2.2);
      const tip = eng.tipSpeed(), buzz = Math.max(0, Math.min(1, (tip - SOUND) / 60));
      nodes.bpf.o.frequency.setTargetAtTime(24 * shaft, t, 0.05); nodes.bpf.gn.gain.setTargetAtTime(0.05 * (0.25 + load), t, 0.1);
      nodes.bpf2.o.frequency.setTargetAtTime(48 * shaft, t, 0.05); nodes.bpf2.gn.gain.setTargetAtTime(0.015 * load, t, 0.1);
      nodes.shaft.o.frequency.setTargetAtTime(shaft, t, 0.05); nodes.shaft.gn.gain.setTargetAtTime(0.03 * buzz, t, 0.1);
      nodes.whine.o.frequency.setTargetAtTime(38 * core, t, 0.05);
      nodes.lp.frequency.setTargetAtTime(300 + 2600 * load, t, 0.1);
      nodes.ng.gain.setTargetAtTime(0.06 + 0.32 * load, t, 0.1);
    },
  };
}
