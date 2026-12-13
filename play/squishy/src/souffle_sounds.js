// Souffle sound candidates (12-10 sound2b). Used by bread.js (the live toy) and try_souffle.html (the audition page).
// She heard the first synthesized version as "a musical instrument": band-passed noise with a centre frequency reads as a breathy
// flute note. So every candidate here is broadband noise (gentle Q 0.5 highpass + lowpass, never a bandpass, never an oscillator),
// everything lives between ~800 Hz and ~6.5 kHz, and texture comes from random amplitude, not from pitch.
// Candidate 0 is the old version, kept only so she can compare.
//
// Each candidate: make(ctx, out) -> { tick(t, dt, push, rise), puff(t, depth) }
//   push  = how fast the souffle is being pressed in right now (bread: dent speed, ~0.6 for a normal press)
//   rise  = how fast it is springing back (~0.35 right after letting go of a normal press)
//   depth = how deep the press was when the finger let go (0 to ~0.42)

const NB = new WeakMap();
let collect = null;   // while make() runs, the looping sources it starts are collected here so makeVoice() can stop them later
function noiseBuf(ctx) {
  let b = NB.get(ctx); if (b) return b;
  b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  NB.set(ctx, b); return b;
}
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp01 = x => Math.max(0, Math.min(1, x));
const inN = push => clamp01(push / 0.6);
const outN = rise => Math.pow(clamp01(rise / 0.35), 1.6);

// broadband noise through a soft highpass and lowpass into `out`
function shaped(ctx, out, hp, lp, loop = true) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf(ctx); s.loop = loop;
  const a = ctx.createBiquadFilter(); a.type = 'highpass'; a.frequency.value = hp; a.Q.value = 0.5;
  const b = ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = lp; b.Q.value = 0.5;
  const g = ctx.createGain(); g.gain.value = 0;
  s.connect(a).connect(b).connect(g).connect(out);
  return { s, g };
}
// a continuous bed whose loudness glides toward a target (soft attack up, slower fade down)
function bed(ctx, out, hp, lp) {
  const v = shaped(ctx, out, hp, lp); v.s.start(0, Math.random() * 1.5); v.cur = 0; if (collect) collect.push(v.s);
  v.set = (x, t, up, down) => { if (x < 0.002) x = 0; if (x === 0 && v.cur === 0) return; v.g.gain.setTargetAtTime(x, t, x > v.cur ? up : down); v.cur = x; };
  return v;
}
// one short noise grain with a soft rise and fall (no click), for foam texture
function grain(ctx, out, t, dur, gain, hp, lp) {
  const v = shaped(ctx, out, hp, lp, false);
  v.g.gain.setValueAtTime(0, t); v.g.gain.linearRampToValueAtTime(gain, t + dur * 0.45); v.g.gain.linearRampToValueAtTime(0, t + dur);
  v.s.start(t, Math.random() * 1.5); v.s.stop(t + dur + 0.01);
}
// one airy puff: soft attack, smooth decay
function puffAt(ctx, out, t, gain, hp, lp, attack, decay) {
  const v = shaped(ctx, out, hp, lp, false);
  v.g.gain.setValueAtTime(0, t); v.g.gain.linearRampToValueAtTime(gain, t + attack); v.g.gain.setTargetAtTime(0, t + attack, decay);
  v.s.start(t, Math.random() * 1.5); v.s.stop(t + attack + decay * 6);
}
// grains spread over [t, t+dt) at `rate` per second
function grains(ctx, out, t, dt, rate, fn) { let n = rate * dt; while (n > 0) { if (n >= 1 || Math.random() < n) fn(t + Math.random() * dt); n -= 1; } }

// loudness match: each candidate's output gain, measured so the standard 1.6 s gesture (see gesture()) has the same RMS for all of them
export const NORM = [1, 0.209, 0.243, 0.226, 0.269, 0.232, 0.355];

export const SOUFFLE_SOUNDS = [
  { name: 'current', note: 'the old one, for comparison', make(ctx, out) {
    // the version she called musical: two band-passed noise voices + a band-passed puff
    const o = ctx.createGain(); o.gain.value = NORM[0]; o.connect(out);
    const voice = (fc, q) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf(ctx); s.loop = true; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 700; hp.Q.value = 0.6; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fc; bp.Q.value = q; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6500; lp.Q.value = 0.5; const g = ctx.createGain(); g.gain.value = 0; s.connect(hp).connect(bp).connect(lp).connect(g).connect(o); s.start(0, Math.random() * 1.5); if (collect) collect.push(s); return { g, cur: 0, set(x, t, up, down) { if (x < 0.006) x = 0; if (x === 0 && this.cur === 0) return; g.gain.setTargetAtTime(x, t, x > this.cur ? up : down); this.cur = x; } }; };
    const a = voice(1600, 0.7), b = voice(2800, 0.8);
    return {
      tick(t, dt, push, rise) { a.set(Math.min(0.16, push * 0.25), t, 0.035, 0.09); b.set(Math.min(0.14, Math.pow(rise, 1.6) * 0.6), t, 0.05, 0.14); },
      puff(t, depth) { const s = ctx.createBufferSource(); s.buffer = noiseBuf(ctx); const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900; hp.Q.value = 0.6; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3000; bp.Q.value = 0.6; const g = ctx.createGain(); const amt = Math.min(0.09, 0.02 + depth * 0.2); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amt, t + 0.035); g.gain.setTargetAtTime(0, t + 0.035, 0.11); s.connect(hp).connect(bp).connect(g).connect(o); s.start(t, Math.random() * 1.5); s.stop(t + 0.9); },
    };
  } },
  { name: 'soft breath', note: 'a quiet hush in, a slightly brighter hush back out', make(ctx, out) {
    const o = ctx.createGain(); o.gain.value = NORM[1]; o.connect(out);
    const a = bed(ctx, o, 900, 5000), b = bed(ctx, o, 1300, 6200);
    return {
      tick(t, dt, push, rise) { a.set(0.5 * inN(push), t, 0.05, 0.1); b.set(0.42 * outN(rise), t, 0.06, 0.15); },
      puff(t, depth) { puffAt(ctx, o, t, 0.12 + depth * 0.5, 1200, 6200, 0.04, 0.12); },
    };
  } },
  { name: 'foam fizz', note: 'tiny soft bubbles, like pressing whipped foam', make(ctx, out) {
    const o = ctx.createGain(); o.gain.value = NORM[2]; o.connect(out);
    const a = bed(ctx, o, 1200, 5500);
    return {
      tick(t, dt, push, rise) {
        a.set(0.1 * inN(push) + 0.08 * outN(rise), t, 0.05, 0.12);
        grains(ctx, o, t, dt, 160 * inN(push) + 120 * outN(rise), tt => grain(ctx, o, tt, rnd(0.006, 0.016), rnd(0.2, 0.6), 1500, 6000));
      },
      puff(t, depth) { for (let i = 0; i < 10; i++) grain(ctx, o, t + Math.random() * 0.25, rnd(0.008, 0.02), rnd(0.2, 0.5) * (0.5 + depth * 2), 1500, 6000); },
    };
  } },
  { name: 'pillow', note: 'darker and slower, like a cushion breathing', make(ctx, out) {
    const o = ctx.createGain(); o.gain.value = NORM[3]; o.connect(out);
    const a = bed(ctx, o, 800, 4200), b = bed(ctx, o, 900, 4600);
    return {
      tick(t, dt, push, rise) { a.set(0.55 * inN(push), t, 0.12, 0.2); b.set(0.45 * Math.pow(clamp01(rise / 0.35), 1.2), t, 0.12, 0.25); },
      puff(t, depth) { puffAt(ctx, o, t, 0.1 + depth * 0.4, 900, 4600, 0.09, 0.22); },
    };
  } },
  { name: 'puff', note: 'almost silent press, then one airy pfff when it springs back', make(ctx, out) {
    const o = ctx.createGain(); o.gain.value = NORM[4]; o.connect(out);
    const a = bed(ctx, o, 1000, 5000), b = bed(ctx, o, 1500, 6500);
    return {
      tick(t, dt, push, rise) { a.set(0.18 * inN(push), t, 0.05, 0.1); b.set(0.3 * outN(rise), t, 0.04, 0.1); },
      puff(t, depth) { puffAt(ctx, o, t, 0.3 + depth * 1.2, 1500, 6500, 0.025, 0.16); },
    };
  } },
  { name: 'rustle', note: 'air with a soft uneven flutter, like a pillow shifting', make(ctx, out) {
    const o = ctx.createGain(); o.gain.value = NORM[5]; o.connect(out);
    const a = bed(ctx, o, 1000, 6000), b = bed(ctx, o, 1300, 6500);
    return {
      tick(t, dt, push, rise) {
        // a new random loudness every ~30 ms: uneven, organic, with no rhythm or pitch
        const f1 = rnd(0.45, 1.25), f2 = rnd(0.45, 1.25);
        a.set(0.45 * inN(push) * f1, t, 0.02, 0.04); b.set(0.4 * outN(rise) * f2, t, 0.02, 0.05);
      },
      puff(t, depth) { for (let i = 0; i < 3; i++) puffAt(ctx, o, t + i * rnd(0.04, 0.08), (0.08 + depth * 0.35) * rnd(0.6, 1), 1300, 6500, 0.02, 0.06); },
    };
  } },
  { name: 'marshmallow foam', note: 'a soft hush with slow foam bubbles settling', make(ctx, out) {
    const o = ctx.createGain(); o.gain.value = NORM[6]; o.connect(out);
    const a = bed(ctx, o, 900, 5000);
    return {
      tick(t, dt, push, rise) {
        a.set(0.22 * inN(push) + 0.16 * outN(rise), t, 0.06, 0.14);
        grains(ctx, o, t, dt, 30 * inN(push) + 40 * outN(rise), tt => grain(ctx, o, tt, rnd(0.02, 0.045), rnd(0.15, 0.4), 1200, 5000));
      },
      puff(t, depth) { for (let i = 0; i < 6; i++) grain(ctx, o, t + Math.random() * 0.3, rnd(0.02, 0.045), rnd(0.15, 0.35) * (0.5 + depth * 2), 1200, 5000); },
    };
  } },
];

// a candidate's voice plus a way to stop its looping beds (the audition page makes a fresh one per tap)
export function makeVoice(i, ctx, out) {
  collect = []; const voice = SOUFFLE_SOUNDS[i].make(ctx, out), loops = collect; collect = null;
  return { voice, stop(t) { for (const s of loops) try { s.stop(t); } catch (e) {} } };
}

// the standard "press, then let go and it rises back" gesture, ~1.6 s, the same shape as a normal press on the souffle page.
// Schedules everything ahead from t0, so it also works in an OfflineAudioContext.
export function gesture(voice, t0) {
  const step = 0.02;
  for (let t = 0; t < 1.6; t += step) {
    let push = 0, rise = 0;
    if (t < 0.6) push = t < 0.35 ? 0.6 : 0.6 * Math.exp(-(t - 0.35) / 0.1);
    else rise = 0.35 * Math.exp(-(t - 0.6) / 0.85);
    voice.tick(t0 + t, step, push, rise);
  }
  voice.puff(t0 + 0.6, 0.3);
}

// the same output chain the souffle page uses: master gain 1.6 into a gentle limiter
export function masterChain(ctx) {
  const master = ctx.createGain(); master.gain.value = 1.6;
  const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.12;
  master.connect(lim).connect(ctx.destination); return master;
}
