import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { table, frameCamera, fitToy, getTurn, setTurn, setHomeView } from './stage.js';
import { playCoach } from './chrome.js';
import { afterFirstFrame } from './nav.js';
import { entrance } from './entrance.js';
import { BEAD_PRESETS, makeBeadVoice } from './peanut_beads.js';
// 12-10 17:46 her screenshot: a steep look down, the board turned on the diagonal, the peanut lying left to right
setHomeView({ yaw: -0.6, pitch: 0.43 });   // 12-11 16:3x she: a little more from above, her screenshot (was 0.34)   // 12-10 21:4x she: 0.95 was too top-down, matched to her screenshot (view-ball dot)

// Peanut squishy: a yellow peanut-shell shaped toy, two lobes and a waist, covered in rows of small dimples.
// 12-10 she: "lots and lots of little balls inside, like a bean bag; a slightly plastic skin; grab it and it springs back".
// So it is a bead bag: a thin glossy skin packed with tiny foam beads. Press = it gives, the skin bulges lumpy around the finger,
// and it pops back in well under a second. Drag = a short taut stretch, two fingers = stretch or squeeze, hold = flatten.
// The sound is synthesized: many tiny grains of filtered noise, as dense as the toy is moving fast, silent at rest.

// one game clock; the test stepper can fast-forward it without breaking real frames
let skew = 0; const clock = () => performance.now() + skew;

// ---------- renderer / scene ----------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
const key = new THREE.DirectionalLight(0xfff3e0, 2.0);
key.position.set(2.2, 6, 3.2); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 8;
key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02;
Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
scene.add(key, new THREE.HemisphereLight(0xfffaf0, 0xd8c4aa, 0.7));

// ---------- shape ----------
const HL = 1.3;            // half length (long axis = local X)
const RZ = 0.68, RY = 0.69;  // 12-11 16:3x she: "a bit too flat, rounder and puffier" (was 0.62 / 0.6).  cross-section: puffy and nearly round, like the real squishy
const PUFF = 0.10, PUFF_LEN = 0.05;   // 12-10 r2: the right lobe's extra fatness and extra length (0 and 0 = the even peanut before)
const FLOOR = -RY * 0.95;  // table top
scene.add(table(FLOOR));

const group = new THREE.Group(); scene.add(group);   // turns with the drag

// profile along the long axis: blunt rounded ends, two lobes, a soft waist; one lobe a little fuller
function profile(phi) {
  const s = -Math.cos(phi);
  const k = Math.pow(Math.max(0, Math.sin(phi)), 0.46);   // 12-11 16:3x fuller ends (was 0.52)   // fat, blunt capsule ends
  // 12-10 17:5x matched to the TikTok peanut: a milder pinch (waist about 0.8 of the lobes, it was 0.7)
  const waist = 1 - 0.17 * Math.exp(-Math.pow(s / 0.22, 2));   // 12-10 13:5x: she said it read as one lump, no two bulges. A real pinch in the middle now
  const lobe = (1 + 0.04 * Math.exp(-Math.pow((Math.abs(s) - 0.52) / 0.28, 2))) * (1 + 0.03 * s);   // each half swells into its own round bump, one a little fuller
  // 12-10 r2 she: the two sides are too even, the right one (+x, on the right at the home view) a little more puffed and bigger.
  // About 10% fatter round its middle and 5% longer at its tip; the waist and the left lobe are unchanged
  const R = THREE.MathUtils.smoothstep(s, 0.08, 0.32);
  const puff = profilePuff(s);
  return [s * HL * (1 + PUFF_LEN * R * s * s), k * waist * lobe * puff];
}
function profilePuff(s) { const R = THREE.MathUtils.smoothstep(s, 0.08, 0.32); return 1 + PUFF * R * Math.exp(-Math.pow((s - 0.55) / 0.4, 2)); }
// rows are spaced by arc length so the dimples come out round instead of squashed at the ends
// 12-10 beads: a few more columns around, so the lumps of beads under the skin have vertices to show on
const NU = 120, NV = 96;
const RAVG = (RY + RZ) / 2;
const rowPhi = [];
let ARC = 0, RMAX = 0;
{
  const N = 3000, acc = [0], phis = [0]; let [px, pr] = profile(0);
  for (let k = 1; k <= N; k++) {
    const phi = Math.PI * k / N, [x, r] = profile(phi);
    acc.push(acc[k - 1] + Math.hypot(x - px, (r - pr) * RAVG)); phis.push(phi); px = x; pr = r; RMAX = Math.max(RMAX, r);
  }
  ARC = acc[N];
  let k = 0;
  for (let i = 0; i <= NU; i++) {
    const t = ARC * i / NU;
    while (k < N && acc[k + 1] < t) k++;
    const f = k < N ? (t - acc[k]) / Math.max(1e-9, acc[k + 1] - acc[k]) : 0;
    rowPhi.push(k < N ? phis[k] + (phis[k + 1] - phis[k]) * f : Math.PI);
  }
}
const CIRC = Math.PI * (RY + RZ) * RMAX;   // around the fullest lobe

const geo = new THREE.BufferGeometry();
const VN = (NU + 1) * (NV + 1);
const base = new Float32Array(VN * 3), uvs = new Float32Array(VN * 2);
for (let i = 0; i <= NU; i++) {
  const phi = rowPhi[i], [x, r0] = profile(phi), s = -Math.cos(phi);
  const lift = RY * r0 * (1 - 1 / profilePuff(s)) * 0.9;   // 12-10 r2: the puffed lobe sits up on the table rather than sinking its extra into it
  for (let j = 0; j <= NV; j++) {
    const th = (j % NV) / NV * Math.PI * 2;
    const r = r0 * (1 + 0.012 * Math.sin(3 * th + 1.3 * s * Math.PI) + 0.008 * Math.sin(7 * th - 2 * s) + 0.006 * Math.sin(5 * s * Math.PI + th));   // hand-made unevenness
    const v = i * (NV + 1) + j;
    let y = RY * r * Math.cos(th) + lift; const z = RZ * r * Math.sin(th);
    const F = FLOOR + 0.02; if (y < F) y = F - (F - y) * 0.25;   // sits flat where it touches the table
    base[v * 3] = x; base[v * 3 + 1] = y; base[v * 3 + 2] = z;
    uvs[v * 2] = i / NU; uvs[v * 2 + 1] = j / NV;
  }
}
const idx = [];
for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
  const a = i * (NV + 1) + j, b = a + NV + 1, c = b + 1, d = a + 1;
  idx.push(a, b, d, b, c, d);
}
// make sure the faces point outward (checked once on a triangle at the side of the middle)
{
  const P = k => new THREE.Vector3(base[k * 3], base[k * 3 + 1], base[k * 3 + 2]);
  const a = (NU >> 1) * (NV + 1) + (NV >> 2), b = a + NV + 1, d = a + 1;
  const n = P(b).sub(P(a)).cross(P(d).sub(P(a)));
  if (n.dot(P(a)) < 0) for (let t = 0; t < idx.length; t += 3) { const q = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = q; }
}
geo.setIndex(idx);
geo.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3));
geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
function fixNormals() {
  // the grid has a seam (first and last column are the same place) and two poles: average them so there's no crease
  const n = geo.attributes.normal.array;
  for (let i = 0; i <= NU; i++) {
    const a = i * (NV + 1), b = a + NV;
    if (i === 0 || i === NU) {
      let x = 0, y = 0, z = 0; for (let j = 0; j <= NV; j++) { x += n[(a + j) * 3]; y += n[(a + j) * 3 + 1]; z += n[(a + j) * 3 + 2]; }
      const l = Math.hypot(x, y, z) || 1; for (let j = 0; j <= NV; j++) { n[(a + j) * 3] = x / l; n[(a + j) * 3 + 1] = y / l; n[(a + j) * 3 + 2] = z / l; }
    } else {
      for (let k = 0; k < 3; k++) { const m = (n[a * 3 + k] + n[b * 3 + k]) / 2; n[a * 3 + k] = m; n[b * 3 + k] = m; }
    }
  }
  geo.attributes.normal.needsUpdate = true;
}
geo.computeVertexNormals(); fixNormals();
const baseNrm = geo.attributes.normal.array.slice();

// ---------- surface: rows of round dimples (normal map) + a little colour in the pits ----------
function shellMaps() {
  const W = 2048, H = 1024;
  const pxU = W / ARC, pxV = H / CIRC;   // pixels per world unit along / around
  const hc = document.createElement('canvas'); hc.width = W; hc.height = H; const hx = hc.getContext('2d');
  const cc = document.createElement('canvas'); cc.width = W; cc.height = H; const cx = cc.getContext('2d');
  // height map starts mid-grey so beads can rise above it and pits sink below it
  hx.fillStyle = 'rgb(150,150,150)'; hx.fillRect(0, 0, W, H);
  cx.fillStyle = '#fff'; cx.fillRect(0, 0, W, H);
  // 12-10 beads: the tiny foam beads show through the thin skin as a faint packed field of small round bumps
  {
    const BR = 0.036, nB = Math.round(ARC * CIRC / (BR * BR * 3.0));
    const g = hx.createRadialGradient(0, 0, 0, 0, 0, 1);
    // 12-10 17:5x: fainter, the TikTok peanut is smooth between the pits at rest
    g.addColorStop(0, 'rgba(255,255,255,0.08)'); g.addColorStop(0.55, 'rgba(255,255,255,0.04)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    hx.fillStyle = g;
    for (let i = 0; i < nB; i++) {
      const u = Math.random() * W, v = Math.random() * H, r = BR * (0.75 + Math.random() * 0.5);
      for (const oy of [0, -H, H]) {
        const yy = v + oy; if (yy < -r * pxV * 2 || yy > H + r * pxV * 2) continue;
        hx.save(); hx.translate(u, yy); hx.scale(r * pxU, r * pxV); hx.beginPath(); hx.arc(0, 0, 1, 0, 7); hx.fill(); hx.restore();
      }
    }
  }
  // faint mottling, like the dough isn't perfectly even
  for (let i = 0; i < 2600; i++) { cx.fillStyle = `rgba(${Math.random() < 0.5 ? '150,105,35' : '255,250,235'},${0.02 + Math.random() * 0.04})`; const r = 2 + Math.random() * 10; cx.beginPath(); cx.ellipse(Math.random() * W, Math.random() * H, r * pxU / 300, r * pxV / 300, 0, 0, 7); cx.fill(); }
  // 12-10 17:5x matched to the TikTok peanut: smaller pits in staggered rows, about 16 along the body and 24 around
  const ROWS = Math.round(ARC / 0.19), COLS = Math.round(CIRC / 0.17);
  const pit = (x, rw, py, ry, amt) => {
    for (const oy of [0, -H, H]) {
      const yy = py + oy; if (yy < -ry * 2 || yy > H + ry * 2) continue;
      hx.save(); hx.translate(x, yy); hx.scale(rw, ry);
      let g = hx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, `rgba(0,0,0,${0.88 * amt})`); g.addColorStop(0.5, `rgba(0,0,0,${0.74 * amt})`); g.addColorStop(0.8, `rgba(0,0,0,${0.35 * amt})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      hx.fillStyle = g; hx.beginPath(); hx.arc(0, 0, 1, 0, 7); hx.fill(); hx.restore();
      cx.save(); cx.translate(x, yy); cx.scale(rw, ry);
      g = cx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, `rgba(140,92,25,${0.2 * amt})`); g.addColorStop(0.75, `rgba(140,92,25,${0.12 * amt})`); g.addColorStop(1, 'rgba(140,92,25,0)');
      cx.fillStyle = g; cx.beginPath(); cx.arc(0, 0, 1, 0, 7); cx.fill(); cx.restore();
    }
  };
  for (let i = 0; i < ROWS; i++) {
    const u = (i + 0.5) / ROWS; if (u < 0.05 || u > 0.95) continue;
    const edge = THREE.MathUtils.smoothstep(u, 0.05, 0.12) * (1 - THREE.MathUtils.smoothstep(u, 0.88, 0.95));
    for (let j = 0; j < COLS; j++) {
      const v = (j + (i % 2) * 0.5 + (Math.random() - 0.5) * 0.05) / COLS;
      const rad = (0.064 + Math.random() * 0.008) * (0.6 + 0.4 * edge);
      pit(u * W + (Math.random() - 0.5) * 3, rad * 1.15 * pxU, v * H, rad * pxV, (0.75 + Math.random() * 0.25) * (0.4 + 0.6 * edge));
    }
  }
  // height -> normal map (tangent space: x along u, y along v; the canvas is flipped in v on upload)
  const src = hx.getImageData(0, 0, W, H).data, out = hx.createImageData(W, H), o = out.data;
  const DEPTH = 0.055;   // deepest pit in world units
  const kx = DEPTH * pxU / 2 / 255, ky = DEPTH * pxV / 2 / 255;
  for (let y = 0; y < H; y++) {
    const yu = ((y - 1 + H) % H) * W, yd = ((y + 1) % H) * W, y0 = y * W;
    for (let x = 0; x < W; x++) {
      const xl = x > 0 ? x - 1 : x, xr = x < W - 1 ? x + 1 : x;
      let nx = -(src[(y0 + xr) * 4] - src[(y0 + xl) * 4]) * kx;
      let ny = (src[(yd + x) * 4] - src[(yu + x) * 4]) * ky;
      const l = 1 / Math.hypot(nx, ny, 1);
      const p = (y0 + x) * 4;
      o[p] = (nx * l * 0.5 + 0.5) * 255; o[p + 1] = (ny * l * 0.5 + 0.5) * 255; o[p + 2] = (l * 0.5 + 0.5) * 255; o[p + 3] = 255;
    }
  }
  hx.putImageData(out, 0, 0);
  const nm = new THREE.CanvasTexture(hc); nm.wrapT = THREE.RepeatWrapping; nm.anisotropy = 4;
  const cm = new THREE.CanvasTexture(cc); cm.colorSpace = THREE.SRGBColorSpace; cm.wrapT = THREE.RepeatWrapping; cm.anisotropy = 4;
  return { nm, cm };
}
const maps = shellMaps();
// colours render about two shades lighter than picked, so this is deeper than the toy looks on screen (12-10 beads: a hair deeper again, the clearcoat lightens it)
// 12-10 beads: a slightly plastic skin. A thin clearcoat that follows the dimples gives the soft glossy highlight of a silicone/PVC squishy
// 12-10 17:5x matched to the TikTok peanut by measured pixels: warmer, less lemon butter yellow, a touch more satin shine
const doughMat = new THREE.MeshPhysicalMaterial({
  color: 0xba852c, map: maps.cm, normalMap: maps.nm, normalScale: new THREE.Vector2(1, 1),
  // 12-10 r2 she: a bit too greasy and shiny. Soft satin now: roughness 0.45 -> 0.62, specular 0.6 -> 0.38, clearcoat 0.5 -> 0.18, clearcoat roughness 0.24 -> 0.5
  roughness: 0.62, specularIntensity: 0.38, sheen: 0.12, sheenColor: new THREE.Color(0xfff0c4), sheenRoughness: 0.5,
  clearcoat: 0.18, clearcoatRoughness: 0.5, clearcoatNormalMap: maps.nm, clearcoatNormalScale: new THREE.Vector2(0.6, 0.6),
});
doughMat.shadowSide = THREE.DoubleSide;   // 12-10: the skin's faces point inward, so the shadow only used the rim and looked hollow
const peanut = new THREE.Mesh(geo, doughMat); peanut.castShadow = true; peanut.receiveShadow = true; group.add(peanut);   // 12-10: self-shadow, so a dent and the pulled neck sit in shade like a solid lump

// soft contact shadow right under the toy so it reads as sitting on the table on every surface
const contact = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(0.55, 'rgba(0,0,0,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2; m.position.y = FLOOR + 0.003; m.renderOrder = 1; group.add(m); m.visible = false; return m;   // 12-10: off. The other toys only have the real shadow; this extra painted one made the souffle's too heavy and the peanut's look hollow
})();

// ---------- sound: the rustle of many tiny beads shifting, synthesized from short grains, as dense as the toy is moving ----------
// 12-10: the sound is now fitted to her two TikTok clips of a real crunchy peanut squishy (cracks + a fine crackle bed).
// The engine and the candidates live in peanut_beads.js and are auditioned on try_peanut.html.
// Pick the sound by its number on that page (1 = closest match, 2-6 = variations, 0 = the first crisp version).
const BEAD_SOUND = 1;
let actx = null, master = null, beadVoice = null; const pools = { crunch: [], dough: [] };
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
let unlocked = false;
function unlockIOS() { if (unlocked) return; try { const a = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA='); a.setAttribute('playsinline', ''); const pr = a.play(); if (pr && pr.then) pr.then(() => { unlocked = true; }).catch(() => {}); } catch (e) {} }
// 12-10 14:1x she: only the butter had sound, the water bag only after a long while, the rest none. Every touch now (start and end, any kind) creates or wakes
// the sound engine and pushes one silent sample through it, the standard way to switch sound on in iPhone Safari inside each newly opened page
const kickAudio = () => { unlockIOS(); try { if (!actx) initAudio(); if (actx.state !== 'running') actx.resume(); const b = actx.createBuffer(1, 1, 22050), s = actx.createBufferSource(); s.buffer = b; s.connect(actx.destination); s.start(0); } catch (e) {} };
for (const t of ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(t, kickAudio, { passive: true, capture: true });
addEventListener('pageshow', () => { try { if (actx && actx.state !== 'running') actx.resume(); } catch (e) {} });
async function initAudio() {
  unlockIOS();
  if (actx) { if (actx.state !== 'running') actx.resume(); return; }
  actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state !== 'running') actx.resume();
  master = actx.createGain(); master.gain.value = 1.6;
  // safety limiter so stacked grains never clip
  const lim = actx.createDynamicsCompressor(); lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.12;
  master.connect(lim).connect(actx.destination);
  // the chosen bead sound: its own grain bank, filters and loudness match
  beadVoice = makeBeadVoice(actx, master, BEAD_PRESETS[BEAD_SOUND]);
}
afterFirstFrame(() => { try { initAudio(); } catch (e) {} });   // 12-11: right after the first frame instead of at page load (a touch before that starts it itself, see kickAudio)
// grain log for the test hook: game-clock time and how many grains were scheduled in that frame
const grainLog = []; let grainsTotal = 0;
// how fast the toy is changing shape -> how many beads are moving. Silent below a small dead zone.
function beadSound(activity, dt, now) {
  if (dt <= 0 || !actx || actx.state !== 'running' || !beadVoice) return;
  const n = beadVoice.step(activity, dt, actx.currentTime + 0.012);
  if (n) { grainsTotal += n; grainLog.push([now, n]); }
}

// ---------- deformation ----------
// 12-10 she: "it's like a wet lump of dough pulled by its skin. It should be lots of little balls inside, grab it and it springs back."
// A bead bag: it gives quickly under the finger, the filling shoves out into a lumpy shoulder around it, and the skin goes taut
// after a short stretch. Everything is a spring now: quick, soft rebound with at most one small settle, done in well under a second.
const presses = new Map();
// kept only for the test hook (always 0: beads don't hold an imprint)
const mem = new Float32Array(VN);
let squash = 0, squashV = 0, stretch = 0, stretchV = 0; const stretchAxis = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
// damped spring, small fixed substeps so a long frame can't blow it up. w = stiffness (rad/s), z = damping ratio.
function spring(x, v, target, w, z, dt) {
  const n = Math.max(1, Math.ceil(dt / 0.006)), h = dt / n;
  for (let k = 0; k < n; k++) { v += (-(w * w) * (x - target) - 2 * z * w * v) * h; x += v * h; }
  return [x, v];
}
// released: one small soft overshoot, settled in about 0.6 s. Held: follows the finger with no wobble.
// 12-10 17:5x: two ways the peanut can move. Switch back to the afternoon version by changing this one word to 'spring'.
// 'ref' = matched to the TikTok peanut: fingers sink deep, the skin crumples into big folds round them,
// it stretches a long way, and when let go it creeps back slowly with no bounce (about 1.5 s).
// 'spring' = the 12-10 afternoon version: shallow, short taut stretch, quick springy rebound.
const DEFORM = 'ref';
const DM = DEFORM === 'ref'
  ? { press0: 0.3, pressGrow: 0.22, pressMax: 0.52, dentR: 0.36, ring: 0.6, pressLump: 0.3, fold: 0.3, crease: 0.05, pullMax: 0.8, lamMax: 2.0, stretchMax: 0.6, squeezeMax: 0.3, squashMax: 0.22, lumpMax: 0.04, relW: 3.4, relZ: 1.0 }
  : { press0: 0.14, pressGrow: 0.16, pressMax: 0.3, dentR: 0.3, ring: 1, pressLump: 1, fold: 0, crease: 0, pullMax: 0.4, lamMax: 1.45, stretchMax: 0.28, squeezeMax: 0.18, squashMax: 0.36, lumpMax: 0.022, relW: 15, relZ: 0.56 };
const REL_W = DM.relW, REL_Z = DM.relZ, HOLD_W = 24, HOLD_Z = 0.95;
const X_AX = new THREE.Vector3(1, 0, 0);
// vertex colour = a little cavity darkening in dents, so a dent reads as pressed in. White at rest = same colour as before.
const shade = new Float32Array(VN * 3).fill(1);
geo.setAttribute('color', new THREE.BufferAttribute(shade, 3)); doughMat.vertexColors = true;
const cav = new Float32Array(VN);
// bead lumps under the skin: two fixed fields of small round lumps. Blending from one to the other as the toy moves = beads shifting.
const BEAD = 0.11;
function hash3(x, y, z) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), s = t => t * t * (3 - 2 * t);
  const fx = s(x - xi), fy = s(y - yi), fz = s(z - zi), L = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  return 2 * L(L(L(c(0, 0, 0), c(1, 0, 0), fx), L(c(0, 1, 0), c(1, 1, 0), fx), fy), L(L(c(0, 0, 1), c(1, 0, 1), fx), L(c(0, 1, 1), c(1, 1, 1), fx), fy), fz) - 1;
}
const lumpA = new Float32Array(VN), lumpB = new Float32Array(VN);
for (let v = 0; v < VN; v++) {
  const x = base[v * 3] / BEAD, y = base[v * 3 + 1] / BEAD, z = base[v * 3 + 2] / BEAD;
  lumpA[v] = vnoise(x, y, z); lumpB[v] = vnoise(x + 17.3, y + 5.1, z - 9.7);
}
let beadPhase = 0, lastDeform = 0;
// one pull, solved on the peanut's own long axis, row by row (each grid row is one slice across the peanut).
// 12-10 beads: the stretch is spread along the whole body (beads slide past each other, there is no dough to neck down),
// and each slice may only grow a little before the skin is taut.
const rowX = new Float32Array(NU + 1), rowA = new Float32Array(NU + 1), rK = new Float32Array(NU + 1), rW = new Float32Array(NU + 1), rLam = new Float32Array(NU + 1), rT = new Float32Array(NU + 1), rowM = new Float32Array(NU + 1);
{
  let amax = 0;
  for (let i = 0; i <= NU; i++) { const [x, r] = profile(rowPhi[i]); rowX[i] = x; rowA[i] = r * r; amax = Math.max(amax, r * r); }
  // rowM = the filling in this slice; the rounded tips are not weak spots
  for (let i = 0; i <= NU; i++) { const dx = Math.abs(rowX[Math.min(NU, i + 1)] - rowX[Math.max(0, i - 1)]) / 2; rowM[i] = rowA[i] * dx; rowA[i] = Math.max(rowA[i], 0.45 * amax) / amax; }
}
rLam.fill(1);
function pullField(pr) {
  const xg = pr.p.x;
  // which end the finger holds; the other end is the anchor
  const sig = Math.abs(xg) > 0.25 ? Math.sign(xg) : (pr.D.x >= 0 ? 1 : -1);
  // pushing the end back into the body: the beads only bunch up a little
  const Dx = sig * pr.D.x >= 0 ? pr.D.x : -sig * 0.2 * Math.tanh(Math.abs(pr.D.x) / 0.2);
  const i0 = sig > 0 ? 0 : NU, di = sig > 0 ? 1 : -1;
  let Mt = 0; for (let i = 0; i <= NU; i++) Mt += rowM[i];
  const span = Math.max(0.5, sig * xg + HL), m2 = 0.26 * span;
  let M = 0, K = 0;
  for (let n = 0, i = i0; n <= NU; n++, i += di) {
    const sx = sig * rowX[i] + HL;
    M += rowM[i] / Mt;
    const held = 1 - THREE.MathUtils.smoothstep(sx, span - m2, span);
    // the waist gives only a little more than the lobes (exponent -1.2, it used to be -6 and drew out a dough neck)
    rK[i] = sx > span ? 0 : M * THREE.MathUtils.smoothstep(M, 0.04, 0.22) * Math.pow(rowA[i], -1.2) * held;
  }
  rW[i0] = 0;
  for (let n = 1, i = i0 + di; n <= NU; n++, i += di) { const dx = Math.abs(rowX[i] - rowX[i - di]); K += 0.5 * (rK[i] + rK[i - di]) * dx; rW[i] = K; }
  K = Math.max(1e-6, K);
  for (let i = 0; i <= NU; i++) { rW[i] /= K; rLam[i] = THREE.MathUtils.clamp(1 + sig * Dx * rK[i] / K, 0.85, DM.lamMax); }
  // sideways and lift: the grabbed lobe follows, the far one trails
  const endness = THREE.MathUtils.smoothstep(Math.abs(xg), 0.3, 0.8);
  for (let i = 0; i <= NU; i++) { const d = (rowX[i] - xg) * sig, g = 0.12 + 0.88 * Math.exp(-d * d / 1.1); rT[i] = d >= 0 ? Math.max(g, endness) : g; }
  return (pullField.last = { Dx, sig, xg, span, pr });
}
function updateShell(dt) {
  const a = geo.attributes.position.array;
  const prs = [...presses.values()];
  const fields = prs.filter(p => p.D.lengthSq() > 1e-7).map(pullField).filter(Boolean);
  const sq = squash;
  const sy = 1 - sq * 0.55, sxz = 1 / Math.sqrt(Math.max(0.3, sy));
  let pushIn = 0; for (const pr of prs) if (!pr.pull) pushIn += Math.max(0, pr.depth);
  // the beads a finger pushes in have to go somewhere: the whole body widens a touch
  const swell = 1 + 0.03 * Math.min(0.5, pushIn);   // 12-10 21:4x was 0.07, the whole body jumped wider on every press
  const st = stretch, ax = stretchAxis.x, az = stretchAxis.z;
  // 12-10 beads: a broad stretch zone (it was narrow and made a neck in the waist)
  const E2 = Math.hypot(HL * ax, RZ * az), sgm2 = Math.max(0.6, 0.85 * E2), tE2 = Math.tanh(E2 / sgm2);
  // beads shifting: the lump pattern drifts while the toy moves
  const cph = Math.cos(beadPhase), sph = Math.sin(beadPhase);
  // a flat frame round each finger, so the folds can run round it like spokes
  for (const pr of prs) { const ref = Math.abs(pr.n.y) < 0.9 ? UP : X_AX; pr.t1 = (pr.t1 || new THREE.Vector3()).crossVectors(pr.n, ref).normalize(); pr.t2 = (pr.t2 || new THREE.Vector3()).crossVectors(pr.n, pr.t1); }
  let maxDef = 0;
  for (let v = 0, i = 0; v < VN; v++, i += 3) {
    const bx = base[i], by = base[i + 1], bz = base[i + 2], nx = baseNrm[i], ny = baseNrm[i + 1], nz = baseNrm[i + 2];
    let x = bx, y = by, z = bz, dk = 0, la = 0;
    const lump = lumpA[v] * cph + lumpB[v] * sph;
    // presses: a rounded dent, the beads shoved out into a lumpy shoulder around it
    for (const pr of prs) {
      if (Math.abs(pr.depth) < 1e-4) continue;
      const r = DM.dentR, dx = bx - pr.p.x, dy = by - pr.p.y, dz = bz - pr.p.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 1.8) continue;
      const d = Math.sqrt(d2), dent = Math.exp(-d2 / (r * r)) * pr.depth;
      x -= pr.n.x * dent; y -= pr.n.y * dent; z -= pr.n.z * dent;
      const ring = (Math.exp(-Math.pow((d - r * 1.45) / (r * 0.65), 2)) * 0.24 + Math.exp(-d2 / 0.8) * (1 - Math.exp(-d2 / (r * r))) * 0.16) * pr.depth * DM.ring * (1 + 0.55 * lump);
      x += nx * ring; y += ny * ring; z += nz * ring;
      dk += Math.max(0, dent);
      // ref mode: the skin round a deep finger crumples into big folds running out from it, a little uneven
      if (DM.fold > 0 && pr.depth > 0) {
        const ang = Math.atan2(dx * pr.t2.x + dy * pr.t2.y + dz * pr.t2.z, dx * pr.t1.x + dy * pr.t1.y + dz * pr.t1.z);
        const env = Math.exp(-Math.pow((d - r * 1.25) / (r * 0.7), 2));
        // creases only go in (sharp valleys, broad smooth skin between), so nothing pokes out past the outline
        const cr = 0.5 + 0.5 * Math.cos(4 * ang + 3 * d + (pr.ph || 0)), f = -DM.fold * pr.depth * env * cr * cr * cr * (0.6 + 0.6 * Math.abs(lumpA[v]));
        x += nx * f; y += ny * f; z += nz * f;
        dk += Math.max(0, -f) * 1.5;
      }
      la += DM.pressLump * 0.06 * Math.abs(pr.depth) * Math.exp(-d2 / 0.45);
    }
    if (swell > 1.0001) { x *= swell; z *= swell; }
    // single-finger pull: each slice gets a little longer and a little thinner, the grabbed lobe comes along
    for (const f of fields) {
      const row = (v / (NV + 1)) | 0, lam = rLam[row], w = rW[row], wt = rT[row];
      const cq = Math.pow(lam, lam < 1 ? -0.6 : -0.45), cy = 1 / (lam * cq);
      z *= cq; y = FLOOR + (y - FLOOR) * cy;
      x += f.Dx * w; z += f.pr.D.z * wt; y += f.pr.D.y * wt;
      // where the skin goes taut the beads bunch and show through
      la += 0.05 * Math.abs(lam - 1) + 0.018 * f.pr.D.length();
      // ref mode: long creases down the stretched part
      if (DM.crease > 0 && lam > 1.02) { const th = (v % (NV + 1)) / NV * Math.PI * 2, c = DM.crease * Math.min(1, lam - 1) * Math.cos(9 * th + 2 * bx) * (0.6 + 0.5 * lumpA[v]); x += nx * c; y += ny * c; z += nz * c; dk += Math.max(0, -c) * 1.5; }
    }
    // two-finger stretch (or squeeze): drawn out evenly along the line between the fingers, the skin taut, beads bunching
    if (Math.abs(st) > 1e-4) {
      const along = x * ax + z * az, px = x - ax * along, pz = z - az * along;
      const sech = 1 / Math.cosh(along / sgm2), lam = Math.max(0.6, 1 + st * (E2 / sgm2) * sech * sech / tE2);
      const na = along + st * E2 * Math.tanh(along / sgm2) / tE2;
      const cy = Math.pow(lam, -0.5), cq = 1 / (lam * cy);
      x = ax * na + px * cq; z = az * na + pz * cq; y = FLOOR + (y - FLOOR) * cy;
      la += 0.045 * Math.abs(st);
      if (DM.crease > 0 && lam > 1.02) { const th = (v % (NV + 1)) / NV * Math.PI * 2, c = DM.crease * Math.min(1, lam - 1) * Math.cos(9 * th + 2 * along) * (0.6 + 0.5 * lumpA[v]); x += nx * c; y += ny * c; z += nz * c; dk += Math.max(0, -c) * 1.5; }
    }
    // flatten: lower and wider, bottom stays on the table, beads spread out under the skin
    if (Math.abs(sq) > 1e-4) { y = FLOOR + (y - FLOOR) * sy; x *= sxz; z *= sxz; la += 0.03 * Math.abs(sq); }
    // the bead lumps themselves, only where the toy is being worked (smooth at rest)
    if (la > 1e-4) { const e = Math.min(DM.lumpMax, la) * lump * THREE.MathUtils.smoothstep(by - FLOOR, 0.02, 0.15); x += nx * e; y += ny * e; z += nz * e; }
    if (y < FLOOR + 0.004) y = FLOOR + 0.004;
    a[i] = x; a[i + 1] = y; a[i + 2] = z;
    const ddx = x - bx, ddy = y - by, ddz = z - bz, dd = ddx * ddx + ddy * ddy + ddz * ddz; if (dd > maxDef) maxDef = dd;
    const c = 1 - Math.min(0.3, dk * 1.2); cav[v] += (c - cav[v]) * Math.min(1, dt * 14 + (cav[v] === 0 ? 1 : 0));
    shade[i] = shade[i + 1] = shade[i + 2] = cav[v];
  }
  lastDeform = Math.sqrt(maxDef);
  geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.computeVertexNormals(); fixNormals(); geo.computeBoundingSphere();
  // contact shadow follows the footprint
  geo.computeBoundingBox(); const bb = geo.boundingBox;
  contact.position.x = (bb.min.x + bb.max.x) / 2; contact.position.z = (bb.min.z + bb.max.z) / 2;
  contact.scale.set((bb.max.x - bb.min.x) * 1.12, (bb.max.z - bb.min.z) * 1.25, 1);
}

// ---------- pointers ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let rotating = null;
// touch target: a fixed, invisible copy of the resting peanut. Aiming at the dented surface makes the dent chase its own hit point.
const aimGeo = new THREE.BufferGeometry(); aimGeo.setIndex(idx); aimGeo.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3)); aimGeo.computeVertexNormals();
const aim = new THREE.Mesh(aimGeo, new THREE.MeshBasicMaterial()); aim.scale.setScalar(1.03); aim.visible = false; group.add(aim);
function setRay(x, y) { ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); }
function hitAt(x, y) {
  setRay(x, y);
  const hit = ray.intersectObject(aim, false)[0]; if (!hit) return null;
  const p = group.worldToLocal(hit.point.clone()).divideScalar(1.03);
  if (p.y < FLOOR + 0.05) p.y = FLOOR + 0.05;
  const n = hit.face ? hit.face.normal.clone().normalize() : p.clone().normalize();
  return { p, n };
}
// where the finger is on a level plane at height h, in the toy's own (turned) frame
const lvl = new THREE.Plane(), tmpW = new THREE.Vector3();
function onLevel(x, y, h) {
  setRay(x, y); lvl.set(UP, -h);
  if (!ray.ray.intersectPlane(lvl, tmpW)) return null;
  return tmpW.clone().applyAxisAngle(UP, -group.rotation.y);
}
const heldCount = () => { let n = 0; for (const p of presses.values()) if (p.held) n++; return n; };
canvas.addEventListener('pointerdown', e => {
  initAudio(); try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  const h = hitAt(e.clientX, e.clientY);
  if (!h) return;   // 12-10: empty space no longer turns the scene (she moved it by accident while squeezing); the view ball in stage.js turns it
  const gy = h.p.y + 0;   // pull along a level plane at the grab height
  presses.set(e.pointerId, { id: e.pointerId, p: h.p, n: h.n, depth: 0, dv: 0, target: 0, ph: Math.random() * 6.28, t0: clock(), x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, held: true, moved: 0, pull: false, gy, g0: null, D: new THREE.Vector3(), Dv: new THREE.Vector3(), Dt: new THREE.Vector3() });
  coach.touched();
});
canvas.addEventListener('pointermove', e => {
  if (rotating && rotating.id === e.pointerId) { orbit(rotating.r + (e.clientX - rotating.x) * 0.008); if (Math.abs(e.clientX - rotating.x) > 30) coach.done('turn'); return; }
  const pr = presses.get(e.pointerId); if (!pr || !pr.held) return;
  const step = Math.hypot(e.clientX - pr.x, e.clientY - pr.y); pr.moved += step; pr.x = e.clientX; pr.y = e.clientY;
  if (heldCount() !== 1) return;   // two fingers: the stretch in step() takes over
  if (!pr.pull && Math.hypot(pr.x - pr.x0, pr.y - pr.y0) > 14) {
    pr.pull = true; pr.target = Math.min(pr.target, 0.05);
    pr.g0 = onLevel(pr.x0, pr.y0, pr.gy);
  }
  if (pr.pull && pr.g0) {
    const g = onLevel(e.clientX, e.clientY, pr.gy); if (!g) return;
    const D = g.sub(pr.g0); D.y = 0; const L = D.length();
    // 12-10 beads: the skin goes taut after a short stretch (it used to run out to 1.5 and make a long dough neck)
    if (L > 1e-6) D.multiplyScalar(DM.pullMax * Math.tanh(L / DM.pullMax) / L);
    // and lifts a touch off the table as it comes up
    D.y = Math.min(0.1, D.length() * 0.15);
    pr.Dt.copy(D);
    if (D.length() > 0.2) coach.done('stretch');
  }
});
function endPointer(e) {
  if (rotating && rotating.id === e.pointerId) { rotating = null; return; }
  const pr = presses.get(e.pointerId); if (!pr) return;
  // Press = one quick press lifted without dragging; a longer still hold is Flatten (ticked in step)
  if (!pr.pull && !pr.multi && pr.moved < 14 && clock() - pr.t0 < 900 && pr.depth > 0.06) coach.done('press');
  pr.held = false; pr.target = 0; pr.Dt.set(0, 0, 0);
}
canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);

// ---------- camera ----------
function resize() { renderer.setSize(innerWidth, innerHeight, false); fitToy(camera, innerWidth, innerHeight, group, { scale: 1.0 }); }   // 12-11 16:3x she: a little bigger on screen (was 1.12)
addEventListener('resize', resize); resize();
group.rotation.y = -0.55;   // lying at an angle, like it was just put down

// drag on empty space = walk around the table: toy, table, props and the light all turn together
const turnBase = group.rotation.y, key0 = key.position.clone();
function orbit(a) {
  setTurn(a); group.rotation.y = turnBase + a;
  key.position.copy(key0).applyAxisAngle(UP, a);
  if (scene.environmentRotation) scene.environmentRotation.y = a;
}

// ---------- how-to bar, goal line and ghost hand: the shared kit in chrome.js (12-10 19:xx) ----------
const coach = playCoach();

// ---------- loop ----------
let last = clock();
const spread = { prev: null, start: null };
const prevD = new THREE.Vector3();
function step(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
  // how fast the toy changes shape this frame: drives the bead sound and the shifting lumps
  let activity = 0;
  // two fingers on the toy: apart = a short taut stretch, together = a squeeze along that line
  const held = [...presses.values()].filter(p => p.held);
  if (held.length === 2) {
    const [a, b] = held; const dist = Math.hypot(a.x - b.x, a.y - b.y);
    if (spread.start == null) spread.start = dist;
    for (const p of held) { p.multi = true; p.target = Math.min(p.target, 0.08); p.pull = false; p.x0 = p.x; p.y0 = p.y; p.Dt.set(0, 0, 0); }
    const raw = (dist - spread.start) / 220;
    // the skin goes taut: stretch tops out near 0.28, a squeeze near -0.18
    const want = raw >= 0 ? DM.stretchMax * Math.tanh(raw / DM.stretchMax) : -DM.squeezeMax * Math.tanh(-raw / DM.squeezeMax);
    if (want > 0.12) coach.done('stretch');   // fingers apart; pinching in is not a stretch
    spread.prev = dist;
    [stretch, stretchV] = spring(stretch, stretchV, want, HOLD_W, HOLD_Z, dt);
    const pa = onLevel(a.x, a.y, 0), pb = onLevel(b.x, b.y, 0);
    if (pa && pb) { const d = pb.sub(pa); d.y = 0; if (d.lengthSq() > 1e-6) { d.normalize(); if (d.dot(stretchAxis) < 0) d.negate(); stretchAxis.lerp(d, 0.2).normalize(); } }
  } else {
    spread.prev = null; spread.start = null;
    // let go: it pops back, one small settle
    [stretch, stretchV] = spring(stretch, stretchV, 0, REL_W, REL_Z, dt);
  }
  activity += Math.abs(stretchV) * 1.6;
  // presses: the finger sinks in fast at first (the beads give), then slowly further as they shift away; let go = a quick springy rebound
  let total = 0;
  for (const [id, pr] of presses) {
    const solo = pr.held && !pr.pull && held.length < 2;
    if (solo) { const t = (now - pr.t0) / 1000; pr.target = Math.min(DM.pressMax, DM.press0 + DM.pressGrow * (1 - Math.exp(-t / 0.7))); }
    // 12-11 16:3x she: it still twitches sometimes. The twitch was the dent snapping out in 0.15 s when a press turned into a drag or a second finger landed; now it eases out
    [pr.depth, pr.dv] = pr.held ? spring(pr.depth, pr.dv, pr.target, pr.target < pr.depth - 0.01 ? 6 : HOLD_W, 1.0, dt) : spring(pr.depth, pr.dv, 0, REL_W, REL_Z, dt);
    activity += Math.abs(pr.dv);
    if (solo) total += pr.depth;
    // the pull follows the finger while held and springs back when let go
    prevD.copy(pr.D);
    const w = pr.held ? 30 : REL_W, z = pr.held ? 0.9 : REL_Z;
    for (const c of ['x', 'y', 'z']) [pr.D[c], pr.Dv[c]] = spring(pr.D[c], pr.Dv[c], pr.Dt[c], w, z, dt);
    activity += pr.Dv.length() * 1.3;
    if (!pr.held && Math.abs(pr.depth) < 0.002 && Math.abs(pr.dv) < 0.02 && pr.D.length() < 0.003 && pr.Dv.length() < 0.02) presses.delete(id);
  }
  // holding down flattens the whole peanut a little; it pops back up on release
  [squash, squashV] = squash > 1e-5 || total > 0 || Math.abs(squashV) > 1e-5
    ? (total > 0 ? spring(squash, squashV, Math.min(DM.squashMax, total * 0.55), 7, 1.0, dt)   /* 12-10 21:4x she: pressing one spot moved/twitched the far side too much: whole-body flatten halved and eased in slower, no snap */ : spring(squash, squashV, 0, REL_W, REL_Z, dt))
    : [0, 0];
  activity += Math.abs(squashV) * 1.2;
  if (squash > 0.15 && held.length === 1 && !held[0].pull && !held[0].multi && held[0].moved < 14 && now - held[0].t0 > 900) coach.done('flatten');   // a still hold, not a drag
  // beads shift while it moves: the lump pattern drifts, and the rustle follows
  beadPhase += Math.min(3, activity) * dt * 2.2;
  beadSound(activity, dt, now);
  lastActivity = activity;
  updateShell(dt);
  drop.render(renderer, scene, camera);
}
// 12-11 the entrance: the peanut drops in a little stretched, lands with a soft squash, one bouncy hop and a smaller squash (entrance.js)
const drop = entrance({ node: group, floor: FLOOR, fall: 0.4, hops: [[0.16, 0.22]], squash: [0.17, 0.07], freq: 3.4, decay: 0.08, stretch: 0.09 });
window.__entrance = drop;
let lastActivity = 0;
function frame() { step(clock()); requestAnimationFrame(frame); }
window.__dbg = { scene, camera, group, peanut, presses, get squash() { return squash; }, get sqMem() { return 0; }, get stretch() { return stretch; } };
// test hook: the last pull's slices
window.__pull = () => ({ f: pullField.last && { ...pullField.last, pr: undefined }, lam: [...rLam].filter((_, i) => i % 4 === 0).map(x => +x.toFixed(2)), w: [...rW].filter((_, i) => i % 4 === 0).map(x => +x.toFixed(2)) });
window.__tick = (n = 1) => { for (let i = 0; i < n; i++) { skew += 33; step(clock()); } };
window.__sq = {
  get imprint() { let m = 0; for (let i = 0; i < VN; i++) if (mem[i] > m) m = mem[i]; return m; },
  get pull() { let m = 0; for (const p of presses.values()) m = Math.max(m, p.D.length()); return m; },
  get sounds() { return { preset: BEAD_SOUND, name: BEAD_PRESETS[BEAD_SOUND].name }; },
  get audio() { return actx && actx.state; },
  // largest distance any skin vertex is from rest (0 = fully back)
  get deform() { return lastDeform; },
  get activity() { return lastActivity; },
  // bead grains asked for in the last second of game time, and in total
  get grains() { const t = clock(); let n = 0; for (let k = grainLog.length - 1; k >= 0 && grainLog[k][0] > t - 1000; k--) n += grainLog[k][1]; if (grainLog.length > 4000) grainLog.splice(0, 2000); return { perSec: n, total: grainsTotal }; },
};

// ---------- UI ----------
document.getElementById('reset').onclick = () => {
  presses.clear(); squash = 0; squashV = 0; stretch = 0; stretchV = 0; coach.reset();
};
requestAnimationFrame(frame);
