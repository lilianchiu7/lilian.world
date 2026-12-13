import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { table, fitToy, getTurn, setTurn, setHomeView } from './stage.js';
import { playCoach } from './chrome.js';
import { afterFirstFrame } from './nav.js';
import { entrance } from './entrance.js';
setHomeView({ yaw: -0.2, pitch: 0.66 });   // 12-10 16:56 her screenshot: a little higher and turned a little, so more of the top shows

// ---------- tunables (panel) ----------
const S = { depth: 0.4, spring: 7, hard: 0.7, rub: 'soft' };   // 12-11 16:3x she: "it feels soft, I want to press deep in and have it crumble": deeper press, breaks sooner
try { Object.assign(S, JSON.parse(localStorage.getItem('squishy-settings') || '{}')); } catch (e) {}

// ---------- renderer / scene ----------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
const key = new THREE.DirectionalLight(0xfff3e0, 2.2);
key.position.set(2.5, 6, 3.5); key.castShadow = true;
key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 6;
Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
scene.add(key, new THREE.HemisphereLight(0xfffaf0, 0xe8d6c0, 0.6));
const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.16 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

const group = new THREE.Group(); scene.add(group);

// ---------- butter shape ----------
const W = 3.0, H = 0.9, D = 0.96, R = 0.2, T = 0.06;   // size, corner radius, crust offset (12-10 r2 she: the wax is a little too thin, was 0.05)
const TW = 0.02;   // 12-10 21:4x she: a bit less thick than 0.028, it stopped feeling crisp
//   // 12-10 r2: the wax is now a real slab this thick (it was a single paper-thin surface), so broken edges and fallen chips show a body
const GROUND_Y = -H / 2 - T;
ground.position.y = GROUND_Y; ground.visible = false; scene.add(table(GROUND_Y));   // the oak table catches the shadow now

function roundedBox(w, h, d, r, seg) {
  const g = new THREE.BoxGeometry(w, h, d, seg[0], seg[1], seg[2]);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  const m = mergeVertices(g, 1e-5);
  const p = m.attributes.position, v = new THREE.Vector3(), inner = new THREE.Vector3();
  const nrm = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    inner.set(THREE.MathUtils.clamp(v.x, -w / 2 + r, w / 2 - r), THREE.MathUtils.clamp(v.y, -h / 2 + r, h / 2 - r), THREE.MathUtils.clamp(v.z, -d / 2 + r, d / 2 - r));
    const n = v.clone().sub(inner); if (n.lengthSq() < 1e-9) n.set(0, 1, 0); n.normalize();
    v.copy(inner).addScaledVector(n, r); p.setXYZ(i, v.x, v.y, v.z); n.toArray(nrm, i * 3);
  }
  m.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return m;
}
// outward normal of the rounded box at a local point (used for dent direction)
function shapeNormal(pt, out) {
  out.set(THREE.MathUtils.clamp(pt.x, -W / 2 + R, W / 2 - R), THREE.MathUtils.clamp(pt.y, -H / 2 + R, H / 2 - R), THREE.MathUtils.clamp(pt.z, -D / 2 + R, D / 2 - R));
  out.subVectors(pt, out); if (out.lengthSq() < 1e-9) out.set(0, 1, 0); return out.normalize();
}

// label texture for the soft core
function labelTexture() {
  const c = document.createElement('canvas'); c.width = 1600; c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#F5D766'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#1F4E8C'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '900 190px Helvetica, Arial, sans-serif'; x.fillText('BUTTER', 930, 285);
  x.font = '800 46px Helvetica, Arial, sans-serif'; x.fillText('SALTED', 1180, 150);
  x.font = 'italic 900 112px Georgia, serif'; x.fillText('4oz.', 330, 245);
  x.font = '600 32px Helvetica, Arial, sans-serif'; x.fillText('NET WT. (113 g)', 330, 330);
  x.fillRect(560, 400, 740, 6);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const coreGeo = roundedBox(W, H, D, R, [60, 18, 20]);
{ // planar UVs from top view so the label sits on top
  const p = coreGeo.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / W + 0.5; uv[i * 2 + 1] = 0.5 - p.getZ(i) / D; }
  coreGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
const coreBase = coreGeo.attributes.position.array.slice();
const coreNrm = coreGeo.attributes.normal.array.slice();
const coreMat = new THREE.MeshPhysicalMaterial({ map: labelTexture(), roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4, sheen: 0.4, sheenColor: new THREE.Color(0xfff2b0) });
const core = new THREE.Mesh(coreGeo, coreMat); core.castShadow = true; core.receiveShadow = true; group.add(core);

// ---------- wax crust split into flakes ----------
const crustMat = new THREE.MeshPhysicalMaterial({ color: 0xF2E2A6, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2, side: THREE.DoubleSide, transparent: true, opacity: 0.58, depthWrite: true });   // 12-10 21:4x thinner slab, a touch more see-through (0.58 x2 = 0.82)
//   // 12-10 r2: the flakes are slabs now, so you look through two wax skins (outer + inner): 0.63 each = 0.86 together, a touch denser than the single 0.8 skin before
let shellP = null, shellN = null, shellI = null;
// ---------- 12-10 r5 she: "the wax pieces don't all need jagged sawtooth edges on every side, and they're so evenly jagged; they look like pasta or little biscuits" ----------
// Cause: a flake used to be every whole shell triangle nearest one seed, so every border was a staircase along the mesh (period = one triangle, ~0.05).
// Now the crust is broken the way a hard shell cracks: one straight crack at a time across one piece (so the pattern has T-junctions),
// each crack cut exactly through the triangles. Most cracks are straight, about half bend very slightly, about a quarter are rough
// over only part of their length (random spacing and height, sometimes angular, sometimes soft), never along all of it.
// A few cracks shave a thin strip or a corner off a piece, which gives the long slivers and the crumbs.
// A piece is a list of convex polygons inside shell triangles: { t: triangle, b: barycentric coords [u,v,w, u,v,w, ...] }.
const QK = v => Math.round(v * 2e4);
function polyPts(q) {   // cached: a polygon never changes once made
  if (q.L) return q.L;
  const t = q.t * 3, ia = shellI[t] * 3, ib = shellI[t + 1] * 3, ic = shellI[t + 2] * 3, p = shellP, n = shellN, out = [];
  for (let k = 0; k < q.b.length; k += 3) {
    const u = q.b[k], v = q.b[k + 1], w = q.b[k + 2];
    const P = [p[ia] * u + p[ib] * v + p[ic] * w, p[ia + 1] * u + p[ib + 1] * v + p[ic + 1] * w, p[ia + 2] * u + p[ib + 2] * v + p[ic + 2] * w];
    let N = [n[ia] * u + n[ib] * v + n[ic] * w, n[ia + 1] * u + n[ib + 1] * v + n[ic + 1] * w, n[ia + 2] * u + n[ib + 2] * v + n[ic + 2] * w];
    const l = Math.hypot(N[0], N[1], N[2]) || 1; N = [N[0] / l, N[1] / l, N[2] / l];
    out.push({ P, N, k: QK(P[0]) + ',' + QK(P[1]) + ',' + QK(P[2]) });
  }
  return (q.L = out);
}
function polyArea(L) {
  let a = 0; for (let k = 1; k < L.length - 1; k++) { const A = L[0].P, B = L[k].P, C = L[k + 1].P; const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]]; a += Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]) / 2; }
  return a;
}
function pieceArea(polys) { let a = 0; for (const q of polys) a += q.a ?? (q.a = polyArea(polyPts(q))); return a; }
// one crack: a plane (n, d) through the shell, plus an optional slight bend and an optional rough stretch, both measured along the crack (axis)
function crackFn(n, d, axis, sC, rough) {
  const c = { n, d, axis, sC, bend: Math.random() < 0.5 ? (Math.random() - 0.5) * 0.12 : 0, knots: null, cache: new Map() };
  if (rough) {
    const ks = [], vs = []; let s = sC - 2.2;
    while (s < sC + 2.2) { ks.push(s); vs.push((Math.random() * 2 - 1) * (Math.random() < 0.3 ? 0.35 : 1)); s += 0.08 + Math.random() * 0.13; }   // knot spacing 0.08-0.21, random height: no regular teeth
    c.knots = ks; c.vals = vs; c.amp = 0.014 + Math.random() * 0.032; c.soft = Math.random() < 0.4;
    c.w0 = sC + (Math.random() - 0.5) * 0.35; c.hw = 0.07 + Math.random() * 0.2;   // rough only over this stretch of the crack
  }
  return c;
}
function crackAt(c, i) {   // value at shell vertex i (the crack runs where it changes sign); linear inside each triangle
  let f = c.cache.get(i); if (f !== undefined) return f;
  const p = shellP, x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
  f = c.n.x * x + c.n.y * y + c.n.z * z - c.d;
  const s = c.axis.x * x + c.axis.y * y + c.axis.z * z;
  if (c.bend) f += c.bend * (s - c.sC) * (s - c.sC);
  if (c.knots) {
    const win = 1 - THREE.MathUtils.smoothstep(Math.abs(s - c.w0), c.hw, c.hw + 0.05);
    if (win > 0) {
      const K = c.knots; let j = 0; while (j < K.length - 2 && K[j + 1] < s) j++;
      let t = THREE.MathUtils.clamp((s - K[j]) / (K[j + 1] - K[j]), 0, 1); if (c.soft) t = t * t * (3 - 2 * t);
      f += win * c.amp * (c.vals[j] * (1 - t) + c.vals[j + 1] * t);
    }
  }
  c.cache.set(i, f); return f;
}
function splitPolys(polys, c) {
  const neg = [], pos = [];
  for (const q of polys) {
    const t = q.t * 3, fa = crackAt(c, shellI[t]), fb = crackAt(c, shellI[t + 1]), fc = crackAt(c, shellI[t + 2]), b = q.b, m = b.length / 3;
    const fv = []; let anyN = false, anyP = false;
    for (let k = 0; k < m; k++) { const f = b[k * 3] * fa + b[k * 3 + 1] * fb + b[k * 3 + 2] * fc; fv.push(f); if (f < 0) anyN = true; else anyP = true; }
    if (!anyP) { neg.push(q); continue; } if (!anyN) { pos.push(q); continue; }
    const A = [], B = [];
    for (let k = 0; k < m; k++) {
      const k2 = (k + 1) % m, f1 = fv[k], f2 = fv[k2];
      (f1 < 0 ? A : B).push(b[k * 3], b[k * 3 + 1], b[k * 3 + 2]);
      if ((f1 < 0) !== (f2 < 0)) { const s = f1 / (f1 - f2); for (const L of [A, B]) L.push(b[k * 3] + (b[k2 * 3] - b[k * 3]) * s, b[k * 3 + 1] + (b[k2 * 3 + 1] - b[k * 3 + 1]) * s, b[k * 3 + 2] + (b[k2 * 3 + 2] - b[k * 3 + 2]) * s); }
    }
    if (A.length >= 9) neg.push({ t: q.t, b: A }); if (B.length >= 9) pos.push({ t: q.t, b: B });
  }
  return [neg, pos];
}
function components(polys) {   // polygons that share an edge stay together
  const par = polys.map((_, i) => i), find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  const seen = new Map();
  polys.forEach((q, i) => {
    if (!q.E) { const L = polyPts(q); q.E = []; for (let k = 0; k < L.length; k++) { const a = L[k].k, b = L[(k + 1) % L.length].k; if (a !== b) q.E.push(a < b ? a + '|' + b : b + '|' + a); } }
    for (const key of q.E) { const j = seen.get(key); if (j === undefined) seen.set(key, i); else par[find(i)] = find(j); }
  });
  const groups = new Map(); polys.forEach((q, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(q); });
  return [...groups.values()];
}
function pieceFrame(polys) {   // area-weighted centre and normal, and a random area-weighted point with its normal
  const ctr = new THREE.Vector3(), an = new THREE.Vector3(); let A = 0; const cum = [];
  for (const q of polys) { const L = polyPts(q), a = q.a ?? (q.a = polyArea(L)); A += a; cum.push(A); for (const v of L) { ctr.x += v.P[0] * a / L.length; ctr.y += v.P[1] * a / L.length; ctr.z += v.P[2] * a / L.length; an.x += v.N[0] * a; an.y += v.N[1] * a; an.z += v.N[2] * a; } }
  ctr.divideScalar(A || 1); an.normalize();
  const r = Math.random() * A; let i = cum.findIndex(c => c >= r); if (i < 0) i = polys.length - 1;
  const L = polyPts(polys[i]), P = new THREE.Vector3(), N = new THREE.Vector3();
  for (const v of L) { P.x += v.P[0] / L.length; P.y += v.P[1] / L.length; P.z += v.P[2] / L.length; N.x += v.N[0]; N.y += v.N[1]; N.z += v.N[2]; }
  return { ctr, an, P, N: N.normalize(), A };
}
function tangentPair(nrm) { const a = Math.abs(nrm.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0); const t1 = a.cross(nrm).normalize(), t2 = nrm.clone().cross(t1); return [t1, t2]; }
function makeCrack(polys, fr) {
  const ang = Math.random() * Math.PI * 2;
  if (Math.random() < 0.5) {   // 12-11 16:3x she wants long strips: half the cracks now shave a thin sliver. shave: a crack parallel to one side, near it (a sliver, or a crumb if it lands on a corner)
    const [t1, t2] = tangentPair(fr.an), dir = t1.multiplyScalar(Math.cos(ang)).add(t2.multiplyScalar(Math.sin(ang)));
    let mx = -1e9; for (const q of polys) for (const v of polyPts(q)) mx = Math.max(mx, dir.x * v.P[0] + dir.y * v.P[1] + dir.z * v.P[2]);
    const axis = fr.an.clone().cross(dir).normalize();
    return crackFn(dir, mx - (0.018 + Math.random() * 0.05), axis, axis.dot(fr.ctr), Math.random() < 0.25);
  }
  const [t1, t2] = tangentPair(fr.N), dir = t1.multiplyScalar(Math.cos(ang)).add(t2.multiplyScalar(Math.sin(ang)));   // through: a straight line across the piece, through a random point of it
  const n = fr.N.clone().cross(dir).normalize();
  return crackFn(n, n.dot(fr.P), dir, dir.dot(fr.P), Math.random() < 0.4);
}
// break `polys` into about `want` pieces, crack by crack; a crack that would leave a piece smaller than minA is thrown away
function shatter(polys, want, minA, crumbA) {
  const pieces = components(polys).map(p => ({ p, a: pieceArea(p) }));
  for (let tries = 0; pieces.length < want && tries < want * 8; tries++) {
    let tot = 0; for (const x of pieces) tot += Math.pow(x.a, 1.6);
    let r = Math.random() * tot, i = 0; for (; i < pieces.length - 1; i++) { r -= Math.pow(pieces[i].a, 1.6); if (r <= 0) break; }
    const pc = pieces[i], c = makeCrack(pc.p, pieceFrame(pc.p));
    const [A, B] = splitPolys(pc.p, c); if (!A.length || !B.length) continue;
    const parts = [...components(A), ...components(B)].map(p => ({ p, a: pieceArea(p) }));
    const floor = Math.random() < 0.15 ? crumbA : minA;
    if (parts.length < 2 || parts.some(x => x.a < floor)) continue;
    pieces.splice(i, 1, ...parts);
  }
  return pieces.map(x => x.p);
}
// the slab for one piece: outer skin, inner skin (thickness tw, a little thicker on one side), side walls along its border
function slabGeo(polys, tw = TW) {
  const Ls = polys.map(polyPts), ctr = new THREE.Vector3(), avgN = new THREE.Vector3(); let area = 0;
  Ls.forEach((L, i) => { const a = polys[i].a ?? (polys[i].a = polyArea(L)); area += a; for (const v of L) { ctr.x += v.P[0] * a / L.length; ctr.y += v.P[1] * a / L.length; ctr.z += v.P[2] * a / L.length; avgN.x += v.N[0] * a; avgN.y += v.N[1] * a; avgN.z += v.N[2] * a; } });
  ctr.divideScalar(area || 1); avgN.normalize();
  const [t1] = tangentPair(avgN), ext = Math.max(0.05, Math.sqrt(area)), taper = (Math.random() - 0.5) * 0.16;   // 12-11 16:3x: nearly even, so the unbroken crust has no patchy thickness
  const th = P => tw * THREE.MathUtils.clamp(1 + taper * ((P[0] - ctr.x) * t1.x + (P[1] - ctr.y) * t1.y + (P[2] - ctr.z) * t1.z) / ext, 0.6, 1.45);
  const pos = [], rn = [], dn = [];
  const put = (v, s, nn) => { const d = s ? th(v.P) : 0; pos.push(v.P[0] - v.N[0] * d, v.P[1] - v.N[1] * d, v.P[2] - v.N[2] * d); rn.push(...nn); dn.push(...v.N); };
  const edges = new Map();
  for (const L of Ls) {
    for (let k = 1; k < L.length - 1; k++) {
      const a = L[0], b = L[k], c = L[k + 1];
      put(a, 0, a.N); put(b, 0, b.N); put(c, 0, c.N);
      put(a, 1, a.N.map(x => -x)); put(c, 1, c.N.map(x => -x)); put(b, 1, b.N.map(x => -x));
    }
    for (let k = 0; k < L.length; k++) { const u = L[k], v = L[(k + 1) % L.length]; if (u.k === v.k) continue; const key = u.k < v.k ? u.k + '|' + v.k : v.k + '|' + u.k; const e = edges.get(key); if (e) e.n++; else edges.set(key, { u, v, n: 1 }); }
  }
  const skinN = pos.length / 3;   // 12-11 16:3x: the side walls come after this, in their own group, so an unbroken piece can hide them
  for (const { u, v, n: cnt } of edges.values()) {
    if (cnt !== 1) continue;   // only the piece's border gets a wall
    const ex = v.P[0] - u.P[0], ey = v.P[1] - u.P[1], ez = v.P[2] - u.P[2], mx = (u.N[0] + v.N[0]) / 2, my = (u.N[1] + v.N[1]) / 2, mz = (u.N[2] + v.N[2]) / 2;
    const w = new THREE.Vector3(ey * mz - ez * my, ez * mx - ex * mz, ex * my - ey * mx).normalize().toArray();
    put(u, 0, w); put(v, 1, w); put(v, 0, w);
    put(u, 0, w); put(u, 1, w); put(v, 1, w);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(rn), 3));
  g.addGroup(0, skinN, 0); g.addGroup(skinN, pos.length / 3 - skinN, 1);
  return { g, pos: new Float32Array(pos), dn: new Float32Array(dn), ctr, avgN, area };
}
// now and then a fallen piece has one corner curled up a little, the way thin wax peels
function curlCorner(geo, nrm, odds) {
  if (Math.random() > odds) return;
  const p = geo.attributes.position, [t1, t2] = tangentPair(nrm), a = Math.random() * Math.PI * 2, dir = t1.multiplyScalar(Math.cos(a)).add(t2.multiplyScalar(Math.sin(a)));
  let mx = -1e9, cx = 0, cy = 0, cz = 0; for (let i = 0; i < p.count; i++) { const d = p.getX(i) * dir.x + p.getY(i) * dir.y + p.getZ(i) * dir.z; if (d > mx) { mx = d; cx = p.getX(i); cy = p.getY(i); cz = p.getZ(i); } }
  geo.computeBoundingSphere(); const r = geo.boundingSphere.radius * (0.5 + Math.random() * 0.4), lift = 0.015 + Math.random() * 0.03;
  for (let i = 0; i < p.count; i++) { const d = Math.hypot(p.getX(i) - cx, p.getY(i) - cy, p.getZ(i) - cz), k = Math.max(0, 1 - d / r); if (k > 0) { const h = lift * k * k; p.setXYZ(i, p.getX(i) + nrm.x * h, p.getY(i) + nrm.y * h, p.getZ(i) + nrm.z * h); } }
  p.needsUpdate = true; geo.computeBoundingSphere();   // normals kept: the curl is small and the skin stays smoothly lit
}
let flakes = [];
const WALL_HIDDEN = new THREE.MeshBasicMaterial({ visible: false });   // an unbroken piece shows no seam; its walls appear when it cracks
function buildCrust() {
  for (const f of flakes) { f.mesh.removeFromParent(); f.mesh.geometry.dispose(); }
  flakes = [];
  const shell = roundedBox(W + 2 * T, H + 2 * T, D + 2 * T, R + T, [62, 20, 22]);
  shellP = shell.attributes.position.array; shellN = shell.attributes.normal.array; shellI = shell.index.array;   // kept, so a fallen chip can be cracked again on the table
  const all = []; for (let t = 0; t < shellI.length / 3; t++) all.push({ t, b: [1, 0, 0, 0, 1, 0, 0, 0, 1] });
  // 12-11 r6 she: the chips are too big. About twice as many pieces, so each one is about half the size
  for (const polys of shatter(all, 230 + Math.floor(Math.random() * 20), 0.0045, 0.0012)) {   // 12-11 16:3x she: still too big, too few: about twice as many again
    const tw = TW * (0.96 + Math.random() * 0.08);   // 12-11 16:3x she: "it can't already be broken at the start": every piece the same thickness, walls hidden until it cracks
    const { g, pos, dn, ctr, avgN, area } = slabGeo(polys, tw);
    const mesh = new THREE.Mesh(g, [crustMat, WALL_HIDDEN]); mesh.castShadow = true; group.add(mesh);
    flakes.push({ mesh, base: pos, nrm: dn, ctr, avgN, hp: 1, stage: 0, attached: true, polys, area, tw });
  }
  totalFlakes = flakes.length; softMode = false; toast.style.opacity = 0;
}
let totalFlakes = 0, softMode = false;
const falling = [];

// ---------- camera framing ----------
function resize() { renderer.setSize(innerWidth, innerHeight, false); fitToy(camera, innerWidth, innerHeight, group, { scale: 0.95 }); }   // 12-10 14:1x one framing rule for all toys
addEventListener('resize', resize); resize();
group.rotation.y = innerHeight > innerWidth ? -0.78 : -0.4;   // 12-10 13:5x: she said a touch too tilted, so a little less turn (was -1.0)

// drag on empty space = walk around the table: toy, table, props and the light all turn together (12-10 she: 转镜头)
const turnBase = group.rotation.y, key0 = key.position.clone(), UP = new THREE.Vector3(0, 1, 0);
function orbit(a) {
  setTurn(a); group.rotation.y = turnBase + a;
  key.position.copy(key0).applyAxisAngle(UP, a);
  if (scene.environmentRotation) scene.environmentRotation.y = a;
}

// ---------- sound ----------
let actx = null, master = null; const pools = { crack: [], soft: [], long: [], rub: [], rubsoft: [] }; const live = new Set();
// iPhone: web audio follows the silent mode (videos don't), so ask for "playback" like a video would,
// and play a tiny silent <audio> once inside the first touch to switch the phone into that mode on older iOS.
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
let unlocked = false;
function unlockIOS() {
  if (unlocked) return; try { const a = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA='); a.setAttribute('playsinline', ''); const pr = a.play(); if (pr && pr.then) pr.then(() => { unlocked = true; }).catch(() => {}); } catch (e) {}
}
// 12-10 14:1x she: only the butter had sound, the water bag only after a long while, the rest none. Every touch now (start and end, any kind) creates or wakes
// the sound engine and pushes one silent sample through it, the standard way to switch sound on in iPhone Safari inside each newly opened page
const kickAudio = () => { unlockIOS(); try { if (!actx) initAudio(); if (actx.state !== 'running') actx.resume(); const b = actx.createBuffer(1, 1, 22050), s = actx.createBufferSource(); s.buffer = b; s.connect(actx.destination); s.start(0); } catch (e) {} };
for (const t of ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(t, kickAudio, { passive: true, capture: true });
addEventListener('pageshow', () => { try { if (actx && actx.state !== 'running') actx.resume(); } catch (e) {} });
async function initAudio() {
  unlockIOS();
  if (actx) { if (actx.state !== 'running') actx.resume(); return; }
  actx = new (window.AudioContext || window.webkitAudioContext)();
  if (actx.state !== 'running') actx.resume();
  master = actx.createGain(); master.gain.value = 1.1; master.connect(actx.destination);
  try {
    const man = await (await fetch('./assets/sounds.json')).json();
    for (const k of Object.keys(man)) for (const f of man[k]) {
      fetch('./assets/' + f).then(r => r.arrayBuffer()).then(b => actx.decodeAudioData(b)).then(buf => pools[k].push(buf)).catch(() => {});
    }
  } catch (e) { console.warn('sounds missing', e); }
}
afterFirstFrame(() => { try { initAudio(); } catch (e) {} });   // 12-10: decode sounds at page open, so the first squeeze already has its sound. 12-11: right after the first frame, not before it (a touch before that starts them itself, see kickAudio)
function play(kind, gain = 1, rate = 1, owner = null) {
  if (!actx || !pools[kind].length) return null;
  (window.__plays ||= {})[kind] = (window.__plays[kind] || 0) + 1;
  const src = actx.createBufferSource(); src.buffer = pools[kind][Math.floor(Math.random() * pools[kind].length)];
  src.playbackRate.value = rate * (0.93 + Math.random() * 0.14);
  const g = actx.createGain(); g.gain.value = gain; src.connect(g).connect(master);
  const h = { src, g, owner }; live.add(h); src.onended = () => live.delete(h); src.start(); return h;
}
function stopOwned(owner) { // lifting a finger cuts its sound right away
  if (!actx) return; const t = actx.currentTime;
  for (const h of [...live]) if (h.owner === owner) { h.g.gain.setTargetAtTime(0, t, 0.006); try { h.src.stop(t + 0.04); } catch (e) {} live.delete(h); }
}

// kneading the bare butter (no wax under the finger) has its own sound
const RUBVOL = { rub: 0.75, rubsoft: 1.1, soft: 2.2 };
function rubSound(pr, now, intensity) {
  if (now < pr.nextRub) return;
  const k = S.rub, h = play(k, RUBVOL[k] * Math.min(1.3, 0.45 + intensity), 1, pr.id);
  const dur = h ? h.src.buffer.duration * 1000 : 400;
  pr.nextRub = now + dur * (k === 'soft' ? 0.7 : 0.55) + Math.random() * 60;
}

// ---------- pointers ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const presses = new Map(); // pointerId -> press
let rotating = null;
function hitAt(x, y) {
  ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const targets = [core, ...flakes.filter(f => f.attached).map(f => f.mesh)];
  const hit = ray.intersectObjects(targets, false)[0]; if (!hit) return null;
  const local = group.worldToLocal(hit.point.clone()); return { local, onCrust: hit.object !== core };
}
canvas.addEventListener('pointerdown', e => {
  initAudio(); try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  if (chipAt(e.clientX, e.clientY)) { hideHintSoon(); return; }   // 12-10 r4: a fallen chip right under the finger gets crushed again; nothing else happens with this touch
  const h = hitAt(e.clientX, e.clientY);
  if (!h) return;   // 12-10 14:1x: empty space no longer turns the scene; the view ball does
  const n = shapeNormal(h.local, new THREE.Vector3());
  presses.set(e.pointerId, { id: e.pointerId, p: h.local, n, depth: 0, target: 0, t0: performance.now(), x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, held: true, nextGrain: 0, nextRub: 0, moved: 0 });
  hideHintSoon();
});
canvas.addEventListener('pointermove', e => {
  if (rotating && rotating.id === e.pointerId) { orbit(rotating.r + (e.clientX - rotating.x) * 0.008); if (Math.abs(e.clientX - rotating.x) > 30) coach.done('turn'); return; }
  const pr = presses.get(e.pointerId); if (!pr || !pr.held) return;
  pr.moved += Math.hypot(e.clientX - pr.x, e.clientY - pr.y); pr.x = e.clientX; pr.y = e.clientY;
  const h = hitAt(e.clientX, e.clientY);
  if (h) {
    const step = pr.p.distanceTo(h.local);
    if (!softMode && step > 0.004) { // rubbing scrapes the wax: damage follows the finger, not just where it started
      for (const [f, d] of nearestFlakes(h.local, 0.36)) damage(f, step * 4.5 * (1 - d / 0.36) * (0.6 + pr.depth * 3));
      pr.scraped = (pr.scraped || 0) + step; if (pr.scraped > 0.5) coach.done('rub');
    }
    if (step > 0.006 && (softMode || !nearestFlakes(h.local, 0.3).length)) rubSound(pr, performance.now(), step * 6 + pr.depth * 1.5);
    pr.p.lerp(h.local, 0.6); shapeNormal(pr.p, pr.n);
  }
});
function endPointer(e) {
  if (rotating && rotating.id === e.pointerId) { rotating = null; return; }
  const pr = presses.get(e.pointerId); if (!pr) return;
  const dt = performance.now() - pr.t0;
  stopOwned(pr.id);
  if (dt < 200 && pr.moved < 12) tapCrack(pr.p);
  pr.held = false; pr.target = 0;
}
canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);

// ---------- 12-10 r4 she: "the wax pieces that fell on the table: when I press them again, can I crush them further?" ----------
// A tap or press on a chip lying on the table breaks it into 2-4 smaller slabs that hop a little and settle again.
// A piece at about a third of its first flake or less doesn't break any more: the tap just nudges it with a tiny tick.
// Only a ray that really hits a chip (nearer than the bar) counts, so presses on the butter and touches on empty space work as before.
const CHIP_MIN = 0.34;   // share of the original flake below which a chip only nudges
function chipAt(x, y) {
  const lying = falling.filter(f => f.state === 'rest' || f.state === 'settle'); if (!lying.length) return false;
  ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const targets = [core, ...flakes.filter(f => f.attached).map(f => f.mesh), ...lying.map(f => f.m)];
  const hit = ray.intersectObjects(targets, false)[0];
  let f = hit ? lying.find(c => c.m === hit.object) : null;
  // 12-11 16:4x she: the fallen chips used to be easy to tap, now they're hard to hit. They're half the size since the crust was cut finer,
  // so a near miss counts too: the lying chip whose middle is nearest the finger on screen, within about a fingertip (30 px), unless the butter itself is right there
  if (!f && !(hit && (hit.object === core || flakes.some(x => x.attached && x.mesh === hit.object)))) {
    let best = 30 * 30; const v = new THREE.Vector3();
    for (const c of lying) { c.m.getWorldPosition(v); v.project(camera); const dx = (v.x + 1) / 2 * innerWidth - x, dy = (1 - v.y) / 2 * innerHeight - y, d = dx * dx + dy * dy; if (d < best) { best = d; f = c; } }
  }
  if (!f) return false;
  crushChip(f); return true;
}
function wake(f, v, w) {   // a lying chip goes back to the flying state (it lands and beds down again by itself)
  f.m.matrixAutoUpdate = true; f.v = v; f.w = w; f.state = 'fly'; f.hits = 0; f.life = 0;
}
function crushChip(f) {
  const polys = f.polys, a = f.area || 0;
  if (!polys || a < 0.005 || a < f.orig * CHIP_MIN) {   // 12-11 16:4x was 0.012: with the finer crust most chips were under it and only nudged   // a half can still split once (into quarters); a third or less only nudges
    wake(f, new THREE.Vector3((Math.random() - .5) * 0.5, 0.55, (Math.random() - .5) * 0.5), new THREE.Vector3(Math.random() * 4 - 2, Math.random() * 4 - 2, Math.random() * 4 - 2));
    const h = play('crack', 0.16, 1.5); if (h && actx) { const t = actx.currentTime; h.g.gain.setTargetAtTime(0, t + 0.035, 0.012); try { h.src.stop(t + 0.12); } catch (e) {} }   // a tiny tick: the first few ms of her crack clip
    return;
  }
  // how many pieces: a whole flake 2-4, a half only 2. 12-10 r5: cracked the same way as the crust (straight cracks, a few rough stretches), not by nearest triangles
  const k = a >= f.orig * 0.7 ? 2 + Math.floor(Math.random() * 3) : 2;
  const live = shatter(polys, k, Math.max(0.004, a * 0.1), Math.max(0.003, a * 0.04));
  if (live.length < 2) { wake(f, new THREE.Vector3(0, 0.55, 0), new THREE.Vector3(1, 1, 1)); return; }
  const m = f.m, at = falling.indexOf(f);
  for (const t of live) {
    const { g, ctr, avgN, area } = slabGeo(t, f.tw);
    const pos = g.attributes.position; for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) - ctr.x, pos.getY(i) - ctr.y, pos.getZ(i) - ctr.z);
    curlCorner(g, avgN, 0.2); g.computeBoundingSphere();
    const piece = new THREE.Mesh(g, crustMat); piece.castShadow = true; piece.userData.noFit = true;
    piece.quaternion.copy(m.quaternion);
    piece.position.copy(m.position).add(ctr.clone().sub(f.ctr).applyQuaternion(m.quaternion));   // each piece starts exactly where it was in the chip
    group.add(piece);
    const out = ctr.clone().sub(f.ctr).applyQuaternion(m.quaternion); out.y = 0; if (out.lengthSq() > 1e-8) out.normalize();
    const v = out.multiplyScalar(0.35 + Math.random() * 0.35).add(new THREE.Vector3((Math.random() - .5) * .2, 0.7 + Math.random() * 0.5, (Math.random() - .5) * .2));
    falling.push({ m: piece, v, w: new THREE.Vector3(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3), nrm: avgN, rad: g.boundingSphere.radius, life: 0, state: 'fly', hits: 0, polys: t, area, tw: f.tw, ctr, orig: f.orig });
  }
  m.removeFromParent(); m.geometry.dispose(); falling.splice(at, 1);
  play('crack', 0.5, 1.18);   // the same crack, quieter and a little higher: a small piece breaking
  (window.__crush ||= []).push(live.length);
}

function nearestFlakes(p, radius) {
  const out = []; for (const f of flakes) if (f.attached) { const d = f.ctr.distanceTo(p); if (d < radius) out.push([f, d]); }
  return out.sort((a, b) => a[1] - b[1]);
}
function damage(f, amt) {
  f.hp -= amt / S.hard;
  const stage = f.hp <= 0 ? 3 : f.hp < 0.35 ? 2 : f.hp < 0.72 ? 1 : 0;
  if (stage > f.stage) { f.stage = stage; f.mesh.material = crustMat; if (stage === 3) detach(f); return true; }
  return false;
}
function tapCrack(p) {
  coach.done('tap');
  const near = nearestFlakes(p, 0.45); if (!near.length) { play(S.rub, RUBVOL[S.rub] * 0.8); return; }
  damage(near[0][0], 0.55); for (const [f] of near.slice(1, 3)) damage(f, 0.2);
  play('crack', 0.9, 1.05);
}
let lastSnap = 0;
function detach(f) {
  f.attached = false; const m = f.mesh; m.material = crustMat;
  // recentre geometry on its centre so it can tumble
  const pos = m.geometry.attributes.position; for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) - f.ctr.x, pos.getY(i) - f.ctr.y, pos.getZ(i) - f.ctr.z);
  pos.needsUpdate = true; m.position.copy(f.ctr); curlCorner(m.geometry, f.avgN, 0.35); m.geometry.computeBoundingSphere(); m.userData.noFit = true;   // 12-10 r5: about 1 in 3 peels off with a corner curled
  // 12-10 r2 she: the chips must not vanish. They stay in the toy's own frame (so they turn with the table), fall, tumble a little and stay on the table until Reset
  const v = f.avgN.clone().multiplyScalar(0.7 + Math.random() * 0.5).add(new THREE.Vector3((Math.random() - .5) * .4, 0.5, (Math.random() - .5) * .4));
  if (f.avgN.y > 0.5) v.z += (f.ctr.z === 0 ? Math.sign(Math.random() - .5) : Math.sign(f.ctr.z)) * (0.8 + Math.random() * 0.4);   // top chips flick off sideways instead of landing back on the bar
  falling.push({ m, v, w: new THREE.Vector3(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3), nrm: f.avgN.clone(), rad: m.geometry.boundingSphere.radius, life: 0, state: 'fly', hits: 0, polys: f.polys, area: f.area, tw: f.tw, ctr: f.ctr.clone(), orig: f.area });
  { const t = performance.now(); if (t - lastSnap > 22) { lastSnap = t; play('crack', 0.8, 0.8 + Math.random() * 0.35); } }   // every piece that comes off snaps (a burst of pieces = a crunchy cascade, not one sound)
  const left = flakes.filter(x => x.attached).length;
  if (!softMode && left / totalFlakes < 0.08) enterSoft();
}
function enterSoft() {
  softMode = true; for (const f of flakes) if (f.attached) detach(f);
  toast.style.opacity = 1; setTimeout(() => toast.style.opacity = 0, 1800);
  coach.soft();
}

// ---------- deformation ----------
const tmp = new THREE.Vector3(), nv = new THREE.Vector3();
function deformPoint(x, y, z, nx, ny, nz, out) {
  out.set(x, y, z);
  for (const pr of presses.values()) {
    if (pr.depth < 1e-4) continue;
    const r = softMode ? 0.55 : 0.38;
    const dx = x - pr.p.x, dy = y - pr.p.y, dz = z - pr.p.z; const d2 = dx * dx + dy * dy + dz * dz; const d = Math.sqrt(d2);
    const dent = Math.exp(-d2 / (r * r)) * pr.depth;
    out.addScaledVector(pr.n, -dent);
    const ring = Math.exp(-Math.pow((d - r * 1.35) / (r * 0.55), 2)) * pr.depth * 0.22; // squeezed material bulges around the finger
    out.x += nx * ring; out.y += ny * ring; out.z += nz * ring;
  }
  return out;
}
function updateMeshes() {
  const cp = coreGeo.attributes.position.array;
  for (let i = 0; i < cp.length; i += 3) { deformPoint(coreBase[i], coreBase[i + 1], coreBase[i + 2], coreNrm[i], coreNrm[i + 1], coreNrm[i + 2], tmp); cp[i] = tmp.x; cp[i + 1] = tmp.y; cp[i + 2] = tmp.z; }
  coreGeo.attributes.position.needsUpdate = true; coreGeo.computeVertexNormals();
  for (const f of flakes) {
    if (!f.attached) continue;
    const a = f.mesh.geometry.attributes.position.array, b = f.base, n = f.nrm;
    const shrink = [1, 0.95, 0.9][f.stage] ?? 1, lift = [0, 0.014, 0.03][f.stage] ?? 0;
    for (let i = 0; i < a.length; i += 3) {
      const x = f.ctr.x + (b[i] - f.ctr.x) * shrink + f.avgN.x * lift, y = f.ctr.y + (b[i + 1] - f.ctr.y) * shrink + f.avgN.y * lift, z = f.ctr.z + (b[i + 2] - f.ctr.z) * shrink + f.avgN.z * lift;
      deformPoint(x, y, z, n[i], n[i + 1], n[i + 2], tmp); a[i] = tmp.x; a[i + 1] = tmp.y; a[i + 2] = tmp.z;
    }
    f.mesh.geometry.attributes.position.needsUpdate = true;
  }
}

// ---------- loop ----------
let last = performance.now(), dirty = true;
const toast = document.getElementById('toast');
// ---------- how-to bar, goal line and ghost hand: the shared kit in chrome.js (12-10 19:xx) ----------
const coach = playCoach();
function hideHintSoon() { coach.touched(); }
// 12-11 the entrance: a heavy bar of butter drops onto the table, one small bounce, a slight squash (entrance.js)
const drop = entrance({ node: group, floor: GROUND_Y, fall: 0.38, hops: [[0.07, 0.17]], squash: [0.08, 0.035], freq: 4.5, decay: 0.05, stretch: 0.015 });
window.__entrance = drop;
window.__dbg = { scene, group };   // 12-11: lets the bakery case export this butter (same hook the other toys have)
function frame(now) { step(now); requestAnimationFrame(frame); }
window.__tick = (n = 1) => { for (let i = 0; i < n; i++) step(performance.now()); };   // test stepper (the other toys have one too)
function step(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
  // two-finger spread
  const held = [...presses.values()].filter(p => p.held);
  if (held.length === 2) {
    const [a, b] = held; const dist = Math.hypot(a.x - b.x, a.y - b.y);
    if (spread.prev != null) {
      const grow = dist - spread.prev;
      if (grow > 1.5 && !softMode) {
        const mid = a.p.clone().add(b.p).multiplyScalar(0.5);
        for (const q of [a.p, b.p, mid]) for (const [f, d] of nearestFlakes(q, 0.6)) damage(f, grow * 0.012 * (1 - d / 0.6));
        coach.done('spread');
        if (now > spread.nextGrain) { play('crack', Math.min(1.2, 0.5 + grow * 0.05), 1, a.id); spread.nextGrain = now + 70 + Math.random() * 60; }
      }
    }
    spread.prev = dist;
  } else spread.prev = null;
  // presses
  for (const [id, pr] of presses) {
    if (pr.held) pr.target = Math.min(S.depth * (softMode ? 1.4 : 1), (now - pr.t0) / 1000 * 0.6 + 0.05);
    const k = pr.held ? 9 : S.spring; const before = pr.depth;
    pr.depth += (pr.target - pr.depth) * Math.min(1, k * dt);
    if (pr.held && now - pr.t0 > 70) {   // 12-11 16:3x: starts cracking almost at once (was 160 ms), over a wider patch, much faster, and the crackle is denser
      const rr = 0.4 + pr.depth * 1.1, near = softMode ? [] : nearestFlakes(pr.p, rr);   // the deeper she presses, the wider it breaks
      if (near.length) {
        for (const [f, d] of near) damage(f, dt * (0.15 + pr.depth) * 9 * (1 - d / rr));
        if (now > pr.nextGrain) { const h = play('crack', 0.45 + pr.depth * 2, 0.95 + Math.random() * 0.2, id); pr.nextGrain = now + (h ? h.src.buffer.duration * 1000 * 0.3 : 50) + Math.random() * 25; }
      } else if (pr.depth > before + 1e-4) {
        rubSound(pr, now, pr.depth * 2.5);
      }
    }
    if (softMode && pr.held && pr.moved < 14 && now - pr.t0 > 600) coach.done('hold');   // Hold = the soft butter, finger kept still
    if (!pr.held && pr.depth < 0.002) presses.delete(id);
    dirty = true;
  }
  if (dirty) { updateMeshes(); dirty = presses.size > 0; }
  // falling flakes: fly, bounce off the bar, land on the table, tumble flat and stay (12-10 r2: they used to fade out after 3 s)
  for (const f of falling) if (f.state !== 'rest') stepChip(f, dt);
  drop.render(renderer, scene, camera);
}
const spread = { prev: null, nextGrain: 0 };

// ---------- chips on the table (12-10 r2) ----------
// All in the toy group's own frame: the group only turns about the vertical, so local -y is still down.
// A chip that has settled is frozen (no per-frame work); there are at most as many chips as flakes (64), and Reset clears them.
const BAR = { x: W / 2 + T, z: D / 2 + T, top: H / 2 + T };
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _ax = new THREE.Vector3();
function lowest(f) {   // the chip's lowest point below its centre, in its current orientation
  const a = f.m.geometry.attributes.position.array, q = f.m.quaternion; let lo = 0;
  for (let i = 0; i < a.length; i += 9) { _v.set(a[i], a[i + 1], a[i + 2]).applyQuaternion(q); if (_v.y < lo) lo = _v.y; }   // every 3rd vertex is plenty
  return lo;
}
function restDown(f) {   // in the chip's own frame: which direction should end up pointing down
  const a = f.m.geometry.attributes.position.array, nv = a.length / 3, cands = [f.nrm.clone(), f.nrm.clone().negate()];
  const nrm = f.m.geometry.attributes.normal.array;
  for (let k = 0; k < 14; k++) { const i = Math.floor(Math.random() * nv) * 3; const d = new THREE.Vector3(nrm[i], nrm[i + 1], nrm[i + 2]); if (d.lengthSq() > 0.5) cands.push(d.normalize(), d.clone().negate()); }
  const now = _v.set(0, -1, 0).applyQuaternion(f.m.quaternion.clone().invert()).clone();
  let best = cands[0], bs = 1e9;
  for (const d of cands) {
    let h = -1e9; for (let i = 0; i < a.length; i += 9) { const t = a[i] * d.x + a[i + 1] * d.y + a[i + 2] * d.z; if (t > h) h = t; }   // centre height when d points down
    const score = h + 0.03 * (1 - d.dot(now));   // lowest wins; a tiny pull towards how it landed breaks ties
    if (score < bs) { bs = score; best = d; }
  }
  return best;
}
function stepChip(f, dt) {
  const m = f.m; f.life += dt;
  if (f.state === 'fly') {
    f.v.y -= 9.8 * dt; m.position.addScaledVector(f.v, dt);
    const wl = f.w.length(); if (wl > 1e-4) { _q.setFromAxisAngle(_ax.copy(f.w).divideScalar(wl), wl * dt); m.quaternion.premultiply(_q); }
    // the butter bar is solid: a chip that comes down on it skids off the nearer long side; one that hits a side bounces away
    const k = f.rad * 0.6, px = Math.abs(m.position.x), pz = Math.abs(m.position.z);
    if (px < BAR.x + k && pz < BAR.z + k && m.position.y < BAR.top + k * 0.5) {
      const ox = BAR.x + k - px, oz = BAR.z + k - pz, oy = BAR.top + k * 0.5 - m.position.y;
      if (oy < ox && oy < oz) { m.position.y += oy; if (f.v.y < 0) f.v.y = -f.v.y * 0.25; f.v.z += Math.sign(m.position.z || 1) * 6 * dt; f.v.x *= 0.98; }
      else if (oz < ox) { m.position.z += Math.sign(m.position.z || 1) * oz; f.v.z = Math.sign(m.position.z || 1) * Math.abs(f.v.z) * 0.4; }
      else { m.position.x += Math.sign(m.position.x) * ox; f.v.x = Math.sign(m.position.x) * Math.abs(f.v.x) * 0.4; }
    }
    const lo = lowest(f);
    if (m.position.y + lo < GROUND_Y) {
      m.position.y = GROUND_Y - lo;
      f.hits++;
      if (f.v.y < -0.9 && f.hits < 3) { f.v.y = -f.v.y * 0.28; f.v.x *= 0.55; f.v.z *= 0.55; f.w.multiplyScalar(0.5); }   // a small hop or two
      else {
        // lie down the way a real chip of wax would: on the side that brings it lowest (an L-shaped corner chip lies on one leg, not as a tent),
        // and of the equally low ways, the one nearest to how it landed
        const down = restDown(f), cur = down.clone().applyQuaternion(m.quaternion);
        f.q0 = m.quaternion.clone(); f.q1 = new THREE.Quaternion().setFromUnitVectors(cur, new THREE.Vector3(0, -1, 0)).multiply(m.quaternion);
        f.rock = new THREE.Vector3(Math.random() - .5, 0, Math.random() - .5).normalize(); f.ts = 0; f.state = 'settle';
        f.v.y = 0; f.v.x *= 0.5; f.v.z *= 0.5;
      }
    }
  } else if (f.state === 'settle') {
    f.ts += dt;
    const e = Math.min(1, f.ts / 0.32), ease = 1 - Math.pow(1 - e, 3);
    m.quaternion.slerpQuaternions(f.q0, f.q1, ease);
    // a little rock as it beds down, dying away
    const wob = 0.22 * Math.exp(-f.ts / 0.14) * Math.sin(f.ts * 34);
    if (e >= 1 || f.ts > 0.05) { _q.setFromAxisAngle(f.rock, wob); m.quaternion.premultiply(_q); }
    m.position.x += f.v.x * dt; m.position.z += f.v.z * dt; f.v.multiplyScalar(Math.max(0, 1 - 7 * dt));
    // never come to rest inside the bar's footprint
    const k = f.rad * 0.6, px = Math.abs(m.position.x), pz = Math.abs(m.position.z);
    if (px < BAR.x + k && pz < BAR.z + k) { if (BAR.z + k - pz < BAR.x + k - px) m.position.z = Math.sign(m.position.z || 1) * (BAR.z + k); else m.position.x = Math.sign(m.position.x) * (BAR.x + k); }
    m.position.y = GROUND_Y - lowest(f) + 0.0015;
    if (f.ts > 0.75) {
      m.quaternion.copy(f.q1); m.position.y = GROUND_Y - lowest(f) + 0.0015 + (falling.indexOf(f) % 6) * 0.0006;   // tiny lift per chip so overlapping chips don't flicker
      m.updateMatrix(); m.matrixAutoUpdate = false; f.state = 'rest';
    }
  }
}

// ---------- UI ----------
document.getElementById('reset').onclick = () => {
  for (const f of falling) if (!flakes.some(x => x.mesh === f.m)) { f.m.removeFromParent(); f.m.geometry.dispose(); }   // 12-10 r4: the smaller pieces of re-crushed chips are not flakes, so they are cleared here
  falling.length = 0; presses.clear();   // the chips go here and only here (buildCrust removes and frees every flake's mesh)
  buildCrust(); updateMeshes(); coach.reset();
};
const panel = document.getElementById('panel');
if (location.hash === '#tune') panel.hidden = false;   // 12-10 19:xx the gear left the top bar (no other page had one); the sliders open with index.html#tune
for (const [id, k, v] of [['sDepth', 'depth', 'vDepth'], ['sSpring', 'spring', 'vSpring'], ['sHard', 'hard', 'vHard']]) {
  const el = document.getElementById(id), out = document.getElementById(v);
  el.value = S[k]; out.textContent = (+S[k]).toFixed(2);
  el.oninput = () => { S[k] = +el.value; out.textContent = (+el.value).toFixed(2); try { localStorage.setItem('squishy-settings', JSON.stringify(S)); } catch (e) {} };
}

buildCrust(); updateMeshes(); requestAnimationFrame(frame);
window.__sq = { get attached() { return flakes.filter(f => f.attached).length; }, get cracked() { return flakes.filter(f => f.stage > 0).length; }, get total() { return totalFlakes; }, get soft() { return softMode; }, get falling() { return falling.length; }, get resting() { return falling.filter(f => f.state === 'rest').length; }, get chips() { return falling.map(f => ({ s: f.state, p: f.m.position.toArray().map(v => +v.toFixed(3)) })); }, step(dt) { for (const f of falling) if (f.state !== 'rest') stepChip(f, dt); }, get sounds() { return Object.fromEntries(Object.entries(pools).map(([k, v]) => [k, v.length])); }, get audio() { return actx && actx.state; } };
