// ---------- The entrance: every toy drops onto the table when its page opens (12-11 she loved the souffle's pop; the others had none) ----------
// One timeline per toy, tuned to what it is made of: a fall from above the screen, then impacts that squash it, small hops, a wobble.
// It is purely visual: the pose is put on the toy's node only for the moment of renderer.render() and taken off again right after,
// so touch targets, framing, physics and every bit of the page's own state stay exactly where they were. A touch during the fall
// finishes the fall at once (the press lands where the toy is about to be), and touches work normally from the moment it lands.
//
// use:  const E = entrance({ node, floor, ...feel });   then in the loop, instead of renderer.render(scene, camera):  E.render(renderer, scene, camera)
//   node   the toy's group; floor = the table height in the node's parent space (the toy is squashed about that height)
//   feel   fall (s), hops [[height as a share of the toy's height, seconds], ...], squash [amount at each impact],
//          freq / decay of the squash wobble (Hz, s), stretch (taller while falling), tilt (rad, a rock as it settles), onImpact(i, strength)
import * as THREE from 'three';
import { frameDrawn, veilDown } from './nav.js';

const HOLD = 0.06;   // s: the toy waits above the screen while the veil starts to lift
const E3 = new THREE.Vector3(), Q = new THREE.Quaternion(), AX = new THREE.Vector3();
export function entrance(o) {
  const node = o.node, floor = o.floor;
  const fall = o.fall ?? 0.4, hops = o.hops || [], squash = o.squash || [0.1], freq = o.freq ?? 5, decay = o.decay ?? 0.08;
  const stretch = o.stretch ?? 0, tilt = o.tilt ?? 0, tiltAxis = new THREE.Vector3(...(o.tiltAxis || [1, 0, 0.4])).normalize();
  // impact times: the end of the fall, then the end of each hop
  const T = [fall]; for (const [, d] of hops) T.push(T[T.length - 1] + d);
  const settle = T[T.length - 1] + Math.max(decay * 4, 0.18);   // when the wobble has died away
  let state = 'wait', t0 = 0, H = 0, height = 1, last = -1, hurried = 0, warp = null;
  const save = { p: new THREE.Vector3(), s: new THREE.Vector3(), q: new THREE.Quaternion() };
  const camP = new THREE.Vector3(), w = new THREE.Vector3();

  // how high to start: just above the top edge of the screen, measured with the real camera
  function startHeight(camera) {
    const box = new THREE.Box3().setFromObject(node), top = box.max.y, bottom = Math.max(box.min.y, floor);
    height = Math.max(0.2, top - bottom);
    camera.updateMatrixWorld();
    const yOn = y => { w.set(0, y, 0); node.parent.localToWorld(w); return w.project(camera).y; };   // NDC y of a point above the toy's middle
    let h = height * 1.2;
    for (let k = 0; k < 24 && yOn(bottom + h) < 1.08; k++) h *= 1.25;   // until the toy's bottom is above the top edge
    return h;
  }
  // the pose at time t (s since the drop started): lift above the table, squash (+ flatter, - taller), tilt
  function pose(t) {
    let y = 0, q = 0, r = 0;
    if (t < 0) return { y: H, q: -stretch * 0.3, r: 0 };
    if (t < fall) { const u = t / fall; y = H * (1 - u * u); q = -stretch * u; return { y, q, r }; }
    for (let i = 0; i < T.length; i++) {   // impacts so far: each squashes and rings down
      const s = t - T[i]; if (s < 0) break;
      const A = (squash[i] ?? squash[squash.length - 1] * 0.5) * (hurried ? 0.6 : 1);
      q += A * Math.exp(-s / decay) * Math.sin(Math.min(Math.PI / 2, s * 40) + Math.max(0, s - 0.04) * 2 * Math.PI * freq);
    }
    for (let i = 0; i < hops.length; i++) {   // a hop between impact i and i+1
      const s = t - T[i], d = hops[i][1]; if (s <= 0 || s >= d || hurried) continue;
      const hh = hops[i][0] * height; y = 4 * hh * s * (d - s) / (d * d);
      q -= stretch * 0.5 * Math.sin(Math.PI * s / d);   // a little taller while in the air
    }
    if (tilt) { const s = t - T[T.length - 1]; if (s > 0) r = tilt * Math.exp(-s / 0.16) * Math.sin(s * 2 * Math.PI * 3.2); }
    return { y, q, r };
  }

  function apply(p) {
    save.p.copy(node.position); save.s.copy(node.scale); save.q.copy(node.quaternion);
    const sy = 1 - p.q, sx = 1 + p.q * 0.5;   // flatter = wider (volume stays about the same)
    node.scale.set(save.s.x * sx, save.s.y * sy, save.s.z * sx);
    node.position.y = save.p.y + (floor - save.p.y) * (1 - sy) + p.y;   // squashed about the table top, then lifted
    if (p.r) {   // rock about the point it stands on
      Q.setFromAxisAngle(AX.copy(tiltAxis), p.r);
      E3.set(save.p.x, floor, save.p.z); node.position.sub(E3).applyQuaternion(Q).add(E3);
      node.quaternion.premultiply(Q);
    }
  }
  function restore() { node.position.copy(save.p); node.scale.copy(save.s); node.quaternion.copy(save.q); node.updateMatrixWorld(true); }

  // a touch on the toy while it is still in the air: finish the fall in a few frames, no hops
  function hurry() {
    if (state !== 'run') return;
    const t = now() - t0; if (t >= T[0]) { hurried = hurried || 1; return; }
    hurried = 1; warp = { at: performance.now(), from: Math.max(0, t), rate: (T[0] - Math.max(0, t)) / 0.07 };   // the rest of the fall in 70 ms
  }
  let fixed = null;   // test hook: hold the timeline at one moment (see at() below)
  const now = () => {
    if (fixed != null) return t0 + fixed;
    const n = performance.now() / 1000;
    if (!warp) return n;
    const real = performance.now(), into = (real - warp.at) / 1000, ff = warp.from + Math.min(into * warp.rate, T[0] - warp.from);
    // once the fall is done the clock runs at normal speed again, from the moment of impact
    const extra = Math.max(0, into - (T[0] - warp.from) / warp.rate);
    return t0 + ff + extra;
  };
  // a touch that lands before the drop has started (first frame, veil lifting) is kept and applied the moment it starts
  let early = false;
  addEventListener('pointerdown', e => { if (!e.target || e.target.tagName !== 'CANVAS') return; if (state === 'run') hurry(); else if (state !== 'done') early = true; }, { capture: true, passive: true });

  const api = {
    get state() { return state; },
    get t() { return state === 'run' ? now() - t0 : null; },
    hurry,
    // test hooks (console / screenshots): replay() runs the entrance again from the top; at(t) freezes it t seconds in (null = live)
    replay() { if (state !== 'wait') state = 'armed'; last = -1; hurried = 0; warp = null; early = false; },
    at(t) { fixed = t; if (state === 'done') { state = 'armed'; last = -1; } },
    get length() { return settle; },
    render(renderer, scene, camera) {
      if (state === 'wait') {   // the first frame: the toy at rest, so every shader is ready; the veil still covers it
        renderer.render(scene, camera); frameDrawn(); state = 'armed'; return;
      }
      if (state === 'armed') { H = startHeight(camera); t0 = performance.now() / 1000 + HOLD; state = 'run'; if (early) { early = false; t0 -= HOLD; hurry(); } }
      if (state === 'run') {
        const t = now() - t0;
        // the veil is still fully down (a hidden tab, or a slow first lift): keep the toy waiting above the screen
        if (fixed == null && !hurried && veilDown() && t < 0.05) t0 = performance.now() / 1000 + HOLD;
        for (let i = 0; i < T.length; i++) if (t >= T[i] && last < i) { last = i; if (o.onImpact) try { o.onImpact(i, (squash[i] ?? 0.05) * (hurried ? 0.6 : 1)); } catch (e) { console.error(e); } }
        if (t > settle && fixed == null) { state = 'done'; renderer.render(scene, camera); return; }
        apply(pose(t)); renderer.render(scene, camera); restore();
        return;
      }
      renderer.render(scene, camera);
    },
  };
  return api;
}
