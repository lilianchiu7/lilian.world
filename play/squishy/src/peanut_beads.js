// Crunch sounds for the peanut squishy, shared by the game (peanut.js) and the audition page (try_peanut.html),
// so what she hears on the audition page is exactly what the toy plays.
//
// 12-10 history: the first crisp bead sound was "hard particles"; six soft bead/foam candidates were all wrong.
// She then sent two TikTok clips of the real toy (a "crunchy peanut squishy"). Measured from those clips (only as a target,
// none of their audio is used here):
//   - the crunch is sharp cracks: 1-2 cycles of a 1-4 kHz snap, ~1 ms rise, falling 20 dB in ~1.9 ms, with a faint crackly tail
//   - 40-53 audible cracks per second while squeezing, intervals ~17-19 ms (median), a little more regular than random (CV 0.85)
//   - cracks vary a lot in loudness (std 7.5-9.4 dB, 20-25 dB between quiet and loud ones)
//   - under them a fine impulsive crackle bed carrying 17-35% of the energy
//   - broadband 600 Hz-6 kHz, peak near 2-3 kHz, -6 dB at 800 Hz and 4-6 kHz, rolling off above 8 kHz; almost no low "squish" body
// The model: a stream of crack grains (arrival rate and loudness follow how fast the toy deforms) + a looped bed of tiny cracks
// whose level follows the same drive, through a few filters fitted to the measured spectrum.

// a crack grain layer: f = snap centre (Hz, log-uniform), Q, exc = length of the rising rustle into the snap (ms),
// hi = an occasional brighter partial, tail = faint crackle after the snap
const C = o => ({ type: 'crack', n: 32, len: 12, f: [700, 3500], Q: [0.8, 1.6], exc: [0.7, 2.0], hi: { f: [5000, 8500], Q: 1.4, db: -12, p: 0.35 }, tailDb: -10, tailTau: 1.8, w: 1, gain: 1, ...o });
// a soft noise grain layer (used by the first version and for the squish body)
const G = o => ({ type: 'grain', n: 24, len: [5, 12], f: [1800, 5600], Q: [1, 2.5], att: 0.4, decay: 3.5, w: 1, gain: 1, ...o });
// the measured best match; the variations below change one thing each
const MATCH = {
  hp: 350, lp: 6000, peaks: [[900, -5, 1.0], [1400, -3, 1.2], [4300, -5, 1.1]],
  drive: { max: 26, a0: 0.5, p: 0.4, lmin: 0.06, lp: 1.3 }, levelDb: 13, jit: 0.4, bed: { rate: 1200, db: -19, p: 0.5 },
  layers: [C({})],
};
const vary = (o) => ({ ...MATCH, ...o, drive: { ...MATCH.drive, ...(o.drive || {}) }, bed: { ...MATCH.bed, ...(o.bed || {}) } });

// norm = loudness match from window.__calib on the audition page: the same squeeze-and-release gesture, through a
// phone-speaker weighting (nothing below ~500 Hz counts), comes out at the same level for presets 1-6.
// Cracks are sparse and spiky, so their average level is far below the old dense hiss at the same peak: they are matched
// to each other with the loudest cracks of 1 near full scale before the limiter, not to the old sound's average
// (that would need +25 dB and clip). Sparser (3) is capped by its peaks and sits about 2.5 dB under the others.
export const BEAD_PRESETS = [
  {
    id: 0, name: 'First version', desc: 'The first crisp sound, for comparison',
    hp: 1300, peaks: [[3200, 3, 0.8]], lp: 7500, density: 1,
    layers: [G({ w: 3 }), G({ len: [3, 5], f: [3000, 6000], Q: [2.5, 4.5], decay: 5, w: 1 })],
  },
  { id: 1, name: 'Crunchy match', desc: 'Closest to the reference videos: little cracks over a fine crackle', ...MATCH },
  { id: 2, name: 'Denser', desc: 'More cracks and a thicker crackle bed', ...vary({ drive: { max: 52 }, bed: { rate: 2000, db: -16 } }) },
  { id: 3, name: 'Sparser', desc: 'Fewer, more separate cracks', ...vary({ drive: { max: 18 }, bed: { rate: 500, db: -23 }, levelDb: 15 }) },
  { id: 4, name: 'Brighter', desc: 'Snappier, higher cracks', ...vary({ lp: 8500, peaks: [[900, -6, 1.0]], layers: [C({ f: [1000, 4800], hi: { f: [5500, 9000], Q: 1.4, db: -9, p: 0.6 } })] }) },
  { id: 5, name: 'Darker', desc: 'Lower, duller cracks', ...vary({ lp: 4800, peaks: [[4300, -5, 1.1]], layers: [C({ f: [550, 2600], hi: null })] }) },
  {
    id: 6, name: 'With squish', desc: 'The match plus a soft low squish under the cracks',
    ...vary({ layers: [C({ w: 4 }), G({ len: [25, 45], f: [300, 700], Q: [0.8, 1.2], att: 8, decay: 2, w: 1.2, gain: 0.9 })] }),
  },
];
const NORMS = [1, 1.47, 0.875, 1.52, 1.02, 0.708, 0.827];
BEAD_PRESETS.forEach((p, i) => { p.norm = NORMS[i]; });

const rr = (a) => a[0] + Math.random() * (a[1] - a[0]);
const lg = (a) => a[0] * Math.pow(a[1] / a[0], Math.random());

// RBJ band-pass (0 dB peak), run over x in place
function bandpass(x, f0, Q, sr) {
  const w = 2 * Math.PI * Math.min(f0, sr * 0.45) / sr, al = Math.sin(w) / (2 * Q), a0 = 1 + al;
  const b0 = al / a0, b2 = -al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
}
// a crack: a short rising rustle into a low-Q snap, sometimes a brighter partial, then a faint crackly tail
function crackData(sr, ly) {
  const n = Math.round(sr * ly.len / 1000), pre = 64, el = Math.max(2, Math.round(sr * rr(ly.exc) / 1000));
  const ex = new Float32Array(n + pre);
  for (let i = 0; i < el; i++) { const t = i / el; ex[pre + i] = (Math.random() * 2 - 1) * t * t; }
  const y = ex.slice(); bandpass(y, lg(ly.f), rr(ly.Q), sr);
  if (ly.hi && Math.random() < ly.hi.p) { const h = ex.slice(); bandpass(h, lg(ly.hi.f), ly.hi.Q, sr); const k = Math.pow(10, ly.hi.db / 20); for (let i = 0; i < y.length; i++) y[i] += h[i] * k; }
  let pk = 1e-9; for (let i = 0; i < y.length; i++) pk = Math.max(pk, Math.abs(y[i]));
  const tl = new Float32Array(n + pre), tau = sr * ly.tailTau / 1000;
  for (let i = el; i < n; i++) tl[pre + i] = (Math.random() * 2 - 1) * Math.exp(-(i - el) / tau);
  bandpass(tl, 2500, 0.5, sr);
  let tp = 1e-9; for (let i = 0; i < tl.length; i++) tp = Math.max(tp, Math.abs(tl[i]));
  const tk = pk * Math.pow(10, ly.tailDb / 20) / tp, d = new Float32Array(n), fade = Math.round(n * 0.2);
  let mx = 1e-9;
  for (let i = 0; i < n; i++) { let v = y[pre + i] + tl[pre + i] * tk; if (i >= n - fade) v *= 0.5 + 0.5 * Math.cos(Math.PI * (i - (n - fade)) / fade); d[i] = v; mx = Math.max(mx, Math.abs(v)); }
  for (let i = 0; i < n; i++) d[i] *= 0.9 / mx;
  return d;
}
// rounded attack (raised cosine), then an exponential tail, then a short raised-cosine fade
function env(i, len, att, tau) {
  const a = i < att ? 0.5 - 0.5 * Math.cos(Math.PI * (i + 1) / att) : Math.exp(-(i - att) / tau);
  const f0 = len * 0.8, e = i > f0 ? 0.5 + 0.5 * Math.cos(Math.PI * (i - f0) / (len - f0)) : 1;
  return a * e;
}
function grainData(sr, ly) {
  const len = Math.max(16, Math.round(sr * rr(ly.len) / 1000)), att = Math.max(1, Math.round(sr * ly.att / 1000)), tau = Math.max(1, (len - att) / ly.decay);
  const pre = 96, x = new Float32Array(len + pre);
  for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1;
  bandpass(x, ly.f[0] * Math.pow(ly.f[1] / ly.f[0], Math.random()), rr(ly.Q), sr);
  const d = new Float32Array(len); let pk = 1e-6;
  for (let i = 0; i < len; i++) { d[i] = x[pre + i] * env(i, len, att, tau); pk = Math.max(pk, Math.abs(d[i])); }
  for (let i = 0; i < len; i++) d[i] *= 0.9 / pk;
  return d;
}
function makeBuffer(actx, data) { const b = actx.createBuffer(1, data.length, actx.sampleRate); b.getChannelData(0).set(data); return b; }

// first-version drive (kept for preset 0): grains per second and loudness from how fast the toy changes shape
export function beadDrive(activity) {
  if (activity < 0.02) return null;
  return { rate: Math.min(800, 1000 * Math.pow(activity, 1.4)), loud: 0.4 + 0.6 * Math.min(1, activity / 1.2) };
}
function poisson(mean) { const Lm = Math.exp(-mean); let n = 0, p = Math.random(); while (p > Lm && n < 60) { n++; p *= Math.random(); } return n; }
const expo = () => -Math.log(1 - Math.random());

// one voice = grain banks + a crackle bed + its own filters and level, feeding `dest`.
// Call step(activity, dt, t0) once per frame: it schedules this frame's cracks over [t0, t0 + dt] and sets the bed level.
export function makeBeadVoice(actx, dest, P) {
  const sr = actx.sampleRate;
  const out = actx.createGain(); out.gain.value = P.norm; out.connect(dest);
  let node = out;
  const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = P.lp; lp.Q.value = 0.6; lp.connect(node); node = lp;
  for (const [f, g, q] of (P.peaks || [])) { const pk = actx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = f; pk.gain.value = g; pk.Q.value = q; pk.connect(node); node = pk; }
  const hp = actx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = P.hp; hp.Q.value = 0.7; hp.connect(node);
  const data = P.layers.map(ly => { const b = []; for (let k = 0; k < ly.n; k++) b.push(ly.type === 'crack' ? crackData(sr, ly) : grainData(sr, ly)); return b; });
  const banks = data.map(b => b.map(d => makeBuffer(actx, d)));
  const wsum = P.layers.reduce((s, ly) => s + ly.w, 0);
  const pick = () => { let r = Math.random() * wsum, li = 0; while (li < P.layers.length - 1 && r > P.layers[li].w) { r -= P.layers[li].w; li++; } return li; };
  const live = new Set();
  const play = (li, gain, when) => {
    const bank = banks[li], s = actx.createBufferSource(); s.buffer = bank[(Math.random() * bank.length) | 0];
    s.playbackRate.value = 0.88 + Math.random() * 0.24;
    const g = actx.createGain(); g.gain.value = gain;
    s.connect(g).connect(hp); live.add(s);
    s.onended = () => { live.delete(s); try { g.disconnect(); } catch (e) {} };
    s.start(Math.max(when, actx.currentTime));
  };
  // the crackle bed: a 2 s loop of tiny cracks at a fixed density, made once; only its level moves
  let bedGain = null;
  if (P.bed) {
    const len = 2 * sr, bed = new Float32Array(len), J = P.jit;
    for (let t = 0; t < 1.98;) {
      const li = pick(), d = data[li][(Math.random() * data[li].length) | 0], i0 = Math.round(t * sr), k = Math.pow(10, -expo() * P.levelDb / 20) * P.layers[li].gain;
      for (let i = 0; i < d.length && i0 + i < len; i++) bed[i0 + i] += d[i] * k;
      t += (J + (1 - J) * expo()) / P.bed.rate;
    }
    const src = actx.createBufferSource(); src.buffer = makeBuffer(actx, bed); src.loop = true;
    bedGain = actx.createGain(); bedGain.gain.value = 0; src.connect(bedGain).connect(hp); src.start();
  }
  const st = { clock: 0, next: 0 };
  return {
    P,
    step(activity, dt, t0) {
      let n = 0;
      if (!P.drive) {
        // first version: Poisson grains, the original mapping
        const d = beadDrive(activity); if (!d) return 0;
        n = poisson(Math.min(40, d.rate * P.density * dt));
        for (let i = 0; i < n; i++) { const li = pick(); play(li, d.loud * P.layers[li].gain * (0.3 + 0.7 * Math.random()), t0 + Math.random() * dt); }
        return n;
      }
      const D = P.drive, J = P.jit;
      if (activity < 0.02) {
        if (bedGain) bedGain.gain.setTargetAtTime(0, t0, 0.02);
        st.clock += dt; st.next = Math.max(st.next, st.clock); return 0;
      }
      const rate = D.max * Math.pow(Math.min(1, activity / D.a0), D.p);
      const loud = Math.max(D.lmin, Math.pow(Math.min(1, activity / 1.2), D.lp));
      if (st.next < st.clock) st.next = st.clock + Math.random() / rate;
      while (st.next < st.clock + dt && n < 40) {
        const li = pick();
        play(li, loud * P.layers[li].gain * Math.pow(10, -expo() * P.levelDb / 20), t0 + (st.next - st.clock));
        st.next += (J + (1 - J) * expo()) / rate; n++;
      }
      st.clock += dt;
      if (bedGain) bedGain.gain.setTargetAtTime(loud * Math.pow(Math.min(1, activity / D.a0), P.bed.p) * Math.pow(10, P.bed.db / 20), t0, 0.02);
      return n;
    },
    stop() { for (const s of live) { try { s.stop(); } catch (e) {} } live.clear(); if (bedGain) bedGain.gain.setValueAtTime(0, actx.currentTime); st.next = st.clock; },
    disconnect() { try { out.disconnect(); } catch (e) {} },
  };
}

// the audition gesture: a ~1.5 s squeeze and release, simulated with the toy's own springs, as activity per 10 ms step
export function squeezeGesture() {
  const spring = (x, v, target, w, z, dt) => { const n = Math.max(1, Math.ceil(dt / 0.006)), h = dt / n; for (let k = 0; k < n; k++) { v += (-(w * w) * (x - target) - 2 * z * w * v) * h; x += v * h; } return [x, v]; };
  const dt = 0.01, out = []; let d = 0, dv = 0, q = 0, qv = 0;
  for (let t = 0; t < 1.5; t += dt) {
    const held = t < 0.85;
    const target = Math.min(0.3, 0.14 + 0.16 * (1 - Math.exp(-t / 0.7)));
    [d, dv] = held ? spring(d, dv, target, 24, 0.95, dt) : spring(d, dv, 0, 15, 0.56, dt);
    [q, qv] = held ? spring(q, qv, Math.min(0.36, d * 1.1), 18, 0.95, dt) : spring(q, qv, 0, 15, 0.56, dt);
    out.push(Math.abs(dv) + 1.2 * Math.abs(qv));
  }
  return { dt, activity: out };
}
// a few seconds of steady kneading, the same shape the Python match used: for measuring against the reference clips
export function kneadGesture(sec = 6) {
  const dt = 0.01, out = [], ph = Math.random() * 6;
  for (let t = 0; t < sec; t += dt) {
    const g = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
    out.push(Math.min(2.5, Math.max(0.05, 0.55 + 0.5 * Math.sin(2 * Math.PI * t / 0.9 + ph) + 0.25 * g)));
  }
  return { dt, activity: out };
}
