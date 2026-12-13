import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { table, frameCamera, fitToy, getTurn, setTurn } from './stage.js';
import { playCoach } from './chrome.js';
import { afterFirstFrame } from './nav.js';
import { entrance } from './entrance.js';

// Christmas wax ball: clear teal slime ball, penguin stickers + snowflake sequins floating inside,
// a white wax ball in the middle. Squeeze hard enough and the wax ball cracks into snow,
// then kneading breaks the snow smaller and mixes it into the slime.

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
Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
scene.add(key, new THREE.HemisphereLight(0xfffaf0, 0xd8c4aa, 0.7));

const RB = 1.15;                       // ball radius
const FLOOR = -RB * 0.9;               // table top
scene.add(table(FLOOR));

const group = new THREE.Group(); scene.add(group);   // turns with the drag
const ball = new THREE.Group(); group.add(ball);     // squashes and stretches

// ---------- slime shell ----------
const shellGeo = (() => { const g = new THREE.IcosahedronGeometry(RB, 5); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return mergeVertices(g, 1e-4); })();
{ const p = shellGeo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < FLOOR + 0.06) p.setY(i, FLOOR + 0.06 - (FLOOR + 0.06 - y) * 0.25); } shellGeo.computeVertexNormals(); }
const shellBase = shellGeo.attributes.position.array.slice();
const shellNrm = shellGeo.attributes.normal.array.slice();
const TEAL = new THREE.Color(0x6fd9d3), MILK = new THREE.Color(0xf0faf8);
const slimeMat = new THREE.MeshPhysicalMaterial({
  color: TEAL.clone(), transmission: 1, thickness: 0.9, roughness: 0.1, ior: 1.18,
  attenuationColor: new THREE.Color(0x3fc4bd), attenuationDistance: 2.6,
  clearcoat: 1, clearcoatRoughness: 0.04, specularIntensity: 1,
});
slimeMat.depthWrite = false;   // things inside are drawn over the slime so their colours stay true (red scarf, orange feet)
const shell = new THREE.Mesh(shellGeo, slimeMat); shell.castShadow = true; ball.add(shell);

// ---------- wax ball in the middle, split into shards so it can crack ----------
// 12-10 ux: the flat white core read as a hole or a placeholder. Now it is a packed snowball: lumpy, matte, real light and shade,
// a fine grain, and a few specks that catch the light. A little snow bank fills the bottom of the globe, and the penguins stand on it.
const RC = 0.42;   // 12-11 16:3x she: the snowball a little smaller (was 0.5)
function snowMaps() {
  const N = 512, mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return [c, c.getContext('2d')]; };
  const [cc, cx] = mk(), [bc, bx] = mk(), [rc, rx] = mk(), [ec, ex] = mk();
  const rr = (a, b) => a + Math.random() * (b - a);
  // every speck is drawn three times across the seam so the maps tile without a line
  const dot = (x, px, py, r) => { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { x.beginPath(); x.arc(px + ox, py + oy, r, 0, 7); x.fill(); } };
  cx.fillStyle = '#f1f0ec'; cx.fillRect(0, 0, N, N);
  for (let i = 0; i < 260; i++) { cx.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '170,180,188'},${rr(0.05, 0.12)})`; dot(cx, rr(0, N), rr(0, N), rr(6, 26)); }   // soft blotches: packed snow is never one flat white
  bx.fillStyle = '#808080'; bx.fillRect(0, 0, N, N);
  for (let i = 0; i < 9000; i++) { const v = Math.random() < 0.5 ? 255 : 0; bx.fillStyle = `rgba(${v},${v},${v},${rr(0.08, 0.3)})`; dot(bx, rr(0, N), rr(0, N), rr(0.6, 2.2)); }   // grain
  rx.fillStyle = 'rgb(235,235,235)'; rx.fillRect(0, 0, N, N);
  ex.fillStyle = '#000'; ex.fillRect(0, 0, N, N);
  for (let i = 0; i < 420; i++) { const px = rr(0, N), py = rr(0, N), r = rr(0.6, 1.4); rx.fillStyle = 'rgb(25,25,25)'; dot(rx, px, py, r); if (Math.random() < 0.35) { ex.fillStyle = `rgba(255,255,255,${rr(0.5, 1)})`; dot(ex, px, py, r * 0.8); } }   // ice specks: glossy, a few faintly bright
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  return { map: tex(cc, true), bump: tex(bc), rough: tex(rc), spark: tex(ec, true) };
}
const SNOW = snowMaps();
// things inside the slime are drawn over it (so their colours stay true); a light teal cast keeps them looking inside the liquid, not on the glass
function inLiquid(mat, tint) {
  mat.customProgramCacheKey = () => 'liquid' + tint.join();
  mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight *= vec3(${tint.map(v => v.toFixed(3)).join(',')});\n#include <opaque_fragment>`); };
  return mat;
}
const waxMat = inLiquid(new THREE.MeshPhysicalMaterial({
  transparent: true, opacity: 1, color: 0xd8d7d2, map: SNOW.map, bumpMap: SNOW.bump, bumpScale: 3,
  roughness: 1, roughnessMap: SNOW.rough, metalness: 0, specularIntensity: 0.8,
  emissive: 0xffffff, emissiveMap: SNOW.spark, emissiveIntensity: 0.5,
  sheen: 0.15, sheenRoughness: 0.8, sheenColor: new THREE.Color(0xffffff), side: THREE.DoubleSide,
}), [0.86, 0.95, 0.95]);
let shards = [], coreHp = 1, broken = false;
function buildCore() {
  for (const s of shards) { s.mesh.removeFromParent(); s.mesh.geometry.dispose(); }
  shards = []; coreHp = 1; broken = false;
  // a lumpy snowball: displace a fine sphere by a few slow waves (each build its own), smooth normals, then cut it into shards
  let sg = new THREE.IcosahedronGeometry(RC, 7); sg.deleteAttribute('normal'); sg.deleteAttribute('uv'); sg = mergeVertices(sg, 1e-5);
  const ph = Array.from({ length: 6 }, () => Math.random() * 6.3), sp = sg.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i) / RC, y = sp.getY(i) / RC, z = sp.getZ(i) / RC;
    const k = 1 + 0.045 * (0.5 * Math.sin(5.1 * x + ph[0]) * Math.sin(4.3 * y + ph[1]) + 0.3 * Math.sin(9.7 * z + 3 * x + ph[2]) + 0.2 * Math.sin(13 * y + 7 * z + ph[3])) - 0.03 * Math.max(0, -y - 0.55);   // the bottom a touch flatter: it has settled
    sp.setXYZ(i, x * RC * k, y * RC * k * 0.96, z * RC * k);
  }
  sg.computeVertexNormals(); sg = sg.toNonIndexed();
  const p = sg.attributes.position.array, nm = sg.attributes.normal.array;
  // spherical uvs for the grain, unwrapped per triangle so no triangle stretches across the seam
  const uvAll = new Float32Array(p.length / 3 * 2);
  for (let t = 0; t < p.length / 3; t += 3) {
    const us = [];
    for (let k = 0; k < 3; k++) { const i = (t + k) * 3, l = Math.hypot(p[i], p[i + 1], p[i + 2]) || 1; us.push([Math.atan2(p[i + 2], p[i]) / (2 * Math.PI) + 0.5, Math.acos(Math.max(-1, Math.min(1, p[i + 1] / l))) / Math.PI]); }
    const mx = Math.max(...us.map(u => u[0])); for (const u of us) if (mx - u[0] > 0.5) u[0] += 1;
    for (let k = 0; k < 3; k++) { uvAll[(t + k) * 2] = us[k][0] * 2; uvAll[(t + k) * 2 + 1] = us[k][1]; }
  }
  const NS = 14, seeds = []; for (let i = 0; i < NS; i++) seeds.push(new THREE.Vector3().randomDirection().multiplyScalar(RC));
  const buckets = seeds.map(() => ({ p: [], n: [], uv: [] })); const c = new THREE.Vector3();
  for (let t = 0; t < p.length; t += 9) {
    c.set((p[t] + p[t + 3] + p[t + 6]) / 3, (p[t + 1] + p[t + 4] + p[t + 7]) / 3, (p[t + 2] + p[t + 5] + p[t + 8]) / 3);
    let best = 0, bd = 1e9; for (let s = 0; s < NS; s++) { const d = c.distanceToSquared(seeds[s]); if (d < bd) { bd = d; best = s; } }
    for (let k = 0; k < 9; k++) { buckets[best].p.push(p[t + k]); buckets[best].n.push(nm[t + k]); }
    for (let k = 0; k < 6; k++) buckets[best].uv.push(uvAll[t / 3 * 2 + k]);
  }
  for (const b of buckets) {
    if (!b.p.length) continue;
    // give each shard some thickness: add an inner copy of its faces, pulled toward the centre (facing in)
    const half = b.p.length, both = new Float32Array(half * 2), nr = new Float32Array(half * 2), uv = new Float32Array(b.uv.length * 2);
    for (let i = 0; i < half; i++) { both[i] = b.p[i]; both[half + i] = b.p[i] * 0.55; nr[i] = b.n[i]; nr[half + i] = -b.n[i]; }
    uv.set(b.uv); uv.set(b.uv, b.uv.length);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(both, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const ctr = new THREE.Vector3(); for (let i = 0; i < half; i += 3) { ctr.x += b.p[i]; ctr.y += b.p[i + 1]; ctr.z += b.p[i + 2]; } ctr.divideScalar(half / 3);
    const pos = geo.attributes.position.array; for (let i = 0; i < pos.length; i += 3) { pos[i] -= ctr.x; pos[i + 1] -= ctr.y; pos[i + 2] -= ctr.z; }
    const mesh = new THREE.Mesh(geo, waxMat); mesh.position.copy(ctr); mesh.castShadow = true; ball.add(mesh);
    shards.push({ mesh, home: ctr.clone(), dir: ctr.clone().normalize(), off: 0, v: new THREE.Vector3(), size: 1, crumb: false });
  }
}

// a low bank of settled snow filling the bottom of the globe, following the inside of the shell
const BANK_H = -0.72, BANK_DOME = 0.15, BANK_RI = RB * 0.955, BANK_R = Math.sqrt(BANK_RI * BANK_RI - BANK_H * BANK_H);
const bankTop = r => r < BANK_R ? BANK_H + BANK_DOME * (1 - (r / BANK_R) ** 2) : BANK_H;
// drifts on top (fading out toward the glass), and the real height of the snow at a point
const bankDrift = (x, z) => (0.045 * Math.sin(x * 6.3 + 1.1) * Math.sin(z * 5.1 + 0.4) + 0.02 * Math.sin(x * 13 + z * 11) + 0.012 * Math.sin(x * 29 - z * 23)) * (1 - THREE.MathUtils.smoothstep(Math.hypot(x, z), BANK_R * 0.6, BANK_R * 0.97));
const bankY = (x, z) => bankTop(Math.hypot(x, z)) + bankDrift(x, z);
{
  const pts = [], yb = FLOOR + 0.075;
  pts.push(new THREE.Vector2(0.001, yb));
  for (let k = 0; k <= 8; k++) { const y = yb + (BANK_H - yb) * k / 8; pts.push(new THREE.Vector2(Math.sqrt(BANK_RI * BANK_RI - y * y), y)); }
  for (let k = 1; k <= 14; k++) { const r = BANK_R * (1 - k / 14); pts.push(new THREE.Vector2(Math.max(0.001, r), bankTop(r))); }
  const g = new THREE.LatheGeometry(pts, 72); const p = g.attributes.position, col = [], cc = new THREE.Color();
  const top = new THREE.Color(0xe2e2de), wall = new THREE.Color(0x9cc4c1);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z);
    if (y > BANK_H - 0.005 && r < BANK_R * 0.97) p.setY(i, y + bankDrift(x, z));   // drifts and footprints
    cc.copy(wall).lerp(top, THREE.MathUtils.smoothstep(y, BANK_H - 0.16, BANK_H + 0.02)); col.push(cc.r, cc.g, cc.b);   // the side seen through more slime is tinted
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const bankMat = waxMat.clone(); bankMat.vertexColors = true; bankMat.side = THREE.FrontSide; bankMat.map = SNOW.map.clone(); bankMat.map.repeat.set(3, 2);
  inLiquid(bankMat, [0.88, 0.96, 0.96]);
  const bank = new THREE.Mesh(g, bankMat); ball.add(bank);
}

// ---------- things floating in the slime ----------
function penguinTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.beginPath(); x.arc(128, 128, 124, 0, 7); x.fill();              // sticker edge
  x.fillStyle = '#1d2733'; x.beginPath(); x.ellipse(128, 138, 100, 106, 0, 0, 7); x.fill();   // body
  x.fillStyle = '#fbfbf7'; x.beginPath(); x.ellipse(128, 126, 70, 62, 0, 0, 7); x.fill();     // face
  x.fillStyle = '#1d2733'; x.beginPath(); x.arc(104, 118, 10, 0, 7); x.arc(152, 118, 10, 0, 7); x.fill();
  x.fillStyle = '#ffffff'; x.beginPath(); x.arc(107, 114, 3.5, 0, 7); x.arc(155, 114, 3.5, 0, 7); x.fill();
  x.fillStyle = '#f6a5b3'; x.beginPath(); x.ellipse(88, 142, 12, 7, 0, 0, 7); x.ellipse(168, 142, 12, 7, 0, 0, 7); x.fill();
  x.fillStyle = '#f4a23c'; x.beginPath(); x.moveTo(116, 136); x.lineTo(140, 136); x.lineTo(128, 150); x.closePath(); x.fill();
  x.fillStyle = '#d8324a'; x.fillRect(40, 186, 176, 26); x.fillRect(150, 196, 26, 46);          // scarf
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function flakeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.translate(64, 64); x.strokeStyle = '#fff'; x.lineCap = 'round'; x.lineWidth = 9;
  for (let k = 0; k < 6; k++) { x.rotate(Math.PI / 3); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -54); x.moveTo(0, -30); x.lineTo(-16, -44); x.moveTo(0, -30); x.lineTo(16, -44); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const floaters = [];
function scatterInside(mesh, rMin, rMax, upright = false) {
  for (let tries = 0; tries < 80; tries++) {
    const p = new THREE.Vector3().randomDirection().multiplyScalar(rMin + Math.random() * (rMax - rMin));
    if (p.y < bankTop(Math.hypot(p.x, p.z)) + 0.08) continue;   // 12-10 ux: above the snow bank
    if (upright && floaters.some(f => f.big && f.home.distanceTo(p) < 0.55)) continue;   // keep penguins apart
    mesh.position.copy(p); mesh.lookAt(p.clone().multiplyScalar(2));
    if (upright) { mesh.up.set(0, 1, 0); mesh.lookAt(p.clone().multiplyScalar(2)); mesh.rotateZ((Math.random() - .5) * 0.7); }
    else { mesh.rotateZ(Math.random() * 6.3); mesh.rotateX((Math.random() - .5) * 0.8); }
    ball.add(mesh); floaters.push({ mesh, home: p.clone(), big: upright }); return;
  }
}
// a little resin penguin charm, like the ones in the reference ball: whole body, white belly, red striped scarf, orange feet
function scarfTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 32; const x = c.getContext('2d');
  x.fillStyle = '#D7283C'; x.fillRect(0, 0, 128, 32); x.fillStyle = '#FFFFFF'; for (let i = 0; i < 128; i += 21) x.fillRect(i, 0, 8, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1); return t;
}
const resin = o => inLiquid(new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.94, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.22, ...o }), [0.84, 0.96, 0.95]);   // 12-10 ux: soft gloss, not plastic-shiny; tinted by the slime around it
const PM = { black: resin({ color: 0x1f2630 }), white: resin({ color: 0xfbfaf6 }), orange: resin({ color: 0xf29a2e }), pink: resin({ color: 0xf5a3b5 }), scarf: resin({ map: scarfTexture() }) };
const ball01 = new THREE.SphereGeometry(1, 20, 14);
function blob(mat, sx, sy, sz, x, y, z, rz = 0) { const m = new THREE.Mesh(ball01, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.z = rz; return m; }
function makePenguin() {
  const g = new THREE.Group();
  g.add(blob(PM.black, 0.36, 0.44, 0.28, 0, -0.06, 0));            // body
  g.add(blob(PM.white, 0.27, 0.33, 0.16, 0, -0.1, 0.14));          // belly
  g.add(blob(PM.black, 0.31, 0.28, 0.26, 0, 0.42, 0));             // head
  g.add(blob(PM.white, 0.24, 0.19, 0.12, 0, 0.38, 0.16));          // face
  g.add(blob(PM.black, 0.045, 0.055, 0.03, -0.09, 0.43, 0.27), blob(PM.black, 0.045, 0.055, 0.03, 0.09, 0.43, 0.27));   // eyes
  g.add(blob(PM.pink, 0.05, 0.03, 0.02, -0.16, 0.34, 0.25), blob(PM.pink, 0.05, 0.03, 0.02, 0.16, 0.34, 0.25));       // cheeks
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.11, 12), PM.orange); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.35, 0.3); g.add(beak);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.075, 10, 28), PM.scarf); scarf.rotation.x = Math.PI / 2; scarf.position.y = 0.17; g.add(scarf);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.05), PM.scarf); tail.position.set(0.15, 0.03, 0.24); tail.rotation.z = 0.15; g.add(tail);
  g.add(blob(PM.black, 0.08, 0.24, 0.09, -0.36, -0.04, 0, -0.35), blob(PM.black, 0.08, 0.24, 0.09, 0.36, -0.04, 0, 0.35));  // flippers
  g.add(blob(PM.orange, 0.11, 0.045, 0.1, -0.12, -0.5, 0.08), blob(PM.orange, 0.11, 0.045, 0.1, 0.12, -0.5, 0.08));       // feet
  g.scale.setScalar(0.4);
  return g;
}
// 12-10 ux: the penguins looked pasted on the glass (they sat right under the shell, faces turned out like stickers).
// Now three stand on the snow bank around the snowball and two float upright in the slime, all well inside, at different depths.
// The view starts turned -0.3, so local angle 0.3 is the side facing the camera.
const shadowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const contactMat = new THREE.MeshBasicMaterial({ color: 0x2f5552, alphaMap: shadowTex, transparent: true, opacity: 0.45, depthWrite: false });
function placePenguins() {
  const j = a => (Math.random() - 0.5) * a;
  for (const [ang, r] of [[0.3 - 1.05, 0.66], [0.3 + 0.08, 0.64], [0.3 + 1.12, 0.66]]) {   // standing on the snow
    const a = ang + j(0.24), rr = r + j(0.04), x = Math.sin(a) * rr, z = Math.cos(a) * rr, s = 0.37 + Math.random() * 0.05;
    const m = makePenguin(); m.scale.setScalar(s);
    const top = bankY(x, z), y = top + 0.545 * s - 0.018;   // feet sunk a little into the snow
    m.position.set(x, y, z); m.rotation.set(0, a + j(0.7), j(0.12));   // facing out from the middle, each a little off
    ball.add(m); floaters.push({ mesh: m, home: m.position.clone(), big: true, reach: 0.4 });
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.14, 20), contactMat); sh.rotation.x = -Math.PI / 2; sh.position.set(x, top + 0.006, z); sh.scale.set(1, 0.8, 1); sh.renderOrder = 1;
    ball.add(sh); floaters.push({ mesh: sh, home: sh.position.clone(), big: false, reach: 0.4 });
  }
  for (const [ang, y] of [[0.3 - 1.75, 0.2], [0.3 + 1.6, 0.42]]) {   // floating in the slime, upright but tipped
    const a = ang + j(0.3), rr = 0.62 + Math.random() * 0.06, s = 0.33 + Math.random() * 0.04;
    const m = makePenguin(); m.scale.setScalar(s);
    m.position.set(Math.sin(a) * rr, y + j(0.08), Math.cos(a) * rr); m.rotation.set(j(0.4), a + j(1.2), j(0.6));
    ball.add(m); floaters.push({ mesh: m, home: m.position.clone(), big: true });
  }
}
// glitter: hundreds of tiny holographic hexagons in mixed colours, drawn as one batch so phones stay smooth
const GLITTER = 380;
// unlit so the colours stay true; each piece flashes on its own beat, like holographic sequins catching the light
const glitter = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 6), new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, toneMapped: false }), GLITTER);
const gHome = [], gQuat = [], gSize = [], gBase = [], gPhase = [], gRate = [];
{
  const pal = [0xff5fa8, 0xffd23f, 0x4fd8ff, 0xb388ff, 0x7dff9a, 0xffffff, 0xff8a5c, 0x8fb8ff, 0xffffff, 0xff9fd6];
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < GLITTER; i++) {
    let p; do { p = new THREE.Vector3().randomDirection().multiplyScalar(0.5 + Math.random() * 0.55); } while (p.y < bankTop(Math.hypot(p.x, p.z)) + 0.04);
    gHome.push(p); gQuat.push(q.setFromEuler(e.set(Math.random() * 6.3, Math.random() * 6.3, 0)).clone());
    gSize.push(Math.random() < 0.2 ? 0.04 + Math.random() * 0.022 : 0.016 + Math.random() * 0.016);   // mostly fine glitter, some chunky sequins
    gBase.push(new THREE.Color(pal[i % pal.length])); gPhase.push(Math.random() * 100); gRate.push(1.5 + Math.random() * 3);
    glitter.setColorAt(i, gBase[i]);
  }
  ball.add(glitter);
}
const gM = new THREE.Matrix4(), gS = new THREE.Vector3(), gC = new THREE.Color();
let gClock = 0;
// 12-11 the entrance: when the ball lands, the sequins and snowflakes inside whirl up off the bottom and sink back (about 1.5 s).
// Only where they are drawn changes; their homes stay put, so after the swirl everything is exactly where it was.
let swirlAt = -1e9;
const swirlAmp = () => { const s = (clock() - swirlAt) / 1000; return s < 0 || s > 2.4 ? 0 : Math.min(1, s / 0.09) * Math.exp(-s / 0.5); };
const SWV = new THREE.Vector3();
function swirled(h, i, A, out) {   // h: a home point in the ball; A: how strong the swirl is now (0..1)
  const k = (i * 0.6180339) % 1, low = THREE.MathUtils.clamp((0.35 - h.y) / 1.1, 0, 1);   // the lower it sat, the more it is thrown up
  const a = A * (1.2 + k * 1.4) * (0.6 + low), c = Math.cos(a), s = Math.sin(a);
  out.set(h.x * c - h.z * s, h.y + A * (0.16 + 0.42 * low) * (0.6 + k * 0.8), h.x * s + h.z * c);
  const r = out.length(), lim = RB * 0.84; if (r > lim) out.multiplyScalar(lim / r);
  const fl = bankTop(Math.hypot(out.x, out.z)) + 0.04; if (out.y < fl) out.y = fl;
  return out;
}
function updateGlitter() {
  const A = swirlAmp();
  for (let i = 0; i < GLITTER; i++) { const h = A ? swirled(gHome[i], i, A, SWV) : gHome[i], n = h.clone().normalize(); deformPoint(h.x, h.y, h.z, n.x, n.y, n.z, tmp, 0.85); gM.compose(tmp, gQuat[i], gS.setScalar(gSize[i])); glitter.setMatrixAt(i, gM); }
  glitter.instanceMatrix.needsUpdate = true;
}
function twinkle(dt, busy) {
  gClock += dt * (busy ? 2.6 : 1);   // sparkles faster while you're squishing it
  for (let i = 0; i < GLITTER; i++) {
    const f = Math.pow(Math.max(0, Math.sin(gClock * gRate[i] + gPhase[i])), 18);
    gC.copy(gBase[i]).multiplyScalar(0.62 + f * 2.4); if (f > 0.5) gC.lerp(new THREE.Color(1.6, 1.6, 1.6), (f - 0.5));
    glitter.setColorAt(i, gC);
  }
  glitter.instanceColor.needsUpdate = true;
}
{
  placePenguins();
  const fMat = new THREE.MeshStandardMaterial({ map: flakeTexture(), transparent: true, alphaTest: 0.4, roughness: 0.3, metalness: 0.2, side: THREE.DoubleSide });
  const fGeo = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 34; i++) { const m = new THREE.Mesh(fGeo, fMat); m.scale.setScalar(0.12 + Math.random() * 0.16); scatterInside(m, 0.6, 1.0); }
}

// ---------- sound (cut from the reference video: wax ball cracking, then kneading the snowy slime) ----------
let actx = null, master = null, muffle = null, round = null; const pools = { core: [], knead: [], crack: [], soft: [] }; const live = new Set();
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
  master = actx.createGain(); master.gain.value = 1.6;   // 12-10 16:5x she: on her iPhone only the butter had sound. Its sound goes out unfiltered; these pages cut everything above ~1.3 kHz, which a phone speaker barely plays. Opened up and turned up
  // safety limiter: when several loud sounds land together they used to clip, which you hear as a little bang
  const lim = actx.createDynamicsCompressor(); lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.12;
  master.connect(lim).connect(actx.destination);
  muffle = actx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 4200; muffle.connect(master);
  round = actx.createBiquadFilter(); round.type = 'lowpass'; round.frequency.value = 6000; round.Q.value = 0.4; round.connect(master);
  try {
    const man = await (await fetch('./assets/xmas_sounds.json')).json();
    for (const k of Object.keys(pools)) for (const f of man[k] || []) fetch('./assets/' + f).then(r => r.arrayBuffer()).then(b => actx.decodeAudioData(b)).then(buf => pools[k].push(buf)).catch(() => {});
  } catch (e) { console.warn('sounds missing', e); }
}
afterFirstFrame(() => { try { initAudio(); } catch (e) {} });   // 12-10: decode sounds at page open, so the first squeeze already has its sound. 12-11: right after the first frame, not before it (a touch before that starts them itself, see kickAudio)
function play(kind, gain = 1, rate = 1, owner = null, soft = false) {
  if (!actx || !pools[kind].length) return null;
  const src = actx.createBufferSource(); src.buffer = pools[kind][Math.floor(Math.random() * pools[kind].length)];
  src.playbackRate.value = rate * (0.93 + Math.random() * 0.14);
  const g = actx.createGain(); g.gain.value = gain; src.connect(g).connect(soft === 'round' ? round : soft ? muffle : master);
  const h = { src, g, owner }; live.add(h); src.onended = () => live.delete(h); src.start(); return h;
}
function stopOwned(owner) { if (!actx) return; const t = actx.currentTime; for (const h of [...live]) if (h.owner === owner) { h.g.gain.setTargetAtTime(0, t, 0.01); try { h.src.stop(t + 0.06); } catch (e) {} live.delete(h); } }
// one squish sound for whatever the finger is doing right now
// ---------- the jelly sound of the ball itself ----------
// 12-10 03:56 she picked version 1 out of five: quiet, a touch lower, muffled, and only while the finger moves
function jelly() { return 0; }   // no separate sound on press / release
function squishSound(pr, now, amt) {
  if (now < pr.nextGrain) return;
  let h;
  if (broken) h = play('knead', Math.min(0.36, 0.17 + amt * 0.3) * AFTER, 0.95, pr.id, 'round');   // snow after the burst: she said a bit loud and busy, so quieter and spaced out. 12-10 r4 she: still a bit loud, so 40% lower again (was min(0.6, 0.28 + amt*0.5))
  else h = play('knead', Math.min(0.65, 0.26 + amt * 0.55), 0.9, pr.id, true);   // 12-10 14:2x before the burst was too quiet
  pr.nextGrain = now + (h ? h.src.buffer.duration * 1000 * (broken ? 0.85 : 0.6) : 200) + Math.random() * 80;
}

// ---------- deformation ----------
const presses = new Map(); let squash = 0, stretch = 0, stretchAxis = new THREE.Vector3(1, 0, 0);
function deformPoint(x, y, z, nx, ny, nz, out, reach = 1) {
  out.set(x, y, z);
  for (const pr of presses.values()) {
    if (pr.depth < 1e-4) continue;
    const r = 0.62, dx = x - pr.p.x, dy = y - pr.p.y, dz = z - pr.p.z, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2);
    const dent = Math.exp(-d2 / (r * r)) * pr.depth * reach;
    out.addScaledVector(pr.n, -dent);
    const ring = Math.exp(-Math.pow((d - r * 1.3) / (r * 0.5), 2)) * pr.depth * 0.3 * reach;
    out.x += nx * ring; out.y += ny * ring; out.z += nz * ring;
  }
  return out;
}
const tmp = new THREE.Vector3();
function updateShell() {
  const a = shellGeo.attributes.position.array;
  for (let i = 0; i < a.length; i += 3) { deformPoint(shellBase[i], shellBase[i + 1], shellBase[i + 2], shellNrm[i], shellNrm[i + 1], shellNrm[i + 2], tmp); a[i] = tmp.x; a[i + 1] = tmp.y; a[i + 2] = tmp.z; }
  shellGeo.attributes.position.needsUpdate = true; shellGeo.computeVertexNormals(); shellGeo.computeBoundingSphere();
  const A = swirlAmp();
  for (let j = 0; j < floaters.length; j++) { const f = floaters[j], h = A ? swirled(f.home, j + 7, A * (f.big ? 0.35 : 1), SWV) : f.home; const n = h.clone().normalize(); deformPoint(h.x, h.y, h.z, n.x, n.y, n.z, tmp, f.reach ?? 0.85); f.mesh.position.copy(tmp); }
  updateGlitter();
}

// ---------- pointers ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let rotating = null;
// touch target: a fixed, invisible ball that never dents. Aiming at the dented surface made the dent
// chase its own hit point near the edge, so it jittered and flashed.
const aim = new THREE.Mesh(new THREE.SphereGeometry(RB * 1.02, 48, 24), new THREE.MeshBasicMaterial());
aim.visible = false; group.add(aim);
function hitAt(x, y) {
  ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObject(aim, false)[0]; if (!hit) return null;
  const p = group.worldToLocal(hit.point.clone()).normalize().multiplyScalar(RB);
  if (p.y < FLOOR + 0.06) p.y = FLOOR + 0.06;
  return p;
}
canvas.addEventListener('pointerdown', e => {
  initAudio(); try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  const p = hitAt(e.clientX, e.clientY);
  if (!p) return;   // 12-10 14:1x: empty space no longer turns the scene; the view ball does
  presses.set(e.pointerId, { id: e.pointerId, p, n: p.clone().normalize(), depth: 0, target: 0, t0: clock(), x: e.clientX, y: e.clientY, held: true, nextGrain: 0, nextCrack: 0, moved: 0 });
  coach.touched(); jelly(0.55, e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (rotating && rotating.id === e.pointerId) { orbit(rotating.r + (e.clientX - rotating.x) * 0.008); if (Math.abs(e.clientX - rotating.x) > 30) coach.done('turn'); return; }
  const pr = presses.get(e.pointerId); if (!pr || !pr.held) return;
  const step = Math.hypot(e.clientX - pr.x, e.clientY - pr.y); pr.moved += step; pr.x = e.clientX; pr.y = e.clientY;
  const p = hitAt(e.clientX, e.clientY);
  if (p) {
    const old = pr.p.clone(); const d = pr.p.distanceTo(p); pr.p.lerp(p, 0.35); pr.n.copy(pr.p).normalize();
    if (broken) dragBits(pr.p.clone().multiplyScalar(0.78), pr.p.clone().sub(old), 0);
    if (d > 0.01 && presses.size === 1) { knead(pr.p, d); squishSound(pr, clock(), d * 3 + pr.depth); }
    if (broken && presses.size === 1 && pr.moved > 40) coach.done('knead');   // Rub = one finger sliding, after the burst
  }
});
function endPointer(e) {
  if (rotating && rotating.id === e.pointerId) { rotating = null; return; }
  const pr = presses.get(e.pointerId); if (!pr) return;
  stopOwned(pr.id);
  if (clock() - pr.t0 < 200 && pr.moved < 12) tap(pr);
  else if (pr.depth > 0.12) jelly(Math.min(1, 0.35 + pr.depth), null, true);
  pr.held = false; pr.target = 0;
}
canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);

// one wax crack = the butter's crisp crack, with the softer crack from the reference video tucked underneath
// 12-11 r6 she: once the snow ball has burst, everything after it is still too loud. Every sound after the burst now plays at AFTER of its level
const AFTER = 0.55;
function waxCrack(vol, owner = null) { if (broken) vol *= AFTER; play('crack', vol, 1, owner); play('core', vol * 0.45, 1, owner); }
// 12-11 16:3x she: "wherever I touch I hear the snowball". Only a touch whose line of sight passes over the snowball reaches it; the rim is just water
function overCore(p) { const c = group.worldToLocal(camera.position.clone()), v = p.clone().sub(c).normalize(); return c.cross(v).length() < RC * 1.15; }
function tap(pr) {
  coach.done('tap');
  if (!broken && !overCore(pr.p)) return;   // the rim: the water sound from touching down is all
  if (!broken) { hurtCore(0.21); waxCrack(0.6); return; }
  const n = crumble(pr.p.clone().multiplyScalar(0.72), 0.7, 3);
  if (n) waxCrack(Math.min(0.75, 0.42 + n * 0.1)); else { knead(pr.p, 0.25); play('knead', 0.48 * AFTER); }   // 12-10 r4: a tap on the snow, same 40% cut as kneading it (was 0.8)
}
function hurtCore(amt) {
  if (broken) return;
  coreHp -= amt;
  const crack = 1 - Math.max(0, coreHp);
  for (const s of shards) s.off = crack * 0.05;   // gaps open up between the shards as it gives way
  if (coreHp <= 0) breakCore();
}

// ---------- what's inside after the burst: thin wax chips + fine snow, each drawn as one batch ----------
// wax chip: a thin, irregular, slightly bent plate (like a flake of the wax shell)
const chipGeo = (() => {
  const g = new THREE.CylinderGeometry(0.1, 0.1, 0.022, 7, 1); const p = g.attributes.position;
  const jit = Array.from({ length: 8 }, () => 0.55 + Math.random() * 0.6);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = jit[Math.round(((a + Math.PI) / (2 * Math.PI)) * 7) % 7];
    p.setX(i, x * k); p.setZ(i, z * k); p.setY(i, p.getY(i) + (x * x + z * z) * 0.9);   // a little curl, it came off a ball
  }
  g.computeVertexNormals(); return g;
})();
// snow: small lumpy bits
const snowGeo = (() => {
  const g = new THREE.IcosahedronGeometry(0.06, 1); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 0.7 + Math.random() * 0.6; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
  g.computeVertexNormals(); return g;
})();
const chipMat = inLiquid(new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.96, color: 0xe2e0da, map: SNOW.map, bumpMap: SNOW.bump, bumpScale: 1.5, roughness: 0.6, clearcoat: 0.15, clearcoatRoughness: 0.4, sheen: 0.2, sheenColor: new THREE.Color(0xffffff), side: THREE.DoubleSide }), [0.86, 0.95, 0.95]);   // 12-10 ux: same snow-wax as the ball, not bright plastic
const MAXD = { chip: 260, snow: 220 };
const IM = { chip: new THREE.InstancedMesh(chipGeo, chipMat, MAXD.chip), snow: new THREE.InstancedMesh(snowGeo, waxMat, MAXD.snow) };
for (const k in IM) { IM[k].count = 0; IM[k].castShadow = true; IM[k].frustumCulled = false; ball.add(IM[k]); }
const debris = { chip: [], snow: [] };
const rv = (a) => new THREE.Vector3().randomDirection().multiplyScalar(a);
function addBit(kind, pos, vel, size) {
  if (debris[kind].length >= MAXD[kind]) return;
  // every bit gets its own uneven proportions so nothing looks stamped out
  const shape = kind === 'chip' ? new THREE.Vector3(0.7 + Math.random() * 0.7, 1, 0.6 + Math.random() * 0.7) : new THREE.Vector3(0.6 + Math.random() * 0.8, 0.5 + Math.random() * 0.6, 0.6 + Math.random() * 0.8);
  debris[kind].push({ p: pos.clone(), v: vel.clone(), size, shape, rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6), spin: rv(2) });
}
function breakCore() {
  broken = true; coach.done('pop');
  // the shell bursts: each shell piece becomes a few curved wax chips, and the snow packed inside spills out
  for (const sh of shards) {
    for (let k = 0; k < 4; k++) addBit('chip', sh.mesh.position.clone().add(rv(0.05)), sh.dir.clone().multiplyScalar(1.3 + Math.random()).add(rv(0.5)), 0.55 + Math.random() * 0.3);   // 12-10 21:4x she: the burst had little chunks, so the shell pieces break smaller (was 0.85~1.35)
    sh.mesh.removeFromParent();
  }
  shards = [];
  for (let i = 0; i < 24; i++) { const d = new THREE.Vector3().randomDirection(); addBit('chip', d.clone().multiplyScalar(RC * 0.9), d.multiplyScalar(1.6 + Math.random() * 1.6), 0.35 + Math.random() * 0.35); }
  for (let i = 0; i < 110; i++) { const d = new THREE.Vector3().randomDirection(); addBit('snow', d.clone().multiplyScalar(RC * Math.random() * 0.8), d.multiplyScalar(1.2 + Math.random() * 2.2), 0.3 + Math.random() * 0.45); }   // finer snow (was 0.35~1.1)
  mix = Math.max(mix, 0.1);
  for (let i = 0; i < 5; i++) setTimeout(() => { const v = 0.62 - i * 0.08; play('crack', v); play('core', v * 0.45); }, i * 60);   // 12-11 r6: the burst itself a little lower too (was 0.72), and not scaled by AFTER   // 12-10 14:2x she: the burst was much louder than everything before it
  toast.textContent = 'Snow inside'; toast.style.opacity = 1; setTimeout(() => toast.style.opacity = 0, 1800);
  coach.broken();
}
// squeezing after the burst: wax chips under the finger snap into smaller chips and shed a little snow
function crumble(at, reach, maxSplits) {
  let n = 0;
  const near = debris.chip.filter(q => q.size > 0.38 && q.p.distanceTo(at) < reach).sort((x, y) => y.size - x.size);
  for (const q of near) {
    if (n >= maxSplits) break;
    const away = q.p.clone().sub(at).normalize();
    q.size *= 0.6; q.v.addScaledVector(away, 1.0).add(rv(0.6)); q.spin = rv(6);
    for (let k = 0; k < 2; k++) addBit('chip', q.p.clone().add(rv(0.04)), away.clone().multiplyScalar(0.7 + Math.random()).add(rv(0.8)), q.size * (0.7 + Math.random() * 0.5));
    for (let k = 0; k < 2; k++) addBit('snow', q.p.clone().add(rv(0.04)), rv(1.2), 0.25 + Math.random() * 0.35);
    n++;
  }
  if (n) mix = Math.min(1, mix + n * 0.0025);
  return n;
}
// fingers move what's inside: things near the finger get dragged along with it and pushed out of the dent
function eachBit(fn) { for (const k in debris) for (const q of debris[k]) fn(q, k); }
function dragBits(at, delta, dt) {
  const R = 0.62;
  eachBit(q => { const d = q.p.distanceTo(at); if (d > R) return; const w = 1 - d / R; q.v.addScaledVector(delta, 24 * w); q.spin.add(rv(3 * w)); });
}
function pushBits(at, strength) {
  const R = 0.5;
  eachBit(q => { const d = q.p.distanceTo(at); if (d > R || d < 1e-4) return; q.v.addScaledVector(q.p.clone().sub(at).normalize(), strength * (1 - d / R)); });
}
let mix = 0;
function knead(p, amt) {
  if (!broken) return;
  mix = Math.min(1, mix + amt * 0.01);
  if (Math.random() < amt * 2) { const n = crumble(p.clone().multiplyScalar(0.75), 0.55, 1); if (n) waxCrack(0.45); }
}
const dM = new THREE.Matrix4(), dQ = new THREE.Quaternion(), dS = new THREE.Vector3();
function updateDebris(dt) {
  for (const k in debris) {
    const arr = debris[k], im = IM[k];
    for (let i = 0; i < arr.length; i++) {
      const q = arr[i];
      q.p.addScaledVector(q.v, dt); q.v.multiplyScalar(Math.pow(0.12, dt)); q.spin.multiplyScalar(Math.pow(0.2, dt));
      const r = q.p.length(), lim = RB * 0.86 - q.size * 0.08;
      if (r > lim) { q.p.multiplyScalar(lim / r); q.v.multiplyScalar(-0.25); }
      const fl = bankY(q.p.x, q.p.z) + 0.03; if (q.p.y < fl) q.p.y = fl;   // 12-10 ux: settle on the snow bank, not inside it
      q.rot.x += q.spin.x * dt; q.rot.y += q.spin.y * dt; q.rot.z += q.spin.z * dt;
      dM.compose(q.p, dQ.setFromEuler(q.rot), dS.copy(q.shape).multiplyScalar(q.size)); im.setMatrixAt(i, dM);
    }
    im.count = arr.length; im.instanceMatrix.needsUpdate = true;
  }
}

// ---------- camera ----------
function resize() { renderer.setSize(innerWidth, innerHeight, false); fitToy(camera, innerWidth, innerHeight, group, { scale: 0.8 }); }   // 12-10 she: the ball sat far back and high. Framed like the souffle now: close, in the middle
addEventListener('resize', resize); resize();
group.rotation.y = -0.3;

// drag on empty space = walk around the table: toy, table, props and the light all turn together (12-10 she: 转镜头)
const turnBase = group.rotation.y, key0 = key.position.clone(), UP = new THREE.Vector3(0, 1, 0);
function orbit(a) {
  setTurn(a); group.rotation.y = turnBase + a;
  key.position.copy(key0).applyAxisAngle(UP, a);
  if (scene.environmentRotation) scene.environmentRotation.y = a;
}

// ---------- how-to bar, goal line and ghost hand: the shared kit in chrome.js (12-10 19:xx) ----------
const toast = document.getElementById('toast');
const coach = playCoach();

// ---------- loop ----------
let last = clock();
const spread = { prev: null, nextGrain: 0 };
function step(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
  // two fingers apart: stretch the ball along the line between them
  const held = [...presses.values()].filter(p => p.held);
  if (held.length === 2) {
    const [a, b] = held; const dist = Math.hypot(a.x - b.x, a.y - b.y);
    if (spread.start == null) spread.start = dist;
    const want = THREE.MathUtils.clamp((dist - spread.start) / 300, 0, 0.6);
    if (want > 0.12) coach.done(broken ? 'spread2' : 'spread');
    if (spread.prev != null && dist - spread.prev > 1.5) { if (!broken) hurtCore((dist - spread.prev) * 0.004); squishSound(a, now, (dist - spread.prev) * 0.05); if (broken) knead(a.p.clone().add(b.p).multiplyScalar(0.5), (dist - spread.prev) * 0.004); }
    spread.prev = dist; stretch += (want - stretch) * Math.min(1, 10 * dt);
    const ax = new THREE.Vector3(b.x - a.x, 0, 0).length() > Math.abs(b.y - a.y) ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    stretchAxis.lerp(ax, 0.2);
  } else { spread.prev = null; spread.start = null; stretch += (0 - stretch) * Math.min(1, 6 * dt); }
  // presses: push in while held, spring back when let go
  let total = 0;
  for (const [id, pr] of presses) {
    if (pr.held) pr.target = Math.min(0.62, (now - pr.t0) / 1000 * 0.55 + 0.06);
    const before = pr.depth; pr.depth += (pr.target - pr.depth) * Math.min(1, (pr.held ? 8 : 5) * dt);
    total += pr.depth;
    if (pr.held && now - pr.t0 > 150) {
      // 12-10 14:2x pops sooner (about 1.5 s of holding); these cracks a bit louder so they lead up to the burst
      if (!broken && pr.depth > 0.2 && overCore(pr.p)) { hurtCore(dt * (pr.depth - 0.18) * 2.3); if (pr.moved < 14 && held.length === 1) coach.done('hold'); if (now > pr.nextGrain && pr.depth > 0.26) { waxCrack(Math.min(0.7, 0.42 + (pr.depth - 0.26) * 1.2), id); pr.nextGrain = now + 130 + Math.random() * 170; } }
      else if (broken && pr.depth > 0.18 && now > pr.nextCrack) {
        const n = crumble(pr.p.clone().multiplyScalar(0.72), 0.45 + pr.depth * 0.5, 2);
        if (n) { waxCrack(Math.min(0.75, 0.36 + n * 0.12 + pr.depth * 0.3), id); if (pr.moved < 14 && held.length === 1) coach.done('hold'); }
        else if (pr.depth > before + 2e-4) squishSound(pr, now, pr.depth);
        pr.nextCrack = now + (n ? 120 + Math.random() * 140 : 90);
      }
      else if (pr.depth > before + 2e-4) squishSound(pr, now, pr.depth);
    }
    if (!pr.held && pr.depth < 0.002) presses.delete(id);
  }
  // whole ball sags and widens a little under the fingers (slime, not rubber)
  squash += (Math.min(0.35, total * 0.4) - squash) * Math.min(1, 8 * dt);
  const sx = 1 + squash * 0.35 + stretch * Math.abs(stretchAxis.x) * 0.75, sz = 1 + squash * 0.35 + stretch * Math.abs(stretchAxis.z) * 0.75;
  ball.scale.set(sx, 1 - squash * 0.45 - stretch * 0.35, sz);
  ball.position.y = FLOOR * (1 - ball.scale.y);   // keep the bottom on the table
  updateShell();
  // wax: shards follow the dent while the ball is whole; after the burst everything is snow
  for (const sh of shards) { const h = sh.home.clone().addScaledVector(sh.dir, sh.off); deformPoint(h.x, h.y, h.z, sh.dir.x, sh.dir.y, sh.dir.z, tmp, 0.75); sh.mesh.position.copy(tmp); }
  for (const pr of presses.values()) if (broken && pr.depth > 0.05) pushBits(pr.p.clone().multiplyScalar(0.8), pr.depth * 6 * dt);
  updateDebris(dt);
  twinkle(dt, presses.size > 0 || stretch > 0.05 || swirlAmp() > 0.15);
  // slime gets milkier as the snow gets mixed in
  if (broken) {
    slimeMat.color.copy(TEAL).lerp(MILK, mix * 0.55);
    slimeMat.transmission = 1 - mix * 0.3; slimeMat.roughness = 0.1 + mix * 0.15;
  }
  drop.render(renderer, scene, camera);
}
// 12-11 the entrance: a solid glass ball dropping onto the table, a tiny hop and a small rock as it settles; the snow inside swirls up (entrance.js)
const drop = entrance({ node: ball, floor: FLOOR, fall: 0.36, hops: [[0.03, 0.1]], squash: [0.025, 0.01], freq: 7, decay: 0.04, tilt: 0.05, tiltAxis: [1, 0, 0.3],
  onImpact: i => { if (i === 0) swirlAt = clock(); } });
window.__entrance = drop;
function frame() { step(clock()); requestAnimationFrame(frame); }
window.__dbg = { scene, camera, ball, presses, get squash() { return squash; }, get stretch() { return stretch; } };
window.__tick = (n = 1) => { for (let i = 0; i < n; i++) { skew += 33; step(clock()); } };

// ---------- UI ----------
document.getElementById('reset').onclick = () => {
  presses.clear(); mix = 0; debris.chip.length = 0; debris.snow.length = 0; IM.chip.count = 0; IM.snow.count = 0; slimeMat.color.copy(TEAL); slimeMat.transmission = 1; slimeMat.roughness = 0.1;
  buildCore(); coach.reset();
};
buildCore(); requestAnimationFrame(frame);
window.__sq = { get broken() { return broken; }, get hp() { return coreHp; }, get crumbs() { return debris.chip.length + debris.snow.length; }, get chips() { return debris.chip.length; }, get big() { return debris.chip.filter(q => q.size > 0.38).length; }, get mix() { return mix; }, get sounds() { return Object.fromEntries(Object.entries(pools).map(([k, v]) => [k, v.length])); }, get audio() { return actx && actx.state; } };
