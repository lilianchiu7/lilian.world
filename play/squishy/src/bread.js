import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { table, frameCamera, fitToy, getTurn, setTurn } from './stage.js';
import { playCoach } from './chrome.js';
import { SOUFFLE_SOUNDS } from './souffle_sounds.js';
import { afterFirstFrame, frameDrawn, onLift } from './nav.js';

// Japanese souffle pancake stack. Pick a flavour, swipe the tool wheel at the top to pick a tool
// (hand, sauce, piping cream, berries, mint, sprinkles, sugar), decorate with step-by-step undo,
// and press it for a soft "duang" jiggle.
//
// Layout of this file:
//   1. scene          renderer, lights, table
//   2. pancake        the three soft layers, their textures, deformation and spring physics
//   3. audio          squish grains cut from the reference video + tiny synthesized topping sounds
//   4. DECORATE TOOLS (reusable): createPaintShell (sauce + sugar painted on a lathe-shaped skin),
//                     createDecorator (placed items, sprinkles, undo history), topping + tool models,
//                     sauce presets, createToolWheel (the 3D wheel at the top), the hanging tool rig
//   5. this toy       tool list, gestures, UI, loop, debug hooks

// one game clock; the test stepper can fast-forward it without breaking real frames
let skew = 0; const clock = () => performance.now() + skew;
const TAU = Math.PI * 2, UPV = new THREE.Vector3(0, 1, 0);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random());

// ======================================================================================
// 1. scene
// ======================================================================================
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTex;
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
scene.add(camera);   // the tool wheel hangs in front of the camera, lit by the same lights
const key = new THREE.DirectionalLight(0xfff3e0, 2.0);
key.position.set(2.2, 6, 3.2); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 8;
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
scene.add(key, new THREE.HemisphereLight(0xfffaf0, 0xd8c4aa, 0.7));

const FLOOR = -0.9;                     // table top
scene.add(table(FLOOR));
const group = new THREE.Group(); scene.add(group);   // turns with the drag; everything on the table lives in here

// ======================================================================================
// 2. pancake
// ======================================================================================
const SEG_L = 96, NP = 48;
const LAYERS = [
  { R: 1.0, h: 0.44, dome: 0.03, ox: 0, oz: 0 },
  { R: 0.98, h: 0.44, dome: 0.03, ox: 0.022, oz: -0.015 },
  { R: 0.96, h: 0.46, dome: 0.06, ox: -0.012, oz: 0.02 },
];
{ let y = FLOOR; for (const L of LAYERS) { L.y0 = y; y += L.h - 0.015; } }
const TOPL = LAYERS[2];
const TOPY = TOPL.y0 + TOPL.h + TOPL.dome;
const HSTACK = TOPY - FLOOR;
const RMAX = 1.03;

// side profile of one pancake, bottom centre -> out -> up the side -> over the top to the centre
function densePath(R, h, dome) {
  const cB = 0.11, cT = 0.17, pts = [];
  for (let k = 0; k <= 24; k++) pts.push([(R - cB) * k / 24, 0]);
  for (let k = 1; k <= 16; k++) { const a = -Math.PI / 2 + k / 16 * Math.PI / 2; pts.push([R - cB + cB * Math.cos(a), cB + cB * Math.sin(a)]); }
  for (let k = 1; k <= 20; k++) { const s = k / 20; pts.push([R + 0.022 * Math.sin(Math.PI * s), cB + (h - cT - cB) * s]); }
  for (let k = 1; k <= 18; k++) { const a = k / 18 * Math.PI / 2; pts.push([R - cT + cT * Math.cos(a), h - cT + cT * Math.sin(a)]); }
  const rc = R - cT;
  for (let k = 1; k <= 30; k++) { const r = rc * (1 - k / 30); pts.push([r, h + dome * (1 - (r / rc) ** 2)]); }
  return pts;
}
// even spacing along the outline, with outward normals in the (r, y) plane
function resample(pts, n) {
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const tot = L[L.length - 1], r = [], y = []; let j = 0;
  for (let k = 0; k < n; k++) {
    const s = tot * k / (n - 1); while (j < pts.length - 2 && L[j + 1] < s) j++;
    const seg = (L[j + 1] - L[j]) || 1, f = clamp((s - L[j]) / seg, 0, 1);
    r.push(pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f); y.push(pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f);
  }
  if (pts[0][0] < 1e-6) r[0] = 0; if (pts[pts.length - 1][0] < 1e-6) r[n - 1] = 0;
  const nr = [], ny = [];
  for (let k = 0; k < n; k++) { const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1), dr = r[b] - r[a], dy = y[b] - y[a], l = Math.hypot(dr, dy) || 1; nr.push(dy / l); ny.push(-dr / l); }
  return { r, y, nr, ny, len: tot, n };
}
// LatheGeometry keeps a seam and a ring of pole vertices; average their normals so the shading is seamless
function fixLatheNormals(geo, seg, n, pole0, pole1) {
  const a = geo.attributes.normal.array;
  for (let j = 0; j < n; j++) {
    const p = j * 3, q = (seg * n + j) * 3;
    let x = a[p] + a[q], y = a[p + 1] + a[q + 1], z = a[p + 2] + a[q + 2]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    a[p] = a[q] = x; a[p + 1] = a[q + 1] = y; a[p + 2] = a[q + 2] = z;
  }
  for (const [on, j] of [[pole0, 0], [pole1, n - 1]]) {
    if (!on) continue;
    let x = 0, y = 0, z = 0; for (let i = 0; i <= seg; i++) { const p = (i * n + j) * 3; x += a[p]; y += a[p + 1]; z += a[p + 2]; }
    const l = Math.hypot(x, y, z) || 1; for (let i = 0; i <= seg; i++) { const p = (i * n + j) * 3; a[p] = x / l; a[p + 1] = y / l; a[p + 2] = z / l; }
  }
  geo.attributes.normal.needsUpdate = true;
}
// seamless (around the pancake) value noise for the crumb
function makeNoise(W, H) {
  const out = new Float32Array(W * H);
  for (const [PU, PV, amp] of [[40, 14, 0.55], [96, 34, 0.3]]) {
    const g = new Float32Array(PU * (PV + 1)); for (let i = 0; i < g.length; i++) g[i] = Math.random();
    for (let y = 0; y < H; y++) {
      const fy = y / (H - 1) * PV, y0 = Math.min(PV - 1, Math.floor(fy)), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < W; x++) {
        const fx = x / W * PU, x0 = Math.floor(fx) % PU, x1 = (x0 + 1) % PU, tx = fx - Math.floor(fx), sx = tx * tx * (3 - 2 * tx);
        const a = g[y0 * PU + x0], b = g[y0 * PU + x1], c = g[(y0 + 1) * PU + x0], d = g[(y0 + 1) * PU + x1];
        const top = a + (b - a) * sx, bot = c + (d - c) * sx;
        out[y * W + x] += amp * (top + (bot - top) * sy);
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] += 0.15 * Math.random();
  return out;
}
const newCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// flavours: colours are picked deep because they render about two shades lighter
const FLAVORS = {
  plain:      { name: 'Plain',  crust: 0x6e3408, crustHi: 0x9a5a18, crumb: 0xc8a060, sauce: 'maple',     fruits: ['cherry', 'blueberry', 'strawberry', 'raspberry'] },
  matcha:     { name: 'Matcha', crust: 0x4a3c12, crustHi: 0x6e6828, crumb: 0x7f8e3e, sauce: 'matcha',    fruits: ['cherry', 'strawberry', 'raspberry'] },
  strawberry: { name: 'Berry',  crust: 0x6e2c1a, crustHi: 0x965034, crumb: 0xc27878, sauce: 'berry',     fruits: ['cherry', 'strawberry', 'blueberry'] },
  chocolate:  { name: 'Cocoa',  crust: 0x22120a, crustHi: 0x3c2214, crumb: 0x5a3624, sauce: 'chocolate', fruits: ['cherry', 'strawberry', 'raspberry'] },
  honey:      { name: 'Honey',  crust: 0x6a3406, crustHi: 0x92561a, crumb: 0xc8923c, sauce: 'honey',     fruits: ['cherry', 'blueberry', 'strawberry'] },
};
let flavor = 'plain';

for (const L of LAYERS) {
  L.prof = resample(densePath(L.R, L.h, L.dome), NP);
  L.geo = new THREE.LatheGeometry(L.prof.r.map((r, k) => new THREE.Vector2(r, L.prof.y[k])), SEG_L);
  L.geo.translate(L.ox, L.y0, L.oz);
  L.base = L.geo.attributes.position.array.slice();
  L.cv = newCanvas(256, 256); L.bcv = newCanvas(256, 256);
  L.map = new THREE.CanvasTexture(L.cv); L.map.colorSpace = THREE.SRGBColorSpace; L.map.anisotropy = 4;
  L.bump = new THREE.CanvasTexture(L.bcv);
  L.noise = makeNoise(256, 256);
  L.pores = new Uint8Array(256 * 256); for (let i = 0; i < L.pores.length; i++) L.pores[i] = Math.random() < 0.025 ? 1 : 0;
  const mat = new THREE.MeshPhysicalMaterial({ map: L.map, bumpMap: L.bump, bumpScale: 0.5, roughness: 0.66, sheen: 0.45, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xfff2dc) });
  L.mesh = new THREE.Mesh(L.geo, mat); L.mesh.castShadow = true; L.mesh.receiveShadow = true; group.add(L.mesh);
}
const hexRGB = h => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// golden-brown top and bottom crust, a golden ring at each edge, pale fluffy sides with air pockets
function paintLayer(L, fl) {
  const W = 256, H = 256, x = L.cv.getContext('2d'), img = x.createImageData(W, H), d = img.data;
  const bx = L.bcv.getContext('2d'), bimg = bx.createImageData(W, H), bd = bimg.data;
  const crust = hexRGB(fl.crust), hi = hexRGB(fl.crustHi), crumb = hexRGB(fl.crumb), P = L.prof;
  for (let row = 0; row < H; row++) {
    const v = 1 - row / (H - 1), fk = v * (P.n - 1), k0 = Math.min(P.n - 2, Math.floor(fk)), f = fk - k0;
    const ny = P.ny[k0] + (P.ny[k0 + 1] - P.ny[k0]) * f, rr = (P.r[k0] + (P.r[k0 + 1] - P.r[k0]) * f) / L.R;
    const a = Math.abs(ny), cw = smooth(0.3, 0.8, a);
    const top = ny > 0 ? mix3(hi, crust, smooth(0.1, 0.85, 1 - rr)) : mix3(hi, crust, 0.75);
    const band = Math.exp(-(((a - 0.32) / 0.14) ** 2)) * 0.55;
    const col = mix3(mix3(crumb, hi, band), top, cw);
    const pole = 0.2 + 0.8 * smooth(0.02, 0.4, rr), amp = (0.07 + cw * 0.1) * pole;   // the texture pinches at the centre, so calm the noise there
    for (let c = 0; c < W; c++) {
      const i = row * W + c, n = L.noise[i], pore = cw < 0.5 && L.pores[i];
      const k = (1 + (n - 0.5) * 2 * amp) * (pore ? 0.86 : 1);
      d[i * 4] = col[0] * k; d[i * 4 + 1] = col[1] * k; d[i * 4 + 2] = col[2] * k; d[i * 4 + 3] = 255;
      const bv = 128 + (n - 0.5) * (cw > 0.5 ? 70 : 130) * pole - (pore ? 50 : 0);
      bd[i * 4] = bd[i * 4 + 1] = bd[i * 4 + 2] = bv; bd[i * 4 + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0); bx.putImageData(bimg, 0, 0); L.map.needsUpdate = true; L.bump.needsUpdate = true;
}

// ---------- softness: whole-stack springs + finger dents ----------
// sq: squash (+ shorter and wider, - taller), w: lean of the top (bottom stays on the plate)
// soft: the slow-rise squash (memory foam). It sinks while a finger holds the stack and creeps back slowly after.
const J = { sq: 0, sqV: 0, wx: 0, wz: 0, vx: 0, vz: 0, soft: 0, pinch: 0, pdx: 1, pdz: 0 };   // pinch: squeezing from the side (12-10 14:2x she: the sides didn't squish)
const presses = new Map(); let pairD0 = null;
let dentK = 1;   // scale on every dent this frame (1 = the full, tuned dent), set by guardDents() below
const DENT_CAP = 0.5;   // overlapping dents can't sink past this together; the deepest single dent (a held side press) is 0.42
function deform(x, y, z, out) {
  const s = Math.max(0, (y - FLOOR) / HSTACK), sm = Math.min(1, s), S = J.sq + J.soft;
  const b = 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, s * 0.95));
  const k = 1 + S * 0.62 * b;
  let X = x * k, Z = z * k, Y = FLOOR + (y - FLOOR) * (1 - S);
  if (J.pinch > 1e-4) {   // side squeeze: narrower along the finger's push, fatter across it, and a little taller (the volume has to go somewhere)
    const P = J.pinch * b, a = X * J.pdx + Z * J.pdz, c = -X * J.pdz + Z * J.pdx;
    const a2 = a * (1 - P * 0.55), c2 = c * (1 + P * 0.32);
    X = J.pdx * a2 - J.pdz * c2; Z = J.pdz * a2 + J.pdx * c2; Y = FLOOR + (Y - FLOOR) * (1 + J.pinch * 0.22);
  }
  const sh = Math.pow(sm, 1.6) * HSTACK; X += J.wx * sh; Z += J.wz * sh; Y -= (J.wx * J.wx + J.wz * J.wz) * sh * 0.6;
  // dents: each sinks under its finger and puffs up in a ring around it. Overlapping dents (the trail kneading leaves
  // behind, several fingers) join like foam that is already pressed: a soft union, not a plain sum, so a spot pressed
  // twice doesn't sink twice as deep. One dent on its own comes out exactly as before.
  let sx = 0, sy = 0, sz = 0, sum = 0, keep = 1, px = 0, py = 0, pz = 0, psum = 0, pkeep = 1;
  for (const pr of presses.values()) {
    if (Math.abs(pr.depth) < 1e-4) continue;
    const dx = x - pr.p.x, dy = y - pr.p.y, dz = z - pr.p.z, rr = pr.rad;
    const q = (dx * dx + dy * dy + dz * dz) / (rr * rr), d = pr.depth;
    const s = Math.exp(-q) * d, r = 0.32 * Math.exp(-Math.pow(Math.sqrt(q) - 1.35, 2) / 0.18) * d;
    sx += pr.n.x * s; sy += pr.n.y * s; sz += pr.n.z * s; sum += s; keep *= 1 - Math.min(0.999, s / DENT_CAP);
    px += pr.n.x * r; py += pr.n.y * r; pz += pr.n.z * r; psum += r; pkeep *= 1 - Math.min(0.999, r / (DENT_CAP * 0.32));
  }
  if (sum > 1e-7) { const f = DENT_CAP * (1 - keep) / sum * dentK; X -= sx * f; Y -= sy * f; Z -= sz * f; }
  if (psum > 1e-7) { const f = DENT_CAP * 0.32 * (1 - pkeep) / psum * dentK; X += px * f; Y += py * f; Z += pz * f; }
  return out.set(X, Math.max(FLOOR, Y), Z);
}
// ---------- no clipping: the layers may press into a seam, never pass through each other ----------
// 12-10 r2 she: squeezed hard, the layers went into each other and cut lens-shaped holes in the sides.
// Cause: all three layers ride the same field, so they can only cross where that field folds space over itself
// (its Jacobian determinant goes below 0). The dent is steep: the sink under the finger plus the inner slope of the
// puffed ring. Summed over held fingers and the dents left behind by kneading, on top of the squash and the side
// pinch, that slope beats the material and the field folds: the layer below gets carried past the one above.
// Measured before this fix (lowest det in the stack): held side press -0.18, kneading the top -1.26, kneading the side
// -1.54 (hundreds of vertices through the next layer, the holes in her screenshot), two-finger squeeze -0.25, three fingers -0.24.
// Fix, two parts: (1) overlapping dents join as a soft union in deform() instead of a plain sum, so the kneading trail
// can't pile up into a trench deeper than any one dent; (2) a guard: every frame, probe the field where the dents are
// steepest and, only if it would still fold, scale the dents down just enough to keep it fold-free with a margin.
// A fold-free field squashes two layers into a seam but can't carry one through the other.
const DET_MIN = 0.08;   // the most a bit of cake may be squeezed: to 8% of its volume (it reads as two layers pressed flat into a seam). A normal held top press bottoms out near 0.18, so it is untouched.
const PROBES = [];   // around each press: shells at s = distance / radius, in a cone under the finger (only that side can fold)
for (const s of [0.6, 0.85, 1.05, 1.3]) for (const [th, m] of [[0, 1], [0.55, 5], [1.05, 5]]) for (let k = 0; k < m; k++) PROBES.push([s, th, k / m * TAU + s * 1.7]);
const jO = new THREE.Vector3(), jA = new THREE.Vector3(), jB = new THREE.Vector3(), jC = new THREE.Vector3(), jT = new THREE.Vector3(), jU = new THREE.Vector3();
function jacDet(x, y, z) {
  const e = 0.015; deform(x, y, z, jO); deform(x + e, y, z, jA).sub(jO); deform(x, y + e, z, jB).sub(jO); deform(x, y, z + e, jC).sub(jO);
  return jA.dot(jB.cross(jC)) / (e * e * e);
}
const guardPts = [], guardPr = [], hot = [];   // hot: the tightest spots found last frame, so the search follows the true minimum as the dents move
const inCake = (x, y, z) => y >= FLOOR && y <= TOPY + 0.02 && x * x + z * z <= RMAX * RMAX;   // only the cake itself has to stay unfolded
function guardPush(x, y, z) { if (inCake(x, y, z)) guardPts.push(x, y, z, jacDet(x, y, z)); }
function guardDents() {
  dentK = 1; if (!presses.size) { hot.length = 0; return; }
  guardPts.length = 0; guardPr.length = 0;
  for (const pr of presses.values()) if (pr.depth > 2e-3) guardPr.push(pr);
  guardPr.sort((a, b) => b.depth - a.depth); guardPr.length = Math.min(guardPr.length, 6);   // the field is steepest around the deepest dents
  for (const pr of guardPr) {
    const n = pr.n; jT.set(n.y, -n.x, 0); if (jT.lengthSq() < 1e-4) jT.set(1, 0, 0); jT.normalize(); jU.crossVectors(n, jT);
    for (const [s, th, ph] of PROBES) {
      const d = s * pr.rad, c = Math.cos(th) * d, t = Math.sin(th) * d, cp = Math.cos(ph) * t, sp = Math.sin(ph) * t;
      guardPush(pr.p.x - n.x * c + jT.x * cp + jU.x * sp, pr.p.y - n.y * c + jT.y * cp + jU.y * sp, pr.p.z - n.z * c + jT.z * cp + jU.z * sp);
    }
  }
  for (let i = 0; i < hot.length; i += 3) {   // last frame's tightest spots and a step around each: a few frames of this walks onto the real minimum
    const x = hot[i], y = hot[i + 1], z = hot[i + 2], e = i < 12 ? 0.05 : 0; guardPush(x, y, z);
    if (e) { guardPush(x + e, y, z); guardPush(x - e, y, z); guardPush(x, y + e, z); guardPush(x, y - e, z); guardPush(x, y, z + e); guardPush(x, y, z - e); }
  }
  const idx = []; for (let i = 0; i < guardPts.length; i += 4) idx.push(i);
  idx.sort((a, b) => guardPts[a + 3] - guardPts[b + 3]); idx.length = Math.min(idx.length, 16);
  hot.length = 0; for (const i of idx.slice(0, 10)) hot.push(guardPts[i], guardPts[i + 1], guardPts[i + 2]);
  if (!idx.length || guardPts[idx[0] + 3] >= DET_MIN) return;
  // too tight somewhere: bisect the dent scale on the 16 tightest spots
  let lo = 0, hi = 1;
  for (let it = 0; it < 8; it++) {
    dentK = (lo + hi) / 2; let ok = true;
    for (const i of idx) if (jacDet(guardPts[i], guardPts[i + 1], guardPts[i + 2]) < DET_MIN) { ok = false; break; }
    if (ok) lo = dentK; else hi = dentK;
  }
  dentK = lo;
}
const tiltE = new THREE.Euler();
function tiltAt(y, q) { const f = 1.6 * Math.pow(clamp((y - FLOOR) / HSTACK, 0, 1), 0.6); return q.setFromEuler(tiltE.set(J.wz * f, 0, -J.wx * f)); }
const tv = new THREE.Vector3();
function deformLayers() {
  for (const L of LAYERS) {
    const a = L.geo.attributes.position.array, b = L.base;
    for (let i = 0; i < a.length; i += 3) { deform(b[i], b[i + 1], b[i + 2], tv); a[i] = tv.x; a[i + 1] = tv.y; a[i + 2] = tv.z; }
    L.geo.attributes.position.needsUpdate = true; L.geo.computeVertexNormals(); fixLatheNormals(L.geo, SEG_L, NP, true, true); L.geo.computeBoundingSphere();
  }
}
function springs(dt, handHeld, sqT, wxT, wzT) {
  const cS = handHeld ? 18 : 4.2, cW = handHeld ? 16 : 3.2, kS = 420, kW = 260, N = 4, h = dt / N;
  for (let k = 0; k < N; k++) {
    J.sqV += (kS * (sqT - J.sq) - cS * J.sqV) * h; J.sq += J.sqV * h;
    J.vx += (kW * (wxT - J.wx) - cW * J.vx) * h; J.wx += J.vx * h;
    J.vz += (kW * (wzT - J.wz) - cW * J.vz) * h; J.wz += J.vz * h;
  }
  J.sq = clamp(J.sq, -0.3, 0.42);
}

// touch target: a fixed, invisible outline of the stack that never dents (so a dent never chases its own hit point)
const aim = (() => {
  const pts = [[0, FLOOR], [RMAX - 0.06, FLOOR], [RMAX + 0.02, FLOOR + 0.07], [RMAX + 0.02, TOPL.y0 + TOPL.h * 0.45]];
  const P = TOPL.prof; for (let k = 0; k < P.n; k++) if (P.y[k] >= TOPL.h * 0.5) pts.push([P.r[k] + 0.01, TOPL.y0 + P.y[k] + 0.006]);
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 64), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  m.visible = false; group.add(m); return m;
})();
// soft contact shadow so the stack sits on the table whatever the scene
const contact = (() => {
  const c = newCanvas(128, 128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(0.6, 'rgba(0,0,0,.5)'); g.addColorStop(0.78, 'rgba(0,0,0,.2)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.0), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = FLOOR + 0.004; m.renderOrder = -1; group.add(m); m.visible = false; return m;   // 12-10: off. The other toys only have the real shadow; this extra painted one made the souffle's too heavy and the peanut's look hollow
})();

// ======================================================================================
// 3. audio
// ======================================================================================
// squish: grains cut from the reference video, quiet, a touch lower, muffled, only while the finger moves or presses.
// topping sounds: tiny synthesized sounds, each well under the squish. Everything runs into one limiter.
let actx = null, master = null, muffle = null, round = null, noiseBuf = null, trickle = null, hiss = null;
const pools = { squish: [], pop: [] }; const live = new Set();
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
let unlocked = false;
function unlockIOS() { if (unlocked) return; try { const a = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA='); a.setAttribute('playsinline', ''); const pr = a.play(); if (pr && pr.then) pr.then(() => { unlocked = true; }).catch(() => {}); } catch (e) {} }
// 12-10 14:1x she: only the butter had sound, the water bag only after a long while, the rest none. Every touch now (start and end, any kind) creates or wakes
// the sound engine and pushes one silent sample through it, the standard way to switch sound on in iPhone Safari inside each newly opened page
const kickAudio = () => { unlockIOS(); try { if (!actx) initAudio(); if (actx.state !== 'running') actx.resume(); const b = actx.createBuffer(1, 1, 22050), s = actx.createBufferSource(); s.buffer = b; s.connect(actx.destination); s.start(0); } catch (e) {} };
for (const t of ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(t, kickAudio, { passive: true, capture: true });
addEventListener('pageshow', () => { try { if (actx && actx.state !== 'running') actx.resume(); } catch (e) {} });
function loopNoise(type, f, q, dest) {
  const s = actx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const fl = actx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  const g = actx.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(dest); s.start(); return { g, fl };
}
async function initAudio() {
  unlockIOS();
  if (actx) { if (actx.state !== 'running') actx.resume(); return; }
  actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state !== 'running') actx.resume();
  master = actx.createGain(); master.gain.value = 1.6;   // 12-10 16:5x she: on her iPhone only the butter had sound. Its sound goes out unfiltered; these pages cut everything above ~1.3 kHz, which a phone speaker barely plays. Opened up and turned up
  const lim = actx.createDynamicsCompressor(); lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.12;
  master.connect(lim).connect(actx.destination);
  muffle = actx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 4200; muffle.connect(master);
  round = actx.createBiquadFilter(); round.type = 'lowpass'; round.frequency.value = 6000; round.Q.value = 0.4; round.connect(master);
  noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate); { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  trickle = loopNoise('bandpass', 650, 1.4, muffle);   // sauce: soft trickle, only while dragging
  hiss = loopNoise('bandpass', 2300, 0.6, round);      // sugar: very faint hiss, only while dusting
  souffle = SOUFFLE_SOUNDS[SOUFFLE].make(actx, master);   // the souffle's breath in and out (see airFrame)
  try {
    const man = await (await fetch('./assets/bread_sounds.json')).json();
    for (const k of Object.keys(pools)) for (const f of man[k] || []) fetch('./assets/' + f).then(r => r.arrayBuffer()).then(b => actx.decodeAudioData(b)).then(buf => pools[k].push(buf)).catch(() => {});
  } catch (e) { console.warn('sounds missing', e); }
}
afterFirstFrame(() => { try { initAudio(); } catch (e) {} });   // 12-10: decode sounds at page open, so the first squeeze already has its sound. 12-11: right after the first frame, not before it (a touch before that starts them itself, see kickAudio)
function play(kind, gain = 1, rate = 1, owner = null, dest = 'muffle') {
  if (!actx || !pools[kind].length) return null;
  const src = actx.createBufferSource(); src.buffer = pools[kind][Math.floor(Math.random() * pools[kind].length)];
  src.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
  const g = actx.createGain(); g.gain.value = gain; src.connect(g).connect(dest === 'round' ? round : muffle);
  const h = { src, g, owner }; live.add(h); src.onended = () => live.delete(h); src.start(); return h;
}
function stopOwned(owner) { if (!actx) return; const t = actx.currentTime; for (const h of [...live]) if (h.owner === owner) { h.g.gain.setTargetAtTime(0, t, 0.01); try { h.src.stop(t + 0.06); } catch (e) {} live.delete(h); } }
function setLoop(L, v, tc = 0.05) { if (actx && L) L.g.gain.setTargetAtTime(v, actx.currentTime, tc); }
// one short noise burst through a filter, with its own little envelope
function burst({ dur, type = 'lowpass', f = 800, f2 = 0, q = 0.7, gain = 0.03, attack = 0.002, dest = 'muffle' }) {
  if (!actx) return;
  const t = actx.currentTime, s = actx.createBufferSource(); s.buffer = noiseBuf;
  const fl = actx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q; if (f2) fl.frequency.linearRampToValueAtTime(f2, t + dur);
  const g = actx.createGain(), at = Math.min(attack, dur * 0.7);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + at); g.gain.linearRampToValueAtTime(0, t + dur);
  s.connect(fl).connect(g).connect(dest === 'round' ? round : muffle); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02);
}
// 12-10 sound2b: was a falling sine (a pitched "boop"); she heard the page as musical, so no oscillators anywhere now: a short soft noise tok
function thump(gain, f0 = 150, f1 = 85, dur = 0.08) { burst({ dur: dur * 0.7, type: 'lowpass', f: 900, gain: gain * 0.8, attack: 0.003 }); }
const SFX = {
  cream: () => burst({ dur: 0.26, type: 'bandpass', f: 520, f2: 820, q: 0.9, gain: 0.05, attack: 0.13 }),                 // airy squeeze of a piping bag
  berry: () => { thump(0.05); burst({ dur: 0.012, type: 'highpass', f: 1800, gain: 0.01, dest: 'round' }); play('pop', 0.025, 1.15); },   // soft "tok" + a tiny wet click
  leaf: () => burst({ dur: 0.03, type: 'lowpass', f: 520, gain: 0.012 }),                                                  // almost nothing
  sprinkle: () => burst({ dur: 0.006, type: 'bandpass', f: 2600, q: 1.2, gain: 0.004, dest: 'round' }),                   // barely-there patter
  tick: () => burst({ dur: 0.012, type: 'highpass', f: 2500, gain: 0.012, dest: 'round' }),   // was a 2.1 kHz sine blip
  undo: () => burst({ dur: 0.18, type: 'bandpass', f: 1200, f2: 450, q: 0.8, gain: 0.028, attack: 0.03 }),
};

// 12-10 sound2b she: the first synthesized souffle sounded like "a musical instrument" (band-passed noise reads as a breathy flute note).
// The souffle's sound now comes from src/souffle_sounds.js: 6 non-tonal candidates (broadband noise, no bandpass, no oscillator),
// the same ones she can try side by side on try_souffle.html. Put the number she picks here (0 = the old one, only for comparison).
const SOUFFLE = 1;
let souffle = null, airRub = 0, airPinch = 0;
// letting go: the candidate's own release puff, loudness from how deep it was
function airPuff(depth) {
  if (!actx || !souffle) return;
  souffle.puff(actx.currentTime + 0.01, depth);
  (window.__air ||= { puffs: 0 }).puffs++;
}
// once a frame: how fast fingers push in (dents deepening, sliding, two-finger squeeze closing) and how fast it springs back
function airFrame(dt) {
  if (!actx || !souffle || dt <= 0) return;
  let push = 0, rise = 0;
  // pushing adds up over fingers; the rise takes the fastest dent only, so a kneading trail of dents doesn't stack into a long loud tail
  for (const pr of presses.values()) { if (pr.held) push += Math.max(0, pr.dv); else rise = Math.max(rise, -pr.dv); }
  const dp = (J.pinch - airPinch) / dt; airPinch = J.pinch;
  push += Math.max(0, dp) * 0.7; rise = Math.max(rise, -dp * 0.7);
  push += Math.min(0.5, airRub / dt * 0.0012); airRub = 0;
  const a = window.__air ||= { puffs: 0 }; a.push = +push.toFixed(3); a.rise = +rise.toFixed(3);
  souffle.tick(actx.currentTime + 0.01, dt, push, rise);
}

// ======================================================================================
// 4. DECORATE TOOLS (reusable for any toy)
// ======================================================================================

// ---------- 4a. paint shell: sauce and powdered sugar painted onto a thin skin over a lathe-shaped surface ----------
// path: [[r, y], ...] outline in the toy's local space (bottom to top, may end on the axis); offset: where its axis sits.
// deform(x, y, z, out): the toy's soft-body deformation, so the paint moves with it.
function createPaintShell({ parent, path, offset, deform, seg = 112, n = 60, lift = 0.008, thick = 0.035 }) {
  const P0 = resample(path, n);
  const P = resample(P0.r.map((r, k) => [r + P0.nr[k] * lift, P0.y[k] + P0.ny[k] * lift]), n);
  const geo = new THREE.LatheGeometry(P.r.map((r, k) => new THREE.Vector2(r, P.y[k])), seg); geo.translate(offset.x, offset.y, offset.z);
  const base = geo.attributes.position.array.slice(), count = base.length / 3, bn = new Float32Array(base.length);
  for (let i = 0; i <= seg; i++) { const ph = i / seg * TAU, s = Math.sin(ph), c = Math.cos(ph); for (let j = 0; j < n; j++) { const q = (i * n + j) * 3; bn[q] = s * P.nr[j]; bn[q + 1] = P.ny[j]; bn[q + 2] = c * P.nr[j]; } }
  const pole1 = P.r[n - 1] === 0, pole0 = P.r[0] === 0;
  const cov = new Float32Array(count);
  const SW = 1024, SH = 256, sauceCv = newCanvas(SW, SH), sugarCv = newCanvas(SW, SH), sctx = sauceCv.getContext('2d'), gctx = sugarCv.getContext('2d');
  const sauceTex = new THREE.CanvasTexture(sauceCv); sauceTex.colorSpace = THREE.SRGBColorSpace; sauceTex.anisotropy = 4;
  const sugarTex = new THREE.CanvasTexture(sugarCv); sugarTex.colorSpace = THREE.SRGBColorSpace; sugarTex.anisotropy = 4;
  const sauceMat = new THREE.MeshPhysicalMaterial({ map: sauceTex, alphaTest: 0.4, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05, specularIntensity: 1 });
  const sugarMat = new THREE.MeshStandardMaterial({ map: sugarTex, alphaTest: 0.5, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const mesh = new THREE.Mesh(geo, sauceMat); mesh.receiveShadow = true; parent.add(mesh);
  const sugarMesh = new THREE.Mesh(geo, sugarMat); sugarMesh.receiveShadow = true; sugarMesh.renderOrder = 1; parent.add(sugarMesh);
  let vRim = 0; for (let j = 0; j < n; j++) if (P.ny[j] > 0.15) { vRim = j / (n - 1); break; }
  const dirty = { sauce: false, sugar: false, geo: true };
  const drips = [];
  const interp = (arr, v) => { const f = clamp(v, 0, 1) * (n - 1), k = Math.min(n - 2, Math.floor(f)), t = f - k; return arr[k] + (arr[k + 1] - arr[k]) * t; };
  const tA = new THREE.Vector3(), tB = new THREE.Vector3();
  // nearest spot on the skin to a local point
  function map(p) {
    const lx = p.x - offset.x, ly = p.y - offset.y, lz = p.z - offset.z, r = Math.hypot(lx, lz);
    let best = 0, bd = 1e9;
    for (let j = 0; j < n; j++) { const d = (r - P.r[j]) ** 2 + (ly - P.y[j]) ** 2; if (d < bd) { bd = d; best = j; } }
    let v = best / (n - 1), dmin = Math.sqrt(bd);
    for (const j of [best - 1, best]) {
      if (j < 0 || j >= n - 1) continue;
      const ar = P.r[j], ay = P.y[j], er = P.r[j + 1] - ar, ey = P.y[j + 1] - ay, l2 = er * er + ey * ey || 1;
      const t = clamp(((r - ar) * er + (ly - ay) * ey) / l2, 0, 1), d = Math.hypot(r - ar - er * t, ly - ay - ey * t);
      if (d < dmin) { dmin = d; v = (j + t) / (n - 1); }
    }
    let u = Math.atan2(lx, lz) / TAU; if (u < 0) u += 1;
    return { u, v, d: dmin };
  }
  function point(u, v, out = new THREE.Vector3(), nOut = null) {
    const r = interp(P.r, v), y = interp(P.y, v), ph = u * TAU;
    out.set(Math.sin(ph) * r + offset.x, y + offset.y, Math.cos(ph) * r + offset.z);
    if (nOut) { const nr = interp(P.nr, v); nOut.set(Math.sin(ph) * nr, interp(P.ny, v), Math.cos(ph) * nr).normalize(); }
    return out;
  }
  const thickAt = (u, v) => cov[Math.round(u * seg) * n + Math.round(clamp(v, 0, 1) * (n - 1))] * thick;
  const grads = new Map();
  function gradFor(col) {
    let g = grads.get(col); if (g) return g;
    const [r, gg, b] = hexRGB(parseInt(col.slice(1), 16)); g = sctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(${r},${gg},${b},1)`); g.addColorStop(0.72, `rgba(${r},${gg},${b},1)`); g.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    grads.set(col, g); return g;
  }
  function drawStamp(st) {
    const r = Math.max(0.02, interp(P.r, st.v)), rx = Math.min(SW / 2, st.rho / (TAU * r) * SW), ry = st.rho / P.len * SH, cx = st.u * SW, cy = (1 - st.v) * SH;
    sctx.fillStyle = gradFor(st.col);
    for (const ox of [0, -SW, SW]) {
      if (cx + ox + rx < 0 || cx + ox - rx > SW) continue;
      sctx.save(); sctx.translate(cx + ox, cy); sctx.scale(rx, ry); sctx.beginPath(); sctx.arc(0, 0, 1, 0, TAU); sctx.fill(); sctx.restore();
    }
  }
  function covStamp(st) {
    const c = point(st.u, st.v, tA), jv = st.v * (n - 1), jr = st.rho / P.len * (n - 1) + 1;
    const j0 = Math.max(0, Math.floor(jv - jr)), j1 = Math.min(n - 1, Math.ceil(jv + jr)), r2 = st.rho * st.rho;
    for (let i = 0; i <= seg; i++) for (let j = j0; j <= j1; j++) {
      const q = i * n + j, b = q * 3, dx = base[b] - c.x, dy = base[b + 1] - c.y, dz = base[b + 2] - c.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < r2) { const f = Math.sqrt(1 - d2 / r2) * st.th; if (f > cov[q]) cov[q] = f; }
    }
  }
  function rawStamp(step, st) { step.stamps.push(st); drawStamp(st); covStamp(st); dirty.sauce = true; dirty.geo = true; }
  // one blob of sauce; near the rim it may start a drip that keeps running down the side
  function sauce(step, u, v, rho, preset) {
    rawStamp(step, { u, v, rho, col: preset.color, th: preset.thick });
    const ny = interp(P.ny, v);
    if (ny > 0.12 && ny < 0.975 && v > vRim && drips.length < 80 && Math.random() < preset.drip * 1.6 * (rho / 0.05) && !drips.some(d => Math.abs(((d.u - u + 1.5) % 1) - 0.5) < 0.014)) {
      const len = preset.dripLen * rnd(0.35, 1);
      drips.push({ step, u, v, vEnd: Math.max(0.015, vRim - len / P.len), spd: preset.dripSpeed * rnd(0.7, 1.3), rho: rho * 0.62, col: preset.color, th: preset.thick });
    }
  }
  function updateDrips(dt) {
    for (let k = drips.length - 1; k >= 0; k--) {
      const d = drips[k], left = d.v - d.vEnd;
      if (left <= 1e-4) { rawStamp(d.step, { u: d.u, v: d.vEnd, rho: d.rho * 1.25, col: d.col, th: d.th }); drips.splice(k, 1); continue; }   // the bead at the end
      d.v = Math.max(d.vEnd, d.v - d.spd / P.len * clamp(left * P.len / 0.04, 0.25, 1) * dt);
      rawStamp(d.step, { u: d.u, v: d.v, rho: d.rho * (0.85 + 0.15 * Math.random()), col: d.col, th: d.th });
    }
  }
  // powdered sugar: lots of tiny dots, gaussian around the sifter
  function dust(step, u, v, dt, sigma = 0.15, rate = 1800) {
    const cnt = Math.min(90, Math.round(rate * dt)); gctx.fillStyle = '#fffcf6';
    for (let k = 0; k < cnt; k++) {
      const vv = v + gauss() * sigma / P.len; if (vv < 0 || vv > 1) continue;
      const r = Math.max(0.02, interp(P.r, vv)), uu = (((u + gauss() * sigma / (TAU * r)) % 1) + 1) % 1, rad = rnd(0.0035, 0.008);
      const x = uu * SW, y = (1 - vv) * SH, rx = Math.max(0.6, Math.min(30, rad / (TAU * r) * SW)), ry = Math.max(0.6, rad / P.len * SH);
      step.dots.push(x, y, rx, ry); gctx.beginPath(); gctx.ellipse(x, y, rx, ry, 0, 0, TAU); gctx.fill();
    }
    dirty.sugar = true;
  }
  // undo: forget a step and repaint everything that is left, in order
  function dropStep(step) { for (let k = drips.length - 1; k >= 0; k--) if (drips[k].step === step) drips.splice(k, 1); }
  function rebuild(steps) {
    sctx.clearRect(0, 0, SW, SH); gctx.clearRect(0, 0, SW, SH); cov.fill(0); gctx.fillStyle = '#fffcf6';
    for (const s of steps) {
      for (const st of s.stamps) { drawStamp(st); covStamp(st); }
      for (let i = 0; i < s.dots.length; i += 4) { gctx.beginPath(); gctx.ellipse(s.dots[i], s.dots[i + 1], s.dots[i + 2], s.dots[i + 3], 0, 0, TAU); gctx.fill(); }
    }
    dirty.sauce = dirty.sugar = dirty.geo = true;
  }
  function update(force) {
    if (!force && !dirty.geo) return; dirty.geo = false;
    const a = geo.attributes.position.array;
    for (let q = 0, b = 0; q < count; q++, b += 3) { const t = cov[q] * thick; deform(base[b] + bn[b] * t, base[b + 1] + bn[b + 1] * t, base[b + 2] + bn[b + 2] * t, tB); a[b] = tB.x; a[b + 1] = tB.y; a[b + 2] = tB.z; }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); fixLatheNormals(geo, seg, n, pole0, pole1); geo.computeBoundingSphere();
  }
  function flush() { if (dirty.sauce) { sauceTex.needsUpdate = true; dirty.sauce = false; } if (dirty.sugar) { sugarTex.needsUpdate = true; dirty.sugar = false; } }
  return { mesh, sugarMesh, map, point, thickAt, sauce, dust, updateDrips, dropStep, rebuild, update, flush, drips, get busy() { return drips.length > 0; } };
}

// ---------- 4b. sauce presets: one drizzle tool, different settings ----------
// color: deep hex (renders lighter); thick: how much it stands up; width: line width; drip*: how it runs down the sides
const SAUCES = {
  maple:     { color: '#6e3208', thick: 0.9, width: 1.0, drip: 0.08, dripLen: 0.5, dripSpeed: 0.16, pitch: 650 },
  matcha:    { color: '#3e5a18', thick: 1.1, width: 1.1, drip: 0.05, dripLen: 0.35, dripSpeed: 0.11, pitch: 560 },
  berry:     { color: '#8e0c2a', thick: 1.0, width: 1.05, drip: 0.07, dripLen: 0.45, dripSpeed: 0.14, pitch: 620 },
  chocolate: { color: '#22100a', thick: 1.2, width: 1.1, drip: 0.05, dripLen: 0.4, dripSpeed: 0.1, pitch: 520 },
  honey:     { color: '#9a5208', thick: 0.8, width: 0.95, drip: 0.1, dripLen: 0.6, dripSpeed: 0.2, pitch: 700 },
  peanut:    { color: '#9a6430', thick: 1.6, width: 1.35, drip: 0.02, dripLen: 0.18, dripSpeed: 0.06, pitch: 440 },   // thick, tan: for the peanut toy
};

// ---------- 4c. models: toppings ----------
function roundedBox(sx, sy, sz, r, seg = 6) {
  let g = new THREE.BoxGeometry(1, 1, 1, seg, seg, seg); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
  const p = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3(), hx = sx / 2 - r, hy = sy / 2 - r, hz = sz / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i) * sx, p.getY(i) * sy, p.getZ(i) * sz); c.set(clamp(v.x, -hx, hx), clamp(v.y, -hy, hy), clamp(v.z, -hz, hz));
    const d = v.clone().sub(c); if (d.lengthSq() > 1e-12) v.copy(c).add(d.normalize().multiplyScalar(r)); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}
const MAT = {
  blue: new THREE.MeshPhysicalMaterial({ color: 0x1b1f3d, roughness: 0.42, sheen: 0.8, sheenColor: new THREE.Color(0x6f7fae), sheenRoughness: 0.5 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x15151c, roughness: 0.7 }),
  cherry: new THREE.MeshPhysicalMaterial({ color: 0x6e0410, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05 }),
  stem: new THREE.MeshStandardMaterial({ color: 0x5b5a22, roughness: 0.6 }),
  rasp: new THREE.MeshPhysicalMaterial({ color: 0x96142c, roughness: 0.35, sheen: 0.6, sheenColor: new THREE.Color(0xff9aa8), clearcoat: 0.4 }),
  raspCore: new THREE.MeshStandardMaterial({ color: 0x6a0c1e, roughness: 0.6 }),
  leaf: new THREE.MeshPhysicalMaterial({ color: 0x24521a, roughness: 0.42, sheen: 0.3, sheenColor: new THREE.Color(0x9fdc8a), side: THREE.DoubleSide }),
  calyx: new THREE.MeshStandardMaterial({ color: 0x2f5a1c, roughness: 0.6, side: THREE.DoubleSide }),
  cream: new THREE.MeshPhysicalMaterial({ color: 0xeee5d3, roughness: 0.62, sheen: 0.6, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.6 }),
  steel: new THREE.MeshPhysicalMaterial({ color: 0xc9cdd1, metalness: 1, roughness: 0.28 }),
  white: new THREE.MeshPhysicalMaterial({ color: 0xf2f0ea, roughness: 0.4, clearcoat: 0.4 }),
  kraft: new THREE.MeshStandardMaterial({ color: 0xb39a72, roughness: 0.9 }),
  wood: new THREE.MeshPhysicalMaterial({ color: 0x6e4222, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.4 }),
  brass: new THREE.MeshPhysicalMaterial({ color: 0xa07c34, metalness: 1, roughness: 0.32 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, clearcoat: 1, transparent: true, opacity: 0.22, depthWrite: false }),
};
const strawberryMap = (() => {
  const c = newCanvas(128, 64), x = c.getContext('2d'); x.fillStyle = '#8e0a18'; x.fillRect(0, 0, 128, 64);
  for (let r = 0; r < 9; r++) for (let k = 0; k < 14; k++) { x.fillStyle = '#d8b25a'; x.beginPath(); x.ellipse(k * 9.2 + (r % 2) * 4.6 + 2, r * 6.6 + 6, 1.1, 1.6, 0, 0, TAU); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
MAT.straw = new THREE.MeshPhysicalMaterial({ map: strawberryMap, roughness: 0.22, clearcoat: 0.9, clearcoatRoughness: 0.08 });
const GEO = {
  blue: (() => { const g = new THREE.SphereGeometry(0.06, 24, 16); g.scale(1, 0.86, 1); return g; })(),
  crown: new THREE.TorusGeometry(0.018, 0.007, 6, 14),
  cherry: new THREE.SphereGeometry(0.058, 26, 18),
  stem: new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.05, 0), new THREE.Vector3(0.015, 0.12, 0), new THREE.Vector3(0.05, 0.16, 0)), 12, 0.0045, 5),
  drupe: new THREE.SphereGeometry(0.017, 10, 8),
  raspCore: new THREE.SphereGeometry(0.042, 14, 10),
  straw: (() => {
    const pts = [new THREE.Vector2(0, 0)];
    for (let k = 1; k <= 18; k++) { const t = k / 18; pts.push(new THREE.Vector2(0.068 * Math.sin(Math.min(1, t / 0.72) * Math.PI / 2) * (t > 0.72 ? 1 - (t - 0.72) * 1.1 : 1), 0.14 * t)); }
    pts.push(new THREE.Vector2(0, 0.14)); return new THREE.LatheGeometry(pts, 28);
  })(),
  sepal: (() => { const g = new THREE.ConeGeometry(0.016, 0.065, 4); g.scale(1, 1, 0.3); return g; })(),
  cream: (() => {   // a piped star-tip dollop: ridged, twisted, with a soft point
    const pts = [new THREE.Vector2(0.0005, 0)];
    for (let k = 0; k <= 18; k++) { const t = k / 18; pts.push(new THREE.Vector2(Math.max(0.0005, 0.125 * Math.pow(1 - t, 0.85) * (1 + 0.22 * Math.sin(t * Math.PI))), 0.17 * t)); }
    let g = new THREE.LatheGeometry(pts, 64); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-5);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ph = Math.atan2(x, z), t = y / 0.17, f = 0.9 + 0.2 * Math.pow(Math.abs(Math.cos(4 * ph + t * 5)), 2); p.setX(i, x * f); p.setZ(i, z * f); }
    g.computeVertexNormals(); return g;
  })(),
  leaf: (() => {
    const len = 0.13, wid = 0.05, s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(len * 0.4, wid, len, 0); s.quadraticCurveTo(len * 0.4, -wid, 0, 0);
    const g = new THREE.ShapeGeometry(s, 10), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, y * y * 9 + (x / len) ** 2 * 0.025 + Math.sin(x * 160) * 0.0012); }   // cupped, tip lifting, faint crinkle
    g.computeVertexNormals(); return g;
  })(),
  sprinkle: (() => { const g = new THREE.CapsuleGeometry(0.0095, 0.042, 3, 6); g.rotateZ(Math.PI / 2); return g; })(),
};
const shadeAll = o => { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
// every topping: origin where it touches the surface, sitting upright; .userData.lift = how far its origin sits above the surface
const TOPPINGS = {
  blueberry() { const g = new THREE.Group(), b = new THREE.Mesh(GEO.blue, MAT.blue); g.add(b); const c = new THREE.Mesh(GEO.crown, MAT.dark); c.rotation.x = Math.PI / 2; c.position.y = 0.05; g.add(c); g.userData = { lift: 0.05, sound: 'berry' }; return g; },
  cherry() { const g = new THREE.Group(); g.add(new THREE.Mesh(GEO.cherry, MAT.cherry)); const s = new THREE.Mesh(GEO.stem, MAT.stem); s.rotation.y = Math.random() * TAU; g.add(s); g.userData = { lift: 0.054, sound: 'berry' }; return g; },
  raspberry() {
    const g = new THREE.Group(); g.add(new THREE.Mesh(GEO.raspCore, MAT.raspCore)); const N = 34;
    for (let i = 0; i < N; i++) { const y = 1 - (i + 0.5) / N * 1.7, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996; const m = new THREE.Mesh(GEO.drupe, MAT.rasp); m.position.set(Math.cos(a) * r * 0.045, y * 0.052, Math.sin(a) * r * 0.045); g.add(m); }
    g.userData = { lift: 0.046, sound: 'berry' }; return g;
  },
  strawberry() {
    const g = new THREE.Group(), inner = new THREE.Group(); inner.add(new THREE.Mesh(GEO.straw, MAT.straw));
    for (let k = 0; k < 5; k++) { const s = new THREE.Mesh(GEO.sepal, MAT.calyx), h = new THREE.Group(); s.rotation.x = Math.PI / 2 + 0.25; s.position.z = 0.03; h.add(s); h.rotation.y = k * TAU / 5; h.position.y = 0.14; inner.add(h); }
    inner.rotation.z = Math.PI / 2; inner.position.x = 0.07; g.add(inner); g.userData = { lift: 0.062, sound: 'berry' }; return g;   // lying on its side
  },
  mint() {
    const g = new THREE.Group(), inner = new THREE.Group(); inner.scale.setScalar(1.35); g.add(inner);
    for (let k = 0; k < 3; k++) { const l = new THREE.Mesh(GEO.leaf, MAT.leaf), h = new THREE.Group(); l.rotation.x = -Math.PI / 2; h.add(l); h.rotation.y = k * 2.2 + rnd(-0.2, 0.2); h.rotation.z = 0.25; inner.add(h); }
    g.userData = { lift: 0.012, sound: 'leaf' }; return g;
  },
  cream() { const m = new THREE.Mesh(GEO.cream, MAT.cream); const g = new THREE.Group(); g.add(m); g.userData = { lift: 0, sound: 'cream' }; return g; },
};

// ---------- 4d. models: the tools on the wheel. Working end at the origin, pointing down; .userData.top = where the string ties on ----------
function makeBottle(preset) {   // a squeeze bottle held nozzle-down: tapered white nozzle, ribbed cap, round-shouldered body, kraft label
  const g = new THREE.Group(), tint = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(preset.color), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 });
  const lathe = (pts, seg = 32) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  const noz = new THREE.Mesh(lathe([[0, 0], [0.007, 0.002], [0.012, 0.03], [0.02, 0.075], [0.03, 0.09], [0, 0.09]]), MAT.white); g.add(noz);
  const capGeo = lathe([[0, 0.088], [0.048, 0.09], [0.05, 0.1], [0.05, 0.15], [0.046, 0.152], [0, 0.152]], 40);
  { const q = capGeo.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i), y = q.getY(i), r = Math.hypot(x, z); if (r > 0.047 && y > 0.095 && y < 0.148) { const f = 1 + 0.035 * Math.cos(Math.atan2(x, z) * 20); q.setX(i, x * f); q.setZ(i, z * f); } } capGeo.computeVertexNormals(); }   // grip ribs
  const cap = new THREE.Mesh(capGeo, MAT.white); g.add(cap);
  const prof = [[0.04, 0.15]]; for (let k = 1; k <= 8; k++) { const a = k / 8 * Math.PI / 2; prof.push([0.04 + 0.058 * Math.sin(a), 0.15 + 0.07 * (1 - Math.cos(a))]); }
  prof.push([0.098, 0.4], [0.098, 0.52]); for (let k = 1; k <= 8; k++) { const a = k / 8 * Math.PI / 2; prof.push([0.098 - 0.03 * (1 - Math.cos(a)) - 0.0 , 0.52 + 0.07 * Math.sin(a)]); } prof.push([0.05, 0.6], [0, 0.6]);
  const body = new THREE.Mesh(lathe(prof, 40), tint); g.add(body);
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.15, 40, 1, true), MAT.kraft); label.position.y = 0.36; g.add(label);
  g.userData = { top: 0.6, tint }; return g;
}
function makePipingBag() {
  const g = new THREE.Group();
  const tipGeo = new THREE.ConeGeometry(0.032, 0.075, 16, 1, true); { const p = tipGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = Math.round(Math.atan2(x, z) / (TAU / 16)); if (k % 2) { p.setX(i, x * 0.74); p.setZ(i, z * 0.74); } } tipGeo.computeVertexNormals(); }   // metal star tip
  const tip = new THREE.Mesh(tipGeo, new THREE.MeshPhysicalMaterial({ color: 0xc9cdd1, metalness: 1, roughness: 0.25, side: THREE.DoubleSide })); tip.rotation.x = Math.PI; tip.position.y = 0.037; g.add(tip);
  const pts = [[0.026, 0.06], [0.06, 0.15], [0.1, 0.3], [0.12, 0.42], [0.1, 0.48], [0.05, 0.51], [0.018, 0.53]].map(([r, y]) => new THREE.Vector2(r, y));
  const bag = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), new THREE.MeshPhysicalMaterial({ color: 0xf1ece2, roughness: 0.35, clearcoat: 0.6, transparent: true, opacity: 0.9, side: THREE.DoubleSide })); g.add(bag);
  const inside = new THREE.Mesh(new THREE.LatheGeometry(pts.slice(0, 4).map(v => new THREE.Vector2(v.x * 0.86, v.y)), 24), MAT.cream); g.add(inside);
  const knot = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.008, 6, 14), MAT.white); knot.position.y = 0.54; g.add(knot);
  g.userData = { top: 0.56 }; return g;
}
// tongs: steel jaws below, wooden handles above. Each side swings from the hinge at the top (.userData.jaws) so they can open and let go
function makeTongs() {
  const g = new THREE.Group(), jaws = [];
  for (const sx of [-1, 1]) {
    const side = new THREE.Group(); side.position.y = 0.54; g.add(side);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.27, 0.028), MAT.steel); arm.position.set(sx * 0.0314, 0.155 - 0.54, 0); arm.rotation.z = sx * 0.064; side.add(arm);
    const grip = new THREE.Mesh(roundedBox(0.03, 0.24, 0.04, 0.012, 4), MAT.wood); grip.position.set(sx * 0.016, 0.41 - 0.54, 0); grip.rotation.z = sx * 0.064; side.add(grip);
    const pad = new THREE.Mesh(roundedBox(0.014, 0.055, 0.05, 0.005, 3), MAT.steel); pad.position.set(sx * 0.07, 0.04 - 0.54, 0); side.add(pad);
    jaws.push({ side, sx, open: 0.09 });
  }
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 8, 18), MAT.steel); loop.position.y = 0.54; g.add(loop);
  const slot = new THREE.Group(); slot.position.y = 0.035; g.add(slot);
  g.userData = { top: 0.57, slot, jaws }; return g;
}
// plating tweezers holding a mint sprig: two long brushed-steel blades joined at the top, fine tips
function makeTweezers() {
  const g = new THREE.Group(), jaws = [];
  const steel = new THREE.MeshPhysicalMaterial({ color: 0xd4d7da, metalness: 1, roughness: 0.22, clearcoat: 0.3 });
  for (const sx of [-1, 1]) {
    const side = new THREE.Group(); side.position.y = 0.5; g.add(side);
    const blade = new THREE.Mesh(roundedBox(0.012, 0.46, 0.03, 0.004, 3), steel); blade.position.set(sx * 0.019, -0.24, 0); blade.rotation.z = -sx * 0.05; side.add(blade);
    const tip = new THREE.Mesh(roundedBox(0.008, 0.06, 0.02, 0.003, 2), steel); tip.position.set(sx * 0.0065, -0.48, 0); side.add(tip);
    for (let k = 0; k < 7; k++) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.004, 0.032), MAT.dark); r.position.set(sx * (0.026 - k * 0.0006), -0.12 - k * 0.012, 0); side.add(r); }   // grip ridges
    jaws.push({ side, sx, open: 0.07 });
  }
  const joint = new THREE.Mesh(roundedBox(0.06, 0.045, 0.032, 0.01, 3), steel); joint.position.y = 0.5; g.add(joint);
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 8, 16), steel); loop.position.y = 0.535; g.add(loop);
  const slot = new THREE.Group(); slot.position.y = 0.01; g.add(slot);
  g.userData = { top: 0.56, slot, jaws }; return g;
}
function makeShaker(palette) {
  const g = new THREE.Group();
  const holes = newCanvas(128, 128), hx = holes.getContext('2d'); hx.fillStyle = '#c9cdd1'; hx.fillRect(0, 0, 128, 128); hx.fillStyle = '#2a2a2e';
  for (let r = 0; r < 4; r++) for (let k = 0; k < 6 + r * 6; k++) { const a = k / (6 + r * 6) * TAU, rr = 12 + r * 13; hx.beginPath(); hx.arc(64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr, 3, 0, TAU); hx.fill(); }
  const holeTex = new THREE.CanvasTexture(holes); holeTex.colorSpace = THREE.SRGBColorSpace;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.077, 0.077, 0.055, 28), [MAT.steel, MAT.steel, new THREE.MeshPhysicalMaterial({ map: holeTex, metalness: 0.9, roughness: 0.3 })]); lid.position.y = 0.0275; g.add(lid);
  const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.22, 28, 1, true), MAT.glass); jar.position.y = 0.165; jar.renderOrder = 2; g.add(jar);
  const inside = new THREE.InstancedMesh(GEO.sprinkle, new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.6 }), 150), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < 150; i++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 0.058; m4.compose(new THREE.Vector3(Math.cos(a) * r, 0.065 + Math.pow(Math.random(), 1.4) * 0.15, Math.sin(a) * r), q.setFromEuler(e.set(Math.random() * 6, Math.random() * 6, Math.random() * 6)), new THREE.Vector3(1, 1, 1)); inside.setMatrixAt(i, m4); inside.setColorAt(i, new THREE.Color(palette[i % palette.length])); }
  g.add(inside);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.02, 28), MAT.white); base.position.y = 0.285; g.add(base);
  g.userData = { top: 0.3 }; return g;
}
const meshTex = (() => {
  const c = newCanvas(256, 256), x = c.getContext('2d'); x.fillStyle = '#d9dcdf'; x.fillRect(0, 0, 256, 256); x.strokeStyle = 'rgba(96,100,106,1)'; x.lineWidth = 1.6;
  for (let i = 0; i <= 256; i += 7) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.moveTo(0, i); x.lineTo(256, i); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2); return t;
})();
function makeSifter() {
  const g = new THREE.Group();
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 32, 12, 0, TAU, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ map: meshTex, color: 0xc4c8cc, metalness: 0.55, roughness: 0.45, transparent: true, opacity: 0.82, depthWrite: false, side: THREE.DoubleSide }));   // fine steel mesh, see-through
  bowl.scale.y = 0.62; bowl.position.y = 0.1; g.add(bowl);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 10, 48), MAT.steel); rim.rotation.x = Math.PI / 2; rim.position.y = 0.1; g.add(rim);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.32, 10), MAT.steel); handle.rotation.z = Math.PI / 2 - 0.12; handle.position.set(0.32, 0.12, 0); g.add(handle);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.006, 6, 12), MAT.steel); hook.position.set(-0.175, 0.1, 0); g.add(hook);
  g.userData = { top: 0.12 }; return g;
}

// ---------- 4e. decorator: placed items, sprinkles, and the undo history ----------
// host: { parent, deform(x,y,z,out), tilt(y, quat), shell, onLand(item), onChange() }
function createDecorator(host) {
  const items = [], history = []; let open = null;
  const newStep = kind => ({ kind, items: [], stamps: [], dots: [], sprinkles: [] });
  function begin(kind) { open = newStep(kind); return open; }
  function commit(step) {
    if (!step) return; if (step === open) open = null;
    if (step.items.length || step.stamps.length || step.dots.length || step.sprinkles.length) { history.push(step); host.onChange(); }
  }
  const tq = new THREE.Quaternion(), tp = new THREE.Vector3();
  // obj: from TOPPINGS. at: { pos (local, on the surface), n (surface normal) }. fall: drop height above the spot
  function place(obj, at, { fall = 0, table = false, scale = 1, step = open } = {}) {
    const it = { obj, base: at.pos.clone(), n: at.n.clone(), lift: obj.userData.lift || 0, sound: obj.userData.sound, table, off: fall, vOff: 0, state: fall > 0 ? 'fall' : 'rest', scale, landed: fall <= 0 };
    it.q0 = new THREE.Quaternion().setFromUnitVectors(UPV, it.n).multiply(new THREE.Quaternion().setFromAxisAngle(UPV, Math.random() * TAU));
    shadeAll(obj); host.parent.add(obj); items.push(it); if (step) step.items.push(it); position(it); return it;
  }
  function position(it) {
    if (it.table) tp.copy(it.base); else host.deform(it.base.x, it.base.y, it.base.z, tp);
    it.obj.position.copy(tp).addScaledVector(it.n, it.lift * it.scale).addScaledVector(UPV, it.off);
    if (it.table) it.obj.quaternion.copy(it.q0); else it.obj.quaternion.copy(host.tilt(it.base.y, tq)).multiply(it.q0);
    it.obj.scale.setScalar(Math.max(1e-3, it.scale));
  }
  // sprinkles: one instanced batch
  const SPR_MAX = 1600, spr = [];
  const sprIM = new THREE.InstancedMesh(GEO.sprinkle, new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.6 }), SPR_MAX);
  sprIM.count = 0; sprIM.castShadow = true; sprIM.receiveShadow = true; sprIM.frustumCulled = false; host.parent.add(sprIM);
  let sprColorsDirty = false;
  function sprinkle(at, color, fall = 0.4, step = open) {
    if (spr.length >= SPR_MAX) return null;
    const s = { base: at.pos.clone(), n: at.n.clone(), q: new THREE.Quaternion().setFromUnitVectors(UPV, at.n).multiply(new THREE.Quaternion().setFromAxisAngle(UPV, Math.random() * TAU)), off: fall, vOff: 0, col: new THREE.Color(color), k: 1, undoT: -1 };
    spr.push(s); if (step) step.sprinkles.push(s); sprColorsDirty = true; return s;
  }
  const sM = new THREE.Matrix4(), sS = new THREE.Vector3();
  function undo() {
    const s = history.pop(); if (!s) return false;
    host.onChange(); SFX.undo();
    for (const it of s.items) { it.state = 'undo'; it.t = 0; it.off0 = it.off; it.obj.traverse(m => { if (m.isMesh) { m.material = Array.isArray(m.material) ? m.material.map(x => x.clone()) : m.material.clone(); [].concat(m.material).forEach(x => { x.transparent = true; }); m.castShadow = false; } }); }
    for (const p of s.sprinkles) p.undoT = 0;
    if (s.stamps.length || s.dots.length) { host.shell.dropStep(s); host.shell.rebuild(open ? [...history, open] : history); }
    return true;
  }
  function clear() {
    for (const it of items) it.obj.removeFromParent(); items.length = 0; spr.length = 0; history.length = 0; open = null;
    host.shell.drips.length = 0; host.shell.rebuild([]); sprColorsDirty = true; host.onChange();
  }
  function update(dt) {
    for (let k = items.length - 1; k >= 0; k--) {
      const it = items[k];
      if (it.state === 'fall') {
        it.vOff -= 7.5 * dt; it.off += it.vOff * dt;
        if (it.off <= 0) {
          if (!it.landed) { it.landed = true; if (it.sound && SFX[it.sound]) SFX[it.sound](); host.onLand(it); }
          if (it.vOff < -1.1 && !it.bounced) { it.bounced = true; it.vOff = -it.vOff * 0.22; it.off = 0; } else { it.off = 0; it.state = 'rest'; }
        }
      } else if (it.state === 'undo') {
        it.t += dt; const f = Math.min(1, it.t / 0.2);
        it.off = it.off0 + 0.22 * f * (2 - f);
        it.obj.traverse(m => { if (m.isMesh) [].concat(m.material).forEach(x => { x.opacity = 1 - f; }); });
        if (f >= 1) { it.obj.removeFromParent(); it.obj.traverse(m => { if (m.isMesh) [].concat(m.material).forEach(x => x.dispose()); }); items.splice(k, 1); continue; }
      }
      position(it);
    }
    let removed = false;
    for (let i = 0; i < spr.length; i++) {
      const s = spr[i];
      if (s.undoT >= 0) { s.undoT += dt; s.off += 1.2 * dt; s.k = Math.max(0, 1 - s.undoT / 0.2); if (s.undoT >= 0.2) removed = true; }
      else if (s.off > 0) { s.vOff -= 7.5 * dt; s.off = Math.max(0, s.off + s.vOff * dt); }
      host.deform(s.base.x, s.base.y, s.base.z, tp); tp.addScaledVector(s.n, 0.009).addScaledVector(UPV, s.off);
      sM.compose(tp, tq.copy(host.tilt(s.base.y, tq)).multiply(s.q), sS.setScalar(Math.max(1e-3, s.k))); sprIM.setMatrixAt(i, sM);
    }
    if (removed) { for (let i = spr.length - 1; i >= 0; i--) if (spr[i].undoT >= 0.2) spr.splice(i, 1); sprColorsDirty = true; }
    if (sprColorsDirty) { for (let i = 0; i < spr.length; i++) sprIM.setColorAt(i, spr[i].col); if (sprIM.instanceColor) sprIM.instanceColor.needsUpdate = true; sprColorsDirty = false; }
    sprIM.count = spr.length; sprIM.instanceMatrix.needsUpdate = true;
  }
  return { begin, commit, place, sprinkle, undo, clear, update, items, history, get canUndo() { return history.length > 0; }, get openStep() { return open; }, get sprinkleCount() { return spr.length; } };
}

// ---------- 4f. the tool wheel: a big wooden turntable of which only a thin arc peeks down from the top edge ----------
// It hangs in front of the camera (a child of it), so it stays put when the view turns, and the scene's own lights light it.
// The tools sit tucked behind its rim (only their lower half peeks out); the active one drops out on a string (see 4g).
// tools: [{ id, make(), instances: [] }]. Swipe the strip to turn it a slot, or tap a tool / tap left or right to step.
function woodDisc() {
  const c = newCanvas(512, 512), x = c.getContext('2d');
  x.fillStyle = '#6a4021'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 240; i++) {   // long grain
    const y0 = Math.random() * 512, amp = rnd(2, 9), f = rnd(0.004, 0.012), ph = Math.random() * 6;
    x.strokeStyle = Math.random() < 0.55 ? `rgba(52,28,12,${rnd(0.15, 0.35)})` : `rgba(150,100,58,${rnd(0.1, 0.22)})`; x.lineWidth = rnd(0.6, 2.6);
    x.beginPath(); for (let px = 0; px <= 512; px += 8) { const y = y0 + Math.sin(px * f + ph) * amp; px ? x.lineTo(px, y) : x.moveTo(px, y); } x.stroke();
  }
  for (let k = 0; k < 3; k++) { const kx = rnd(80, 430), ky = rnd(80, 430); for (let r = 14; r > 2; r -= 3) { x.strokeStyle = 'rgba(45,24,10,.35)'; x.lineWidth = 1.4; x.beginPath(); x.ellipse(kx, ky, r * 1.8, r, 0, 0, TAU); x.stroke(); } }   // knots
  const g = x.createRadialGradient(256, 256, 170, 256, 256, 256); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(30,16,6,.35)'); x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { face: new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.35 }), side: new THREE.MeshPhysicalMaterial({ color: 0x4e2e16, roughness: 0.55, clearcoat: 0.3 }) };
}
function createToolWheel(tools, { camera, onSelect, hiddenness }) {
  const root = new THREE.Group(); camera.add(root);
  const tilt = new THREE.Group(); root.add(tilt);             // pivot at the disc centre (far above the screen), bottom edge tipped toward us
  const spin = new THREE.Group(); tilt.add(spin);             // turns with the wheel (grain + rim studs)
  const wood = woodDisc();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 200, 1), [wood.side, wood.face, wood.side]); disc.rotation.x = Math.PI / 2; spin.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.01, 12, 260), MAT.brass); tilt.add(ring);
  const studs = []; for (let k = 0; k < 72; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), MAT.brass); m.userData.a = k / 72 * TAU; spin.add(m); studs.push(m); }
  const slots = tools.map((t, i) => {
    const holder = new THREE.Group(), turn = new THREE.Group(), model = t.make(); t.instances.push(model);
    const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    model.position.sub(ctr); turn.add(model); holder.add(turn); holder.userData.fit = 1 / Math.max(size.x, size.y, size.z); holder.rotation.x = 0.25; tilt.add(holder);
    return { holder, turn, i };
  });
  const n = tools.length, D = 3.2;
  let W = 1, H = 1, px = 0.01, R = 480, stripY = 80, itemPx = 46, th = 0.05, SLOT = 0.16;
  let pos = 0, target = 0, drag = null, lastTick = 0, active = 0, shown = 1, shownTarget = 1;
  function layout(w, h, safeTop) {
    W = w; H = h; px = 2 * D * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / h;
    R = Math.max(w * 1.35, 470); stripY = safeTop + 84; itemPx = clamp(w * 0.15, 48, 62); SLOT = clamp(w * 0.22, 70, 100) / R;
    const cyPx = stripY - R; th = 18 * px;
    tilt.position.set(0, (h / 2 - cyPx) * px, 0); tilt.rotation.x = -0.06;
    disc.scale.set(R * px, th, R * px); disc.position.z = -th / 2;
    ring.scale.setScalar(R * px); ring.position.z = 0.002;
    for (const m of studs) { m.position.set(Math.sin(m.userData.a) * (R - 9) * px, -Math.cos(m.userData.a) * (R - 9) * px, 0.002); m.scale.setScalar(2.2 * px); }
  }
  const wrapD = d => { d = ((d % n) + n) % n; return d > n / 2 ? d - n : d; };
  const wp = new THREE.Vector3();
  function slotScreen(s) { s.holder.getWorldPosition(wp).project(camera); return [(wp.x + 1) / 2 * W, (1 - wp.y) / 2 * H]; }
  function hits(x, y) { return shown > 0.9 && y < stripY + itemPx * 0.55 + 10; }
  function select(to) { target = to; const a = ((Math.round(to) % n) + n) % n; if (a !== active) { active = a; onSelect(a); } }
  function down(e) { if (!hits(e.clientX, e.clientY)) return false; drag = { x0: e.clientX, y0: e.clientY, p0: pos, id: e.pointerId }; return true; }
  function move(e) { if (!drag || drag.id !== e.pointerId) return false; pos = drag.p0 - (e.clientX - drag.x0) / (R * SLOT); return true; }
  function up(e) {
    if (!drag || drag.id !== e.pointerId) return false;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0, p0 = Math.round(drag.p0);
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {   // tap: a peeking tool brings it down; anywhere else steps one way
      root.updateWorldMatrix(true, true);
      let best = null, bd = 44 * 44; for (const s of slots) { if (s.i === active) continue; const [x, y] = slotScreen(s), d = (x - e.clientX) ** 2 + (y - e.clientY) ** 2; if (d < bd) { bd = d; best = s.i; } }
      select(best != null ? p0 + wrapD(best - p0) : p0 + (e.clientX > W / 2 ? 1 : -1));
    } else {
      let steps = Math.round(-dx / (R * SLOT)); if (steps === 0 && Math.abs(dx) > 18) steps = dx < 0 ? 1 : -1;
      select(p0 + steps);
    }
    drag = null; return true;
  }
  function frame(dt, t) {
    if (!drag) pos += (target - pos) * Math.min(1, 13 * dt);
    const r = Math.round(pos); if (r !== lastTick) { lastTick = r; SFX.tick(); }   // soft detent
    shown += (shownTarget - shown) * Math.min(1, 7 * dt);
    root.position.set(0, (1 - shown) * (stripY + 90) * px, -D);                    // Done lifts the whole wheel out of view
    root.visible = shown > 0.01;
    spin.rotation.z = -pos * SLOT;
    for (const s of slots) {
      const d = wrapD(s.i - pos), a = d * SLOT, Rp = R + itemPx * 0.04, x = Rp * Math.sin(a) * px, y = -Rp * Math.cos(a) * px;
      const hide = Math.max(0, 1 - Math.abs(d) * 1.6) * hiddenness(s.i);   // the one hanging below is not also on the rim
      s.holder.position.set(x, y, -th - itemPx * px * 0.62); s.holder.scale.setScalar(Math.max(1e-3, itemPx * px * s.holder.userData.fit * (1 - hide)));
      s.turn.rotation.y = t * 0.5 + s.i * 0.9;
    }
  }
  return { layout, down, move, up, frame, select, show(v) { shownTarget = v ? 1 : 0; if (!v) drag = null; }, get active() { return active; }, get pos() { return pos; }, get shown() { return shown; }, get stripY() { return stripY; } };
}

// ---------- 4g. the hanging tool: drops out from behind the wheel on a string, flies over the tapped spot, does one thing, flies back ----------
// It lives in camera space at RIG_D: behind the wheel (so it can tuck in behind it) and far in front of the toy (so the toy never hides it).
// Its working end (the model's origin) is put on screen right above the tapped spot.
const RIG_D = 3.9;
const pxAt = d => 2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / innerHeight;
function createRig(tool) {
  const pivot = new THREE.Group(), obj = tool.make(); tool.instances.push(obj);
  const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3());
  pivot.add(obj); pivot.visible = false; camera.add(pivot);
  const line = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x4a3c30, roughness: 0.6 }));
  line.visible = false; camera.add(line);
  return { tool, pivot, obj, line, top: obj.userData.top || box.max.y, fit: 1 / Math.max(size.x, size.y, size.z), s: 1, drop: 0, sx: innerWidth / 2, sy: 0, swing: 0, state: 'hang', t: 0, job: null, queue: [], from: [0, 0], shakeX: 0, shakeY: 0 };
}
const easeBack = t => { const c1 = 1.3, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; };
const easeIO = t => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;

// ======================================================================================
// 5. this toy
// ======================================================================================
const SPRINKLE_PALETTE = ['#d8457a', '#e0b020', '#3d7fd0', '#4fa860', '#f2efe8', '#e0702a', '#9a5cc8'];
// data-driven tool list: other toys can pass their own (peanut: { kind: 'sauce', preset: SAUCES.peanut }, xmas: a sparkle shaker palette)
// size: how big it hangs (1 = about a sixth of the screen height). hover: how high above the spot its working end stops
const TOOLS = [
  { id: 'sauce',  kind: 'sauce',  name: 'Sauce',     hint: 'tap to drizzle',      size: 1,    hover: 0.42, preset: SAUCES.maple, make() { return makeBottle(this.preset); } },
  { id: 'cream',  kind: 'pipe',   name: 'Cream',     hint: 'tap to pipe',         size: 1,    hover: 0.04, make: makePipingBag },
  { id: 'berry',  kind: 'drop',   name: 'Berries',   hint: 'tap to drop a berry', size: 1,    hover: 0.36, make: makeTongs, cycle: FLAVORS.plain.fruits, next: 0 },
  { id: 'mint',   kind: 'drop',   name: 'Mint',      hint: 'tap to add a leaf',   size: 0.95, hover: 0.3,  make: makeTweezers, cycle: ['mint'], next: 0 },
  { id: 'shaker', kind: 'shaker', name: 'Sprinkles', hint: 'tap to shake',        size: 0.8,  hover: 0.42, palette: SPRINKLE_PALETTE, make() { return makeShaker(this.palette); } },
  { id: 'sifter', kind: 'sifter', name: 'Sugar',     hint: 'tap to dust',         size: 1.05, hover: 0.48, make: makeSifter },
];
for (const t of TOOLS) t.instances = [];
// play mode (after Done): no tool, pressing the pancake squishes it
const HAND = { id: 'hand', kind: 'hand', name: 'Squish', hint: 'press and hold' };
let mode = 'decorate';

// the painted skin over the top pancake (sauce + sugar), and the decorator that owns undo
const topPath = densePath(TOPL.R, TOPL.h, TOPL.dome).filter(([, y]) => y >= TOPL.h * 0.16);
const shell = createPaintShell({ parent: group, path: topPath, offset: new THREE.Vector3(TOPL.ox, TOPL.y0, TOPL.oz), deform });
const undoBtn = document.getElementById('undo');
const decor = createDecorator({
  parent: group, deform, tilt: tiltAt, shell,
  onLand: () => { J.sqV += 0.22; },
  onChange: () => { undoBtn.disabled = !decor.canUndo; },
});
undoBtn.onclick = e => { e.stopPropagation(); initAudio(); decor.undo(); };

// where something lands for a local point on the stack: on the top pancake (over the sauce), or null on the lower sides
function surfaceAt(p) {
  const m = shell.map(p); if (m.d > 0.16) return null;
  const n = new THREE.Vector3(), pos = shell.point(m.u, m.v, new THREE.Vector3(), n);
  pos.addScaledVector(n, shell.thickAt(m.u, m.v)); return { pos, n, u: m.u, v: m.v };
}
// a tap anywhere on the stack: the spot on top, straight above it if the finger hit the lower sides
function topFor(p) {
  const at = surfaceAt(p); if (at) return at;
  const r = Math.hypot(p.x, p.z), k = r > 0.84 ? 0.84 / r : 1;
  return surfaceAt(new THREE.Vector3(p.x * k, TOPY, p.z * k));
}

// tongs and tweezers show the fruit or leaf they'll drop next
function refreshTongs(tool) {
  const kind = tool.cycle[tool.next % tool.cycle.length];
  for (const inst of tool.instances) {
    const slot = inst.userData.slot; if (!slot) continue; slot.clear();
    const f = TOPPINGS[kind](); f.position.y = -(f.userData.lift || 0) * 0.3; if (kind === 'mint') { f.rotation.x = 1.1; f.position.y = -0.03; }   // the leaves turned toward us
    slot.add(f);
  }
}
function setSaucePreset(p) { const t = TOOLS.find(x => x.kind === 'sauce'); t.preset = p; for (const inst of t.instances) if (inst.userData.tint) inst.userData.tint.color.set(p.color); stream.material.color.set(p.color); }

// ---------- hanging rigs + effects ----------
const rigs = TOOLS.map(createRig);
for (const r of rigs) r.obj.userData.isRig = true;
const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.015, 1, 10, 1, true).translate(0, -0.5, 0), new THREE.MeshPhysicalMaterial({ color: SAUCES.maple.color, roughness: 0.18, clearcoat: 1 }));
stream.visible = false; scene.add(stream);
const SUGAR_N = 360, sugarPos = new Float32Array(SUGAR_N * 3), sugarVel = new Float32Array(SUGAR_N), sugarLand = new Float32Array(SUGAR_N);
for (let i = 0; i < SUGAR_N; i++) sugarPos[i * 3 + 1] = -99;
const sugarGeo = new THREE.BufferGeometry(); sugarGeo.setAttribute('position', new THREE.BufferAttribute(sugarPos, 3));
const dotTex = (() => { const c = newCanvas(32, 32), x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
const sugarPts = new THREE.Points(sugarGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.022, map: dotTex, transparent: true, opacity: 0.9, depthWrite: false }));
sugarPts.frustumCulled = false; scene.add(sugarPts);
let sugarNext = 0;

// ---------- camera ----------
const safeEl = document.getElementById('safe');
const wheel = createToolWheel(TOOLS, { camera, onSelect: i => onTool(i), hiddenness: i => rigs[i].drop });
let dTop = 6.5;   // camera depth of the pancake top: the fruit in the tongs is scaled to match what lands
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  fitToy(camera, innerWidth, innerHeight, group, { scale: 0.86 });   // 12-10 17:46 she: the souffle is too small (was 1.14)   // 12-10 14:1x one framing rule for all toys (was: aim a little higher than the squishies: the bottom is clear now, the wheel is at the top
  camera.updateMatrixWorld(true);
  dTop = new THREE.Vector3(0, TOPY, 0).sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3()));
  wheel.layout(innerWidth, innerHeight, parseFloat(getComputedStyle(safeEl).paddingTop) || 0);
}
addEventListener('resize', resize); resize();
group.rotation.y = -0.3;
// drag on empty space (or drag across the stack) = walk around the table: toy, table, props and the light all turn together
const turnBase = group.rotation.y, key0 = key.position.clone();
function orbit(a) {
  setTurn(a); group.rotation.y = turnBase + a;
  key.position.copy(key0).applyAxisAngle(UPV, a);
  if (scene.environmentRotation) scene.environmentRotation.y = a;
}

// ---------- screen helpers ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -FLOOR);
function setRay(x, y) { ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); }
function hitAt(x, y) { setRay(x, y); const h = ray.intersectObject(aim, false)[0]; if (!h) return null; return { p: group.worldToLocal(h.point.clone()), n: h.face.normal.clone() }; }
function groundAt(x, y) { setRay(x, y); const w = new THREE.Vector3(); if (!ray.ray.intersectPlane(groundPlane, w)) return null; const p = group.worldToLocal(w.clone()); if (Math.hypot(p.x, p.z) > 3) return null; return p; }
const sv = new THREE.Vector3(), hv = new THREE.Vector3(), tv3 = new THREE.Vector3();
function screenOf(world) { sv.copy(world).project(camera); return [(sv.x + 1) / 2 * innerWidth, (1 - sv.y) / 2 * innerHeight]; }
// world position of a local spot, following the soft body (table spots don't move)
function worldOf(p, onTable, out) { return group.localToWorld(onTable ? out.copy(p) : deform(p.x, p.y, p.z, out)); }
// how high above a spot something must start so that on screen it starts at height sy (used to hand a falling thing over from the tool)
function heightFor(p, sy, onTable = false) {
  const w = worldOf(p, onTable, new THREE.Vector3()); let lo = 0, hi = 5;
  for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (screenOf(hv.copy(w).addScaledVector(UPV, m))[1] > sy) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

// ---------- what one tap does with each tool ----------
const pV = new THREE.Vector3();
function paintSauce(pr) {   // one stretch of drizzle from where the last stamp was to pr.p
  const pre = pr.tool.preset, m = shell.map(pr.p);
  if (m.d > 0.18) { pr.last = null; return; }
  const now = clock(), speed = pr.last ? shell.point(m.u, m.v, pV).distanceTo(shell.point(pr.last.u, pr.last.v)) / Math.max(0.016, (now - pr.last.t) / 1000) : 0;
  const rho = clamp(0.072 - speed * 0.012, 0.042, 0.072) * pre.width;
  if (!pr.last) { shell.sauce(pr.step, m.u, m.v, rho, pre); pr.last = { u: m.u, v: m.v, t: now }; return; }
  let du = m.u - pr.last.u; if (du > 0.5) du -= 1; if (du < -0.5) du += 1;
  const dv = m.v - pr.last.v, dist = shell.point(m.u, m.v, pV).distanceTo(shell.point(pr.last.u, pr.last.v)), steps = Math.max(1, Math.ceil(dist / 0.018));
  for (let k = 1; k <= steps; k++) shell.sauce(pr.step, ((pr.last.u + du * k / steps) % 1 + 1) % 1, pr.last.v + dv * k / steps, rho, pre);
  pr.last = { u: m.u, v: m.v, t: now };
}
// each: prep (when the tap is queued), start (tool has arrived), frame (returns true when done), end
const TAP = {
  sauce: {   // one short wavy line across the spot
    prep(j) { const a = -group.rotation.y; j.ax = new THREE.Vector3(1, 0, 0).applyAxisAngle(UPV, a); j.az = new THREE.Vector3(0, 0, 1).applyAxisAngle(UPV, a); j.c = j.at.pos.clone(); j.p = j.c.clone().addScaledVector(j.ax, -0.18); j.track = j.p; },
    start(r, j) { j.step = decor.begin('sauce'); j.last = null; j.tool = r.tool; },
    frame(r, j, dt, t) {
      j.pouring = t < 0.5;
      if (j.pouring) { const k = t / 0.5; j.p.copy(j.c).addScaledVector(j.ax, (k - 0.5) * 0.36).addScaledVector(j.az, Math.sin(k * TAU) * 0.06); paintSauce(j); }
      setLoop(trickle, j.pouring && j.last ? 0.045 : 0, 0.04);
      if (actx && trickle) trickle.fl.frequency.setTargetAtTime(r.tool.preset.pitch * rnd(0.85, 1.2), actx.currentTime, 0.03);
      const body = r.obj.children[2]; if (body) body.scale.x = body.scale.z = j.pouring ? 0.92 : 1;   // squeezing the bottle
      return t >= 0.68;
    },
    end(r, j) { j.pouring = false; setLoop(trickle, 0, 0.04); const body = r.obj.children[2]; if (body) body.scale.x = body.scale.z = 1; decor.commit(j.step); },
  },
  pipe: {   // one rosette, piped in place: the tip rides up as it grows, then lifts off
    start(r, j) { j.step = decor.begin('cream'); j.piece = decor.place(TOPPINGS.cream(), j.at, { scale: 0.08, step: j.step }); j.piece.sound = null; SFX.cream(); J.sqV += 0.12; },
    frame(r, j, dt, t) {
      j.piece.scale = 0.08 + 0.92 * smooth(0, 0.5, t);
      j.hover = 0.025 + j.piece.scale * 0.17 + smooth(0.5, 0.75, t) * 0.12;
      if (!j.s2 && t > 0.26) { j.s2 = true; SFX.cream(); }
      const bag = r.obj.children[1]; if (bag) bag.scale.x = bag.scale.z = t < 0.5 ? 0.93 : 1;
      return t >= 0.78;
    },
    end(r, j) { j.piece.scale = 1; const bag = r.obj.children[1]; if (bag) bag.scale.x = bag.scale.z = 1; decor.commit(j.step); },
  },
  drop: {   // the jaws open and what they hold falls onto the spot
    start(r, j) { j.released = false; },
    frame(r, j, dt, t) {
      const open = smooth(0.06, 0.16, t) * (1 - smooth(0.36, 0.52, t));
      for (const jw of r.obj.userData.jaws || []) jw.side.rotation.z = jw.sx * jw.open * open;
      if (!j.released && t >= 0.12) {
        j.released = true; const T = r.tool, kind = T.cycle[T.next % T.cycle.length]; T.next++;
        const slot = r.obj.userData.slot, sy = screenOf(slot.getWorldPosition(tv3))[1];
        const step = decor.begin(T.id);
        decor.place(TOPPINGS[kind](), j.at, { fall: Math.max(0.05, heightFor(j.at.pos, sy, j.onTable)), table: j.onTable, step }); decor.commit(step);
        slot.visible = false;
      }
      return t >= 0.56;
    },
    end(r, j) { for (const jw of r.obj.userData.jaws || []) jw.side.rotation.z = 0; refreshTongs(r.tool); r.obj.userData.slot.visible = true; },
  },
  shaker: {   // three flicks of the wrist, a pinch of sprinkles each
    start(r, j) { j.step = decor.begin('sprinkles'); j.burst = 0; },
    frame(r, j, dt, t) {
      const w = Math.sin(t * TAU * 5.5) * (1 - smooth(0.42, 0.58, t));
      r.obj.rotation.z = w * 0.2; r.shakeY = -Math.abs(w) * 7;
      const marks = [0.07, 0.25, 0.43];
      while (j.burst < marks.length && t >= marks[j.burst]) {
        j.burst++; const h = heightFor(j.at.pos, screenOf(r.obj.localToWorld(tv3.set(0, 0, 0)))[1]);
        for (let k = 0; k < 11; k++) {
          const at = surfaceAt(j.at.pos.clone().add(new THREE.Vector3(gauss() * 0.07, 0, gauss() * 0.07))); if (!at) continue;
          decor.sprinkle(at, r.tool.palette[Math.floor(Math.random() * r.tool.palette.length)], Math.max(0.05, h * rnd(0.85, 1.05)), j.step);
        }
        SFX.sprinkle(); SFX.sprinkle();
      }
      return t >= 0.62;
    },
    end(r, j) { r.obj.rotation.z = 0; r.shakeY = 0; decor.commit(j.step); },
  },
  sifter: {   // a few taps on the rim, a soft puff of sugar
    start(r, j) { j.step = decor.begin('sugar'); },
    frame(r, j, dt, t) {
      const on = t < 0.62, w = on ? Math.sin(t * TAU * 6) : 0;
      r.obj.rotation.z = w * 0.06; r.shakeX = w * 4;
      setLoop(hiss, on ? 0.014 : 0, 0.06);
      if (on && dt > 0) {
        const m = shell.map(j.at.pos); if (m.d < 0.2) shell.dust(j.step, m.u, m.v, dt, 0.12, 2000);
        const c = worldOf(j.at.pos, false, tL), land = c.y, h = heightFor(j.at.pos, screenOf(r.obj.localToWorld(tv3.set(0, 0.02, 0)))[1]);
        for (let k = 0; k < Math.round(dt * 420); k++) { const i = sugarNext++ % SUGAR_N, a = Math.random() * TAU, rr = Math.sqrt(Math.random()) * 0.15; sugarPos[i * 3] = c.x + Math.cos(a) * rr; sugarPos[i * 3 + 1] = land + h * rnd(0.9, 1); sugarPos[i * 3 + 2] = c.z + Math.sin(a) * rr; sugarVel[i] = -rnd(1.6, 2.2); sugarLand[i] = land; }
      }
      return t >= 0.82;
    },
    end(r, j) { setLoop(hiss, 0, 0.05); r.obj.rotation.z = 0; r.shakeX = 0; decor.commit(j.step); },
  },
};
const activeRig = () => rigs[TOOLS.indexOf(tool)];
function queueTap(at, onTable) {
  const r = activeRig(); if (!r || r.queue.length >= 3) return false;
  const j = { at, onTable, hover: tool.hover }; TAP[tool.kind].prep?.(j); r.queue.push(j); return true;
}
// switching tools or leaving decorate: finish what the tool is doing right now, forget what was queued
function abortJobs(r) {
  if (r.state === 'act' && r.job) { TAP[r.tool.kind].frame(r, r.job, 0, 99); TAP[r.tool.kind].end(r, r.job); }
  r.job = null; r.queue.length = 0; if (r.state !== 'hang') { r.state = 'back'; r.t = 0; r.from = [r.sx, r.sy]; }
}
// every frame: the active tool drops out from behind the wheel (after the old one has gone back up), works through its taps, and hangs
function updateRigs(dt, t) {
  const p = pxAt(RIG_D), sizePx = clamp(innerHeight * 0.17, 110, 160), W = innerWidth, H = innerHeight;
  let otherDown = 0; for (const r of rigs) if (r.tool !== tool) otherDown = Math.max(otherDown, r.drop);
  for (const r of rigs) {
    const on = mode === 'decorate' && r.tool === tool;
    r.drop = clamp(r.drop + (on ? (otherDown < 0.3 ? 2.4 : 0) : -2.8) * dt, 0, 1);
    r.pivot.visible = r.line.visible = r.drop > 0.002;
    if (!r.pivot.visible) { r.state = 'hang'; r.job = null; r.queue.length = 0; r.sx = W / 2; continue; }
    r.s = sizePx * r.tool.size * p * r.fit; const toolPx = r.top * r.s / p;
    r.obj.scale.setScalar(r.s); r.obj.position.set(0, -r.top * r.s, 0);
    const slot = r.obj.userData.slot; if (slot) slot.scale.setScalar(RIG_D / (dTop * r.s));   // what it holds looks as big as it will on the pancake
    const hang = [W / 2, wheel.stripY + 12];
    const aimAt = j => { const s = screenOf(worldOf(j.track || j.at.pos, j.onTable, tv3).addScaledVector(UPV, j.hover)); return [s[0], s[1] - toolPx]; };
    const sx0 = r.sx;
    if (r.state === 'hang') { r.sx = hang[0]; r.sy = hang[1]; if (on && r.drop > 0.97 && r.queue.length) { r.job = r.queue.shift(); r.state = 'go'; r.t = 0; r.from = [r.sx, r.sy]; } }
    if (r.state === 'go') {
      r.t += dt; const T = 0.26, k = easeIO(Math.min(1, r.t / T)), a = aimAt(r.job);
      r.sx = r.from[0] + (a[0] - r.from[0]) * k; r.sy = r.from[1] + (a[1] - r.from[1]) * k;
      if (r.t >= T) { r.state = 'act'; r.t = 0; TAP[r.tool.kind].start(r, r.job); }
    } else if (r.state === 'act') {
      r.t += dt; const done = TAP[r.tool.kind].frame(r, r.job, dt, r.t); [r.sx, r.sy] = aimAt(r.job);
      if (done) {
        TAP[r.tool.kind].end(r, r.job); r.job = null;
        if (on && r.queue.length) { r.job = r.queue.shift(); r.state = 'go'; } else r.state = 'back';
        r.t = 0; r.from = [r.sx, r.sy];
      }
    } else if (r.state === 'back') {
      r.t += dt; const T = 0.32, k = easeIO(Math.min(1, r.t / T));
      r.sx = r.from[0] + (hang[0] - r.from[0]) * k; r.sy = r.from[1] + (hang[1] - r.from[1]) * k;
      if (r.t >= T) r.state = 'hang';
    }
    // swing on the string like a claw-machine claw; still while it works
    const vx = (r.sx - sx0) / Math.max(dt, 1e-3), working = r.state === 'act';
    r.swing += ((working ? 0 : clamp(-vx * 0.0011, -0.4, 0.4) + Math.sin(t * 1.3) * 0.03) - r.swing) * Math.min(1, (working ? 14 : 6) * dt);
    const hiddenY = wheel.stripY - toolPx - 60, y = hiddenY + (r.sy - hiddenY) * easeBack(r.drop), x = r.sx;
    r.pivot.position.set((x + r.shakeX - W / 2) * p, (H / 2 - y - r.shakeY) * p, -RIG_D);
    r.pivot.rotation.set(0.28, 0, r.swing);
    if (!working) r.obj.rotation.y = Math.sin(t * 0.5 + r.tool.size * 3) * 0.45;   // turns a little on the string so it reads as a real object
    // the string, from behind the middle of the wheel down to the tie point
    const a = tv3.set(0, (H / 2 - (wheel.stripY - 30)) * p, -RIG_D), d = a.sub(r.pivot.position), len = d.length();
    r.line.position.copy(r.pivot.position); r.line.quaternion.setFromUnitVectors(UPV, d.normalize()); r.line.scale.set(0.0045, len, 0.0045);
  }
}

let tool = TOOLS[0], rotating = null, wheelPtr = null, pending = null, hintSeen = { swipe: false, squish: false, turn: false };
const hintEl = document.getElementById('hint');
function showHint() {
  const t = mode === 'play' ? HAND : tool;
  const extra = mode === 'decorate' ? (!hintSeen.swipe ? 'swipe the wheel to switch' : !hintSeen.squish ? 'hold to squish' : !hintSeen.turn ? 'drag to turn' : '') : (!hintSeen.turn ? 'drag to turn' : '');
  hintEl.innerHTML = `<b>${t.name}: ${t.hint}</b>${extra ? `<span>${extra}</span>` : ''}`;
}
function onTool(i) { abortJobs(activeRig()); tool = TOOLS[i]; hintSeen.swipe = true; showHint(); }
// Done: the wheel and its tool lift out of view and pressing the pancake squishes it. Decorate: back down.
const modeBtn = document.getElementById('mode');
function setMode(m) {
  if (m === 'play') { abortJobs(activeRig()); pending = null; }
  mode = m; wheel.show(m === 'decorate'); document.body.classList.toggle('play', m === 'play');
  modeBtn.textContent = m === 'decorate' ? 'Done' : 'Decorate'; showHint();
}
modeBtn.onclick = e => { e.stopPropagation(); initAudio(); setMode(mode === 'decorate' ? 'play' : 'decorate'); };

// ---------- the squish: a slow-rise press under the finger ----------
// held: the dent sinks in softly and keeps sinking a little the longer you hold. Let go: it creeps back up over a second or two.
// Sliding the finger kneads: the old dent is left behind to rise on its own while a new one presses in under the finger.
let ghostN = 0;
function startHand(id, x, y, h) {
  const pr = { id, kind: 'hand', tool: HAND, p: h.p, n: h.n, rad: 0.6, depth: 0, dv: 0, held: true, t0: clock(), x0: x, y0: y, x, y, moved: 0, nextGrain: 0 };
  presses.set(id, pr); J.sqV += 0.15;
  return pr;
}
function moveHand(pr, x, y) {
  const dd = Math.hypot(x - pr.x, y - pr.y); pr.moved += dd; airRub += dd; pr.x = x; pr.y = y;
  if (pr.moved > 40 && !pr.pair && mode === 'play') coach.done('rub');   // how-to bar (chrome.js)
  const h = hitAt(x, y);
  if (h && h.p.distanceTo(pr.p) > 0.12) {
    const g = { ...pr, id: 'g' + (ghostN++), held: false }; presses.set(g.id, g);
    pr.p = h.p; pr.n = h.n; pr.depth *= 0.55;
    const ghosts = [...presses.keys()].filter(k => typeof k === 'string'); if (ghosts.length > 10) presses.delete(ghosts[0]);
  }
}
function releaseHand(pr) {
  stopOwned(pr.id); pr.held = false;
  if (mode === 'play' && !pr.pair && pr.moved < 14 && clock() - pr.t0 > 450) coach.done('hold');   // how-to bar (chrome.js)
  // a small give back and a soft sway (the old "duang"), then the slow rise does the rest
  const r = Math.hypot(pr.p.x, pr.p.z) || 1, k = 0.35 + J.soft * 2;
  J.sqV -= J.soft * 2.2; J.vx += (-pr.p.x / r * 0.35 + rnd(-0.2, 0.2)) * k; J.vz += (-pr.p.z / r * 0.35 + rnd(-0.2, 0.2)) * k;
  if (J.pinch > 0.05) { J.vx += J.pdx * J.pinch * 1.4; J.vz += J.pdz * J.pinch * 1.4; }
  airPuff(pr.depth);   // the air drawing back in
}

// ---------- pointers ----------
canvas.addEventListener('pointerdown', e => {
  initAudio(); try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  if (mode === 'decorate' && wheel.down(e)) { wheelPtr = e.pointerId; return; }
  const h = hitAt(e.clientX, e.clientY);
  if (!h) return;   // 12-10 14:1x: empty space no longer turns the scene; the view ball does
  if (mode === 'play') { startHand(e.pointerId, e.clientX, e.clientY, h); coach.touched(); return; }
  pending = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: clock(), h };   // decorate: a tap, a turn, or (held still) a squeeze
});
canvas.addEventListener('pointermove', e => {
  if (wheelPtr === e.pointerId) { wheel.move(e); return; }
  if (pending && pending.id === e.pointerId) {
    if (Math.hypot(e.clientX - pending.x0, e.clientY - pending.y0) < 12) return;
    rotating = { id: e.pointerId, x: pending.x0, x0: pending.x0, r: getTurn(), t0: pending.t0 }; pending = null;
  }
  if (rotating && rotating.id === e.pointerId) {
    orbit(rotating.r + (e.clientX - rotating.x) * 0.008); if (Math.abs(e.clientX - rotating.x) > 30 && !hintSeen.turn) { hintSeen.turn = true; showHint(); }
    return;
  }
  const pr = presses.get(e.pointerId); if (pr && pr.held) moveHand(pr, e.clientX, e.clientY);
});
function endPointer(e) {
  if (wheelPtr === e.pointerId) { wheel.up(e); wheelPtr = null; return; }
  if (pending && pending.id === e.pointerId) { const at = topFor(pending.h.p); pending = null; if (at && e.type === 'pointerup') queueTap(at, false); return; }
  if (rotating && rotating.id === e.pointerId) {
    // a tap on the table with the tongs or the tweezers drops it there
    if (e.type === 'pointerup' && Math.abs(e.clientX - rotating.x0) < 12 && clock() - rotating.t0 < 400 && mode === 'decorate' && tool.kind === 'drop') { const g = groundAt(e.clientX, e.clientY); if (g) queueTap({ pos: new THREE.Vector3(g.x, FLOOR, g.z), n: UPV.clone() }, true); }
    rotating = null; return;
  }
  const pr = presses.get(e.pointerId); if (pr && pr.held) releaseHand(pr);
}
canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);

// ---------- flavours ----------
const flavorsEl = document.getElementById('flavors');
for (const [k, f] of Object.entries(FLAVORS)) {
  const b = document.createElement('button'); b.dataset.k = k;
  const c = n => '#' + n.toString(16).padStart(6, '0');
  b.innerHTML = `<i style="background:radial-gradient(circle at 50% 38%,${c(f.crust)} 0 42%,${c(f.crustHi)} 52%,${c(f.crumb)} 64%)"></i>${f.name}`;
  b.onclick = e => { e.stopPropagation(); initAudio(); pickFlavor(k, true); };
  flavorsEl.appendChild(b);
}
const toast = document.getElementById('toast');
// how-to bar, goal line and ghost hand: the shared kit in chrome.js (12-10 19:xx); it shows in the squish mode, the old hint card stays for #decorate
const coach = playCoach();
let needDeform = true;
function pickFlavor(k, announce) {
  flavor = k; const f = FLAVORS[k];
  abortJobs(activeRig());
  for (const L of LAYERS) { paintLayer(L, f); L.mesh.material.sheenColor.set(f.crumb).lerp(new THREE.Color(0xffffff), 0.3); L.mesh.material.sheen = 0.35; }   // a pale sheen washed the dark flavours out
  setSaucePreset(SAUCES[f.sauce]);
  const tongs = TOOLS.find(t => t.id === 'berry'); tongs.cycle = f.fruits; tongs.next = 0; refreshTongs(tongs);
  decor.clear();
  J.sq = -0.2; J.sqV = 0; J.wx = J.wz = J.vx = J.vz = 0; J.soft = 0; presses.clear(); needDeform = true;   // pops up fresh
  flavorsEl.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.k === k));
  if (announce) { toast.textContent = 'Fresh out of the oven'; toast.style.opacity = 1; setTimeout(() => toast.style.opacity = 0, 1500); }
}
document.getElementById('reset').onclick = e => { e.stopPropagation(); pickFlavor(flavor, true); coach.reset(); };
refreshTongs(TOOLS.find(t => t.id === 'mint'));

// ---------- loop ----------
let last = clock(), wasDeforming = true;
const tL = new THREE.Vector3();
function step(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; const t = now / 1000;
  wheel.frame(dt, t);
  if (pending && now - pending.t0 > 420) { startHand(pending.id, pending.x0, pending.y0, pending.h); pending = null; if (!hintSeen.squish) { hintSeen.squish = true; showHint(); } }   // decorate: hold still = squeeze
  // presses: sink in softly while held, rise back slowly when let go (no bounce: memory foam)
  let held = false, softT = 0, pinchT = 0, pdx = J.pdx, pdz = J.pdz;
  for (const [id, pr] of presses) {
    const prev = pr.depth;
    if (pr.held) {
      const hold = (now - pr.t0) / 1000;
      const side = 1 - Math.min(1, Math.abs(pr.n.y) * 1.6);   // 0 pressing the top, 1 pressing the side
      pr.depth += (Math.min(0.3 + side * 0.12, 0.08 + hold * 0.6) - pr.depth) * (1 - Math.exp(-dt / 0.12));
      held = true; softT += Math.min(0.17, 0.04 + hold * 0.3) * (1 - side * 0.7);
      if (side > 0.3) { const hl = Math.hypot(pr.n.x, pr.n.z) || 1; pinchT = Math.max(pinchT, Math.min(0.42, 0.06 + hold * 0.55) * side); pdx = pr.n.x / hl; pdz = pr.n.z / hl; }
    } else pr.depth *= Math.exp(-dt / 0.85);   // slow rise, a little slower so you can watch it fill back
    pr.dv = (pr.depth - prev) / Math.max(dt, 1e-3);
    if (!pr.held && pr.depth < 0.003) presses.delete(id);
  }
  {   // 12-10 16:5x she still couldn't squeeze it from the side: on a phone that means two fingers on the stack moving together
    const hands = [...presses.values()].filter(q => q.held && q.kind === 'hand');
    if (hands.length >= 2) {
      const [a, b] = hands, key = a.id + '|' + b.id;
      if (!pairD0 || pairD0.key !== key) pairD0 = { key, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
      const close = 1 - Math.hypot(a.x - b.x, a.y - b.y) / pairD0.d;
      let dx = a.p.x - b.p.x, dz = a.p.z - b.p.z; const l = Math.hypot(dx, dz);
      if (l > 0.15) { pdx = dx / l; pdz = dz / l; } else { pdx = 1; pdz = 0; }
      pinchT = Math.max(pinchT, Math.min(0.5, 0.12 + Math.max(0, close) * 1.4));
      a.pair = b.pair = true; if (close > 0.15 && mode === 'play') coach.done('squeeze');   // how-to bar (chrome.js)
      softT *= 0.5;   // squeezing from the sides makes it taller, not flatter
    } else pairD0 = null;
  }
  J.soft += (Math.min(0.2, softT) - J.soft) * (1 - Math.exp(-dt / (held ? 0.2 : 0.8)));
  if (pinchT > 0) { J.pdx = pdx; J.pdz = pdz; }
  J.pinch += (pinchT - J.pinch) * (1 - Math.exp(-dt / (pinchT > J.pinch ? 0.16 : 0.75)));
  airFrame(dt);
  if (popHeld) { J.sq = -0.2; J.sqV = 0; }   // 12-11 the pop waits under the veil (see popHeld below)
  springs(dt, held, 0, 0, 0);
  guardDents();   // after every dent and squash is set for this frame, before anything is deformed
  const moving = Math.abs(J.sq) + Math.abs(J.sqV) * 0.05 + Math.abs(J.wx) + Math.abs(J.wz) + (Math.abs(J.vx) + Math.abs(J.vz)) * 0.05 + J.soft + J.pinch > 2e-4;
  if (!moving && !presses.size) { J.sq = J.sqV = J.wx = J.wz = J.vx = J.vz = J.soft = J.pinch = 0; }
  const deforming = moving || presses.size > 0 || needDeform;
  shell.updateDrips(dt);
  if (deforming || wasDeforming) { deformLayers(); shell.update(true); } else shell.update(false);
  wasDeforming = deforming; needDeform = false;
  shell.flush();
  decor.update(dt);
  contact.scale.set(1 + (J.sq + J.soft) * 0.5, 1 + (J.sq + J.soft) * 0.5, 1); contact.position.x = J.wx * HSTACK * 0.25; contact.position.z = J.wz * HSTACK * 0.25;

  updateRigs(dt, t);
  // sauce stream from the nozzle to the spot it's drizzling on
  const r = activeRig(), sj = r && r.state === 'act' && r.tool.kind === 'sauce' && r.job && r.job.pouring && r.job.last ? r.job : null;
  stream.visible = !!sj;
  if (sj) {
    const a = r.obj.localToWorld(new THREE.Vector3(0, 0, 0)), b = worldOf(sj.p, false, tL);
    const d = b.clone().sub(a), len = d.length(); stream.position.copy(a); stream.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize()); stream.scale.set(1, Math.max(0.01, len), 1);
  }
  for (let i = 0; i < SUGAR_N; i++) { const y = i * 3 + 1; if (sugarPos[y] < -50) continue; sugarPos[y] += sugarVel[i] * dt; if (sugarPos[y] < sugarLand[i]) sugarPos[y] = -99; }
  sugarGeo.attributes.position.needsUpdate = true;

  renderer.render(scene, camera); frameDrawn();
}
// 12-11 the souffle's entrance is unchanged (pickFlavor: it starts tall and springs down with a jelly bounce). The page now opens under a
// veil that lifts once the first frame is drawn, so the pop is held at its start until the veil has begun to lift, and then plays as before.
let popHeld = !location.hash.includes('decorate');
onLift(() => setTimeout(() => { popHeld = false; }, 100));
addEventListener('pointerdown', () => { popHeld = false; }, { capture: true, passive: true });
function frame() { step(clock()); requestAnimationFrame(frame); }

// ---------- start ----------
pickFlavor('plain', false);
showHint();
requestAnimationFrame(frame);

// ---------- debug hooks ----------
window.__dbg = { scene, camera, group, LAYERS, deform, FLOOR, HSTACK, TOPY, shell, decor, wheel, rigs, presses, J, get tool() { return tool.id; }, get mode() { return mode; }, get dentK() { return dentK; }, set dentK(v) { dentK = v; } };
window.__tick = (n = 1) => { for (let i = 0; i < n; i++) { skew += 33; step(clock()); } };
window.__sq = {
  get flavor() { return flavor; }, get tool() { return tool.id; }, get mode() { return mode; }, get items() { return decor.items.length; }, get sprinkles() { return decor.sprinkleCount; },
  get steps() { return decor.history.length; }, get drips() { return shell.drips.length; }, get squash() { return J.sq; }, get soft() { return J.soft; },
  get dent() { let m = 0; for (const p of presses.values()) m = Math.max(m, p.depth); return m; },
  get rig() { const r = activeRig(); return { state: r.state, x: Math.round(r.sx), y: Math.round(r.sy), drop: +r.drop.toFixed(2), queue: r.queue.length }; },
  get sounds() { return Object.fromEntries(Object.entries(pools).map(([k, v]) => [k, v.length])); }, get audio() { return actx && actx.state; },
};
// screen point of a local spot on the pancake top (x, z; y defaults to the top), and synthetic pointer events
const scr = (x, z, y = TOPY) => { const v = group.localToWorld(new THREE.Vector3(x, y, z)).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
const ev = (type, [x, y], id = 7) => canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: id, bubbles: true, isPrimary: true }));
window.__bread = {
  tools: TOOLS.map(t => t.id),
  select(id) { const i = TOOLS.findIndex(t => t.id === id); if (i >= 0) wheel.select(wheel.pos + (((i - Math.round(wheel.pos)) % TOOLS.length) + TOOLS.length) % TOOLS.length); },
  pickFlavor: k => pickFlavor(k, true), undo: () => decor.undo(), mode: m => setMode(m),
  scr, ev,
  tap(x, z) { const p = scr(x, z); ev('pointerdown', p); __tick(2); ev('pointerup', p); return p; },   // a tap on the pancake top at local (x, z)
  down(x, z, id = 7) { const p = scr(x, z); ev('pointerdown', p, id); return p; }, up(x, z, id = 7) { const p = scr(x, z); ev('pointerup', p, id); return p; },
};
// scripted run for headless checks: open bread.html#selftest (add ,play to end in the squish mode, ,undo to finish with one undo)
if (location.hash.startsWith('#selftest')) (async () => {
  const opts = location.hash.slice(10).split(','), wait = async ms => { for (let t = 0; t < ms; t += 33) { __tick(1); await new Promise(r => setTimeout(r, 0)); } };   // drives frames itself: headless browsers barely run rAF
  const log = tag => console.log('SELFTEST ' + tag + ' ' + JSON.stringify({ tool: tool.id, mode, items: decor.items.length, spr: decor.sprinkleCount, steps: decor.history.length, drips: shell.drips.length, soft: +J.soft.toFixed(3), rig: __sq.rig }));
  for (const k of Object.keys(FLAVORS)) if (opts.includes(k)) pickFlavor(k, false);
  await wait(800); log('start'); console.log('SELFTEST overflow ' + (document.documentElement.scrollWidth > innerWidth) + ' ' + innerWidth + 'x' + innerHeight);
  const spots = { sauce: [0, 0.1], cream: [0.3, -0.2], berry: [-0.3, 0.3], mint: [0.35, 0.3], shaker: [-0.2, -0.35], sifter: [0.1, 0.45] };
  for (const id of TOOLS.map(t => t.id)) { __bread.select(id); await wait(900); __bread.tap(...spots[id]); await wait(1500); log(id); }
  if (opts.includes('undo')) { decor.undo(); await wait(400); log('undo'); }
  if (opts.includes('play')) { setMode('play'); await wait(900); __bread.down(0.1, 0.1); await wait(700); log('hold'); __bread.up(0.1, 0.1); await wait(120); log('release'); await wait(1500); log('risen'); }
  console.log('SELFTEST done');
})();

// 12-10 14:0x she: the souffle is a squishy in its own right. Decorating is a step after you make a new one, not part of this page.
// So here it opens straight into squishing; the wheel, Undo, Done and the flavour chips stay out. bread.html#decorate still opens the old decorate mode.
if (!location.hash.includes('decorate')) {
  setMode('play');
  for (const c of [...camera.children]) camera.remove(c);
  // 12-10 14:2x she: the toys you play with are finished ones, so the souffle comes already decorated: a dusting of powdered sugar, a strawberry, a small mint sprig
  const dress = decor.begin('ready');
  for (let k = 0; k < 70; k++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 0.78, at = topFor(new THREE.Vector3(Math.cos(a) * r, TOPY, Math.sin(a) * r)); if (at) shell.dust(dress, at.u, at.v, 0.05, 0.1, 1400); }
  const berryAt = topFor(new THREE.Vector3(0.08, TOPY, 0.12)); if (berryAt) decor.place(TOPPINGS.strawberry(), berryAt, { step: dress, scale: 2.7 });
  const mintAt = topFor(new THREE.Vector3(-0.22, TOPY, 0.3)); if (mintAt) decor.place(TOPPINGS.mint(), mintAt, { step: dress, scale: 1.9 });
  shell.flush();   // the wheel and the hanging tools are fixed to the camera: take them off so no tool tip peeks in
  for (const id of ['mode', 'undo', 'flavors']) { const el = document.getElementById(id); if (el) el.style.display = 'none'; }
}
