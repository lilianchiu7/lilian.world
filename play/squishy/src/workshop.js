import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { table, frameCamera, fitSphere, getTurn, setTurn, sceneWall, setShadowStrength } from './stage.js';
import { SHELF } from './chrome.js';
import { createShelf, addToShelf } from './shelf.js';
import { afterFirstFrame, frameDrawn } from './nav.js';
import { createTray } from './tray.js';


let skew = 0; const clock = () => performance.now() + skew;

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
renderer.localClippingEnabled = true;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
const SIDE = { on: false, p: 0 };
const sideMQ = matchMedia('(orientation: landscape) and (min-width: 640px)');
{ const upm = camera.updateProjectionMatrix.bind(camera); camera.updateProjectionMatrix = () => { if (camera.view && camera.view.enabled) camera.view.offsetX = SIDE.on ? SIDE.p / 2 : 0; upm(); }; }
scene.add(camera);
const key = new THREE.DirectionalLight(0xfff3e0, 2.0);
key.position.set(2.2, 6, 3.2); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 8;
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 5, bottom: -3 });
scene.add(key, new THREE.HemisphereLight(0xfffaf0, 0xd8c4aa, 0.7));

const RB = 1.15;
const FLOOR = -RB * 0.9;
const tableG = table(FLOOR); scene.add(tableG);
const group = new THREE.Group(); scene.add(group);
const ball = new THREE.Group(); group.add(ball);
const fallen = new THREE.Group(); group.add(fallen);
const potG = new THREE.Group(); group.add(potG);

const rnd = (a, b) => a + Math.random() * (b - a);
const lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rv = a => new THREE.Vector3().randomDirection().multiplyScalar(a);
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0);
const WHITE = new THREE.Color(1, 1, 1), FLASH = new THREE.Color(1.6, 1.6, 1.6);

const SHAPES = {
ball:  { name: 'Ball',  R: () => RB },
bar:   { name: 'Bar',   F: p => { const k = 1.05, hx = 1.5 * k - 0.21, hy = 0.45 * k - 0.21, hz = 0.48 * k - 0.21, qx = Math.abs(p.x) - hx, qy = Math.abs(p.y) - hy, qz = Math.abs(p.z) - hz; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.21; }, sit: true, detail: 26 },
heart: { name: 'Heart', F: p => { const s = 1.02, X = p.x / s, Z = p.y / s + 0.1, Y = p.z / s, a = X * X + 2.25 * Y * Y + Z * Z - 1, z3 = Z * Z * Z; return a * a * a - X * X * z3 - 0.1125 * Y * Y * z3; }, cut: 0.15 },
bean:  { name: 'Bean',  F: p => { const y = p.y / 0.9, a = Math.hypot(p.x + 0.6, y, p.z) - 0.82, b = Math.hypot(p.x - 0.62, y, p.z) - 0.74, k = 0.13; return -k * Math.log(Math.exp(-a / k) + Math.exp(-b / k)); }, cut: 0.26 },
};
const SHELLS = {
jelly: { name: 'Jelly', note: 'clear and bouncy', color: 0x8ADBD3, atten: 0x2fb3aa, transmission: 0.95, rough: 0.16, thick: 1.6, attenD: 2.1, attenK: 1.5, sheen: 0.45, ior: 1.36, cc: 0.7, ccr: 0.14, milk: 0xEAF7F4, dent: 0.62, r: 0.62, bulge: 0.3, stretch: 0.75, spring: 6, sw: '#2FAEA4',
film: { milk: 0.2, a0: 0, a1: 0.3, pow: 3, rip: 0, glow: 0, rough: 0.3, cc: 0, ccr: 0.1, rimK: 0.3, rimDk: 0.95, hl: 0.5 } },
slime: { name: 'Slime', note: 'milky and stretchy', color: 0xC6B6EE, atten: 0x8D74D0, transmission: 0.5, rough: 0.3, thick: 1.7, attenD: 0.6, sheen: 0.8, ior: 1.4, cc: 1, ccr: 0.04, milk: 0xF1ECFA, dent: 0.74, r: 0.78, bulge: 0.42, stretch: 1.4, spring: 1.8, sw: '#9C86D6',
film: { milk: 0.22, a0: 0.42, a1: 0.85, pow: 1.8, rip: 0.1, glow: 0.12, rough: 0.18, cc: 1, ccr: 0.03, rimK: 0.45, rimDk: 0.85, hl: 1 } },
};
const FILLS = {
wax:      { name: 'Wax ball', max: 3 },
dough:    { name: 'Dough', max: 3 },
beads:    { name: 'Beads', max: 8 },
glitter:  { name: 'Glitter', max: 5 },
snow:     { name: 'Snow', max: 5 },
penguins: { name: 'Penguins', max: 6 },
};
const COATS = {
hardwax: { name: 'Hard wax', color: 0xD49A2A, rough: 0.34, clearcoat: 0.55, sheen: 0.3, maxDent: 0.2, r: 0.42, thr: 0.07, rate: 3.2, scrape: 1.3, tapCrack: 1, soft: 0.3, crackR: 0.3, chip: 'flake', per: 9, size: [0.8, 1.45], pop: 1, pitch: 1, vol: 1, sw: '#D49A2A' },
softwax: { name: 'Soft wax', color: 0xC2617D, rough: 0.68, clearcoat: 0, sheen: 0.45, maxDent: 0.4, r: 0.5, thr: 0.22, rate: 1.7, scrape: 0.6, tapCrack: 0.3, soft: 0.65, crackR: 0.36, chip: 'flake', per: 5, size: [1.2, 1.8], pop: 0.55, pitch: 0.84, vol: 0.65, sw: '#C2617D' },
plaster: { name: 'Plaster', color: 0xBDAE95, rough: 1, clearcoat: 0, sheen: 0, maxDent: 0.17, r: 0.4, thr: 0.06, rate: 3.6, scrape: 2.6, tapCrack: 0.8, soft: 0.25, crackR: 0.28, chip: 'chunk', per: 4, size: [0.5, 1.0], dust: 28, pop: 0.6, pitch: 0.78, vol: 0.8, round: true, sw: '#BDAE95' },
polish:  { name: 'Polish', color: 0x96102E, rough: 0.1, clearcoat: 1, sheen: 0, maxDent: 0.3, r: 0.46, thr: 0.1, rate: 3, scrape: 1, tapCrack: 1, soft: 0.5, crackR: 0.22, chip: 'shard', per: 14, size: [0.3, 0.65], pop: 0.9, pitch: 1.22, vol: 0.75, sw: '#96102E' },
sugar:   { name: 'Sugar', color: 0xD3839C, rough: 0.6, clearcoat: 0, sheen: 0.6, maxDent: 0.2, r: 0.42, thr: 0.07, rate: 3.4, scrape: 2.4, tapCrack: 0.9, soft: 0.3, crackR: 0.27, chip: 'crystal', per: 14, size: [0.6, 1.2], dust: 20, pop: 0.8, pitch: 1.12, vol: 0.8, sparkle: true, sw: '#D3839C' },
none:    { name: 'No dip', sw: 'transparent' },
};
const SKINS = {
clear: { name: 'Clear', color: 0xF1F5F3, atten: 0xD3E0DB, attenD: 6, sw: '#CFDCD7' },
mint:  { name: 'Mint',  color: 0x8ADBD3, atten: 0x2fb3aa, sw: '#2FAEA4' },
sky:   { name: 'Sky',   color: 0x9CC6EC, atten: 0x4A84C2, sw: '#5B92CC' },
lilac: { name: 'Lilac', color: 0xC6B6EE, atten: 0x8D74D0, sw: '#9C86D6' },
rose:  { name: 'Rose',  color: 0xF2B2C4, atten: 0xD0607E, sw: '#D4718B' },
peach: { name: 'Peach', color: 0xF6C8A2, atten: 0xDC874A, sw: '#DF9660' },
lemon: { name: 'Lemon', color: 0xF1E5A0, atten: 0xC6AA30, sw: '#CDB646' },
};
const COAT_COLS = {
hardwax: [['Honey', '#D49A2A'], ['Cream', '#E2D2AC'], ['Rose', '#C56A83'], ['Sage', '#8DA178'], ['Sky', '#7EA2C5'], ['Cocoa', '#7A4E33']],
softwax: [['Rose', '#C2617D'], ['Peach', '#E0966A'], ['Lilac', '#9A84C6'], ['Mint', '#7DBDAC'], ['Butter', '#E0C468'], ['Cream', '#E4D5B6']],
plaster: [['Stone', '#BDAE95'], ['Chalk', '#E6E1D6'], ['Blush', '#D6A69D'], ['Sage', '#A1AE92'], ['Sky', '#A3BACA'], ['Slate', '#7B7E83']],
polish:  [['Cherry', '#96102E'], ['Plum', '#5E2350'], ['Navy', '#1F2E5A'], ['Forest', '#1F4A3A'], ['Gold', '#B08A2E'], ['Black', '#1E1C1F']],
sugar:   [['Pink', '#D3839C'], ['Lemon', '#E2C759'], ['Mint', '#8BCAB2'], ['Lilac', '#AD95D5'], ['Orange', '#E48849'], ['White', '#EEE8DF']],
};
const STEP_KEYS = ['shape', 'shell', 'fill', 'dip', 'dry', 'decorate', 'squeeze'];
const STEP_NAMES = ['Shape', 'Skin', 'Fill', 'Dip', 'Dry', 'Decorate', 'Squeeze'];
const SHAPE = 0, SHELL = 1, FILL = 2, DIP = 3, DRY = 4, DEC = 5, SQ = 6;

function marchR(F, d) {
const p = new THREE.Vector3(); let lo = 0, hi = 0;
for (let r = 0.02; r < 3.5; r += 0.02) { p.copy(d).multiplyScalar(r); if (F(p) > 0) { hi = r; lo = r - 0.02; break; } }
for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; p.copy(d).multiplyScalar(m); if (F(p) > 0) hi = m; else lo = m; }
return (lo + hi) / 2;
}
const radiusOf = (key, d) => { const s = SHAPES[key]; return s.R ? s.R(d) : marchR(s.F, d); };
const LU = 96, LV = 48;
function buildLut(key) {
const t = new Float32Array((LU + 1) * (LV + 1)), d = new THREE.Vector3();
for (let j = 0; j <= LV; j++) { const cy = -1 + 2 * j / LV, s = Math.sqrt(Math.max(0, 1 - cy * cy)); for (let i = 0; i <= LU; i++) { const ph = i / LU * Math.PI * 2 - Math.PI; d.set(s * Math.cos(ph), cy, s * Math.sin(ph)); t[j * (LU + 1) + i] = radiusOf(key, d); } }
return t;
}
function lutR(lut, d) {
const u = (Math.atan2(d.z, d.x) + Math.PI) / (Math.PI * 2) * LU, v = (clamp(d.y, -1, 1) + 1) / 2 * LV;
const i = Math.min(LU - 1, Math.floor(u)), j = Math.min(LV - 1, Math.floor(v)), fu = u - i, fv = v - j, W = LU + 1;
return (t => (t[j * W + i] * (1 - fu) + t[j * W + i + 1] * fu) * (1 - fv) + (t[(j + 1) * W + i] * (1 - fu) + t[(j + 1) * W + i + 1] * fu) * fv)(lut);
}
function sphereDirs(detail) { const g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return mergeVertices(g, 1e-5); }
const shapeCache = {};
function shapeInfo(key) {
if (shapeCache[key]) return shapeCache[key];
const geo = sphereDirs(SHAPES[key].detail || 16), p = geo.attributes.position, d = new THREE.Vector3(), rs = new Float32Array(p.count);
let minY = Infinity, minR = Infinity;
for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i).normalize(); const r = rs[i] = radiusOf(key, d); minY = Math.min(minY, d.y * r); minR = Math.min(minR, r); }
const flat = FLOOR + 0.06, dy = SHAPES[key].sit ? flat - minY : -RB - minY;
let topY = -Infinity, maxH = 0;
for (let i = 0; i < p.count; i++) {
d.fromBufferAttribute(p, i).normalize().multiplyScalar(rs[i]); d.y += dy;
if (d.y < flat) d.y = flat - (flat - d.y) * 0.25;
p.setXYZ(i, d.x, d.y, d.z); topY = Math.max(topY, d.y); maxH = Math.max(maxH, Math.hypot(d.x, d.z));
}
geo.computeVertexNormals(); geo.computeBoundingSphere();
const lut = buildLut(key), center = new THREE.Vector3(0, dy, 0);
const cutY = topY - (SHAPES[key].cut ?? 0.3) * (topY - FLOOR);
const rim = [];
for (let i = 0; i < 72; i++) {
const ph = i / 72 * Math.PI * 2; let lo = 0.02, hi = Math.PI - 0.02;
for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; d.set(Math.sin(m) * Math.cos(ph), Math.cos(m), Math.sin(m) * Math.sin(ph)); if (dy + d.y * lutR(lut, d) > cutY) lo = m; else hi = m; }
const m = (lo + hi) / 2; d.set(Math.sin(m) * Math.cos(ph), Math.cos(m), Math.sin(m) * Math.sin(ph)); const r = lutR(lut, d);
rim.push(new THREE.Vector3(d.x * r, cutY, d.z * r));
}
const openR = Math.min(...rim.map(v => Math.hypot(v.x, v.z)));
return (shapeCache[key] = { key, geo, lut, dy, center, minR, topY, cutY, maxH, rim, openR });
}

function flakeTexture() {
const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
x.translate(64, 64); x.strokeStyle = '#fff'; x.lineCap = 'round'; x.lineWidth = 9;
for (let k = 0; k < 6; k++) { x.rotate(Math.PI / 3); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -54); x.moveTo(0, -30); x.lineTo(-16, -44); x.moveTo(0, -30); x.lineTo(16, -44); x.stroke(); }
const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function scarfTexture() {
const c = document.createElement('canvas'); c.width = 128; c.height = 32; const x = c.getContext('2d');
x.fillStyle = '#D7283C'; x.fillRect(0, 0, 128, 32); x.fillStyle = '#FFFFFF'; for (let i = 0; i < 128; i += 21) x.fillRect(i, 0, 8, 32);
const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1); return t;
}
const resin = o => new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.94, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.08, ...o });
const PM = { black: resin({ color: 0x1f2630 }), white: resin({ color: 0xfbfaf6 }), orange: resin({ color: 0xf29a2e }), pink: resin({ color: 0xf5a3b5 }), scarf: resin({ map: scarfTexture() }) };
const ball01 = new THREE.SphereGeometry(1, 20, 14);
const beakGeo = new THREE.ConeGeometry(0.055, 0.11, 12), scarfGeo = new THREE.TorusGeometry(0.27, 0.075, 10, 28), tailGeo = new THREE.BoxGeometry(0.1, 0.24, 0.05);
function blob(mat, sx, sy, sz, x, y, z, rz = 0) { const m = new THREE.Mesh(ball01, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.z = rz; return m; }
function makePenguin() {
const g = new THREE.Group();
g.add(blob(PM.black, 0.36, 0.44, 0.28, 0, -0.06, 0));
g.add(blob(PM.white, 0.27, 0.33, 0.16, 0, -0.1, 0.14));
g.add(blob(PM.black, 0.31, 0.28, 0.26, 0, 0.42, 0));
g.add(blob(PM.white, 0.24, 0.19, 0.12, 0, 0.38, 0.16));
g.add(blob(PM.black, 0.045, 0.055, 0.03, -0.09, 0.43, 0.27), blob(PM.black, 0.045, 0.055, 0.03, 0.09, 0.43, 0.27));
g.add(blob(PM.pink, 0.05, 0.03, 0.02, -0.16, 0.34, 0.25), blob(PM.pink, 0.05, 0.03, 0.02, 0.16, 0.34, 0.25));
const beak = new THREE.Mesh(beakGeo, PM.orange); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.35, 0.3); g.add(beak);
const scarf = new THREE.Mesh(scarfGeo, PM.scarf); scarf.rotation.x = Math.PI / 2; scarf.position.y = 0.17; g.add(scarf);
const tail = new THREE.Mesh(tailGeo, PM.scarf); tail.position.set(0.15, 0.03, 0.24); tail.rotation.z = 0.15; g.add(tail);
g.add(blob(PM.black, 0.08, 0.24, 0.09, -0.36, -0.04, 0, -0.35), blob(PM.black, 0.08, 0.24, 0.09, 0.36, -0.04, 0, 0.35));
g.add(blob(PM.orange, 0.11, 0.045, 0.1, -0.12, -0.5, 0.08), blob(PM.orange, 0.11, 0.045, 0.1, 0.12, -0.5, 0.08));
g.scale.setScalar(0.4);
return g;
}
const chipGeo = (() => {
const g = new THREE.CylinderGeometry(0.1, 0.1, 0.022, 7, 1); const p = g.attributes.position;
const jit = Array.from({ length: 8 }, () => 0.55 + Math.random() * 0.6);
for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = jit[Math.round(((a + Math.PI) / (2 * Math.PI)) * 7) % 7]; p.setX(i, x * k); p.setZ(i, z * k); p.setY(i, p.getY(i) + (x * x + z * z) * 0.9); }
g.computeVertexNormals(); return g;
})();
const snowGeo = (() => { const g = new THREE.IcosahedronGeometry(0.06, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.7 + Math.random() * 0.6; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } g.computeVertexNormals(); return g; })();
const lumpy = (r, det, j) => { const g = sphereDirs(det); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = r * (1 - j / 2 + Math.random() * j); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } g.computeVertexNormals(); return g; };
const smoothLump = (r, j) => { const g = sphereDirs(5), p = g.attributes.position, ph = Array.from({ length: 6 }, () => Math.random() * 6.3); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = r * (1 + j * (0.5 * Math.sin(x * 2.1 + ph[0]) * Math.sin(y * 1.7 + ph[1]) + 0.35 * Math.sin(z * 2.6 + ph[2] + x) + 0.25 * Math.sin(y * 3.1 + ph[3]) * Math.cos(z * 1.9 + ph[4]))); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return g; };
const chunkGeo = lumpy(0.06, 1, 0.5), dustGeo = new THREE.IcosahedronGeometry(0.016, 0), crystalGeo = new THREE.BoxGeometry(0.04, 0.04, 0.04);
const hexGeo = new THREE.CircleGeometry(1, 6), hexFlat = new THREE.CircleGeometry(1, 6).rotateX(-Math.PI / 2);
const beadGeo = new THREE.SphereGeometry(1, 16, 12), planeGeo = new THREE.PlaneGeometry(1, 1), doughGeo = smoothLump(1, 0.07), dripGeo = new THREE.SphereGeometry(0.042, 12, 10);
const waxMat = new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.97, color: 0xfbfaf5, emissive: 0xffffff, emissiveIntensity: 0.08, roughness: 0.55, sheen: 0.6, sheenColor: new THREE.Color(0xffffff), side: THREE.DoubleSide });
const chipMat = new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.96, color: 0xf8f3e6, roughness: 0.42, clearcoat: 0.35, sheen: 0.4, sheenColor: new THREE.Color(0xffffff), side: THREE.DoubleSide });
const MAT = {
glitter: new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, toneMapped: false }),
bead: new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.8, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 }),
sequin: new THREE.MeshStandardMaterial({ map: flakeTexture(), transparent: true, alphaTest: 0.4, roughness: 0.3, metalness: 0.2, side: THREE.DoubleSide }),
dough: new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.97, color: 0xDDA341, roughness: 0.58, sheen: 0.6, sheenColor: new THREE.Color(0xFFE2A0) }),
sparkle: new THREE.MeshBasicMaterial({ toneMapped: false }),
ring: new THREE.MeshBasicMaterial({ color: 0x3C2F22, transparent: true, opacity: 0.55, depthWrite: false }),
ringBg: new THREE.MeshBasicMaterial({ color: 0x3C2F22, transparent: true, opacity: 0.12, depthWrite: false }),
pot: new THREE.MeshPhysicalMaterial({ color: 0xCFC2AD, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2, side: THREE.DoubleSide }),
aim: new THREE.MeshBasicMaterial(),
};
const GLITTER_PAL = [0xff5fa8, 0xffd23f, 0x4fd8ff, 0xb388ff, 0x7dff9a, 0xffffff, 0xff8a5c, 0x8fb8ff, 0xffffff, 0xff9fd6];
const BEAD_PAL = ['#C4254C', '#E07B1F', '#2E7FC2', '#3E9E5E', '#7B4BC4', '#D6A21E'].map(c => new THREE.Color(c));

let actx = null, master = null, muffle = null, round = null; const pools = { core: [], knead: [], crack: [], pop: [], glitter: [], snow: [], wax: [], dough: [], penguin: [], sprinkle: [], thud: [], twinkle: [] }; const live = new Set();
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
let unlocked = false;
function unlockIOS() { if (unlocked) return; try { const a = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA='); a.setAttribute('playsinline', ''); const pr = a.play(); if (pr && pr.then) pr.then(() => { unlocked = true; }).catch(() => {}); } catch (e) {} }
const kickAudio = () => { unlockIOS(); try { if (!actx) initAudio(); if (actx.state !== 'running') actx.resume(); const b = actx.createBuffer(1, 1, 22050), s = actx.createBufferSource(); s.buffer = b; s.connect(actx.destination); s.start(0); } catch (e) {} };
for (const t of ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(t, kickAudio, { passive: true, capture: true });
addEventListener('pageshow', () => { try { if (actx && actx.state !== 'running') actx.resume(); } catch (e) {} });
async function initAudio() {
unlockIOS();
if (actx) { if (actx.state !== 'running') actx.resume(); return; }
actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state !== 'running') actx.resume();
master = actx.createGain(); master.gain.value = 1.6;
const lim = actx.createDynamicsCompressor(); lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.12;
master.connect(lim).connect(actx.destination);
muffle = actx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 4200; muffle.connect(master);
round = actx.createBiquadFilter(); round.type = 'lowpass'; round.frequency.value = 6000; round.Q.value = 0.4; round.connect(master);
noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate); { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
trickle = loopNoise('bandpass', 1600, 1.4, round);
hiss = loopNoise('bandpass', 4200, 0.7, round);
dryLoop = loopNoise('bandpass', 1900, 0.45, round);
dryHum = loopNoise('bandpass', 480, 5, master);
fetch('./assets/bread_sounds.json').then(r => r.json()).then(m => { for (const f of m.pop || []) fetch('./assets/' + f).then(r => r.arrayBuffer()).then(b => actx.decodeAudioData(b)).then(buf => pools.pop.push(buf)).catch(() => {}); }).catch(() => {});
fetch('./assets/fill_sounds.json').then(r => r.json()).then(m => { for (const k of Object.keys(m)) if (pools[k]) for (const f of m[k]) fetch('./assets/' + f).then(r => r.arrayBuffer()).then(b => actx.decodeAudioData(b)).then(buf => pools[k].push(buf)).catch(() => {}); }).catch(() => {});
for (const [k, f] of [['thud', 'shape_thud.mp3'], ['twinkle', 'fill_glitter.mp3']]) fetch('./assets/' + f).then(r => r.arrayBuffer()).then(b => actx.decodeAudioData(b)).then(buf => pools[k].push(buf)).catch(() => {});
try {
const man = await (await fetch('./assets/workshop_sounds.json')).json();
for (const k of Object.keys(pools)) for (const f of man[k] || []) fetch('./assets/' + f).then(r => r.arrayBuffer()).then(b => actx.decodeAudioData(b)).then(buf => pools[k].push(buf)).catch(() => {});
} catch (e) { console.warn('sounds missing', e); }
}
afterFirstFrame(() => { try { initAudio(); } catch (e) {} });
function play(kind, gain = 1, rate = 1, owner = null, soft = false) {
if (!actx || !pools[kind].length) return null;
const src = actx.createBufferSource(); src.buffer = pools[kind][Math.floor(Math.random() * pools[kind].length)];
src.playbackRate.value = rate * (0.93 + Math.random() * 0.14);
const g = actx.createGain(); g.gain.value = gain; src.connect(g).connect(soft === 'round' ? round : soft ? muffle : master);
const h = { src, g, owner }; live.add(h); src.onended = () => live.delete(h); src.start(); return h;
}
function stopOwned(owner) { if (!actx) return; const t = actx.currentTime; for (const h of [...live]) if (h.owner === owner) { h.g.gain.setTargetAtTime(0, t, 0.01); try { h.src.stop(t + 0.06); } catch (e) {} live.delete(h); } }
function squishSound(pr, now, amt) {
if (now < pr.nextGrain) return;
const snowy = T.cores.some(c => c.broken);
const h = snowy ? play('knead', Math.min(0.9, 0.35 + amt * 0.7) * LAYER.fill * KNEAD_K, 0.95, pr.id, 'round') : play('knead', Math.min(0.62, 0.16 + amt * 0.5) * LAYER.skin * KNEAD_K, 0.9, pr.id, true);
pr.nextGrain = now + (h ? h.src.buffer.duration * 1000 * (snowy ? 0.85 : 0.6) : 200) + Math.random() * 80;
}
const KNEAD_K = 0.4;
const LAYER = { shell: 1.3, skin: 1, fill: 0.55 };
function crackSound(vol, rate = 1, owner = null, rounder = false) { vol *= LAYER.shell; play('crack', vol, rate, owner, rounder ? 'round' : false); play('core', vol * 0.38, rate, owner, true); }
function waxCrack(vol, owner = null) { vol *= LAYER.fill; play('crack', vol, 1, owner); play('core', vol * 0.45, 1, owner); }

const sel = { shape: 'ball', shell: 'jelly', skin: 'rose', coat: null, coatCol: 0 };
try { const s = JSON.parse(localStorage.getItem('nie-workshop') || 'null'); if (s) { if (SHAPES[s.shape]) sel.shape = s.shape; if (SHELLS[s.shell]) sel.shell = s.shell; } } catch (e) {}
const save = () => { try { localStorage.setItem('nie-workshop', JSON.stringify({ shape: sel.shape, shell: sel.shell, skin: sel.skin })); } catch (e) {} };
const skinOf = (type, col) => { const S = SHELLS[type], K = SKINS[col] || SKINS.mint; return { ...S, color: K.color, atten: K.atten, attenD: K.attenD ? K.attenD * (S.attenK || 1) : S.attenD, milk: new THREE.Color(K.color).lerp(WHITE, 0.72).getHex(), sw: K.sw }; };
const coatHex = () => { const L = COAT_COLS[sel.coat]; return L ? L[Math.min(sel.coatCol, L.length - 1)][1] : null; };
let step = 0;
let shapePicked = false;
let T = null;
const presses = new Map(); let squash = 0, stretch = 0; const stretchAxis = new THREE.Vector3(1, 0, 0);
const spread = { prev: null, start: null, nextGrain: 0 };
let rotating = null, dunker = null, autoT = null, dipAutoT = null;
const CORE_FRAC = 0.62;

function disposeToy() {
if (!T) return;
for (const o of [...ball.children]) ball.remove(o);
for (const o of [...fallen.children]) fallen.remove(o);
for (const o of [...potG.children]) potG.remove(o);
T.aim.removeFromParent(); if (T.dripIM) T.dripIM.removeFromParent(); clearDryRing();
decor.clear();
for (const g of T.geos) g.dispose(); for (const m of T.mats) m.dispose(); for (const im of T.ims) im.dispose();
}
function filmLook(m, S) {
const F = S.film, base = new THREE.Color(S.color).lerp(WHITE, F.milk), rim = new THREE.Color(S.atten).lerp(new THREE.Color(S.color), 0.25).multiplyScalar(F.rimDk);
m.color.copy(base); m.emissive.copy(base); m.emissiveIntensity = F.glow; m.roughness = F.rough; m.clearcoat = F.cc; m.clearcoatRoughness = F.ccr; m.sheen = S.sheen;
const u = m.userData.u; u.uA0.value = F.a0; u.uA1.value = F.a1; u.uPow.value = F.pow; u.uRip.value = F.rip; u.uRimK.value = F.rimK; u.uRimC.value.copy(rim); u.uHL.value = F.hl;
}
function makeFilm(S, plane) {
const m = new THREE.MeshPhysicalMaterial({ transparent: true, depthWrite: false, metalness: 0, specularIntensity: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xffffff), emissive: 0xffffff, side: THREE.FrontSide, clippingPlanes: [plane] });
m.userData.u = { uA0: { value: 0 }, uA1: { value: 0.5 }, uPow: { value: 2 }, uRip: { value: 0 }, uRimK: { value: 0.5 }, uRimC: { value: new THREE.Color() }, uHL: { value: 0.5 } };
m.onBeforeCompile = sh => {
Object.assign(sh.uniforms, m.userData.u);
sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position;');
sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjP;\nuniform float uA0, uA1, uPow, uRip, uRimK, uHL;\nuniform vec3 uRimC;')
.replace('#include <opaque_fragment>', `vec3 specAll = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
#ifdef USE_CLEARCOAT
specAll += (clearcoatSpecularDirect + clearcoatSpecularIndirect) * material.clearcoat;
#endif
float hlv = clamp(dot(specAll, vec3(0.333)) * uHL * 1.6, 0.0, 1.0);
gl_FragColor = vec4(outgoingLight, mix(diffuseColor.a, 1.0, hlv));`)
.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (uRip > 0.0) { vec3 rp = vObjP * 8.0; normal = normalize(normal + uRip * vec3(sin(rp.y * 2.3 + rp.x * 1.3) + 0.5 * sin(rp.z * 3.1 - rp.y * 1.7), cos(rp.y * 2.9 + rp.z * 1.1), sin(rp.x * 2.7 + rp.y * 1.9))); }
float frz = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), uPow);
diffuseColor.rgb = mix(diffuseColor.rgb, uRimC, frz * uRimK);
diffuseColor.a *= mix(uA0, uA1, frz);`);
};
filmLook(m, S); return m;
}
function newToy() {
disposeToy(); presses.clear(); squash = stretch = 0; ball.scale.set(1, 1, 1); ball.position.set(0, 0, 0);
const info = shapeInfo(sel.shape), S = skinOf(sel.shell, sel.skin);
const geo = info.geo.clone(), n = geo.attributes.position.count;
T = { shape: sel.shape, shell: sel.shell, info, S, geo, n, base: geo.attributes.position.array.slice(), nrm: geo.attributes.normal.array.slice(),
geos: [geo], mats: [], ims: [], pieces: [], inst: {}, cores: [], counts: {}, queue: [], milk: 0, needUpdate: true,
sealed: false, seal: 0, sealT0: 0, coat: null, crust: null, wet: 0, dry: null, inDeb: null, popped: false, sparkle: null, twinkles: [], drips: [] };
const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), info.cutY); T.plane = plane;
const m = new THREE.MeshPhysicalMaterial({ color: S.color, transmission: S.transmission, thickness: S.thick, roughness: S.rough, ior: S.ior || 1.18,
attenuationColor: new THREE.Color(S.atten), attenuationDistance: S.attenD, clearcoat: S.cc ?? 1, clearcoatRoughness: S.ccr ?? 0.04, specularIntensity: 0.75, sheenRoughness: 0.5,
sheen: S.sheen, sheenColor: new THREE.Color(0xffffff), side: THREE.FrontSide, clippingPlanes: [plane] });
m.depthWrite = false; T.shellMat = m; T.mats.push(m);
T.body = new THREE.Mesh(geo, m); T.body.castShadow = true; T.body.frustumCulled = false; ball.add(T.body);
T.filmMat = makeFilm(S, plane); T.mats.push(T.filmMat);
T.film = new THREE.Mesh(geo, T.filmMat); T.film.frustumCulled = false; T.film.renderOrder = 2; ball.add(T.film);
const im2 = new THREE.MeshStandardMaterial({ color: new THREE.Color(S.color).lerp(WHITE, 0.25), transparent: true, opacity: 0.32, roughness: 0.15, side: THREE.BackSide, clippingPlanes: [plane] });
im2.depthWrite = false; T.mats.push(im2); T.inner = new THREE.Mesh(geo, im2); T.inner.frustumCulled = false; ball.add(T.inner);
const rimGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(info.rim, true), 144, 0.034, 8, true);
const rimMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(S.color).lerp(WHITE, 0.35), transparent: true, opacity: 0.6, roughness: 0.12, clearcoat: 1 });
T.rim = new THREE.Mesh(rimGeo, rimMat); ball.add(T.rim); T.geos.push(rimGeo); T.mats.push(rimMat);
T.aim = new THREE.Mesh(info.geo, MAT.aim); T.aim.visible = false; group.add(T.aim);
T.closed = true; plane.constant = info.topY + 0.06; T.rim.visible = false; T.shown = step > SHAPE || shapePicked; T.enter = null; T.jig = null;
T.innerMat = im2; T.rimMat = rimMat;
const mk = (k, geo2, mat, max) => { const im = new THREE.InstancedMesh(geo2, mat, max); im.count = 0; im.frustumCulled = false; im.castShadow = k !== 'glitter'; im.setColorAt(0, WHITE); ball.add(im); T.ims.push(im); T.inst[k] = { im, n: 0, max, base: [] }; };
mk('glitter', hexGeo, MAT.glitter, 900); mk('bead', beadGeo, MAT.bead, 170); mk('snow', snowGeo, waxMat, 320); mk('sequin', planeGeo, MAT.sequin, 60);
T.twinkles.push(T.inst.glitter);
ball.add(decoG);
}

function applySkin() {
if (!T) return; const S = T.S = skinOf(sel.shell, sel.skin); T.shell = sel.shell;
Object.assign(T.shellMat, { transmission: S.transmission, thickness: S.thick, roughness: S.rough, ior: S.ior || 1.18, attenuationDistance: S.attenD, clearcoat: S.cc ?? 1, clearcoatRoughness: S.ccr ?? 0.04, sheen: S.sheen });
T.shellMat.color.set(S.color); T.shellMat.attenuationColor.set(S.atten);
T.innerMat.color.set(S.color).lerp(WHITE, 0.25); T.rimMat.color.set(S.color).lerp(WHITE, 0.35);
filmLook(T.filmMat, S);
T.jig = clock(); T.jigT = 0;
}
function refill(counts) {
for (const [k, n] of Object.entries(counts || {})) for (let i = 0; i < n; i++) pour(k, true);
for (const job of T.queue) job.fn(); T.queue = [];
for (const q of T.pieces) q.plipped = true;
for (let i = 0; i < 260 && stepPieces(1 / 60); i++);
for (const q of T.pieces) { q.plipped = true; q.rest = true; }
T.needUpdate = true;
}

function bottomY() { return FLOOR + 0.08; }
function spawnAbove(spread) { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * T.info.openR * spread; return new THREE.Vector3(Math.cos(a) * r, T.info.cutY + rnd(0.6, 1.2), Math.sin(a) * r); }
function addPiece(kind, o) {
const q = { kind, p: o.p, v: o.v || new THREE.Vector3(rnd(-0.15, 0.15), -rnd(0.5, 1.2), rnd(-0.15, 0.15)), rot: new THREE.Euler(rnd(0, 6.3), rnd(0, 6.3), rnd(0, 6.3)), spin: o.spin || rv(4),
sc: o.sc, r: o.r, heavy: !!o.heavy, stopY: o.stopY ?? bottomY(), rest: false, t: 0, obj: o.obj || null, idx: -1, squish: 0, core: o.core || null };
if (!q.obj) { const s = T.inst[kind]; if (s.n >= s.max) return null; q.idx = s.n++; s.im.count = s.n; s.im.setColorAt(q.idx, o.color || WHITE); s.base[q.idx] = (o.color || WHITE).clone(); s.im.instanceColor.needsUpdate = true; q.phase = Math.random() * 100; q.rate = 1.5 + Math.random() * 3; }
T.pieces.push(q); return q;
}
const sinkY = (a, b) => bottomY() + rnd(a, b) * (T.info.cutY - bottomY());
const fillDir = new THREE.Vector3(), fillP = new THREE.Vector3();
const camLocal = new THREE.Vector3();
function fillTarget(r, sep) {
let best = null, bestS = -1e9; const c0 = T.info.center, lo = bottomY() + r, hi = T.info.cutY - r - 0.04;
ball.updateMatrixWorld(); ball.worldToLocal(camera.getWorldPosition(camLocal)); const toCam = camLocal.sub(c0).normalize();
const heavy = T.pieces.filter(q => q.heavy);
for (let k = 0; k < 32; k++) {
fillDir.randomDirection(); const lim = lutR(T.info.lut, fillDir) * 0.86 - r; if (lim <= 0) continue;
fillP.copy(c0).addScaledVector(fillDir, lerp(0.62, 1, Math.sqrt(Math.random())) * lim);
if (fillP.y < lo || fillP.y > hi) continue;
let dmin = 9; for (const q of T.pieces) { if (q.heavy || !q.tgt) continue; const d = q.tgt.distanceTo(fillP) - q.r - r; if (d < dmin) dmin = d; }
let hid = 0; for (const o of heavy) { const v = tmp2.subVectors(o.p, fillP), t = v.dot(toCam); if (v.length() < o.r + r) hid += 2; else if (t > 0 && v.addScaledVector(toCam, -t).length() < o.r * 0.9) hid += 1; }
const score = Math.min(dmin, sep * 2) + 0.35 * Math.max(0, fillDir.dot(toCam)) - 0.5 * hid;
if (score > bestS) { bestS = score; best = fillP.clone(); }
}
return best || new THREE.Vector3(c0.x, lerp(lo, hi, Math.random()), c0.z);
}
function clearOfHeavy(heavy) {
const c0 = T.info.center, lut = T.info.lut;
for (const q of T.pieces) {
if (q.heavy) continue; let moved = false;
for (const o of heavy) { tmp2.subVectors(q.p, o.p); const d = tmp2.length(), m = q.r + o.r; if (d < m) { if (d < 1e-4) tmp2.set(0, 1, 0); else tmp2.divideScalar(d); q.p.addScaledVector(tmp2, m - Math.max(d, 0) + 0.005); moved = true; } }
if (!moved) continue;
tmp.subVectors(q.p, c0); const r = tmp.length() || 1e-6; tmp.divideScalar(r); const lim = lutR(lut, tmp) * 0.95 - q.r;
if (r > lim) q.p.copy(c0).addScaledVector(tmp, lim);
for (const o of heavy) { const d = q.p.distanceTo(o.p), m = q.r + o.r; if (d < m) q.p.y += m - d; }
if (q.p.y > T.info.cutY - q.r && !T.sealed) q.p.y = T.info.cutY - q.r - 0.02;
if (q.tgt) q.tgt.copy(q.p); T.needUpdate = true;
}
}
function addSpread(kind, o, sep = 0.02) {
const tgt = fillTarget(o.r, sep);
if (o.topR) {
const c0 = T.info.center, ax = tgt.x - c0.x, az = tgt.z - c0.z, h = Math.hypot(ax, az), ca = h > 1e-6 ? ax / h : 1, sa = h > 1e-6 ? az / h : 0, d = new THREE.Vector3();
let surfY = Infinity;
for (let i = 0; i <= 24; i++) { const e = (i / 24) * Math.PI / 2; d.set(ca * Math.cos(e), Math.sin(e), sa * Math.cos(e)); const R = lutR(T.info.lut, d) * 0.86; if (R * Math.cos(e) <= h + 1e-4) { surfY = c0.y + R * Math.sin(e); break; } }
if (!isFinite(surfY)) surfY = c0.y + lutR(T.info.lut, d.set(0, 1, 0)) * 0.86;
tgt.y = Math.max(bottomY() + o.r, Math.min(tgt.y, surfY - o.topR));
}
const q = addPiece(kind, { ...o, p: new THREE.Vector3(tgt.x * 0.35, T.info.cutY + rnd(0.6, 1.2), tgt.z * 0.35), stopY: tgt.y });
if (q) q.tgt = tgt; return q;
}
function pour(kind, force = false) {
if ((step !== FILL && !force) || !FILLS[kind]) return false;
const c = T.counts[kind] || 0; if (c >= FILLS[kind].max) { toast('That\'s plenty'); return false; }
T.counts[kind] = c + 1;
const now = clock(), later = (ms, fn) => T.queue.push({ at: now + ms, fn });
if (kind === 'wax') {
const n = T.cores.length, RC = Math.min(0.4, T.info.minR * CORE_FRAC * 0.85) * Math.pow(0.8, n);
const core = buildWaxCore(RC);
core.q = addPiece('wax', { p: spawnAbove(0.15), obj: core.obj, sc: new THREE.Vector3(1, 1, 1), r: RC, heavy: true, core, spin: rv(1.5) });
} else if (kind === 'dough') {
const r = (T.counts.dough === 1 ? 0.34 : 0.27) * 1.02 * Math.min(1, T.info.minR / 0.75);
const obj = new THREE.Mesh(doughGeo, MAT.dough); obj.castShadow = true; obj.scale.setScalar(r); ball.add(obj);
addPiece('dough', { p: spawnAbove(0.15), obj, sc: new THREE.Vector3(r, r, r), r: r * 0.95, heavy: true, spin: rv(1.2) });
} else if (kind === 'penguins') {
const obj = makePenguin(); ball.add(obj); const ps = Math.min(0.56, 0.4 * 1.4 * Math.min(1, T.info.minR / 0.55), T.info.minR * 0.95);
const q = addSpread('penguin', { obj, sc: new THREE.Vector3(ps, ps, ps), r: 0.475 * ps, topR: 0.72 * ps, spin: new THREE.Vector3(0, rnd(-2, 2), 0) }, 0.05);
if (q) q.rot.set(0, rnd(-0.6, 0.6), 0);
} else if (kind === 'beads') {
for (let i = 0; i < 14; i++) later(i * 42, () => { const s = rnd(0.055, 0.085) * 1.5; addSpread('bead', { sc: new THREE.Vector3(s, s, s), r: s, color: BEAD_PAL[Math.floor(Math.random() * BEAD_PAL.length)] }, 0.03); });
} else if (kind === 'glitter') {
if (!force) for (let i = 0, t = rnd(60, 120), n = 3 + Math.floor(Math.random() * 3); i < n; i++, t += rnd(100, 220)) setTimeout(() => play('glitter', rnd(0.24, 0.34), rnd(0.95, 1.25)), t);
for (let i = 0; i < 110; i++) later(i * 5, () => { const big = Math.random() < 0.2, s = (big ? rnd(0.04, 0.062) : rnd(0.016, 0.032)) * 1.5; addSpread('glitter', { sc: new THREE.Vector3(s, s, s), r: 0.03, color: new THREE.Color(GLITTER_PAL[i % GLITTER_PAL.length]), spin: rv(8) }, 0.01); });
} else if (kind === 'snow') {
if (!force) { setTimeout(() => play('snow', 0.35, rnd(0.95, 1.05), null, 'round'), rnd(80, 140)); setTimeout(() => play('snow', 0.2, rnd(0.82, 0.92), null, 'round'), rnd(230, 420)); }
for (let i = 0; i < 45; i++) later(i * 11, () => { const s = rnd(0.3, 0.75) * 1.5; addSpread('snow', { sc: new THREE.Vector3(s * rnd(0.6, 1.4), s * rnd(0.5, 1.1), s * rnd(0.6, 1.4)), r: 0.06 }, 0.02); });
for (let i = 0; i < 10; i++) later(i * 50 + 20, () => { const s = rnd(0.12, 0.26) * 1.5; addSpread('sequin', { sc: new THREE.Vector3(s, s, s), r: 0.07, spin: rv(5) }, 0.04); });
}
T.needUpdate = true; renderUI(); return true;
}
let nextFillSnd = 0;
function fillSound(kind) {
if (kind === 'glitter' || kind === 'snow' || kind === 'sequin') return;
if (kind === 'wax' || kind === 'dough' || kind === 'penguin') { play(kind, kind === 'penguin' ? 0.6 : 0.75, 1); return; }
const now = clock(); if (now < nextFillSnd) return;
if (kind === 'bead') { SFX.bead(); nextFillSnd = now + 45; }
}
function buildWaxCore(RC) {
const obj = new THREE.Group(); ball.add(obj);
const g = new THREE.IcosahedronGeometry(RC, 4), p = g.attributes.position.array;
const NS = 14, seeds = []; for (let i = 0; i < NS; i++) seeds.push(new THREE.Vector3().randomDirection().multiplyScalar(RC));
const buckets = seeds.map(() => []), c = new THREE.Vector3();
for (let t = 0; t < p.length; t += 9) {
c.set((p[t] + p[t + 3] + p[t + 6]) / 3, (p[t + 1] + p[t + 4] + p[t + 7]) / 3, (p[t + 2] + p[t + 5] + p[t + 8]) / 3);
let best = 0, bd = 1e9; for (let s = 0; s < NS; s++) { const d = c.distanceToSquared(seeds[s]); if (d < bd) { bd = d; best = s; } }
for (let k = 0; k < 9; k++) buckets[best].push(p[t + k]);
}
g.dispose();
const core = { obj, RC, shards: [], hp: 1, broken: false, q: null };
for (const b of buckets) {
if (!b.length) continue;
const outer = new Float32Array(b), inner = new Float32Array(b.length);
for (let i = 0; i < b.length; i += 3) { inner[i] = b[i] * 0.55; inner[i + 1] = b[i + 1] * 0.55; inner[i + 2] = b[i + 2] * 0.55; }
const both = new Float32Array(outer.length * 2); both.set(outer); both.set(inner, outer.length);
const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(both, 3));
const nr = new Float32Array(both.length), half = outer.length;
for (let i = 0; i < both.length; i += 3) { const l = Math.hypot(both[i], both[i + 1], both[i + 2]) || 1, sg = i < half ? 1 : -1; nr[i] = both[i] / l * sg; nr[i + 1] = both[i + 1] / l * sg; nr[i + 2] = both[i + 2] / l * sg; }
geo.setAttribute('normal', new THREE.BufferAttribute(nr, 3));
const ctr = new THREE.Vector3(); for (let i = 0; i < b.length; i += 3) { ctr.x += b[i]; ctr.y += b[i + 1]; ctr.z += b[i + 2]; } ctr.divideScalar(b.length / 3);
const pos = geo.attributes.position.array; for (let i = 0; i < pos.length; i += 3) { pos[i] -= ctr.x; pos[i + 1] -= ctr.y; pos[i + 2] -= ctr.z; }
const mesh = new THREE.Mesh(geo, waxMat); mesh.position.copy(ctr); mesh.castShadow = true; obj.add(mesh); T.geos.push(geo);
core.shards.push({ mesh, home: ctr.clone(), dir: ctr.clone().normalize(), off: 0 });
}
T.cores.push(core); return core;
}
function stepPieces(dt) {
const c0 = T.info.center, lut = T.info.lut, heavy = T.pieces.filter(q => q.heavy);
let moving = 0;
for (const q of T.pieces) {
if (q.rest) continue;
moving++; q.t += dt;
const inside = q.p.y < T.info.cutY || T.sealed;
if (q.heavy) { q.v.y -= 9.8 * dt; if (inside) q.v.multiplyScalar(Math.pow(0.4, dt)); }
else if (!inside) q.v.y -= 9.8 * dt;
else if (q.p.y > q.stopY) { q.v.y -= 2.4 * dt; q.v.multiplyScalar(Math.pow(0.02, dt)); if (q.tgt) { const k = Math.min(1, 4 * dt); q.p.x += (q.tgt.x - q.p.x) * k; q.p.z += (q.tgt.z - q.p.z) * k; } }
else { q.v.multiplyScalar(Math.pow(1e-4, dt)); if (q.tgt) { const k = Math.min(1, 3 * dt); q.p.x += (q.tgt.x - q.p.x) * k; q.p.z += (q.tgt.z - q.p.z) * k; q.p.y += (q.tgt.y - q.p.y) * k * 0.6; } }
q.p.addScaledVector(q.v, dt);
q.rot.x += q.spin.x * dt; q.rot.y += q.spin.y * dt; q.rot.z += q.spin.z * dt; q.spin.multiplyScalar(Math.pow(inside ? 0.15 : 0.8, dt));
if (q.kind === 'penguin') { q.rot.x = Math.sin(q.t * 7) * 0.12 * Math.max(0, 1 - q.t); q.rot.z = Math.cos(q.t * 5) * 0.1 * Math.max(0, 1 - q.t); }
let hit = false;
if (inside) {
tmp.subVectors(q.p, c0); const r = tmp.length() || 1e-6; tmp.divideScalar(r);
const lim = lutR(lut, tmp) * 0.95 - q.r;
if (r > lim) { q.p.copy(c0).addScaledVector(tmp, lim); const vn = q.v.dot(tmp); if (vn > 0) q.v.addScaledVector(tmp, -vn * (q.heavy ? 1.4 : 1.1)); hit = true; }
}
const fl = bottomY() + q.r * (q.kind === 'dough' ? 0.8 : 1);
if (q.p.y < fl) { q.p.y = fl; if (q.v.y < 0) { if (q.heavy && q.v.y < -1) q.squish = Math.min(1, -q.v.y * 0.25); q.v.y = -q.v.y * (q.heavy ? 0.35 : 0.1); q.v.x *= 0.7; q.v.z *= 0.7; } hit = true; }
if (q.heavy) for (const o of heavy) { if (o === q) continue; tmp2.subVectors(q.p, o.p); const d = tmp2.length(), m = q.r + o.r; if (d < m && d > 1e-5) { tmp2.multiplyScalar((m - d) / d); q.p.addScaledVector(tmp2, o.rest ? 1 : 0.5); if (!o.rest) o.p.addScaledVector(tmp2, -0.5); q.v.multiplyScalar(0.8); hit = true; } }
else for (const o of heavy) { tmp2.subVectors(q.p, o.p); const d = tmp2.length(), m = q.r + o.r; if (d < m && d > 1e-5) q.p.addScaledVector(tmp2, (m - d) / d); }
if (!q.plipped && (hit || (!q.heavy && inside && q.p.y <= q.stopY + 0.02))) { q.plipped = true; fillSound(q.kind); }
if (q.t > 0.5 && q.v.lengthSq() < (q.heavy ? 0.004 : 0.0006) && (hit || !q.heavy) && !(q.tgt && q.p.distanceToSquared(q.tgt) > 0.0009 && q.t < 4)) { q.rest = true; q.v.set(0, 0, 0); }
}
if (heavy.some(q => !q.rest)) clearOfHeavy(heavy);
return moving;
}

function deformPoint(x, y, z, nx, ny, nz, out, reach = 1) {
out.set(x, y, z);
for (const pr of presses.values()) {
if (pr.depth < 1e-4) continue;
const r = pr.r, dx = x - pr.p.x, dy = y - pr.p.y, dz = z - pr.p.z, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2);
const dent = Math.exp(-d2 / (r * r)) * pr.depth * reach;
out.addScaledVector(pr.n, -dent);
const ring = Math.exp(-Math.pow((d - r * 1.3) / (r * 0.5), 2)) * pr.depth * pr.bulge * reach;
out.x += nx * ring; out.y += ny * ring; out.z += nz * ring;
}
return out;
}
const iM = new THREE.Matrix4(), iQ = new THREE.Quaternion();
function placePiece(q) {
const c0 = T.info.center; let p = q.p;
if (presses.size) { tmp2.subVectors(q.p, c0).normalize(); p = deformPoint(q.p.x, q.p.y, q.p.z, tmp2.x, tmp2.y, tmp2.z, tmp, 0.85); }
if (q.obj) {
q.obj.position.copy(p); q.obj.rotation.copy(q.rot);
if (q.kind === 'dough') { q.squish *= 0.9; q.obj.scale.set(q.sc.x * (1 + q.squish * 0.25), q.sc.y * ((q.rest ? 0.88 : 1) - q.squish * 0.3), q.sc.z * (1 + q.squish * 0.25)); }
if (q.core) for (const sh of q.core.shards) sh.mesh.position.copy(sh.home).addScaledVector(sh.dir, sh.off);
} else { iM.compose(p, iQ.setFromEuler(q.rot), q.sc); T.inst[q.kind].im.setMatrixAt(q.idx, iM); }
}
function updateBody() {
const a = T.geo.attributes.position.array, b = T.base, n = T.nrm;
if (presses.size || T.dirtyGeo) {
for (let i = 0; i < a.length; i += 3) { deformPoint(b[i], b[i + 1], b[i + 2], n[i], n[i + 1], n[i + 2], tmp); a[i] = tmp.x; a[i + 1] = tmp.y; a[i + 2] = tmp.z; }
T.geo.attributes.position.needsUpdate = true; T.geo.computeVertexNormals();
T.dirtyGeo = presses.size > 0;
}
if (T.crust) { const c = T.crust.geo.attributes.position.array, nn = T.geo.attributes.normal.array, ct = T.crust.ct; for (let i = 0; i < c.length; i++) c[i] = a[i] + nn[i] * ct; T.crust.geo.attributes.position.needsUpdate = true; }
for (const q of T.pieces) placePiece(q);
for (const k in T.inst) T.inst[k].im.instanceMatrix.needsUpdate = true;
if (T.sparkle) updateSparkle();
}

const coatSpec = k => { const C = COATS[k], h = k === sel.coat ? coatHex() : null; return h ? { ...C, color: new THREE.Color(h).getHex() } : C; };
function makeCrust(coatKey) {
const C = coatSpec(coatKey), n = T.n;
const g = new THREE.BufferGeometry(); g.setIndex(T.geo.index); g.setAttribute('normal', T.geo.attributes.normal);
g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
const col = new Float32Array(n * 4).fill(1); for (let k = 0; k < n; k++) col[k * 4 + 3] = 0; g.setAttribute('color', new THREE.BufferAttribute(col, 4));
const m = new THREE.MeshPhysicalMaterial({ color: C.color, roughness: C.rough, clearcoat: C.clearcoat, clearcoatRoughness: 0.2, sheen: C.sheen, sheenColor: new THREE.Color(0xffffff), vertexColors: true, alphaTest: 0.5 });
const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; mesh.frustumCulled = false; ball.add(mesh);
const dripMat = new THREE.MeshPhysicalMaterial({ color: C.color, sheenColor: new THREE.Color(0xffffff) });
T.geos.push(g); T.mats.push(m, dripMat);
const vis = new Uint8Array(n); let visN = 0; for (let k = 0; k < n; k++) { vis[k] = T.base[k * 3 + 1] > FLOOR + 0.1 ? 1 : 0; visN += vis[k]; }
T.crust = { key: coatKey, C, geo: g, mat: m, dripMat, mesh, ct: 0.024, level: 0, cover: new Uint8Array(n), reveal: new Uint8Array(n), craze: new Float32Array(n), vis, visN, covered: 0, revealed: 0, dryCol: new THREE.Color(C.color) };
T.coat = coatKey; applyWet(); T.needUpdate = true;
}
function recolorCrust(coatKey) { const C = coatSpec(coatKey); Object.assign(T.crust, { key: coatKey, C, dryCol: new THREE.Color(C.color) }); T.coat = coatKey; applyWet(); }
const coverFrac = () => T.crust && T.crust.visN ? T.crust.covered / T.crust.visN : 0;
const COVER_DONE = 0.9;
function paintCrust() {
const c = T.crust, col = c.geo.attributes.color.array; let cov = 0, rev = 0;
for (let k = 0; k < T.n; k++) {
const on = c.cover[k] && !c.reveal[k], z = 1 - 0.45 * c.craze[k];
col[k * 4] = col[k * 4 + 1] = col[k * 4 + 2] = z; col[k * 4 + 3] = on ? 1 : 0;
if (c.cover[k] && c.vis[k]) { cov++; if (c.reveal[k]) rev++; }
}
c.covered = cov; c.revealed = rev; c.geo.attributes.color.needsUpdate = true;
}
const _hsl = { h: 0, s: 0, l: 0 };
function applyWet() {
const c = T.crust; if (!c) return; const C = c.C, w = T.wet;
for (const m of [c.mat, c.dripMat]) {
m.roughness = lerp(C.rough, 0.04, w); m.clearcoat = lerp(C.clearcoat, 1, w); m.clearcoatRoughness = lerp(0.2, 0.02, w); m.sheen = lerp(C.sheen, 0, w);
c.dryCol.getHSL(_hsl); const dl = Math.min(0.17, _hsl.l * 0.28);
m.color.copy(c.dryCol).offsetHSL(0, 0.16 * w, -dl * w + 0.03 * (1 - w));
}
}
const revealFrac = () => T.crust && T.crust.covered ? T.crust.revealed / T.crust.covered : 1;
function crustNear(p) {
const c = T.crust; if (!c || !c.covered) return 0;
const b = T.base; let s = 0, n = 0, best = 1e9, bi = 0;
for (let k = 0, i = 0; k < T.n; k++, i += 3) { const dx = b[i] - p.x, dy = b[i + 1] - p.y, dz = b[i + 2] - p.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 < 0.05) { s += c.cover[k] && !c.reveal[k] ? 1 : 0; n++; } if (d2 < best) { best = d2; bi = k; } }
return n ? s / n : (c.cover[bi] && !c.reveal[bi] ? 1 : 0);
}
function crackAt(p, rad, owner = null, quiet = false) {
const c = T.crust, C = c.C, b = T.base, a = T.geo.attributes.position.array, nr = T.geo.attributes.normal.array;
const n0 = tmp2.subVectors(p, T.info.center).normalize().clone(), t1 = new THREE.Vector3().crossVectors(n0, Math.abs(n0.y) < 0.9 ? UPV : new THREE.Vector3(1, 0, 0)).normalize(), t2 = new THREE.Vector3().crossVectors(n0, t1);
const ph = [rnd(0, 6.3), rnd(0, 6.3), rnd(0, 6.3)], amp = [0.22, 0.12, 0.07];
const limAt = (dx, dy, dz) => { const ang = Math.atan2(dx * t2.x + dy * t2.y + dz * t2.z, dx * t1.x + dy * t1.y + dz * t1.z); return rad * (0.82 + amp[0] * Math.sin(ang * 3 + ph[0]) + amp[1] * Math.sin(ang * 5 + ph[1]) + amp[2] * Math.sin(ang * 9 + ph[2])); };
const fresh = [];
for (let k = 0, i = 0; k < T.n; k++, i += 3) {
if (!c.cover[k] || c.reveal[k]) continue;
const dx = b[i] - p.x, dy = b[i + 1] - p.y, dz = b[i + 2] - p.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
if (d > rad * 1.7) continue;
const lim = limAt(dx, dy, dz);
if (d < lim) { c.reveal[k] = 1; fresh.push(k); }
else if (d < lim * 1.3) c.craze[k] = Math.max(c.craze[k], 1 - (d - lim) / (lim * 0.3));
}
if (!fresh.length) return 0;
const thick = c.level >= 2 ? 1.25 : 1, gp = new THREE.Vector3(), vel = new THREE.Vector3();
const nChips = Math.min(C.per, Math.max(1, Math.round(fresh.length / 3)));
const at = k => { gp.set(a[k * 3] + nr[k * 3] * c.ct, a[k * 3 + 1] + nr[k * 3 + 1] * c.ct, a[k * 3 + 2] + nr[k * 3 + 2] * c.ct).multiply(ball.scale).add(ball.position); return gp; };
for (let j = 0; j < nChips; j++) {
const k = fresh[Math.floor(Math.random() * fresh.length)];
vel.set(nr[k * 3], nr[k * 3 + 1], nr[k * 3 + 2]).multiplyScalar(rnd(0.5, 1.2) * C.pop).add(new THREE.Vector3(0, 0.3 + 0.7 * C.pop, 0)).add(rv(0.35));
fall(C.chip, at(k), vel, rnd(C.size[0], C.size[1]) * thick);
}
{
const fp = fresh.map(k => [b[k * 3], b[k * 3 + 1], b[k * 3 + 2]]);
const onPatch = q => { const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > rad * 1.7 || d >= limAt(dx, dy, dz) * 1.06) return false; for (const f of fp) if ((f[0] - q.x) ** 2 + (f[1] - q.y) ** 2 + (f[2] - q.z) ** 2 < 0.012) return true; return false; };
const v = n0.clone().multiplyScalar(rnd(0.5, 1.0) * C.pop).add(new THREE.Vector3(0, 0.3 + 0.7 * C.pop, 0));
decor.detach(onPatch, v);
}
if (C.dust) for (let j = 0, m = Math.round(C.dust * Math.min(1, fresh.length / 20)); j < m; j++) { const k = fresh[Math.floor(Math.random() * fresh.length)]; vel.set(nr[k * 3], nr[k * 3 + 1], nr[k * 3 + 2]).multiplyScalar(rnd(0.2, 0.7)).add(rv(0.4)); vel.y += 0.3; fall('dust', at(k).add(rv(0.03)), vel, rnd(0.6, 1.4)); }
paintCrust(); T.needUpdate = true;
if (!quiet) {
crackSound(C.vol * (0.75 + 0.35 * Math.min(1, fresh.length / 25)), C.pitch, owner, C.round);
if (!T.popped && revealFrac() > 0.8) popAll();
}
return fresh.length;
}
function popAll() {
const c = T.crust; T.popped = true;
for (let j = 0; j < 7; j++) { const left = []; for (let k = 0; k < T.n; k++) if (c.cover[k] && !c.reveal[k] && c.vis[k]) left.push(k); if (!left.length) break; const k = left[Math.floor(Math.random() * left.length)]; crackAt(new THREE.Vector3(T.base[k * 3], T.base[k * 3 + 1], T.base[k * 3 + 2]), 0.6, null, true); }
for (let k = 0; k < T.n; k++) if (c.cover[k]) c.reveal[k] = 1;
paintCrust();
{ const G = 0.1, grid = new Map(), b = T.base, key3 = (x, y, z) => `${Math.floor(x / G)},${Math.floor(y / G)},${Math.floor(z / G)}`;
for (let k = 0; k < T.n; k++) if (c.cover[k]) grid.set(key3(b[k * 3], b[k * 3 + 1], b[k * 3 + 2]), 1);
const coated = q => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let l = -1; l <= 1; l++) if (grid.has(key3(q.x + i * G, q.y + j * G, q.z + l * G))) return true; return false; };
decor.detach(coated, new THREE.Vector3(0, 0.4 + 0.6 * c.C.pop, 0)); }
for (let i = 0; i < 5; i++) setTimeout(() => crackSound(c.C.vol * (1 - i * 0.13), c.C.pitch, null, c.C.round), i * 60);
toast('All cracked'); coach.soft();
}
function makeSparkle() {
const c = T.crust; if (T.sparkle) { T.sparkle.im.removeFromParent(); T.sparkle.im.dispose(); T.twinkles = T.twinkles.filter(t => t !== T.sparkle); }
const ids = []; for (let k = 0; k < T.n; k++) if (c.cover[k] && c.vis[k]) ids.push(k);
const N = Math.min(520, ids.length), im = new THREE.InstancedMesh(hexFlat, MAT.sparkle, Math.max(1, N)); im.frustumCulled = false; ball.add(im); T.ims.push(im);
const items = []; const sp = { im, items, n: N, base: [], skin: true };
for (let i = 0; i < N; i++) { const s = rnd(0.008, 0.02); items.push({ vi: ids[Math.floor(Math.random() * ids.length)], s: new THREE.Vector3(s, s, s), q: new THREE.Quaternion().setFromAxisAngle(UPV, rnd(0, 6.3)), on: true }); const col = new THREE.Color(Math.random() < 0.6 ? 0xffffff : 0xffd6e4); sp.base.push(col); im.setColorAt(i, col); }
T.sparkle = sp; T.twinkles.push(sp); updateSparkle();
}
function updateSparkle() {
const sp = T.sparkle, c = T.crust, a = T.geo.attributes.position.array, nr = T.geo.attributes.normal.array, qa = new THREE.Quaternion(), nv = new THREE.Vector3();
for (let i = 0; i < sp.n; i++) {
const it = sp.items[i]; if (it.on && c.reveal[it.vi]) it.on = false;
if (!it.on) { iM.makeScale(0, 0, 0); sp.im.setMatrixAt(i, iM); continue; }
const k = it.vi; nv.set(nr[k * 3], nr[k * 3 + 1], nr[k * 3 + 2]);
tmp.set(a[k * 3], a[k * 3 + 1], a[k * 3 + 2]).addScaledVector(nv, c.ct + 0.003);
iM.compose(tmp, qa.setFromUnitVectors(UPV, nv).multiply(it.q), it.s); sp.im.setMatrixAt(i, iM);
}
sp.im.instanceMatrix.needsUpdate = true;
}

const DEB = {
flake:   { geo: chipGeo, max: 420, h: 0.012, mat: C => new THREE.MeshPhysicalMaterial({ color: C.color, roughness: C.rough, clearcoat: C.clearcoat, sheen: C.sheen, side: THREE.DoubleSide }), shape: () => new THREE.Vector3(rnd(0.7, 1.4), 1, rnd(0.6, 1.3)) },
shard:   { geo: chipGeo, max: 520, h: 0.006, mat: C => new THREE.MeshPhysicalMaterial({ color: C.color, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, metalness: 0.1, side: THREE.DoubleSide }), shape: () => new THREE.Vector3(rnd(0.7, 1.3), 0.35, rnd(0.7, 1.3)) },
chunk:   { geo: chunkGeo, max: 260, h: 0.035, mat: C => new THREE.MeshStandardMaterial({ color: C.color, roughness: 1 }), shape: () => new THREE.Vector3(rnd(0.6, 1.2), rnd(0.5, 0.9), rnd(0.6, 1.2)) },
dust:    { geo: dustGeo, max: 900, h: 0.01, mat: C => new THREE.MeshStandardMaterial({ color: C.color, roughness: 1 }), shape: () => new THREE.Vector3(1, rnd(0.6, 1), 1) },
crystal: { geo: crystalGeo, max: 520, h: 0.016, mat: C => new THREE.MeshPhysicalMaterial({ color: new THREE.Color(C.color).lerp(WHITE, 0.5), roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.88, emissive: new THREE.Color(C.color), emissiveIntensity: 0.12 }), shape: () => new THREE.Vector3(rnd(0.7, 1.3), rnd(0.7, 1.3), rnd(0.7, 1.3)) },
};
function debris(kind) {
if (T.deb && T.deb[kind]) return T.deb[kind];
T.deb = T.deb || {};
const D = DEB[kind], mat = D.mat(T.crust.C); T.mats.push(mat);
const im = new THREE.InstancedMesh(D.geo, mat, D.max); im.count = 0; im.castShadow = true; im.frustumCulled = false; im.setColorAt(0, WHITE); fallen.add(im); T.ims.push(im);
return (T.deb[kind] = { im, list: [], D });
}
function fall(kind, p, v, size) {
const d = debris(kind); if (d.list.length >= d.D.max) d.list.shift();
const s = d.D.shape().multiplyScalar(size);
d.list.push({ p: p.clone(), v: v.clone(), rot: new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6)), spin: rv(rnd(3, 9)), s, h: d.D.h * size, rest: false, flat: kind !== 'chunk' && kind !== 'dust' && kind !== 'crystal' });
d.im.setColorAt(d.list.length - 1, new THREE.Color().setScalar(rnd(0.88, 1.06))); d.im.instanceColor.needsUpdate = true;
}
const lp = new THREE.Vector3();
function keepOutOfToy(q) {
const c0 = T.info.center, lut = T.info.lut;
lp.copy(q.p).sub(ball.position).divide(ball.scale).sub(c0);
const r = lp.length(); if (r < 1e-5) return;
tmp2.copy(lp).divideScalar(r); const R = lutR(lut, tmp2) + 0.03 + q.h;
if (r >= R) return;
if (tmp2.y > -0.25) lp.copy(tmp2).multiplyScalar(R);
else { const hd = Math.hypot(lp.x, lp.z) || 1e-3; lp.x *= (hd + (R - r)) / hd; lp.z *= (hd + (R - r)) / hd; }
q.p.copy(lp.add(c0).multiply(ball.scale).add(ball.position));
const vn = q.v.dot(tmp2); if (vn < 0) q.v.addScaledVector(tmp2, -vn * 1.3);
}
function updateFallen(dt) {
if (!T.deb) return;
for (const k in T.deb) {
const d = T.deb[k];
for (let i = 0; i < d.list.length; i++) {
const q = d.list[i];
if (!q.rest) {
q.v.y -= 9.8 * dt; q.p.addScaledVector(q.v, dt);
q.rot.x += q.spin.x * dt; q.rot.y += q.spin.y * dt; q.rot.z += q.spin.z * dt;
const h = FLOOR + q.h;
if (q.p.y < h) {
q.p.y = h; q.v.y = -q.v.y * 0.25; q.v.x *= 0.5; q.v.z *= 0.5; q.spin.multiplyScalar(0.4);
if (Math.abs(q.v.y) < 0.35) { q.rest = true; q.v.set(0, 0, 0); if (q.flat) q.rot.set(rnd(-0.12, 0.12), q.rot.y, rnd(-0.12, 0.12)); }
}
}
keepOutOfToy(q);
iM.compose(q.p, iQ.setFromEuler(q.rot), q.s); d.im.setMatrixAt(i, iM);
}
d.im.count = d.list.length; d.im.instanceMatrix.needsUpdate = true;
}
}

const dropping = [];
function dropWithChip(obj, pos, vel) {
if (!obj) return;
fallen.attach(obj);
const P = pos.clone().multiply(ball.scale).add(ball.position);
const minY = new THREE.Box3().setFromObject(obj).min.y;
dropping.push({ obj, q: { p: P, v: vel.clone().add(rv(0.12)), h: 0.03 }, p0: P.clone(), o0: obj.position.clone(), minY, rest: false });
}
function updateDropping(dt) {
for (let i = dropping.length - 1; i >= 0; i--) {
const d = dropping[i]; if (d.obj.parent !== fallen) { dropping.splice(i, 1); continue; }
if (d.rest) continue;
const q = d.q; q.v.y -= 9.8 * dt; q.p.addScaledVector(q.v, dt); keepOutOfToy(q);
let dy = q.p.y - d.p0.y;
if (d.minY + dy < FLOOR + 0.002) { const fix = FLOOR + 0.002 - (d.minY + dy); q.p.y += fix; dy += fix; if (q.v.y < -0.8) { q.v.y *= -0.18; q.v.x *= 0.5; q.v.z *= 0.5; } else d.rest = true; }
d.obj.position.copy(d.o0).add(tmp.subVectors(q.p, d.p0));
}
}

function innerDebris() {
if (T.inDeb) return T.inDeb;
const IM = { chip: new THREE.InstancedMesh(chipGeo, chipMat, 260), snow: new THREE.InstancedMesh(snowGeo, waxMat, 220) };
for (const k in IM) { IM[k].count = 0; IM[k].castShadow = true; IM[k].frustumCulled = false; ball.add(IM[k]); T.ims.push(IM[k]); }
return (T.inDeb = { IM, chip: [], snow: [] });
}
function addBit(kind, pos, vel, size) {
const D = innerDebris(); if (D[kind].length >= (kind === 'chip' ? 260 : 220)) return;
const shape = kind === 'chip' ? new THREE.Vector3(0.7 + Math.random() * 0.7, 1, 0.6 + Math.random() * 0.7) : new THREE.Vector3(0.6 + Math.random() * 0.8, 0.5 + Math.random() * 0.6, 0.6 + Math.random() * 0.8);
D[kind].push({ p: pos.clone(), v: vel.clone(), size, shape, rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6), spin: rv(2) });
}
function nearestCore(p, reach) { let best = null, bd = reach; for (const c of T.cores) { if (c.broken || !c.q) continue; const d = c.q.p.distanceTo(p) - c.RC; if (d < bd) { bd = d; best = c; } } return best; }
function hurtCore(core, amt) {
if (!core || core.broken) return;
core.hp -= amt;
const crack = 1 - Math.max(0, core.hp);
for (const s of core.shards) s.off = crack * 0.05 * core.RC / 0.5;
T.needUpdate = true;
if (core.hp <= 0) breakCore(core);
}
function breakCore(core) {
core.broken = true; coach.done('hold');
const at = core.q.p, k = core.RC / 0.5;
for (const sh of core.shards) for (let j = 0; j < 4; j++) addBit('chip', at.clone().add(sh.home).add(rv(0.05)), sh.dir.clone().multiplyScalar(1.3 + Math.random()).add(rv(0.5)), (0.85 + Math.random() * 0.5) * Math.max(0.6, k));
core.obj.removeFromParent(); core.shards = [];
T.pieces = T.pieces.filter(q => q !== core.q);
for (let i = 0; i < Math.round(24 * k); i++) { const d = new THREE.Vector3().randomDirection(); addBit('chip', at.clone().addScaledVector(d, core.RC * 0.9), d.multiplyScalar(1.6 + Math.random() * 1.6), 0.35 + Math.random() * 0.35); }
for (let i = 0; i < Math.round(110 * k); i++) { const d = new THREE.Vector3().randomDirection(); addBit('snow', at.clone().addScaledVector(d, core.RC * Math.random() * 0.8), d.multiplyScalar(1.2 + Math.random() * 2.2), 0.35 + Math.random() * 0.75); }
T.milk = Math.max(T.milk, 0.1);
for (let i = 0; i < 6; i++) setTimeout(() => waxCrack(1.15 - i * 0.12), i * 55);
toast('Snow inside'); coach.soft();
}
function crumble(at, reach, maxSplits) {
if (!T.inDeb) return 0;
let n = 0;
const near = T.inDeb.chip.filter(q => q.size > 0.38 && q.p.distanceTo(at) < reach).sort((x, y) => y.size - x.size);
for (const q of near) {
if (n >= maxSplits) break;
const away = q.p.clone().sub(at).normalize();
q.size *= 0.6; q.v.addScaledVector(away, 1.0).add(rv(0.6)); q.spin = rv(6);
for (let k = 0; k < 2; k++) addBit('chip', q.p.clone().add(rv(0.04)), away.clone().multiplyScalar(0.7 + Math.random()).add(rv(0.8)), q.size * (0.7 + Math.random() * 0.5));
for (let k = 0; k < 2; k++) addBit('snow', q.p.clone().add(rv(0.04)), rv(1.2), 0.25 + Math.random() * 0.35);
n++;
}
if (n) T.milk = Math.min(1, T.milk + n * 0.0025);
return n;
}
function eachBit(fn) { if (!T.inDeb) return; for (const q of T.inDeb.chip) fn(q); for (const q of T.inDeb.snow) fn(q); }
function dragBits(at, delta) { const R = 0.62; eachBit(q => { const d = q.p.distanceTo(at); if (d > R) return; const w = 1 - d / R; q.v.addScaledVector(delta, 24 * w); q.spin.add(rv(3 * w)); }); }
function pushBits(at, strength) { const R = 0.5; eachBit(q => { const d = q.p.distanceTo(at); if (d > R || d < 1e-4) return; q.v.addScaledVector(q.p.clone().sub(at).normalize(), strength * (1 - d / R)); }); }
function knead(p, amt) {
if (!T.cores.some(c => c.broken)) return;
coach.done('rub');
T.milk = Math.min(1, T.milk + amt * 0.01);
if (Math.random() < amt * 2) { const n = crumble(toward(p, 0.75), 0.55, 1); if (n) waxCrack(0.45); }
}
const toward = (p, k) => p.clone().sub(T.info.center).multiplyScalar(k).add(T.info.center);
const dM = new THREE.Matrix4(), dQ = new THREE.Quaternion(), dS = new THREE.Vector3();
function updateInnerDebris(dt) {
if (!T.inDeb) return;
const c0 = T.info.center, lut = T.info.lut;
for (const k of ['chip', 'snow']) {
const arr = T.inDeb[k], im = T.inDeb.IM[k];
for (let i = 0; i < arr.length; i++) {
const q = arr[i];
q.p.addScaledVector(q.v, dt); q.v.multiplyScalar(Math.pow(0.12, dt)); q.spin.multiplyScalar(Math.pow(0.2, dt));
tmp.subVectors(q.p, c0); const r = tmp.length() || 1e-6; tmp.divideScalar(r);
const lim = lutR(lut, tmp) * 0.86 - q.size * 0.08;
if (r > lim) { q.p.copy(c0).addScaledVector(tmp, lim); q.v.multiplyScalar(-0.25); }
if (q.p.y < FLOOR + 0.12) q.p.y = FLOOR + 0.12;
q.rot.x += q.spin.x * dt; q.rot.y += q.spin.y * dt; q.rot.z += q.spin.z * dt;
dM.compose(q.p, dQ.setFromEuler(q.rot), dS.copy(q.shape).multiplyScalar(q.size)); im.setMatrixAt(i, dM);
}
im.count = arr.length; im.instanceMatrix.needsUpdate = true;
}
}

let gClock = 0; const gC = new THREE.Color();
function twinkle(dt, busy) {
gClock += dt * (busy ? 2.6 : 1);
for (const t of T.twinkles) {
if (t === T.inst.glitter) {
for (const q of T.pieces) { if (q.kind !== 'glitter') continue; const f = Math.pow(Math.max(0, Math.sin(gClock * q.rate + q.phase)), 18); gC.copy(t.base[q.idx]).multiplyScalar(0.62 + f * 2.4); if (f > 0.5) gC.lerp(FLASH, f - 0.5); t.im.setColorAt(q.idx, gC); }
if (t.n) t.im.instanceColor.needsUpdate = true;
} else {
const dryk = 1 - T.wet;
for (let i = 0; i < t.n; i++) { const f = Math.pow(Math.max(0, Math.sin(gClock * (1.3 + (i % 7) * 0.5) + i * 1.7)), 24) * dryk; gC.copy(t.base[i]).multiplyScalar(0.45 + f * 2.6); if (f > 0.5) gC.lerp(FLASH, f - 0.5); t.im.setColorAt(i, gC); }
t.im.instanceColor.needsUpdate = true;
}
}
}

function startSeal() {
if (T.sealed || T.seal) return;
for (const q of T.pieces) if (q.p.y > T.info.cutY - q.r) { q.p.y = T.info.cutY - q.r - 0.05; q.v.y = Math.min(q.v.y, 0); }
for (const job of T.queue) job.fn(); T.queue = [];
for (const q of T.pieces) if (q.p.y > T.info.cutY - q.r) q.p.y = T.info.cutY - q.r - 0.05;
T.seal = 0.0001; T.sealT0 = clock();
}
function finishSeal() {
T.sealed = true; T.seal = 1; T.shellMat.clippingPlanes = []; T.shellMat.side = THREE.FrontSide; T.shellMat.needsUpdate = true;
for (const mm of [T.filmMat, T.innerMat]) { mm.clippingPlanes = []; mm.needsUpdate = true; }
T.rim.removeFromParent();
}

const D = { pot: null, liquid: null, potH: 0, potR: 0, lift: 0, liftTo: 0, d: 0, sub: 0, line: -Infinity, dipped: false, full: false, goal: null, potX: 6, potTo: 6, dripsLeft: 0, nextDrip: 0, liqCol: null };
function resetDip() { Object.assign(D, { pot: null, liquid: null, lift: 0, liftTo: 0, d: 0, sub: 0, line: -Infinity, dipped: false, full: false, goal: null, wasIn: false, potX: 6, potTo: 6, dripsLeft: 0, nextDrip: 0 }); camPose = 0; }
function buildPot() {
const info = T.info, H = (info.topY - FLOOR) + 0.4, R = info.maxH + 0.32; D.potH = H; D.potR = R;
const prof = [[0, 0.09], [R - 0.08, 0.09], [R - 0.08, H], [R - 0.06, H + 0.035], [R - 0.02, H + 0.035], [R, H], [R, 0.06], [R - 0.06, 0], [0, 0]].map(([r, h]) => new THREE.Vector2(r, h));
const g = new THREE.LatheGeometry(prof, 72); g.translate(0, FLOOR, 0); g.computeVertexNormals();
const pot = new THREE.Mesh(g, MAT.pot); pot.castShadow = true; pot.receiveShadow = true;
const lg = new THREE.CircleGeometry(R - 0.085, 72).rotateX(-Math.PI / 2);
const lm = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 });
const liq = new THREE.Mesh(lg, lm); liq.receiveShadow = true;
potG.add(pot, liq); T.geos.push(g, lg); T.mats.push(lm);
D.pot = pot; D.liquid = liq; potG.position.x = D.potX;
}
function liquidLevel() {
const L0 = FLOOR + 0.09 + (D.potH - 0.09) * 0.42, Lfull = FLOOR + 0.12 + (T.info.topY - FLOOR) + 0.06;
return lerp(L0, Lfull, smooth(0.4, 1, D.d));
}
function toyLift() { return D.lift * (D.potH + 0.16) - D.d * (D.potH + 0.04); }
function pickCoat(k, col) {
if (step !== DIP || D.dipped || !COATS[k]) return false;
if (k !== sel.coat) sel.coatCol = 0;
sel.coat = k; if (col != null && COAT_COLS[k]) sel.coatCol = clamp(col | 0, 0, COAT_COLS[k].length - 1);
SFX.tap();
if (k === 'none') { D.liftTo = 0; D.potTo = 6; }
else {
if (!D.pot) buildPot();
if (!T.crust) makeCrust(k); else recolorCrust(k);
D.liquid.material.color.set(coatHex()).multiplyScalar(0.86);
D.potTo = 0; D.liftTo = 1;
if (!seen('dip')) setTimeout(() => { if (step === DIP && !D.dipped && !dunker) demo.play('dip'); }, 900);
else { clearTimeout(dipHintT); dipHintT = setTimeout(showDipHint, 800); }
}
renderUI(); return true;
}
function stepDip(dt, now) {
if (!D.pot) return;
if (dipHintAnim && dipHintAnim.playState === 'running') { if (step !== DIP || D.dipped) hideDipHint(); else placeDipHint(); }
const goingIn = D.liftTo === 1;
if (goingIn ? D.lift > 0.9 : D.d < 0.02) D.potX += (D.potTo - D.potX) * Math.min(1, 6 * dt);
potG.position.x = D.potX; potG.visible = Math.abs(D.potX) < 5.5;
const potHome = Math.abs(D.potX) < 0.05;
const wantLift = goingIn ? 1 : Math.abs(D.potX) > 3 ? 0 : 1;
D.lift += (wantLift - D.lift) * Math.min(1, 5 * dt);
const ready = D.lift > 0.97 && potHome;
const H = T.info.topY + 0.06 - FLOOR, lineNow = liquidLevel() - toyLift();
if (D.goal != null && (lineNow >= D.goal || D.d >= 1)) D.goal = null;
const held = ready && (!!dunker || D.goal != null);
if (ready && D.goal == null && D.armGoal) { D.goal = Math.max(D.line, FLOOR) + H / 3; D.armGoal = false; }
if (held && !D.wasHeld && D.d < 0.3) SFX.gloop();
if (!held && D.wasHeld && D.d > 0.25) SFX.pull();
D.wasHeld = held;
D.d = clamp(D.d + (held ? 1.4 : -1.7) * dt, 0, 1);
const L = liquidLevel(); D.liquid.position.y = L;
const lift = toyLift();
if (T.crust && D.d > 0.02) {
const line = L - lift;
if (line > D.line + 0.004) { D.line = line; const c = T.crust; for (let k = 0; k < T.n; k++) if (!c.cover[k] && T.base[k * 3 + 1] < line) c.cover[k] = 1; paintCrust(); }
if (D.d >= 0.98 && held) D.sub += dt;
if (line > FLOOR + 0.1) D.wasIn = true;
}
if (step === DIP && D.dipped && !D.full) { const u = document.querySelector('.msg u'); if (u) u.style.width = (coverFrac() * 100).toFixed(1) + '%'; }
if (D.wasIn && D.d < 0.05 && !held) {
D.wasIn = false;
const level = D.sub > 1.2 ? 2 : 1; D.sub = 0;
const c = T.crust; c.level = Math.max(c.level, level); c.ct = c.level >= 2 ? 0.04 : 0.024;
T.wet = 1; applyWet();
const wasFull = D.full; D.dipped = true; D.full = coverFrac() >= COVER_DONE; renderUI();
if (D.full) { clearTimeout(dipAutoT); dipAutoT = setTimeout(() => { if (step === DIP && D.full && D.goal == null) doneMoment(DIP); }, 500); }
if (c.C.sparkle) makeSparkle();
D.dripsLeft = 6 + c.level * 3; D.nextDrip = now + 150;
T.needUpdate = true;
if (D.full && level >= 2) toast('Thick dip');
}
if (D.dripsLeft > 0 && now > D.nextDrip && D.d < 0.05 && step === DIP) { spawnDrip(); D.dripsLeft--; D.nextDrip = now + rnd(220, 520); }
}
function spawnDrip() {
const c = T.crust, low = []; let minY = Infinity;
for (let k = 0; k < T.n; k++) if (c.cover[k]) minY = Math.min(minY, T.base[k * 3 + 1]);
for (let k = 0; k < T.n; k++) if (c.cover[k] && T.base[k * 3 + 1] < minY + 0.12) low.push(k);
if (!low.length) return;
T.drips.push({ vi: low[Math.floor(Math.random() * low.length)], g: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), falling: false, gone: false, s: rnd(0.8, 1.2) });
}
function updateDrips(dt) {
if (!T.drips.length) return;
if (!T.dripIM) { const im = new THREE.InstancedMesh(dripGeo, T.crust.dripMat, 40); im.frustumCulled = false; im.castShadow = true; group.add(im); T.ims.push(im); T.dripIM = im; }
const a = T.geo.attributes.position.array, im = T.dripIM, sc = new THREE.Vector3();
T.drips = T.drips.filter(dr => !dr.gone).slice(-40);
T.drips.forEach((dr, i) => {
if (!dr.falling) {
dr.g += dt * (step === DIP ? 1.2 : -1.5);
if (dr.g <= 0 && step !== DIP) { dr.gone = true; }
const k = dr.vi; dr.p.set(a[k * 3], a[k * 3 + 1], a[k * 3 + 2]).multiply(ball.scale).add(ball.position);
dr.p.y -= T.crust.ct + 0.03 * dr.g;
if (dr.g >= 1) { dr.falling = true; dr.v.set(0, -0.2, 0); SFX.plink(); }
sc.set(dr.s, dr.s * (0.6 + dr.g * 1.4), dr.s).multiplyScalar(Math.max(0.05, Math.min(1, dr.g + 0.3)));
} else {
dr.v.y -= 9.8 * dt; dr.p.addScaledVector(dr.v, dt); sc.set(dr.s, dr.s * 1.5, dr.s);
const inPot = D.pot && Math.abs(potG.position.x) < 0.1 && Math.hypot(dr.p.x, dr.p.z) < D.potR;
if (inPot && dr.p.y < D.liquid.position.y) dr.gone = true;
else if (dr.p.y < FLOOR + 0.01) dr.gone = true;
}
iM.compose(dr.p, iQ.identity(), sc); im.setMatrixAt(i, iM);
});
im.count = T.drips.length; im.instanceMatrix.needsUpdate = true;
}

const DRY_HOLD = 2.2;
let blower = null;
function startDry() {
D.liftTo = 0; D.potTo = 6;
T.dry = { prog: 0, done: false };
const R = T.info.maxH + 0.22;
const ringBg = new THREE.Mesh(new THREE.RingGeometry(R, R + 0.05, 96, 1), MAT.ringBg), ring = new THREE.Mesh(new THREE.RingGeometry(R, R + 0.05, 96, 1, Math.PI / 2, Math.PI * 2), MAT.ring);
for (const m of [ringBg, ring]) { m.rotation.x = -Math.PI / 2; m.position.y = FLOOR + 0.006; m.renderOrder = 2; group.add(m); T.geos.push(m.geometry); }
ring.geometry.setDrawRange(0, 0); T.ring = ring; T.ringBg = ringBg;
}
function stepDry(dt) {
const d = T.dry; if (!d || d.done) return;
const blowing = !!blower && blower.id !== 'demo' && D.lift < 0.15;
if (blowing) d.prog = Math.min(1, d.prog + dt / DRY_HOLD);
const t = d.prog;
T.wet = 1 - smooth(0, 1, t); applyWet();
if (T.ring) T.ring.geometry.setDrawRange(0, Math.floor(96 * t) * 6);
const fill = document.querySelector('.msg u'); if (fill) fill.style.width = (t * 100).toFixed(1) + '%';
if (t >= 1) { d.done = true; blower = null; SFX.puff(); doneMoment(DRY); renderUI(); }
}
function finishDryNow() { if (!T.dry) startDry(); T.dry.prog = 1; D.lift = 0; D.potX = D.potTo = 6; T.wet = 0; applyWet(); if (T.ring) T.ring.geometry.setDrawRange(0, 96 * 6); if (!T.dry.done) { T.dry.done = true; renderUI(); } }
const dryer = (() => {
const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
const shell = new THREE.MeshPhysicalMaterial({ color: 0xF2B8C6, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 });
const dark = new THREE.MeshStandardMaterial({ color: 0x3a3238, roughness: 0.6 });
const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.62, 32), shell); barrel.rotation.z = Math.PI / 2; body.add(barrel);
const back = new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), shell); back.rotation.z = -Math.PI / 2; back.position.x = 0.31; body.add(back);
const grille = new THREE.Mesh(new THREE.CircleGeometry(0.15, 28), dark); grille.rotation.y = Math.PI / 2; grille.position.x = 0.335; body.add(grille);
const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.16, 28, 1, true), dark); noz.rotation.z = Math.PI / 2; noz.position.x = -0.39; body.add(noz);
const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.44, 20), shell); handle.position.set(0.12, -0.27, 0); handle.rotation.z = -0.25; body.add(handle);
const cap = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 10), shell); cap.position.set(0.17, -0.48, 0); body.add(cap);
const btn = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 0.05), dark); btn.position.set(0.04, -0.16, 0.07); btn.rotation.z = -0.25; body.add(btn);
g.visible = false; camera.add(g);
const streaks = []; const sm = new THREE.MeshBasicMaterial({ color: 0xb4d3ea, transparent: true, opacity: 0, depthWrite: false });
const sg = new THREE.CapsuleGeometry(0.009, 0.13, 2, 6).rotateZ(Math.PI / 2);
for (let k = 0; k < 18; k++) { const m = new THREE.Mesh(sg, sm.clone()); m.visible = false; camera.add(m); streaks.push({ m, u: k / 18, off: (k % 6) / 2.5 - 1 + rnd(-0.12, 0.12), sp: rnd(0.9, 1.3) }); }
let shown = 0, blow = 0;
function frame(dt, t) {
const want = step === DRY && T.dry && !T.dry.done && D.lift < 0.3 ? 1 : 0;
shown += (want - shown) * Math.min(1, 6 * dt); blow += ((blower && want ? 1 : 0) - blow) * Math.min(1, 10 * dt);
g.visible = shown > 0.01; for (const s of streaks) s.m.visible = g.visible && blow > 0.02;
setLoop(dryLoop, blow * 0.2, 0.08); setLoop(dryHum, blow * 0.07, 0.08);
if (!g.visible) return;
const c = ball.localToWorld(T.info.center.clone()), [cx, cy] = screenOf(c), [, ty] = screenOf(ball.localToWorld(new THREE.Vector3(0, T.info.topY, 0)));
const D0 = 4.2, p = pxAt(D0), ax = axisY(), W = innerWidth - SIDE.p;
const nx = Math.min(W - 62, cx + Math.max(105, W * 0.3)), ny = Math.max(150, ty - 75) + (1 - shown) * -260;
const wig = blow * Math.sin(t * 38) * 0.05;
g.position.set((nx - W / 2) * p, (ax - ny) * p, -D0);
const ang = Math.atan2(cy - ny, nx - cx); g.rotation.set(0, -0.3, ang + wig);
g.scale.setScalar(Math.min(W * 0.31, 135) * p / 0.86 * (1 + blow * 0.04 * Math.sin(t * 50)));
g.updateMatrixWorld(true); let over = -1e9;
for (const v of [[0.5, 0, 0], [0.5, 0.18, 0], [0.5, -0.18, 0], [0.25, -0.56, 0], [0.1, 0.18, 0]]) over = Math.max(over, screenOf(g.localToWorld(tv3.set(...v)))[0] - (W - 10));
if (over > 0) { g.position.x -= over * p; g.updateMatrixWorld(true); }
const nz = g.localToWorld(new THREE.Vector3(-0.5, 0, 0)), [sx0, sy0] = screenOf(nz);
for (const s of streaks) {
s.u = (s.u + dt * 2.2 * s.sp) % 1; const u = s.u, ex = cx - sx0, ey = cy - 20 - sy0, L = Math.hypot(ex, ey) || 1, px = -ey / L, py = ex / L;
const side = s.off * (8 + 70 * u) + Math.sin(t * 9 + s.off * 5) * 6 * u, x = sx0 + ex * u + px * side, y = sy0 + ey * u + py * side;
s.m.position.set((x - W / 2) * p, (ax - y) * p, -D0 + 0.1); s.m.rotation.z = Math.atan2(-(cy - 20 - sy0), cx - sx0);
s.m.material.opacity = blow * 0.9 * Math.sin(u * Math.PI); s.m.scale.set(0.7 + u, 1, 1);
}
}
return { frame, g };
})();
function clearDryRing() { for (const m of [T.ring, T.ringBg]) if (m) m.removeFromParent(); T.ring = T.ringBg = null; }

const TAU = Math.PI * 2, X1 = new THREE.Vector3(1, 0, 0);
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random());
const newCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const DS = 2.6;

let noiseBuf = null, trickle = null, hiss = null, dryLoop = null, dryHum = null;
function loopNoise(type, f, q, dest) {
const s = actx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
const fl = actx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
const g = actx.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(dest); s.start(); return { g, fl };
}
function setLoop(L, v, tc = 0.05) { if (actx && L) L.g.gain.setTargetAtTime(v, actx.currentTime, tc); }
function burst({ dur, type = 'lowpass', f = 800, f2 = 0, q = 0.7, gain = 0.03, attack = 0.002, dest = 'muffle', delay = 0 }) {
if (!actx || !noiseBuf) return;
const t = actx.currentTime + delay, s = actx.createBufferSource(); s.buffer = noiseBuf;
const fl = actx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q; if (f2) fl.frequency.linearRampToValueAtTime(f2, t + dur);
const g = actx.createGain(), at = Math.min(attack, dur * 0.7);
g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + at); g.gain.linearRampToValueAtTime(0, t + dur);
s.connect(fl).connect(g).connect(dest === 'round' ? round : muffle); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02);
}
function thump(gain, f0 = 150, f1 = 85, dur = 0.08) {
if (!actx) return;
const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
o.connect(g).connect(muffle); o.start(t); o.stop(t + dur + 0.02);
}
function chirp(f0, f1, dur, gain, type = 'sine', delay = 0) {
if (!actx || !noiseBuf) return;
const t = actx.currentTime + delay, s = actx.createBufferSource(), fl = actx.createBiquadFilter(), g = actx.createGain();
s.buffer = noiseBuf; fl.type = 'bandpass'; fl.Q.value = 7; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain * 9, t + Math.min(0.008, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
s.connect(fl).connect(g).connect(round); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02);
}
let nextSprinkleSnd = 0;
const SFX = {
cream: () => { const v = rnd(0.9, 1.1); burst({ dur: 0.22 * v, type: 'bandpass', f: 2500 * v, f2: 1800 * v, q: 0.7, gain: 0.5, attack: 0.05, dest: 'round' }); },
creamEnd: () => { const v = rnd(0.9, 1.1); chirp(1500 * v, 1050 * v, 0.08, 0.16); burst({ dur: 0.07, type: 'bandpass', f: 1300 * v, q: 1.2, gain: 0.3, attack: 0.015, dest: 'round' }); },
berry: it => {
const v = rnd(0.88, 1.12), soft = it && it.seat;
if (soft) burst({ dur: 0.15, type: 'bandpass', f: 1250 * v, f2: 1900 * v, q: 1, gain: 0.4, attack: 0.03, dest: 'round' });
burst({ dur: 0.1, type: 'bandpass', f: 1500 * v, f2: 950 * v, q: 2.4, gain: soft ? 0.4 : 0.7, attack: 0.012, dest: 'round', delay: soft ? 0.015 : 0 });
chirp(1650 * v, 1000 * v, 0.09, soft ? 0.1 : 0.18, 'sine', 0.012);
},
leaf: () => { const v = rnd(0.9, 1.1); burst({ dur: 0.09 * v, type: 'bandpass', f: 1800 * v, f2: 3400 * v, q: 1.4, gain: 0.45, attack: 0.025, dest: 'round' }); },
sprinkle: () => { const now = clock(); if (now < nextSprinkleSnd) return; nextSprinkleSnd = now + 520; play('sprinkle', 0.4, rnd(0.94, 1.06)); },
squirt: () => { const v = rnd(0.9, 1.1); burst({ dur: 0.16, type: 'bandpass', f: 1800 * v, f2: 1200 * v, q: 2.5, gain: 0.45, attack: 0.04, dest: 'round' }); },
sugar: () => { burst({ dur: 0.4, type: 'bandpass', f: rnd(4000, 4600), q: 0.9, gain: 0.18, attack: 0.1, dest: 'round' }); },
plop: () => { chirp(1700, 1050, 0.09, 0.3); burst({ dur: 0.08, type: 'bandpass', f: 1900, f2: 1300, q: 1.1, gain: 0.7, attack: 0.004, dest: 'round' }); play('pop', 0.3, 1.5, null, 'round'); },
thud: () => { play('thud', 0.85, 1, null, 'round'); },
done: () => {
if (!actx) return; const t0 = actx.currentTime;
for (const [f, at, g] of [[1318.5, 0, 1], [1975.5, 0.13, 0.9]]) {
const t = t0 + at;
for (const [m, a, d] of [[1, 1, 1.1], [2.01, 0.22, 0.55], [3.98, 0.08, 0.3]]) {
const o = actx.createOscillator(), v = actx.createGain(); o.type = 'sine'; o.frequency.value = f * m;
v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.3 * a * g, t + 0.006); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
o.connect(v).connect(master); o.start(t); o.stop(t + d + 0.03);
}
}
[[0.3, 1.2, 200], [0.24, 1.5, 290]].forEach(([g, r, d]) => setTimeout(() => play('twinkle', g, r, null, 'round'), d));
},
twinkle: () => { play('twinkle', 0.2, 1.12, null, 'round'); setTimeout(() => play('twinkle', 0.14, 1.3, null, 'round'), 75); setTimeout(() => play('twinkle', 0.09, 1.5, null, 'round'), 160); },
pick: () => { burst({ dur: 0.08, type: 'bandpass', f: 1100, f2: 780, q: 1.3, gain: 0.5, attack: 0.009, dest: 'round' }); },
tick: () => { burst({ dur: 0.03, type: 'bandpass', f: 1250, q: 1.5, gain: 0.3, attack: 0.005, dest: 'round' }); },
undo: () => burst({ dur: 0.18, type: 'bandpass', f: 2500, f2: 1400, q: 0.9, gain: 0.4, attack: 0.03, dest: 'round' }),
ding: (g = 1) => {
if (!actx) return; const t = actx.currentTime;
for (const [f, a, d] of [[2350, 1, 0.62], [3160, 0.28, 0.4], [5450, 0.3, 0.26]]) {
const o = actx.createOscillator(), v = actx.createGain(); o.type = 'sine'; o.frequency.value = f;
v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.13 * a * g, t + 0.003); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
o.connect(v).connect(round); o.start(t); o.stop(t + d + 0.02);
}
burst({ dur: 0.012, type: 'bandpass', f: 4200, q: 1.5, gain: 0.25 * g, attack: 0.002, dest: 'round' });
},
tap: () => { const v = rnd(0.94, 1.06); burst({ dur: 0.075, type: 'bandpass', f: 950 * v, f2: 650 * v, q: 1.4, gain: 0.55, attack: 0.008, dest: 'round' }); play('pop', 0.16, 0.85, null, 'round'); },
ui: () => { burst({ dur: 0.045, type: 'bandpass', f: 1150, f2: 900, q: 1.3, gain: 0.5, attack: 0.006, dest: 'round' }); },
puff: () => { burst({ dur: 0.32, type: 'bandpass', f: 2600, f2: 1500, q: 0.6, gain: 0.32, attack: 0.05, dest: 'round' }); },
gloop: () => { burst({ dur: 0.28, type: 'bandpass', f: 1100, f2: 1700, q: 2.2, gain: 0.6, attack: 0.07, dest: 'round' }); chirp(1300, 1000, 0.12, 0.08, 'sine', 0.06); },
pull: () => { burst({ dur: 0.32, type: 'bandpass', f: 1500, f2: 2400, q: 2, gain: 0.5, attack: 0.1, dest: 'round' }); chirp(1600, 2300, 0.1, 0.07, 'sine', 0.22); },
plink: () => { chirp(rnd(2600, 3400), rnd(1700, 2100), 0.06, 0.22); },
bead: () => { chirp(rnd(3600, 4600), rnd(2800, 3400), 0.045, 0.18); },
blop: () => { chirp(rnd(1500, 1800), rnd(1050, 1200), 0.08, 0.25); burst({ dur: 0.05, type: 'bandpass', f: 1300, q: 1.3, gain: 0.3, attack: 0.004, dest: 'round' }); },
dust: () => { burst({ dur: 0.05, type: 'bandpass', f: rnd(3800, 5200), q: 1.8, gain: 0.6, dest: 'round' }); },
squelch: () => { burst({ dur: 0.22, type: 'bandpass', f: 1300, f2: 2100, q: 1.4, gain: 0.45, attack: 0.06, dest: 'round' }); },
burstBerry: () => { chirp(2000, 1100, 0.06, 0.18); burst({ dur: 0.05, type: 'highpass', f: 2400, gain: 0.3, dest: 'round' }); burst({ dur: 0.16, type: 'bandpass', f: 1700, f2: 2600, q: 1.3, gain: 0.45, attack: 0.01, dest: 'round', delay: 0.02 }); play('pop', 0.5, 1.15, null, 'round'); },
smear: () => { burst({ dur: 0.12, type: 'bandpass', f: 1600, f2: 2400, q: 1.2, gain: 0.3, attack: 0.04, dest: 'round' }); },
};

const SAUCES = {
maple:     { color: '#6e3208', width: 1.0, pitch: 650 },
berry:     { color: '#8e0c2a', width: 1.05, pitch: 620 },
chocolate: { color: '#22100a', width: 1.1, pitch: 520 },
honey:     { color: '#9a5208', width: 0.95, pitch: 700 },
};
const SAUCE_R = 0.048;
const sauceFor = coat => SAUCES[coat === 'polish' ? 'honey' : coat === 'none' || !coat ? 'berry' : 'chocolate'];

function roundedBox(sx, sy, sz, r, seg = 6) {
let g = new THREE.BoxGeometry(1, 1, 1, seg, seg, seg); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
const p = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3(), hx = sx / 2 - r, hy = sy / 2 - r, hz = sz / 2 - r;
for (let i = 0; i < p.count; i++) {
v.set(p.getX(i) * sx, p.getY(i) * sy, p.getZ(i) * sz); c.set(clamp(v.x, -hx, hx), clamp(v.y, -hy, hy), clamp(v.z, -hz, hz));
const d = v.clone().sub(c); if (d.lengthSq() > 1e-12) v.copy(c).add(d.normalize().multiplyScalar(r)); p.setXYZ(i, v.x, v.y, v.z);
}
g.computeVertexNormals(); return g;
}
const DMAT = {
blue: new THREE.MeshPhysicalMaterial({ color: 0x1d2246, roughness: 0.72, sheen: 0.65, sheenColor: new THREE.Color(0x8e9abd), sheenRoughness: 0.8, envMapIntensity: 0.35 }),
dark: new THREE.MeshStandardMaterial({ color: 0x15151c, roughness: 0.7 }),
cherry: new THREE.MeshPhysicalMaterial({ color: 0x6e0410, roughness: 0.3, clearcoat: 0.45, clearcoatRoughness: 0.25, envMapIntensity: 0.55 }),
stem: new THREE.MeshStandardMaterial({ color: 0x5b5a22, roughness: 0.6 }),
rasp: new THREE.MeshPhysicalMaterial({ color: 0x8c1028, roughness: 0.66, sheen: 0.3, sheenColor: new THREE.Color(0xff9aa8), sheenRoughness: 0.7, envMapIntensity: 0.4 }),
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
DMAT.cherryOpen = new THREE.MeshPhysicalMaterial({ color: 0xa0101e, roughness: 0.45, clearcoat: 0.3, clearcoatRoughness: 0.3, envMapIntensity: 0.5 });
const strawberryBump = (() => {
const c = newCanvas(128, 64), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 64);
for (let r = 0; r < 9; r++) for (let k = 0; k < 14; k++) { const g = x.createRadialGradient(k * 9.2 + (r % 2) * 4.6 + 2, r * 6.6 + 6, 0, k * 9.2 + (r % 2) * 4.6 + 2, r * 6.6 + 6, 3.4); g.addColorStop(0, '#333'); g.addColorStop(1, '#fff'); x.fillStyle = g; x.fillRect(k * 9.2 + (r % 2) * 4.6 - 2, r * 6.6 + 2, 8, 8); }
return new THREE.CanvasTexture(c);
})();
DMAT.straw = new THREE.MeshPhysicalMaterial({ map: strawberryMap, bumpMap: strawberryBump, bumpScale: 1.2, roughness: 0.52, clearcoat: 0.12, clearcoatRoughness: 0.45, sheen: 0.3, sheenColor: new THREE.Color(0xffd0d0), sheenRoughness: 0.5, envMapIntensity: 0.5 });
const DGEO = {
blue: (() => { const g = new THREE.SphereGeometry(0.036, 24, 16); g.scale(1, 0.86, 1); return g; })(),
crown: new THREE.TorusGeometry(0.011, 0.0045, 6, 14),
cherry: new THREE.SphereGeometry(0.058, 26, 18),
stem: new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.05, 0), new THREE.Vector3(0.015, 0.12, 0), new THREE.Vector3(0.05, 0.16, 0)), 12, 0.0075, 6),
drupe: new THREE.SphereGeometry(0.017, 10, 8),
raspCore: new THREE.SphereGeometry(0.042, 14, 10),
straw: (() => {
const pts = [new THREE.Vector2(0, 0)];
for (let k = 1; k <= 18; k++) { const t = k / 18; pts.push(new THREE.Vector2(0.068 * Math.sin(Math.min(1, t / 0.72) * Math.PI / 2) * (t > 0.72 ? 1 - (t - 0.72) * 1.1 : 1), 0.14 * t)); }
pts.push(new THREE.Vector2(0, 0.14)); return new THREE.LatheGeometry(pts, 28);
})(),
sepal: (() => { const g = new THREE.ConeGeometry(0.016, 0.065, 4); g.scale(1, 1, 0.3); return g; })(),
cream: (() => {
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
for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, y * y * 9 + (x / len) ** 2 * 0.025 + Math.sin(x * 160) * 0.0012); }
g.computeVertexNormals(); return g;
})(),
sprinkle: (() => { const g = new THREE.CapsuleGeometry(0.0082, 0.036, 3, 6);
g.rotateZ(Math.PI / 2); return g; })(),
};
const shadeAll = o => { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
const MINT_K = 0.62;
const TOPPINGS = {
blueberry() { const g = new THREE.Group(), b = new THREE.Mesh(DGEO.blue, DMAT.blue); g.add(b); const c = new THREE.Mesh(DGEO.crown, DMAT.dark); c.rotation.x = Math.PI / 2; c.position.y = 0.03; g.add(c); g.userData = { lift: 0.031, sound: 'berry' }; return g; },
cherry() { const g = new THREE.Group(); g.add(new THREE.Mesh(DGEO.cherry, DMAT.cherry)); const s = new THREE.Mesh(DGEO.stem, DMAT.stem); s.rotation.y = Math.random() * TAU; g.add(s); g.userData = { lift: 0.058, sound: 'berry' }; return g; },
raspberry() {
const g = new THREE.Group(), inner = new THREE.Group(); inner.scale.setScalar(0.84); g.add(inner); inner.add(new THREE.Mesh(DGEO.raspCore, DMAT.raspCore)); const N = 34;
for (let i = 0; i < N; i++) { const y = 1 - (i + 0.5) / N * 1.7, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996; const m = new THREE.Mesh(DGEO.drupe, DMAT.rasp); m.position.set(Math.cos(a) * r * 0.045, y * 0.052, Math.sin(a) * r * 0.045); inner.add(m); }
g.userData = { lift: 0.054, sound: 'berry' }; return g;
},
strawberry() {
const g = new THREE.Group(), inner = new THREE.Group(); inner.add(new THREE.Mesh(DGEO.straw, DMAT.straw));
for (let k = 0; k < 5; k++) { const s = new THREE.Mesh(DGEO.sepal, DMAT.calyx), h = new THREE.Group(); s.rotation.x = Math.PI / 2 + 0.25; s.position.z = 0.03; h.add(s); h.rotation.y = k * TAU / 5; h.position.y = 0.14; inner.add(h); }
inner.rotation.z = Math.PI / 2; inner.position.x = 0.07; g.add(inner); g.userData = { lift: 0.069, sound: 'berry' }; return g;
},
mint() {
const g = new THREE.Group(), inner = new THREE.Group(); inner.scale.setScalar(MINT_K); g.add(inner);
for (let k = 0; k < 3; k++) { const l = new THREE.Mesh(DGEO.leaf, DMAT.leaf), h = new THREE.Group(); l.rotation.x = -Math.PI / 2; h.add(l); h.rotation.y = k * 2.2 + rnd(-0.2, 0.2); h.rotation.z = 0.25; inner.add(h); }
g.userData = { lift: 0.012, sound: 'leaf' }; return g;
},
cream() { const m = new THREE.Mesh(DGEO.cream, DMAT.cream); const g = new THREE.Group(); g.add(m); g.userData = { lift: 0, sound: 'cream' }; return g; },
};
for (const k of Object.keys(TOPPINGS)) { const make = TOPPINGS[k]; TOPPINGS[k] = () => { const o = make(); o.userData.topping = k; return o; }; }
function makeBottle(preset) {
const g = new THREE.Group(), tint = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(preset.color), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 });
const lathe = (pts, seg = 32) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const noz = new THREE.Mesh(lathe([[0, 0], [0.007, 0.002], [0.012, 0.03], [0.02, 0.075], [0.03, 0.09], [0, 0.09]]), DMAT.white); g.add(noz);
const capGeo = lathe([[0, 0.088], [0.048, 0.09], [0.05, 0.1], [0.05, 0.15], [0.046, 0.152], [0, 0.152]], 40);
{ const q = capGeo.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i), y = q.getY(i), r = Math.hypot(x, z); if (r > 0.047 && y > 0.095 && y < 0.148) { const f = 1 + 0.035 * Math.cos(Math.atan2(x, z) * 20); q.setX(i, x * f); q.setZ(i, z * f); } } capGeo.computeVertexNormals(); }
const cap = new THREE.Mesh(capGeo, DMAT.white); g.add(cap);
const prof = [[0.04, 0.15]]; for (let k = 1; k <= 8; k++) { const a = k / 8 * Math.PI / 2; prof.push([0.04 + 0.058 * Math.sin(a), 0.15 + 0.07 * (1 - Math.cos(a))]); }
prof.push([0.098, 0.4], [0.098, 0.52]); for (let k = 1; k <= 8; k++) { const a = k / 8 * Math.PI / 2; prof.push([0.098 - 0.03 * (1 - Math.cos(a)), 0.52 + 0.07 * Math.sin(a)]); } prof.push([0.05, 0.6], [0, 0.6]);
const body = new THREE.Mesh(lathe(prof, 40), tint); g.add(body);
const label = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.15, 40, 1, true), DMAT.kraft); label.position.y = 0.36; g.add(label);
g.userData = { top: 0.6, tint, cord: { kind: 'sling', y: 0.574, r: 0.088 } }; return g;
}
function makePipingBag() {
const g = new THREE.Group();
const tipGeo = new THREE.ConeGeometry(0.032, 0.075, 16, 1, true); { const p = tipGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = Math.round(Math.atan2(x, z) / (TAU / 16)); if (k % 2) { p.setX(i, x * 0.74); p.setZ(i, z * 0.74); } } tipGeo.computeVertexNormals(); }
const tip = new THREE.Mesh(tipGeo, new THREE.MeshPhysicalMaterial({ color: 0xc9cdd1, metalness: 1, roughness: 0.25, side: THREE.DoubleSide })); tip.rotation.x = Math.PI; tip.position.y = 0.037; g.add(tip);
const pts = [[0.026, 0.06], [0.06, 0.15], [0.1, 0.3], [0.12, 0.42], [0.1, 0.48], [0.05, 0.51], [0.018, 0.53]].map(([r, y]) => new THREE.Vector2(r, y));
const bag = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), new THREE.MeshPhysicalMaterial({ color: 0xf1ece2, roughness: 0.35, clearcoat: 0.6, transparent: true, opacity: 0.9, side: THREE.DoubleSide })); g.add(bag);
const inside = new THREE.Mesh(new THREE.LatheGeometry(pts.slice(0, 4).map(v => new THREE.Vector2(v.x * 0.86, v.y)), 24), DMAT.cream); g.add(inside);
const knot = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.008, 6, 14), DMAT.white); knot.position.y = 0.54; g.add(knot);
g.userData = { top: 0.56, cord: { kind: 'loop', c: new THREE.Vector3(0, 0.54, 0), R: 0.02, t: 0.008 } }; return g;
}
function makeTongs() {
const g = new THREE.Group(), jaws = [];
for (const sx of [-1, 1]) {
const side = new THREE.Group(); side.position.y = 0.54; g.add(side);
const arm = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.27, 0.028), DMAT.steel); arm.position.set(sx * 0.0314, 0.155 - 0.54, 0); arm.rotation.z = sx * 0.064; side.add(arm);
const grip = new THREE.Mesh(roundedBox(0.03, 0.24, 0.04, 0.012, 4), DMAT.wood); grip.position.set(sx * 0.016, 0.41 - 0.54, 0); grip.rotation.z = sx * 0.064; side.add(grip);
const pad = new THREE.Mesh(roundedBox(0.014, 0.055, 0.05, 0.005, 3), DMAT.steel); pad.position.set(sx * 0.07, 0.04 - 0.54, 0); side.add(pad);
jaws.push({ side, sx, open: 0.09 });
}
const loop = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 8, 18), DMAT.steel); loop.position.y = 0.54; g.add(loop);
const slot = new THREE.Group(); slot.position.y = 0.035; g.add(slot);
g.userData = { top: 0.57, slot, jaws, cord: { kind: 'loop', c: new THREE.Vector3(0, 0.54, 0), R: 0.03, t: 0.008 } }; return g;
}
function makeTweezers() {
const g = new THREE.Group(), jaws = [];
const steel = new THREE.MeshPhysicalMaterial({ color: 0xd4d7da, metalness: 1, roughness: 0.22, clearcoat: 0.3 });
for (const sx of [-1, 1]) {
const side = new THREE.Group(); side.position.y = 0.5; g.add(side);
const blade = new THREE.Mesh(roundedBox(0.012, 0.46, 0.03, 0.004, 3), steel); blade.position.set(sx * 0.019, -0.24, 0); blade.rotation.z = -sx * 0.05; side.add(blade);
const tip = new THREE.Mesh(roundedBox(0.008, 0.06, 0.02, 0.003, 2), steel); tip.position.set(sx * 0.0065, -0.48, 0); side.add(tip);
for (let k = 0; k < 7; k++) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.004, 0.032), DMAT.dark); r.position.set(sx * (0.026 - k * 0.0006), -0.12 - k * 0.012, 0); side.add(r); }
jaws.push({ side, sx, open: 0.07 });
}
const joint = new THREE.Mesh(roundedBox(0.06, 0.045, 0.032, 0.01, 3), steel); joint.position.y = 0.5; g.add(joint);
const loop = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 8, 16), steel); loop.position.y = 0.535; g.add(loop);
const slot = new THREE.Group(); slot.position.y = 0.01; g.add(slot);
g.userData = { top: 0.56, slot, jaws, cord: { kind: 'loop', c: new THREE.Vector3(0, 0.535, 0), R: 0.022, t: 0.006 } }; return g;
}
function makeShaker(palette) {
const g = new THREE.Group();
const holes = newCanvas(128, 128), hx = holes.getContext('2d'); hx.fillStyle = '#c9cdd1'; hx.fillRect(0, 0, 128, 128); hx.fillStyle = '#2a2a2e';
for (let r = 0; r < 4; r++) for (let k = 0; k < 6 + r * 6; k++) { const a = k / (6 + r * 6) * TAU, rr = 12 + r * 13; hx.beginPath(); hx.arc(64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr, 3, 0, TAU); hx.fill(); }
const holeTex = new THREE.CanvasTexture(holes); holeTex.colorSpace = THREE.SRGBColorSpace;
const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.077, 0.077, 0.055, 28), [DMAT.steel, DMAT.steel, new THREE.MeshPhysicalMaterial({ map: holeTex, metalness: 0.9, roughness: 0.3 })]); lid.position.y = 0.0275; g.add(lid);
const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.22, 28, 1, true), DMAT.glass); jar.position.y = 0.165; jar.renderOrder = 2; g.add(jar);
const inside = new THREE.InstancedMesh(DGEO.sprinkle, new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.6 }), 150), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
for (let i = 0; i < 150; i++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 0.058; m4.compose(new THREE.Vector3(Math.cos(a) * r, 0.065 + Math.pow(Math.random(), 1.4) * 0.15, Math.sin(a) * r), q.setFromEuler(e.set(Math.random() * 6, Math.random() * 6, Math.random() * 6)), new THREE.Vector3(1, 1, 1)); inside.setMatrixAt(i, m4); inside.setColorAt(i, new THREE.Color(palette[i % palette.length])); }
g.add(inside);
const base = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.02, 28), DMAT.white); base.position.y = 0.285; g.add(base);
const eye = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0045, 8, 16), DMAT.steel); eye.position.y = 0.295 + 0.016; g.add(eye);
g.userData = { top: 0.3, cord: { kind: 'loop', c: new THREE.Vector3(0, 0.311, 0), R: 0.016, t: 0.0045 } }; return g;
}
const meshTex = (() => {
const c = newCanvas(256, 256), x = c.getContext('2d'); x.fillStyle = '#d9dcdf'; x.fillRect(0, 0, 256, 256); x.strokeStyle = 'rgba(96,100,106,1)'; x.lineWidth = 1.6;
for (let i = 0; i <= 256; i += 7) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.moveTo(0, i); x.lineTo(256, i); x.stroke(); }
const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2); return t;
})();
const sugarMoundGeo = (() => {
const g = sphereDirs(4), p = g.attributes.position;
for (let i = 0; i < p.count; i++) {
const x = p.getX(i), y = p.getY(i), z = p.getZ(i), lump = 1 + 0.18 * Math.sin(x * 9 + 1.3) * Math.sin(z * 8 + 0.4) + 0.1 * Math.sin(x * 17 + z * 13);
if (y < 0) p.setXYZ(i, x * 0.146, y * 0.088, z * 0.146);
else p.setXYZ(i, x * 0.146, Math.max(0, y * (0.05 * lump) - 0.012 * (x * x + z * z)), z * 0.146);
}
g.computeVertexNormals(); return g;
})();
const sugarMat = new THREE.MeshStandardMaterial({ color: 0xfdfbf6, roughness: 1, metalness: 0 });
function makeSifter() {
const g = new THREE.Group();
const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 32, 12, 0, TAU, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ map: meshTex, color: 0xc4c8cc, metalness: 0.55, roughness: 0.45, transparent: true, opacity: 0.82, depthWrite: false, side: THREE.DoubleSide }));
bowl.scale.y = 0.62; bowl.position.y = 0.1; bowl.renderOrder = 2; g.add(bowl);
const sugar = new THREE.Mesh(sugarMoundGeo, sugarMat); sugar.position.y = 0.1; g.add(sugar);
const rim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 10, 48), DMAT.steel); rim.rotation.x = Math.PI / 2; rim.position.y = 0.1; g.add(rim);
const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.32, 10), DMAT.steel); handle.rotation.z = Math.PI / 2 - 0.12; handle.position.set(0.32, 0.12, 0); g.add(handle);
const hook = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.006, 6, 12), DMAT.steel); hook.position.set(-0.175, 0.1, 0); g.add(hook);
g.userData = { top: 0.12, cord: { kind: 'bridle', a: [new THREE.Vector3(-0.175, 0.12, 0), new THREE.Vector3(0.3, 0.1224, 0)], wrap: 1, wrapR: 0.011, wrapAxis: new THREE.Vector3(-0.993, 0.12, 0).normalize(), cm: 0.035, L: 0.17 } };
return g;
}

const cordTex = (() => {
const c = newCanvas(64, 16), x = c.getContext('2d'); x.fillStyle = '#b8935e'; x.fillRect(0, 0, 64, 16);
x.lineWidth = 3.2; x.strokeStyle = '#7a5a34'; for (let i = -24; i < 88; i += 8) { x.beginPath(); x.moveTo(i, 16); x.lineTo(i + 12, 0); x.stroke(); }
x.lineWidth = 1.4; x.strokeStyle = 'rgba(240,218,176,.85)'; for (let i = -24; i < 88; i += 8) { x.beginPath(); x.moveTo(i + 4, 16); x.lineTo(i + 16, 0); x.stroke(); }
const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
})();
const cordMat = new THREE.MeshStandardMaterial({ map: cordTex, roughness: 0.9, metalness: 0 });
function cordTube(pts, closed, rc) {
const curve = new THREE.CatmullRomCurve3(pts, closed, 'centripetal'), len = curve.getLength();
const g = new THREE.TubeGeometry(curve, Math.max(24, Math.round(pts.length * 5)), rc, 7, closed), uv = g.attributes.uv;
for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / (rc * 5.5));
return g;
}
function cordShape(spec, D, k, thin = 1) {
const rc = 0.015 * D * thin, wire = 0.017 * D * thin, rw = wire + rc, segs = [], knots = [];
const lerpV = (a, b, t) => a.clone().lerp(b, t);
if (spec.kind === 'loop') {
const B = spec.c.clone().add(new THREE.Vector3(0, spec.R, 0)), rb = spec.t + rc, L = spec.L ?? 0.2 * D;
const Ht = B.clone().add(new THREE.Vector3(0, L, 0)), Hs = B.clone().add(new THREE.Vector3(L * 0.45, L * 0.35, L * 0.2)), H = lerpV(Hs, Ht, k);
const up = H.clone().sub(B).normalize(), w0 = new THREE.Vector3(Math.sin(0.6), 0, Math.cos(0.6)), w = w0.addScaledVector(up, -w0.dot(up)).normalize();
const side = new THREE.Vector3().crossVectors(up, w), bow = lerp(L * 0.16, rc * 0.6, k), pts = [];
for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; pts.push(H.clone().addScaledVector(w, rw * Math.cos(a)).addScaledVector(up, rw * Math.sin(a))); }
for (let i = 1; i < 6; i++) { const t = i / 6, m = Math.sin(t * Math.PI); pts.push(lerpV(H.clone().addScaledVector(w, -rw), B.clone().addScaledVector(w, -rb), t).addScaledVector(w, -bow * m).addScaledVector(side, bow * 0.5 * m)); }
for (let i = 0; i <= 8; i++) { const a = Math.PI + i / 8 * Math.PI; pts.push(B.clone().addScaledVector(w, rb * Math.cos(a)).addScaledVector(up, rb * Math.sin(a))); }
for (let i = 1; i < 6; i++) { const t = i / 6, m = Math.sin(t * Math.PI); pts.push(lerpV(B.clone().addScaledVector(w, rb), H.clone().addScaledVector(w, rw), t).addScaledVector(w, bow * m).addScaledVector(side, bow * 0.5 * m)); }
segs.push({ pts, closed: true });
knots.push(lerpV(B, H, 0.28).addScaledVector(w, rb * 0.9 + bow * 0.2));
return { rc, segs, knots, hook: Ht };
}
let A, Ht, L;
if (spec.kind === 'sling') {
A = [new THREE.Vector3(spec.r + rc * 0.5, spec.y, 0), new THREE.Vector3(-spec.r - rc * 0.5, spec.y, 0)]; L = spec.L ?? spec.r * 1.45; Ht = new THREE.Vector3(0, spec.y + L, 0);
const col = []; for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; col.push(new THREE.Vector3(Math.cos(a) * (spec.r + rc * 0.4), spec.y + Math.sin(a * 3) * rc * 0.15, Math.sin(a) * (spec.r + rc * 0.4))); }
segs.push({ pts: col, closed: true });
} else {
A = spec.a.map(v => v.clone().add(new THREE.Vector3(0, rc, 0))); L = spec.L ?? 0.17; Ht = new THREE.Vector3(spec.cm, Math.max(A[0].y, A[1].y) + L, 0);
if (spec.wrap) {
const ax = spec.wrapAxis, c = spec.a[spec.wrap], u = new THREE.Vector3(0, 0, 1), v = new THREE.Vector3().crossVectors(ax, u).normalize(), wr = spec.wrapR + rc * 0.9, ring = [];
for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; ring.push(c.clone().addScaledVector(u, Math.cos(a) * wr).addScaledVector(v, Math.sin(a) * wr)); }
segs.push({ pts: ring, closed: true }); A[spec.wrap] = c.clone().addScaledVector(v, Math.sign(v.y || 1) * wr);
}
}
const mid = A[0].clone().lerp(A[1], 0.5), Hs = mid.clone().add(new THREE.Vector3(L * 0.45, L * 0.35, L * 0.25)), H = lerpV(Hs, Ht, k), pts = [A[0].clone()];
const top = H.clone().add(new THREE.Vector3(0, rw, 0)), sag = lerp(L * 0.07, 0, k);
for (const [P, sg] of [[A[0], 1], [A[1], -1]]) {
const leg = []; for (let i = 1; i < 5; i++) { const t = i / 5; leg.push(lerpV(P, top, t).add(new THREE.Vector3(sg * sag * Math.sin(t * Math.PI), -sag * 0.5 * Math.sin(t * Math.PI), 0))); }
if (sg > 0) pts.push(...leg); else pts.push(...leg.reverse());
if (sg > 0) { const dx = Math.sign(A[0].x - H.x) || 1; pts.push(H.clone().add(new THREE.Vector3(dx * rw * 0.75, rw * 0.7, 0)), top.clone(), H.clone().add(new THREE.Vector3(-dx * rw * 0.75, rw * 0.7, 0))); }
}
pts.push(A[1].clone()); segs.push({ pts, closed: false }); knots.push(A[0].clone(), A[1].clone());
return { rc, segs, knots, hook: Ht };
}
function addCord(obj, D, thin = 1) {
const spec = obj.userData.cord; if (!spec) return;
const grp = new THREE.Group(); obj.add(grp); let k = -1;
const knotGeo = new THREE.SphereGeometry(1, 10, 8);
function set(kk) {
kk = clamp(kk, 0, 1); if (Math.abs(kk - k) < 0.01 && k >= 0) return; k = kk;
for (const m of [...grp.children]) { grp.remove(m); if (m.geometry !== knotGeo) m.geometry.dispose(); }
const sh = cordShape(spec, D, k, thin);
for (const sg of sh.segs) { const m = new THREE.Mesh(cordTube(sg.pts, sg.closed, sh.rc), cordMat); m.castShadow = true; grp.add(m); }
for (const p of sh.knots) { const m = new THREE.Mesh(knotGeo, cordMat); m.position.copy(p); m.scale.set(sh.rc * 2.1, sh.rc * 1.7, sh.rc * 2.1); grp.add(m); }
obj.userData.cordHook = sh.hook;
}
set(1); obj.userData.setHooked = set; obj.userData.cordG = grp;
}

const decoG = new THREE.Group();
const coatT = () => (T && T.crust ? T.crust.ct : 0);
const sd = new THREE.Vector3(), sA = new THREE.Vector3(), sB = new THREE.Vector3(), sT1 = new THREE.Vector3(), sT2 = new THREE.Vector3();
function surfBase(dir, out) {
out.copy(dir).multiplyScalar(lutR(T.info.lut, dir)).add(T.info.center);
const flat = FLOOR + 0.06; if (out.y < flat) out.y = flat - (flat - out.y) * 0.25; return out;
}
function surfaceFrom(p) {
const d = new THREE.Vector3().subVectors(p, T.info.center); if (d.lengthSq() < 1e-8) d.set(0, 1, 0); d.normalize();
const pos = surfBase(d, new THREE.Vector3());
sT1.crossVectors(d, Math.abs(d.y) < 0.9 ? UPV : X1).normalize(); sT2.crossVectors(d, sT1);
surfBase(sd.copy(d).addScaledVector(sT1, 0.03).normalize(), sA); surfBase(sd.copy(d).addScaledVector(sT2, 0.03).normalize(), sB);
const n = new THREE.Vector3().crossVectors(sA.sub(pos), sB.sub(pos)).normalize(); if (!(n.lengthSq() > 0.5) || n.dot(d) < 0.05) n.copy(d);
return { pos, n };
}
const aN = new THREE.Vector3(), aA = new THREE.Vector3(), aB = new THREE.Vector3(), aT1 = new THREE.Vector3(), aT2 = new THREE.Vector3();
function deformedNormal(at, P, out) {
if (!presses.size) return out.copy(at.n);
tangents(at.n, aT1, aT2); const e = 0.025, p = at.pos, n = at.n;
deformPoint(p.x + aT1.x * e, p.y + aT1.y * e, p.z + aT1.z * e, n.x, n.y, n.z, aA);
deformPoint(p.x + aT2.x * e, p.y + aT2.y * e, p.z + aT2.z * e, n.x, n.y, n.z, aB);
out.crossVectors(aA.sub(P), aB.sub(P));
if (!(out.lengthSq() > 1e-12)) return out.copy(n);
out.normalize(); if (out.dot(n) < 0) out.negate(); return out;
}
function anchorPos(at, extra, out, nOut) {
deformPoint(at.pos.x, at.pos.y, at.pos.z, at.n.x, at.n.y, at.n.z, out);
const n = deformedNormal(at, out, nOut || aN);
return out.addScaledVector(n, coatT() + extra);
}
function tangents(n, a, b) { a.crossVectors(n, Math.abs(n.y) < 0.9 ? UPV : X1).normalize(); b.crossVectors(n, a); }
const cQ = new THREE.Vector3(), cB = new THREE.Vector3(), cD = new THREE.Vector3(), cP = new THREE.Vector3(), cN = new THREE.Vector3(), cT1 = new THREE.Vector3(), cT2 = new THREE.Vector3(), cM = new THREE.Matrix4();
function conformPrep(it) {
const root = it.obj; root.position.set(0, 0, 0); root.quaternion.identity(); root.scale.set(1, 1, 1); root.updateMatrixWorld(true);
const inv = root.matrixWorld.clone().invert(), parts = []; let mat = null;
root.traverse(m => { if (m.isMesh) { const g = new THREE.BufferGeometry(); g.setAttribute('position', m.geometry.attributes.position.clone()); if (m.geometry.index) g.setIndex(m.geometry.index.clone()); g.applyMatrix4(cM.multiplyMatrices(inv, m.matrixWorld)); parts.push(g); mat = mat || m.material; } });
let nv = 0, ni = 0; for (const g of parts) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
const pos = new Float32Array(nv * 3), idx = new Uint32Array(ni); let ov = 0, oi = 0;
for (const g of parts) { const a = g.attributes.position.array, c = g.attributes.position.count; pos.set(a, ov * 3); if (g.index) for (let k = 0; k < g.index.count; k++) idx[oi++] = g.index.array[k] + ov; else for (let k = 0; k < c; k++) idx[oi++] = k + ov; ov += c; }
const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos.slice(), 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeVertexNormals();
for (const c of [...root.children]) root.remove(c);
const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; root.add(mesh);
it.conf = { base: pos, geo, mesh }; it.cdirty = true;
}
function conformItem(it, sxz, sy, lift) {
const C = it.conf, b = C.base, a = C.geo.attributes.position.array, c0 = T.info.center, at = it.at;
deformPoint(at.pos.x, at.pos.y, at.pos.z, at.n.x, at.n.y, at.n.z, cP); deformedNormal(at, cP, cN);
cT1.set(1, 0, 0).applyQuaternion(it.q0); cT2.set(0, 0, 1).applyQuaternion(it.q0);
const up = coatT() + lift + 0.005, ox = it.fd.x * it.off, oy = it.fd.y * it.off, oz = it.fd.z * it.off;
for (let i = 0; i < b.length; i += 3) {
const u = b[i] * sxz, h = Math.max(0, b[i + 1]) * sy + up, v = b[i + 2] * sxz;
cQ.copy(at.pos).addScaledVector(cT1, u).addScaledVector(cT2, v).sub(c0); if (cQ.lengthSq() < 1e-10) cQ.copy(at.n); cQ.normalize();
surfBase(cQ, cB); deformPoint(cB.x, cB.y, cB.z, cQ.x, cQ.y, cQ.z, cD);
const hh = h - up;
a[i] = cD.x + cQ.x * up + cN.x * hh + ox; a[i + 1] = cD.y + cQ.y * up + cN.y * hh + oy; a[i + 2] = cD.z + cQ.z * up + cN.z * hh + oz;
}
C.geo.attributes.position.needsUpdate = true; C.geo.computeVertexNormals(); C.geo.computeBoundingSphere();
it.obj.position.set(0, 0, 0); it.obj.quaternion.identity(); it.obj.scale.set(1, 1, 1);
}

const juiceGeo = (() => { const N = 22, s = new THREE.Shape(); for (let k = 0; k <= N; k++) { const a = k / N * TAU, r = 0.05 * (1 + 0.28 * Math.sin(a * 5 + 1) + 0.12 * Math.sin(a * 9)); k ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ShapeGeometry(s, 4).rotateX(-Math.PI / 2); })();
const juiceMat = new THREE.MeshPhysicalMaterial({ color: 0x8a0618, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
function createDecorator(host) {
const items = [], history = [], strokes = []; let open = null, dirty = true;
const newStep = kind => ({ kind, items: [], sprinkles: [], dots: [], strokes: [], undone: false });
function begin(kind) { open = newStep(kind); return open; }
function commit(s) {
if (!s) return; if (s === open) open = null;
if (s.items.length || s.sprinkles.length || s.dots.length || s.strokes.length || s.pending) { if (!history.includes(s)) { history.push(s); host.onChange(); } }
}
const tp = new THREE.Vector3(), tq = new THREE.Quaternion();
const fallDir = n => new THREE.Vector3().addVectors(n, UPV).normalize();
function place(obj, at, { fall = 0, scale = 1, step = open, pop = false } = {}) {
const ud = obj.userData;
const it = { obj, at, lift: ud.lift || 0, sound: ud.sound, kind: ud.kind || (ud.sound === 'cream' ? 'cream' : ud.sound === 'berry' ? 'berry' : ud.sound === 'leaf' ? 'mint' : 'other'),
fd: fallDir(at.n), off: fall, vOff: 0, state: fall > 0 ? 'fall' : 'rest', scale, landed: fall <= 0, pop: pop ? 0 : 1, land: 1, flat: 0, squash: 0, sink: 0, burst: false };
it.q0 = new THREE.Quaternion().setFromUnitVectors(UPV, at.n).multiply(new THREE.Quaternion().setFromAxisAngle(UPV, Math.random() * TAU));
if (it.kind !== 'juice') seatOnCream(it);
if (it.kind === 'cream' || it.kind === 'mint' || it.kind === 'juice') conformPrep(it);
shadeAll(obj);
if (it.kind === 'juice') obj.traverse(m => { if (m.isMesh) m.castShadow = false; });
host.parent.add(obj); items.push(it); if (step) step.items.push(it); position(it); return it;
}
function creamUnder(pos, n) {
let best = null;
for (const c of items) {
if (c.kind !== 'cream' || c.state !== 'rest') continue;
const h = creamH(c, pos, 0, n); if (h > 0 && (!best || h > best.h)) best = { c, h };
}
return best;
}
function creamH(c, pos, reach = 0, n = null) {
if (c.state === 'undo' || !c.obj.parent) return 0;
if (n && n.dot(c.at.n) < 0.82) return 0;
const R = 0.135 * c.scale * DS * (1 + 0.6 * c.flat), d = Math.max(0, c.at.pos.distanceTo(pos) - reach); if (d >= R) return 0;
return 0.17 * c.scale * DS * (1 - Math.pow(d / R, 1.18)) * (1 - c.flat * 0.72) + (c.seat ? Math.max(0, creamH(c.seat.c, c.at.pos, 0, c.at.n) - c.seat.sink) : 0);
}
function seatOnCream(it) {
const u = creamUnder(it.at.pos, it.at.n); if (!u || u.h < 0.012 || u.c === it) return;
const own = it.kind === 'cream' ? 0.17 * it.scale * DS : Math.max(0.02, it.lift * 2) * it.scale * DS, sinkFrac = it.kind === 'mint' ? 0 : it.kind === 'cream' ? 0.35 : 0.48;
it.seat = { c: u.c, h: u.h, sink: Math.min(own * sinkFrac, u.h - 0.004), reach: it.kind === 'mint' ? 0.13 * MINT_K * 0.7 * it.scale * DS : 0 };
}
const tn = new THREE.Vector3();
function position(it, deforming) {
const f = Math.max(it.flat, it.squash);
const st = it.settle != null && it.settle < 1 ? Math.sin(it.settle * Math.PI) * (1 - it.settle) * 0.35 : 0;
const seat = it.seat ? Math.max(0, creamH(it.seat.c, it.at.pos, it.seat.reach, it.at.n) - it.seat.sink) : 0;
const p = it.pop < 1 ? Math.max(0.05, easeBack(it.pop)) : 1, l = it.land < 1 ? 1 - 0.22 * Math.sin(it.land * Math.PI) : 1;
const s = Math.max(1e-3, it.scale * DS * p), ky = (1 - f * 0.72) * l * (1 - st) * (1 - 0.8 * it.sink), kx = (1 + f * 0.6) * (2 - l) * (1 + 0.15 * it.sink);
if (it.conf) {
const anim = it.pop < 1 || it.land < 1 || st > 0 || it.state !== 'rest';
if (deforming || anim || it.cdirty) { conformItem(it, s * kx, s * ky, seat + it.lift * s * ky); it.cdirty = false; }
return;
}
deformPoint(it.at.pos.x, it.at.pos.y, it.at.pos.z, it.at.n.x, it.at.n.y, it.at.n.z, tp); deformedNormal(it.at, tp, tn);
if (!it.ns) it.ns = tn.clone(); else it.ns.lerp(tn, 1 - Math.exp(-14 * pdt)).normalize();
tn.copy(it.ns); tp.addScaledVector(tn, coatT() + seat + it.lift * s * (1 - f * 0.6) * l * (1 - st)); it.obj.position.copy(tp).addScaledVector(it.fd, it.off);
it.obj.quaternion.setFromUnitVectors(it.at.n, tn).multiply(it.q0);
it.obj.scale.set(s * kx, s * ky, s * kx);
let want = 0;
if (presses.size && it.state !== 'undo') {
deformPoint(it.at.pos.x, it.at.pos.y, it.at.pos.z, it.at.n.x, it.at.n.y, it.at.n.z, kP);
const cap = kP.distanceTo(it.at.pos) * 0.9 + 0.01 * DS;
want = Math.min(clearance(it, tn), cap);
}
const was = it.clr || 0, k = 1 - Math.exp(-14 * pdt), lim = 0.6 * pdt;
it.clr = was + clamp((want - was) * k, -lim, lim);
if (it.clr > 1e-5) it.obj.position.addScaledVector(tn, it.clr);
}
const kP = new THREE.Vector3(), kV = new THREE.Vector3(), kA = new THREE.Vector3(), kB = new THREE.Vector3(), kA2 = new THREE.Vector3(), kB2 = new THREE.Vector3(), kQ = new THREE.Vector3(), kS = new THREE.Vector3(), kD = new THREE.Vector3();
function bottomSamples(obj, lift) {
const p0 = obj.position.clone(), q0 = obj.quaternion.clone(), s0 = obj.scale.clone();
obj.position.set(0, 0, 0); obj.quaternion.identity(); obj.scale.set(1, 1, 1); obj.updateMatrixWorld(true);
const inv = obj.matrixWorld.clone().invert(), all = [], M = new THREE.Matrix4(), v = new THREE.Vector3();
obj.traverse(m => { if (!m.isMesh) return; M.multiplyMatrices(inv, m.matrixWorld); const pa = m.geometry.attributes.position, st = Math.max(1, Math.floor(pa.count / 60)); const mine = []; for (let i = 0; i < pa.count; i += st) { v.fromBufferAttribute(pa, i).applyMatrix4(M); if (v.y < lift * 1.2 || i % (2 * st) === 0) mine.push(v.clone()); } const k = Math.max(1, Math.floor(mine.length / 24)); mine.forEach((q, i) => { if (i % k === 0) all.push(q); }); });
obj.position.copy(p0); obj.quaternion.copy(q0); obj.scale.copy(s0); obj.updateMatrixWorld(true);
const k = Math.max(1, Math.ceil(all.length / 96)); return all.filter((_, i) => i % k === 0);
}
function clearance(it, N) {
if (!it.bot) it.bot = bottomSamples(it.obj, it.lift);
const c0 = T.info.center, o = it.obj, m = coatT() + 0.004; let total = 0;
for (let pass = 0; pass < 2; pass++) {
let need = 0;
for (const L of it.bot) {
kV.copy(L).multiply(o.scale).applyQuaternion(o.quaternion).add(o.position).addScaledVector(N, total).sub(c0);
const rP = kV.length(); if (rP < 1e-6) continue; kV.divideScalar(rP); kQ.copy(kV);
for (let k = 0; k < 3; k++) {
surfBase(kQ, kS); deformPoint(kS.x, kS.y, kS.z, kQ.x, kQ.y, kQ.z, kD); kD.sub(c0);
if (k < 2) { kA.copy(kD).normalize(); kQ.add(kV).sub(kA).normalize(); }
}
const d = kD.length() + m - rP; if (d <= 0) continue;
const lift = d / Math.max(0.35, kV.dot(N)); if (lift > need) need = lift;
}
if (need < 1e-4) break; total += need;
}
return total;
}
const SPR_MAX = 2400, spr = [];
const sprIM = new THREE.InstancedMesh(DGEO.sprinkle, new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.6 }), SPR_MAX);
sprIM.count = 0; sprIM.castShadow = true; sprIM.receiveShadow = true; sprIM.frustumCulled = false; host.parent.add(sprIM);
let sprColorsDirty = false;
function sprinkle(at, color, fall = 0.4, step = open, straight = false) {
if (spr.length >= SPR_MAX) return null;
const s = { at, fd: straight ? UPV.clone() : fallDir(at.n), q: new THREE.Quaternion().setFromUnitVectors(UPV, at.n).multiply(new THREE.Quaternion().setFromAxisAngle(UPV, Math.random() * TAU)), off: fall, vOff: 0, col: new THREE.Color(color), k: 1, undoT: -1, sink: 0 };
{ const u = creamUnder(at.pos, at.n); s.seatC = u ? u.c : null; }
spr.push(s); if (step) step.sprinkles.push(s); sprColorsDirty = true; dirty = true; return s;
}
const DOT_MAX = 12000, dots = [];
const dotIM = new THREE.InstancedMesh(hexFlat, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.95 }), DOT_MAX);
dotIM.count = 0; dotIM.receiveShadow = true; dotIM.frustumCulled = false; host.parent.add(dotIM);
let growing = 0;
function addDot(step, s, r) {
if (dots.length >= DOT_MAX) { const old = dots.shift(); old.k = 0; }
const u = creamUnder(s.pos, s.n), d = { at: s, q: new THREE.Quaternion().setFromUnitVectors(UPV, s.n), s: r, k: 0.05, undoT: -1, grow: true, seatC: u ? u.c : null };
dots.push(d); step.dots.push(d); growing++; dirty = true; return d;
}
const TSPR_MAX = 1600, tspr = [], tE = new THREE.Euler();
const tsprIM = new THREE.InstancedMesh(DGEO.sprinkle, sprIM.material, TSPR_MAX);
tsprIM.count = 0; tsprIM.castShadow = true; tsprIM.receiveShadow = true; tsprIM.frustumCulled = false; (host.table || host.parent).add(tsprIM);
let tsprDirty = false, tsprCol = false;
function tableSprinkle(p, color, { fall = 0, v = null, step = open, q = null } = {}) {
if (tspr.length >= TSPR_MAX) return null;
const s = { p: p.clone(), v: v ? v.clone() : null, h: 0.012, off: fall, vOff: 0, col: new THREE.Color(color), q: q ? q.clone() : new THREE.Quaternion().setFromAxisAngle(UPV, Math.random() * TAU), spin: v ? rv(7) : null, undoT: -1, rest: !v && fall <= 0 };
tspr.push(s); if (step) (step.tsprinkles || (step.tsprinkles = [])).push(s); tsprCol = true; tsprDirty = true; return s;
}
const gone = { items: [], spr: [], tspr: [], dots: [], strokes: [], copies: [] };
function detach(test0, vel) {
let n = 0;
const off = new Set(), test = (pos, seat) => (seat && off.has(seat)) || test0(pos);
for (let pass = 0; pass < 3; pass++) for (let k = items.length - 1; k >= 0; k--) {
const it = items[k]; if (it.state === 'undo' || !test(it.at.pos, it.seat && it.seat.c)) continue;
items.splice(k, 1); gone.items.push(it); off.add(it); host.onDetach(it.obj, it.at.pos, vel); n++;
}
for (let i = spr.length - 1; i >= 0; i--) {
const s = spr[i]; if (s.undoT >= 0 || !test(s.at.pos, s.seatC)) continue;
spr.splice(i, 1); gone.spr.push(s); n++;
anchorPos(s.at, seatOf(s.seatC, s.at.pos, 0.97) + 0.0118 * DS, tp, tn); host.parent.localToWorld(tp); (host.table || host.parent).worldToLocal(tp);
const t = tableSprinkle(tp, s.col, { v: vel.clone().add(rv(0.3)), step: null, q: tq.setFromUnitVectors(s.at.n, tn).multiply(s.q) }); if (t) gone.tspr.push(t);
sprColorsDirty = true; dirty = true;
}
for (const d of dots) if (d.undoT < 0 && d.k > 0.01 && test(d.at.pos, d.seatC)) { d.k = 0; gone.dots.push(d); squeezedDots = true; n++; }
for (const st of strokes.slice()) {
if (st.undoT >= 0 || st.frozen || st.pts.length < 2) continue;
const cut = st.cut || new Uint8Array(SMAX), fresh = [];
for (let i = 0; i < st.pts.length; i++) if (!cut[i] && test(st.pts[i].pos, st.seatC && st.seatC[i])) { cut[i] = 1; fresh.push(i); }
if (!fresh.length) continue;
st.cut = cut; st.dirty = true; if (!gone.strokes.includes(st)) gone.strokes.push(st); n++;
let run = [];
const flush = () => {
if (run.length >= 2) { const c = stroke(st.mat.color.getHex(), null); for (const i of run) strokeAdd(c, st.pts[i], st.rad[i]); build(c); c.frozen = true; strokes.splice(strokes.indexOf(c), 1); c.bead.removeFromParent(); gone.copies.push(c); host.onDetach(c.mesh, st.pts[run[run.length >> 1]].pos, vel); }
run = [];
};
for (const i of fresh) { if (run.length && i !== run[run.length - 1] + 1) flush(); run.push(i); }
flush();
}
return n;
}
const r3 = v => Math.round(v * 1000) / 1000, P3 = v => [r3(v.x), r3(v.y), r3(v.z)];
function record() {
const out = { items: [], strokes: [], spr: null, dots: null };
for (const it of items) if (it.state !== 'undo' && it.kind !== 'juice' && it.obj.userData.topping) out.items.push({ k: it.obj.userData.topping, p: P3(it.at.pos), s: r3(it.scale), q: it.q0.toArray().map(v => Math.round(v * 1e4) / 1e4) });
for (const st of strokes) if (st.undoT < 0 && !st.frozen && st.pts.length >= 2) out.strokes.push({ c: '#' + st.mat.color.getHexString(), d: st.drip ? 1 : 0, p: st.pts.flatMap(a => P3(a.pos)), r: st.rad.map(v => Math.round(v * 1e4)) });
const live = spr.filter(s => s.undoT < 0);
if (live.length) { const cols = []; const d = []; for (const s of live) { const h = '#' + s.col.getHexString(); let ci = cols.indexOf(h); if (ci < 0) { ci = cols.length; cols.push(h); } d.push(...P3(s.at.pos), ci); } out.spr = { c: cols, d }; }
const dl = dots.filter(d => d.undoT < 0 && d.k > 0.5);
if (dl.length) { const keep = 1500, step = Math.max(1, dl.length / keep), grow = Math.sqrt(Math.max(1, dl.length / keep)), d = []; for (let i = 0; i < dl.length; i += step) { const x = dl[Math.floor(i)]; d.push(...P3(x.at.pos), Math.round(x.s * grow * 1e5)); } out.dots = d; }
return out;
}
function restore(rec, surf) {
if (!rec) return;
const V = (a, i = 0) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);
for (const d of rec.items || []) { if (!TOPPINGS[d.k]) continue; const it = place(TOPPINGS[d.k](), surf(V(d.p)), { scale: d.s || 1, step: null }); it.sound = null; if (d.q) { it.q0.fromArray(d.q).normalize(); it.cdirty = true; } }
for (const d of rec.strokes || []) { const st = stroke(d.c, null); for (let i = 0; i * 3 < d.p.length; i++) strokeAdd(st, surf(V(d.p, i * 3)), (d.r[i] || 400) / 1e4); if (d.d) st.drip = { len: 0, done: 0, spd: 0, r: 0 }; }
if (rec.spr) for (let i = 0; i + 3 < rec.spr.d.length; i += 4) sprinkle(surf(V(rec.spr.d, i)), rec.spr.c[rec.spr.d[i + 3]] || '#ffffff', 0, null);
if (rec.dots) { const holder = { dots: [] }; for (let i = 0; i + 3 < rec.dots.length; i += 4) { const d = addDot(holder, surf(V(rec.dots, i)), rec.dots[i + 3] / 1e5); d.k = 1; d.grow = false; } }
dirty = true;
}
function dust(step, at, dt, sigma, rate) {
const cnt = Math.min(160, Math.round(rate * dt)), a = new THREE.Vector3(), b = new THREE.Vector3(); tangents(at.n, a, b);
for (let k = 0; k < cnt; k++) addDot(step, surfaceFrom(at.pos.clone().addScaledVector(a, gauss() * sigma).addScaledVector(b, gauss() * sigma)), rnd(0.0045, 0.01) * DS);
}
const SK = 8, SMAX = 72, strokeIdx = (() => { const ix = []; for (let i = 0; i < SMAX - 1; i++) for (let k = 0; k < SK; k++) { const a = i * SK + k, b = i * SK + (k + 1) % SK, c = a + SK, d = b + SK; ix.push(a, c, b, b, c, d); } return ix; })();
function stroke(color, step = open) {
const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SMAX * SK * 3), 3)); geo.setIndex(strokeIdx); geo.setDrawRange(0, 0);
const mat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05, specularIntensity: 1, side: THREE.DoubleSide });
const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.frustumCulled = false; host.parent.add(mesh);
const bead = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), mat); bead.visible = false; host.parent.add(bead);
const s = { pts: [], rad: [], geo, mat, mesh, bead, undoT: -1, dirty: true, drip: null };
strokes.push(s); if (step) step.strokes.push(s); return s;
}
function strokeAdd(s, at, rad) { if (s.pts.length >= SMAX) return false; const u = creamUnder(at.pos, at.n); (s.seatC || (s.seatC = [])).push(u ? u.c : null); s.pts.push(at); s.rad.push(rad); s.dirty = true; return true; }
const seatOf = (c, pos, k) => c ? creamH(c, pos) * k : 0;
const P = [], NN = [], tT = new THREE.Vector3(), tB = new THREE.Vector3(), tN = new THREE.Vector3(), tB0 = new THREE.Vector3(), tq0 = new THREE.Vector3(), tq1 = new THREE.Vector3(), tQ = new THREE.Vector3(), tS = new THREE.Vector3(), tD = new THREE.Vector3();
const CS = Array.from({ length: SK }, (_, k) => [Math.cos(k / SK * TAU), Math.sin(k / SK * TAU)]);
function overItems(pos, n) {
let h = 0;
for (const it of items) {
if (it.kind === 'cream' || it.kind === 'juice' || it.state === 'undo' || it.state === 'fall' || !it.obj.parent || n.dot(it.at.n) < 0.8) continue;
const sc = it.scale * DS, d = it.at.pos.distanceTo(pos), k = 1 - it.sink * 0.8;
if (it.kind === 'mint') { const R = 0.13 * MINT_K * 0.75 * sc; if (d < R) h = Math.max(h, 0.022 * sc * k * (0.5 + 0.5 * Math.cos(Math.PI * d / R))); continue; }
const r = Math.max(0.02, it.lift) * sc * 1.12, cz = Math.max(0.02, it.lift) * sc * k, ramp = r * 0.7;
if (d < r) h = Math.max(h, cz + Math.sqrt(r * r - d * d) * k); else if (d < r + ramp) { const u = (d - r) / ramp; h = Math.max(h, cz * (1 - u * u * (3 - 2 * u))); }
}
return h;
}
function build(s) {
const n = s.pts.length; s.mesh.visible = n >= 2; s.dirty = false; if (n < 2) return;
while (P.length < n) { P.push(new THREE.Vector3()); NN.push(new THREE.Vector3()); }
const ct = coatT(), c0 = T.info.center;
for (let i = 0; i < n; i++) anchorPos(s.pts[i], 0, P[i], NN[i]);
const a = s.geo.attributes.position.array;
for (let i = 0; i < n; i++) {
const at = s.pts[i], N = NN[i], seat = (s.seatC ? seatOf(s.seatC[i], at.pos, 0.95) : 0) + overItems(at.pos, at.n);
tT.subVectors(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)]).normalize();
tB.crossVectors(tT, N).normalize(); tN.crossVectors(tB, tT).normalize(); if (tN.dot(N) < 0) tN.negate();
tq0.subVectors(s.pts[Math.min(n - 1, i + 1)].pos, s.pts[Math.max(0, i - 1)].pos); tB0.crossVectors(tq0, at.n); if (tB0.lengthSq() < 1e-12) tangents(at.n, tB0, tq1); tB0.normalize();
const end = s.drip ? Math.min(1, i / 2) : Math.min(1, i / 2, (n - 1 - i) / 2), r = s.cut && s.cut[i] ? 0 : s.rad[i] * Math.sqrt(end), fl = s.flat ? s.flat[i] : 0;
const rw = r * (1 + fl * 0.8), rh = r * 0.62 * (1 - fl * 0.7), foot = 0.004 + ct + seat;
for (let k = 0; k < SK; k++) {
const [c, sn] = CS[k], q = (i * SK + k) * 3, h = foot + (sn > 0 ? sn * rh : (1 + sn) * rh * 0.12);
tQ.copy(at.pos).addScaledVector(tB0, c * rw * 0.96).sub(c0); tQ.normalize(); surfBase(tQ, tS);
if (presses.size) deformPoint(tS.x, tS.y, tS.z, tQ.x, tQ.y, tQ.z, tD); else tD.copy(tS);
a[q] = tD.x + tN.x * h; a[q + 1] = tD.y + tN.y * h; a[q + 2] = tD.z + tN.z * h;
}
}
s.geo.setDrawRange(0, (n - 1) * SK * 6); s.geo.attributes.position.needsUpdate = true; s.geo.computeVertexNormals();
if (s.drip) { const r = s.rad[n - 1] * 1.5; s.bead.visible = true; s.bead.position.copy(P[n - 1]).addScaledVector(NN[n - 1], r * 1.02 + 0.004 + (s.seatC ? seatOf(s.seatC[n - 1], s.pts[n - 1].pos, 0.95) : 0)); s.bead.scale.set(r, r * 1.08, r); }
}
function maybeDrips(s, step, color) {
const side = s.pts.filter(at => at.n.y > 0.05 && at.n.y < 0.9); if (!side.length) return;
for (let k = 0, m = Math.random() < 0.6 ? 1 : 0; k < m; k++) {
const at = side[Math.floor(Math.random() * side.length)], d = stroke(color, step);
d.drip = { len: rnd(0.05, 0.12) * DS, done: 0, spd: rnd(0.1, 0.16), r: s.rad[0] * 0.58 }; strokeAdd(d, at, d.drip.r);
}
}
const down = new THREE.Vector3(), nx = new THREE.Vector3();
function growDrip(s, dt) {
const d = s.drip; if (d.done >= d.len) return;
const step = Math.min(d.len - d.done, d.spd * dt); d.acc = (d.acc || 0) + step; d.done += step;
if (d.acc < 0.016 && d.done < d.len) return; d.acc = 0;
const last = s.pts[s.pts.length - 1]; down.set(0, -1, 0).addScaledVector(last.n, last.n.y).normalize();
if (down.lengthSq() < 0.5 || last.n.y < -0.2) { d.done = d.len; return; }
strokeAdd(s, surfaceFrom(nx.copy(last.pos).addScaledVector(down, 0.016)), d.r * rnd(0.9, 1.05));
}
function undo() {
const s = history.pop(); if (!s) return false;
s.undone = true; host.onChange(); SFX.undo();
for (const it of s.items) { it.state = 'undo'; it.t = 0; it.off0 = it.off; it.obj.traverse(m => { if (m.isMesh) { m.material = Array.isArray(m.material) ? m.material.map(x => x.clone()) : m.material.clone(); [].concat(m.material).forEach(x => { x.transparent = true; }); m.castShadow = false; } }); }
for (const p of s.sprinkles) p.undoT = 0;
for (const d of s.dots) d.undoT = 0;
for (const st of s.strokes) { st.undoT = 0; st.mat.transparent = true; if (st.drip) st.drip.done = st.drip.len; }
for (const t of s.tsprinkles || []) t.undoT = 0;
tsprDirty = true; dirty = true; return true;
}
function dropStroke(s) { s.mesh.removeFromParent(); s.bead.removeFromParent(); s.geo.dispose(); s.mat.dispose(); s.bead.geometry.dispose(); }
function clear() {
for (const st of history) st.undone = true; if (open) open.undone = true;
for (const it of items) { it.obj.removeFromParent(); if (it.conf) it.conf.geo.dispose(); } items.length = 0; spr.length = 0; dots.length = 0; history.length = 0; open = null; growing = 0;
for (const s of strokes) dropStroke(s); strokes.length = 0;
for (const it of gone.items) { it.obj.removeFromParent(); if (it.conf) it.conf.geo.dispose(); }
for (const c of gone.copies) dropStroke(c);
for (const k in gone) gone[k].length = 0;
tspr.length = 0; tsprIM.count = 0;
sprColorsDirty = true; dirty = true; host.onChange();
}
let nextSquelch = 0, nextSmear = 0, squeezedDots = false;
function squeeze(p, depth, dt, R = 0.5) {
if (depth < 0.04) return;
const now = clock();
for (const it of items) {
if (it.state === 'undo' || it.kind === 'juice') continue;
const d = it.at.pos.distanceTo(p); if (d > R) continue;
const w = (1 - d / R) * depth * dt;
if (it.kind === 'cream') { const was = it.flat; it.flat = Math.min(0.85, it.flat + w * 7); if (it.flat - was > 0.002 && now > nextSquelch) { SFX.squelch(); nextSquelch = now + 260; } }
else if (it.kind === 'berry') {
if (!it.burst) { it.squash = Math.min(0.5, it.squash + w * 9); if (it.squash >= 0.5 && depth > 0.07) burstBerry(it); }
else it.squash = Math.min(0.68, it.squash + w * 2);
} else if (it.kind === 'mint') it.sink = Math.min(0.75, it.sink + w * (depth > 0.25 ? 3 : 0.8));
}
for (const s of spr) { if (s.undoT >= 0) continue; const d = s.at.pos.distanceTo(p); if (d > R) continue; s.sink = Math.min(0.8, s.sink + (1 - d / R) * depth * dt * (depth > 0.25 ? 3.5 : 1)); }
for (const dd of dots) { if (dd.undoT >= 0) continue; const d = dd.at.pos.distanceTo(p); if (d > R * 0.8) continue; dd.k *= Math.exp(-(1 - d / (R * 0.8)) * depth * dt * 9); squeezedDots = true; }
for (const st of strokes) { if (st.undoT >= 0) continue; for (let i = 0; i < st.pts.length; i++) { const d = st.pts[i].pos.distanceTo(p); if (d > R) continue; if (!st.flat) st.flat = new Float32Array(SMAX); const f = st.flat[i]; st.flat[i] = Math.min(0.8, f + (1 - d / R) * depth * dt * 5); if (st.flat[i] !== f) st.dirty = true; } }
}
function burstBerry(it) {
it.burst = true; SFX.burstBerry();
const j = new THREE.Mesh(juiceGeo, juiceMat); const g = new THREE.Group(); g.add(j); g.userData = { lift: 0.0015, kind: 'juice' };
const sp = place(g, it.at, { scale: rnd(0.9, 1.3), step: null, pop: true }); sp.q0.multiply(tq.setFromAxisAngle(UPV, Math.random() * TAU));
const owner = history.find(h => h.items.includes(it)); if (owner) owner.items.push(sp);
it.obj.traverse(m => { if (m.isMesh && m.material === DMAT.cherry) m.material = DMAT.cherryOpen; });
}
const sm = new THREE.Vector3();
function smear(p, delta, R = 0.45) {
const len = delta.length(); if (len < 1e-4) return;
let any = false;
for (const it of items) {
if (it.state === 'undo' || it.kind !== 'cream' || it.flat < 0.15) continue;
const d = it.at.pos.distanceTo(p); if (d > R) continue; const w = 1 - d / R;
it.at = surfaceFrom(sm.copy(it.at.pos).addScaledVector(delta, w * 0.7)); it.fd = fallDir(it.at.n); it.flat = Math.min(0.9, it.flat + w * len * 2); any = true;
}
for (const st of strokes) {
if (st.undoT >= 0) continue;
for (let i = 0; i < st.pts.length; i++) { const d = st.pts[i].pos.distanceTo(p); if (d > R) continue; st.pts[i] = surfaceFrom(sm.copy(st.pts[i].pos).addScaledVector(delta, (1 - d / R) * 0.6)); st.dirty = true; any = true; }
}
for (const s of spr) { if (s.undoT >= 0) continue; const d = s.at.pos.distanceTo(p); if (d > R * 0.8) continue; s.at = surfaceFrom(sm.copy(s.at.pos).addScaledVector(delta, (1 - d / (R * 0.8)) * 0.5)); }
if (any && clock() > nextSmear) { SFX.smear(); nextSmear = clock() + 220; }
}
const sM = new THREE.Matrix4(), sS = new THREE.Vector3(), sQ = new THREE.Quaternion();
let pdt = 1 / 30;
function update(dt, deforming) {
pdt = Math.max(1e-3, Math.min(0.05, dt || 1 / 30));
for (let k = items.length - 1; k >= 0; k--) {
const it = items[k];
if (it.pop < 1) it.pop = Math.min(1, it.pop + dt / 0.2);
if (it.land < 1) it.land = Math.min(1, it.land + dt / 0.16);
if (it.settle != null && it.settle < 1) it.settle = Math.min(1, it.settle + dt / 0.3);
if (it.state === 'fall') {
it.vOff -= 11 * dt; it.off += it.vOff * dt;
if (it.off <= 0) {
if (!it.landed) { it.landed = true; it.land = 0; if (it.sound && SFX[it.sound]) SFX[it.sound](it); it.settle = 0; host.onLand(it); }
if (it.vOff < -1.1 && !it.bounced) { it.bounced = true; it.vOff = -it.vOff * 0.22; it.off = 0; } else { it.off = 0; it.state = 'rest'; }
}
} else if (it.state === 'undo') {
it.t += dt; const f = Math.min(1, it.t / 0.2);
it.off = it.off0 + 0.22 * f * (2 - f);
it.obj.traverse(m => { if (m.isMesh) [].concat(m.material).forEach(x => { x.opacity = 1 - f; }); });
if (f >= 1) { it.obj.removeFromParent(); it.obj.traverse(m => { if (m.isMesh) [].concat(m.material).forEach(x => { if (x !== juiceMat) x.dispose(); }); }); if (it.conf) it.conf.geo.dispose(); items.splice(k, 1); continue; }
}
position(it, deforming || dirty);
}
let moving = dirty || deforming, removed = false;
for (const s of spr) if (s.off > 0 || s.undoT >= 0) { moving = true; break; }
if (moving) {
for (let i = 0; i < spr.length; i++) {
const s = spr[i];
if (s.undoT >= 0) { s.undoT += dt; s.off += 1.2 * dt; s.k = Math.max(0, 1 - s.undoT / 0.2); if (s.undoT >= 0.2) removed = true; }
else if (s.off > 0) { s.vOff -= 11 * dt; s.off = Math.max(0, s.off + s.vOff * dt); }
const kk = Math.max(1e-3, s.k * DS), fy = 1 - 0.6 * s.sink;
anchorPos(s.at, seatOf(s.seatC, s.at.pos, 0.97) + 0.0118 * kk * fy, tp, tn).addScaledVector(s.fd, s.off);
sQ.setFromUnitVectors(s.at.n, tn).multiply(s.q);
sM.compose(tp, sQ, sS.set(kk * (1 + 0.2 * s.sink), kk * fy, kk * (1 + 0.2 * s.sink))); sprIM.setMatrixAt(i, sM);
}
if (removed) { for (let i = spr.length - 1; i >= 0; i--) if (spr[i].undoT >= 0.2) spr.splice(i, 1); sprColorsDirty = true; }
if (sprColorsDirty) { for (let i = 0; i < spr.length; i++) sprIM.setColorAt(i, spr[i].col); if (sprIM.instanceColor) sprIM.instanceColor.needsUpdate = true; sprColorsDirty = false; }
sprIM.count = spr.length; sprIM.instanceMatrix.needsUpdate = true;
}
let tm = tsprDirty;
if (!tm) for (const s of tspr) if (!s.rest || s.undoT >= 0) { tm = true; break; }
if (tm) {
const yRest = FLOOR + 0.0095 * DS; let out = false;
for (let i = 0; i < tspr.length; i++) {
const s = tspr[i]; let k = DS;
if (s.undoT >= 0) { s.undoT += dt; s.off += 1.2 * dt; k = DS * Math.max(1e-3, 1 - s.undoT / 0.2); if (s.undoT >= 0.2) out = true; }
else if (s.v) {
s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt); s.q.multiply(tq.setFromEuler(tE.set(s.spin.x * dt, s.spin.y * dt, s.spin.z * dt))); keepOutOfToy(s);
if (s.p.y <= yRest) { s.p.y = yRest; s.v = null; s.rest = true; s.q.setFromAxisAngle(UPV, Math.random() * TAU); }
} else if (s.off > 0) { s.vOff -= 11 * dt; s.off = Math.max(0, s.off + s.vOff * dt); if (s.off <= 0) s.rest = true; }
tp.copy(s.p); tp.y += s.off; sM.compose(tp, s.q, sS.setScalar(k)); tsprIM.setMatrixAt(i, sM);
}
if (out) { for (let i = tspr.length - 1; i >= 0; i--) if (tspr[i].undoT >= 0.2) tspr.splice(i, 1); tsprCol = true; }
if (tsprCol) { for (let i = 0; i < tspr.length; i++) tsprIM.setColorAt(i, tspr[i].col); if (tsprIM.instanceColor) tsprIM.instanceColor.needsUpdate = true; tsprCol = false; }
tsprIM.count = tspr.length; tsprIM.instanceMatrix.needsUpdate = true; tsprDirty = false;
}
let dm = dirty || deforming || growing > 0 || squeezedDots; squeezedDots = false; for (const d of dots) if (d.undoT >= 0) { dm = true; break; }
if (dm) {
let gone = false; growing = 0;
for (let i = 0; i < dots.length; i++) {
const d = dots[i]; if (d.undoT >= 0) { d.undoT += dt; d.k = Math.max(0, d.k - dt / 0.2); if (d.undoT >= 0.2) gone = true; }
else if (d.grow) { d.k = Math.min(1, d.k + dt / 0.14); if (d.k >= 1) d.grow = false; else growing++; }
anchorPos(d.at, 0.0045 + seatOf(d.seatC, d.at.pos, 1), tp, tn); sQ.setFromUnitVectors(d.at.n, tn).multiply(d.q); sM.compose(tp, sQ, sS.setScalar(Math.max(1e-4, d.s * d.k))); dotIM.setMatrixAt(i, sM);
}
if (gone) { for (let i = dots.length - 1; i >= 0; i--) if (dots[i].undoT >= 0.2) dots.splice(i, 1); dirty = true; }
dotIM.count = dots.length; dotIM.instanceMatrix.needsUpdate = true;
}
for (let k = strokes.length - 1; k >= 0; k--) {
const s = strokes[k];
if (s.drip && s.undoT < 0) growDrip(s, dt);
if (s.undoT >= 0) { s.undoT += dt; s.mat.opacity = Math.max(0, 1 - s.undoT / 0.2); if (s.undoT >= 0.2) { dropStroke(s); strokes.splice(k, 1); continue; } }
if (s.dirty || deforming) build(s);
}
if (!removed) dirty = false;
}
function unsqueeze() {
for (const it of gone.items) { host.parent.add(it.obj); it.obj.position.set(0, 0, 0); it.obj.quaternion.identity(); it.obj.scale.set(1, 1, 1); it.ns = null; it.clr = 0; it.cdirty = true; items.push(it); }
for (const s of gone.spr) spr.push(s);
for (const t of gone.tspr) { const i = tspr.indexOf(t); if (i >= 0) tspr.splice(i, 1); }
for (const st of gone.strokes) { st.cut = null; st.dirty = true; }
for (const c of gone.copies) dropStroke(c);
for (const k in gone) gone[k].length = 0;
sprColorsDirty = true; tsprCol = true; tsprDirty = true;
for (let k = items.length - 1; k >= 0; k--) {
const it = items[k];
if (it.kind === 'juice') { it.obj.removeFromParent(); items.splice(k, 1); for (const h of history) { const i = h.items.indexOf(it); if (i >= 0) h.items.splice(i, 1); } continue; }
it.flat = it.squash = it.sink = 0;
if (it.burst) { it.burst = false; it.obj.traverse(m => { if (m.isMesh && m.material === DMAT.cherryOpen) m.material = DMAT.cherry; }); }
}
for (const sp of spr) sp.sink = 0;
for (const d of dots) if (d.undoT < 0) d.k = 1;
for (const st of strokes) { st.flat = null; st.dirty = true; }
dirty = true;
}
return { begin, commit, place, sprinkle, dust, addDot, stroke, strokeAdd, maybeDrips, undo, clear, update, squeeze, smear, unsqueeze, items, history, strokes, creamUnder, tableSprinkle, detach, record, restore,
get boardSprinkles() { return tspr.filter(s => s.undoT < 0).length; }, get fallenOff() { return gone.items.length + gone.spr.length + gone.copies.length; },
get canUndo() { return history.length > 0; }, get sprinkleCount() { return spr.length; }, get dotCount() { return dots.length; }, get open() { return open; },
get sinkMax() { let m = 0; for (const s of spr) m = Math.max(m, s.sink); for (const it of items) m = Math.max(m, it.sink); return +m.toFixed(2); } };
}

function woodDisc() {
const c = newCanvas(512, 512), x = c.getContext('2d');
x.fillStyle = '#6a4021'; x.fillRect(0, 0, 512, 512);
for (let i = 0; i < 240; i++) {
const y0 = Math.random() * 512, amp = rnd(2, 9), f = rnd(0.004, 0.012), ph = Math.random() * 6;
x.strokeStyle = Math.random() < 0.55 ? `rgba(52,28,12,${rnd(0.15, 0.35)})` : `rgba(150,100,58,${rnd(0.1, 0.22)})`; x.lineWidth = rnd(0.6, 2.6);
x.beginPath(); for (let px = 0; px <= 512; px += 8) { const y = y0 + Math.sin(px * f + ph) * amp; px ? x.lineTo(px, y) : x.moveTo(px, y); } x.stroke();
}
for (let k = 0; k < 3; k++) { const kx = rnd(80, 430), ky = rnd(80, 430); for (let r = 14; r > 2; r -= 3) { x.strokeStyle = 'rgba(45,24,10,.35)'; x.lineWidth = 1.4; x.beginPath(); x.ellipse(kx, ky, r * 1.8, r, 0, 0, TAU); x.stroke(); } }
const g = x.createRadialGradient(256, 256, 170, 256, 256, 256); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(30,16,6,.35)'); x.fillStyle = g; x.fillRect(0, 0, 512, 512);
const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
return { face: new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.35 }), side: new THREE.MeshPhysicalMaterial({ color: 0x4e2e16, roughness: 0.55, clearcoat: 0.3 }) };
}
const axisY = () => innerHeight / 2 - (camera.view && camera.view.enabled ? camera.view.offsetY : 0);
const barClip = new THREE.Plane(); let barBottom = 56;
function updateBarClip() {
camera.updateMatrixWorld();
const k = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / innerHeight, yc = axisY() * k;
const n = new THREE.Vector3(0, -1, -yc).normalize().transformDirection(camera.matrixWorld), eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
barClip.set(n, -n.dot(eye));
}
const WHEEL_D = 3.2, HANG_D = 2.95, HOOK_PX = 36;
const pxAt = d => 2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / innerHeight;
function hookGeometry() {
const P = [[-6.5, -5.5], [-8.5, 0], [-6, 6], [0, 8.5], [6, 6], [8.5, 0], [6.5, -6], [2.5, -14], [-3.5, -22], [-6, -28], [-5, -33], [0, -36], [5, -34], [6.5, -30]];
return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map(([x, y]) => new THREE.Vector3(x, y, 0))), 90, 1.7, 6, false);
}
const glowTex = (() => { const c = newCanvas(64, 64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,251,240,.95)'); g.addColorStop(0.45, 'rgba(255,246,228,.4)'); g.addColorStop(1, 'rgba(255,246,228,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
function ownMaterials(o) {
const seen = new Map();
o.traverse(m => { if (!m.material) return; const swap = x => { if (!seen.has(x)) { const c = x.clone(); c.userData.base = c.color ? c.color.clone() : null; seen.set(x, c); } return seen.get(x); }; m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material); });
if (o.userData.tint && seen.has(o.userData.tint)) o.userData.tint = seen.get(o.userData.tint);
return [...seen.values()];
}
function createToolWheel(tools, cb) {
const root = new THREE.Group(); camera.add(root);
const spin = new THREE.Group(); root.add(spin);
const wood = woodDisc();
const disc = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 200, 1), [wood.side, wood.face, wood.side]); disc.rotation.x = Math.PI / 2; spin.add(disc);
const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.01, 12, 320), DMAT.brass); root.add(ring); let ringR = 0;
const studs = []; for (let k = 0; k < 72; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), DMAT.brass); m.userData.a = k / 72 * TAU; spin.add(m); studs.push(m); }
const hookGeo = hookGeometry(), hookMat = new THREE.MeshPhysicalMaterial({ color: 0xbfc4ca, metalness: 1, roughness: 0.22 });
const slots = tools.map((t, i) => {
const hang = new THREE.Group(); camera.add(hang);
const hook = new THREE.Mesh(hookGeo, hookMat); hang.add(hook);
const holder = new THREE.Group(); hang.add(holder);
const tilt = new THREE.Group(); tilt.rotation.x = t.tilt ?? 0.25; holder.add(tilt);
const model = t.make(); model.userData.onRail = true;
const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3());
const mats = ownMaterials(model); t.instances.push(model);
const fit = 1 / Math.max(size.x, size.y, size.z);
addCord(model, 1 / fit);
const Hc = model.userData.cordHook || new THREE.Vector3(0, model.userData.top || box.max.y, 0);
model.position.copy(Hc).negate(); model.rotation.y = t.yaw || 0; tilt.add(model);
return { t, i, hang, hook, holder, model, mats, fit, Hc, cordF: (Hc.y - (model.userData.top || box.max.y)) * fit, wF: size.x * fit, hF: size.y * fit, swing: 0, swingV: 0, vis: 1, x: 0, y: 0, dim: -1 };
});
const n = tools.length;
let W = 1, H = 1, R = 600, stripY = 96, itemPx = 100, slotPx = 108, SLOT = 0.18, th = 0.05, pxW = 0.01, lift = 0;
function layout(w, h, top) {
W = w; H = h; pxW = pxAt(WHEEL_D);
R = Math.max(w * 1.35, 470, (w / 2) ** 2 / 60);
const rise = R - Math.sqrt(R * R - (w / 2) ** 2);
stripY = top + rise + 20;
itemPx = clamp(Math.min(w * 0.265, h * 0.2), 70, 126); slotPx = clamp(Math.min(w * 0.275, h * 0.225), 84, 140); SLOT = slotPx / R;
th = 18 * pxW;
if (Math.abs(ringR - R) > 1) { ringR = R; ring.geometry.dispose(); ring.geometry = new THREE.TorusGeometry(1, 5.5 / R, 12, 320); }
}
const mod = a => ((Math.round(a) % n) + n) % n;
const wrapD = d => { d = ((d % n) + n) % n; return d > n / 2 ? d - n : d; };
let pos = 0, vel = 0, target = 0, coasting = false, drag = null, lastTick = 0, active = 0, shown = 0, shownTarget = 0;
const FR = 3.2, VMIN = 1.6, K = 70, C = 11;
function toolTop(i) { const a = wrapD(i - pos) * SLOT; return [W / 2 + R * Math.sin(a), stripY - R + R * Math.cos(a) - lift + HOOK_PX]; }
const zoneBottom = () => stripY + HOOK_PX + itemPx * 1.15 + 10;
function slotAt(x, y) {
const ab = cb.activeBox && cb.activeBox(); if (ab && x >= ab.x0 && x <= ab.x1 && y >= ab.y0 && y <= ab.y1) return { i: active, rig: true };
let best = null, bd = Infinity;
for (const s of slots) {
if (s.vis < 0.5 || cb.isAway(s.i)) continue;
const [hx, hy] = toolTop(s.i), sz = itemPx * (s.t.size || 1), hw = Math.max(30, s.wF * sz / 2 + 8);
if (x < hx - hw || x > hx + hw || y < hy - HOOK_PX - 10 || y > hy + (s.hF + s.cordF) * sz + 10) continue;
const d = Math.abs(x - hx); if (d < bd) { bd = d; best = { i: s.i, rig: false }; }
}
return best;
}
function hits(x, y) { return shown > 0.9 && y < zoneBottom(); }
function select(to, v = 0) { target = to; vel = v; coasting = false; const a = mod(to); if (a !== active) { active = a; cb.onSelect(a); } }
function goTo(i) { select(target + wrapD(i - mod(target)), vel); }
function down(e) {
if (!hits(e.clientX, e.clientY)) return false;
drag = { x0: e.clientX, y0: e.clientY, p0: pos, id: e.pointerId, kind: null, hit: slotAt(e.clientX, e.clientY), samples: [[clock(), e.clientX]] };
if (coasting || Math.abs(vel) > 0.5) { coasting = false; vel = 0; drag.p0 = pos; }
return true;
}
function move(e) {
if (!drag || drag.id !== e.pointerId) return false;
const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
if (!drag.kind) {
if (Math.hypot(dx, dy) < 8) return true;
drag.kind = drag.hit && dy > 0 && dy > Math.abs(dx) * 0.8 ? 'tool' : 'spin';
if (drag.kind === 'tool') cb.onToolDrag(drag.hit.i, e, 'start');
}
if (drag.kind === 'spin') { pos = drag.p0 - dx / slotPx; vel = 0; drag.samples.push([clock(), e.clientX]); if (drag.samples.length > 8) drag.samples.shift(); }
else cb.onToolDrag(drag.hit.i, e, 'move');
return true;
}
function up(e) {
if (!drag || drag.id !== e.pointerId) return false;
const d = drag; drag = null;
if (d.kind === 'tool') { cb.onToolDrag(d.hit.i, e, e.type === 'pointerup' ? 'up' : 'cancel'); return true; }
if (!d.kind) {
if (d.hit && d.hit.rig) cb.onTapActive();
else if (d.hit) { goTo(d.hit.i); cb.onPick(d.hit.i); }
else select(Math.round(pos));
return true;
}
d.samples.push([clock(), e.clientX]);
const s = d.samples, b = s[s.length - 1]; let a = s[0]; for (const q of s) if (b[0] - q[0] <= 110) { a = q; break; }
const v = clamp(b[0] - a[0] > 5 ? -(b[1] - a[1]) / ((b[0] - a[0]) / 1000) / slotPx : 0, -30, 30);
if (Math.abs(v) < VMIN) select(Math.round(pos), v);
else { select(Math.round(pos + (v - Math.sign(v) * VMIN) / FR), v); coasting = true; }
return true;
}
function kick(v) { vel += v; }
const swayOf = (i, t) => Math.sin(t * 0.7 + i * 1.7) * 0.12;
function frame(dt, t) {
if (!(drag && drag.kind === 'spin')) {
let rem = dt;
while (rem > 1e-6) {
const h = Math.min(rem, 1 / 120); rem -= h;
if (coasting) { vel *= Math.exp(-FR * h); pos += vel * h; if (Math.abs(vel) < VMIN || (target - pos) * vel < 0) coasting = false; }
else { vel += (K * (target - pos) - C * vel) * h; pos += vel * h; }
}
if (!coasting && Math.abs(target - pos) < 2e-4 && Math.abs(vel) < 2e-3) { pos = target; vel = 0; }
} else { const s = drag.samples; vel = s.length > 1 ? -(s[s.length - 1][1] - s[0][1]) / Math.max(0.016, (s[s.length - 1][0] - s[0][0]) / 1000) / slotPx : 0; }
const r = Math.round(pos); if (r !== lastTick) { lastTick = r; if (shown > 0.5) SFX.tick(); }
shown += (shownTarget - shown) * Math.min(1, 7 * dt);
lift = (1 - shown) * (stripY + itemPx + 140);
root.position.set(0, lift * pxW, -WHEEL_D);
root.visible = shown > 0.01;
for (const s of slots) s.hang.visible = root.visible;
if (!root.visible) return;
const cyPx = stripY - R, cy = axisY(), pH = pxAt(HANG_D);
spin.position.y = ring.position.y = (cy - cyPx) * pxW;
disc.scale.set(R * pxW, th, R * pxW); disc.position.z = -th / 2;
ring.scale.setScalar(R * pxW); ring.position.z = 6 * pxW;
for (const m of studs) { m.position.set(Math.sin(m.userData.a) * (R - 14) * pxW, -Math.cos(m.userData.a) * (R - 14) * pxW, 0.002); m.scale.setScalar(2.2 * pxW); }
spin.rotation.z = -pos * SLOT;
for (const s of slots) {
const d = wrapD(s.i - pos), a = d * SLOT, hx = W / 2 + R * Math.sin(a), hy = stripY - R + R * Math.cos(a) - lift;
s.vis = 1 - smooth(2.05, 2.5, Math.abs(d)); s.x = hx; s.y = hy;
const want = clamp(vel * 0.05, -0.32, 0.32);
s.swingV += (60 * (want - s.swing) - 5.5 * s.swingV) * dt; s.swing += s.swingV * dt;
s.hang.position.set((hx - W / 2) * pH, (cy - hy) * pH, -HANG_D); s.hang.rotation.z = s.swing;
s.hang.scale.setScalar(Math.max(1e-3, s.vis)); s.hook.scale.setScalar(pH);
const away = cb.isAway(s.i);
s.model.visible = !away;
s.holder.position.set(0, -HOOK_PX * pH, 0); s.holder.scale.setScalar(Math.max(1e-3, itemPx * (s.t.size || 1) * pH * s.fit));
s.model.rotation.y = (s.t.yaw || 0) + swayOf(s.i, t); s.model.position.copy(s.Hc).applyAxisAngle(UPV, s.model.rotation.y).negate();
const dim = s.i === active ? 1 : 0.78;
if (dim !== s.dim) { s.dim = dim; for (const m of s.mats) if (m.userData.base) m.color.copy(m.userData.base).multiplyScalar(dim); }
}
}
return { root, slots, layout, down, move, up, frame, select, goTo, kick, toolTop, zoneBottom, hits, swayOf, offsetOf: i => wrapD(i - pos),
init(i) { pos = target = lastTick = i; active = i; }, redim() { for (const s of slots) s.dim = -1; },
show(v) { shownTarget = v ? 1 : 0; if (!v) drag = null; },
get active() { return active; }, get pos() { return pos; }, get vel() { return vel; }, get target() { return target; }, get shown() { return shown; }, get stripY() { return stripY; }, get itemPx() { return itemPx; }, get dragging() { return !!drag; } };
}

function createRig(tool, i) {
const pivot = new THREE.Group(), tilt = new THREE.Group(), obj = tool.make(); tool.instances.push(obj);
const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3()), fit = 1 / Math.max(size.x, size.y, size.z);
tilt.rotation.x = tool.tilt ?? 0.25; pivot.add(tilt); tilt.add(obj); pivot.visible = false; camera.add(pivot);
addCord(obj, 1 / fit, clamp((105 * (tool.size || 1)) / (150 * (tool.act || 1) * 0.85), 0.35, 1)); const hookPt = obj.userData.cordHook ? obj.userData.cordHook.clone() : new THREE.Vector3(0, obj.userData.top || box.max.y, 0);
const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, opacity: 0 })); glow.visible = false; camera.add(glow);
return { tool, i, pivot, tilt, obj, glow, top: obj.userData.top || box.max.y, fit, wF: size.x * fit, hF: size.y * fit, s: 1, drop: 0, sx: (innerWidth - SIDE.p) / 2, sy: 0, lean: 0,
mode: 'rest', t: 0, TT: 0.1, job: null, queue: [], from: [0, 0], shakeX: 0, shakeY: 0, pulse: 0, idleT: 0, fx: 0, fy: 0, toolPx: 100, boxW: 40, snap: 0,
hookPt, mOff: [0, -(hookPt.y - (obj.userData.top || box.max.y)) * 100 * fit], hooked: 1, work: 0, restSy: 0 };
}
const easeBack = t => { const c1 = 1.3, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; };
const easeIO = t => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
const easeOut = t => 1 - (1 - t) ** 3;

const SPRINKLE_PALETTE = ['#d8457a', '#e0b020', '#3d7fd0', '#4fa860', '#f2efe8', '#e0702a', '#9a5cc8'];
const TOOLS = [
{ id: 'sauce',  kind: 'sauce',  name: 'Sauce',     verb: 'drag to drizzle',         size: 0.84, act: 1,    yaw: 0.5,  hover: 0.42, preset: SAUCES.chocolate, make() { return makeBottle(this.preset); } },
{ id: 'cream',  kind: 'pipe',   name: 'Cream',     verb: 'tap or drag to pipe',     size: 1,    act: 1,    yaw: 0,    hover: 0.04, make: makePipingBag },
{ id: 'berry',  kind: 'drop',   name: 'Berries',   verb: 'tap to place',            size: 0.92, act: 1,    yaw: 0,    hover: 0.22, make: makeTongs, cycle: ['cherry', 'strawberry', 'blueberry', 'raspberry'], next: 0 },
{ id: 'mint',   kind: 'drop',   name: 'Mint',      verb: 'tap to place',            size: 0.86, act: 0.95, yaw: 0,    hover: 0.2,  make: makeTweezers, cycle: ['mint'], next: 0 },
{ id: 'shaker', kind: 'shaker', name: 'Sprinkles', verb: 'tap or drag to sprinkle', size: 0.6,  act: 0.8,  yaw: 0.3,  hover: 0.78, palette: SPRINKLE_PALETTE, make() { return makeShaker(this.palette); } },
{ id: 'sifter', kind: 'sifter', name: 'Sugar',     verb: 'tap to dust',             size: 1.05, act: 2.05, yaw: -0.3, rigYaw: -0.55, tilt: 0.38, hover: 1.15, make: makeSifter },
];
for (const t of TOOLS) t.instances = [];

const undoBtn = document.getElementById('undo');
const decor = createDecorator({ parent: decoG, table: group, onLand: it => landPop(it.at), onDetach: (obj, pos, vel) => dropWithChip(obj, pos, vel), onChange: () => { if (undoBtn) undoBtn.disabled = !decor.canUndo; } });
if (undoBtn) undoBtn.addEventListener('click', e => { e.stopPropagation(); initAudio(); if (step === DEC) decor.undo(); });

const slotRail = id => id === 'mint' ? 0.6 : 0.58;
function refreshTongs(tl) {
const kind = tl.cycle[tl.next % tl.cycle.length];
for (const inst of tl.instances) {
const slot = inst.userData.slot; if (!slot) continue; slot.clear();
const f = TOPPINGS[kind](); f.position.y = -(f.userData.lift || 0) * 0.3; if (kind === 'mint') { f.rotation.x = 1.1; f.position.y = -0.03; }
slot.add(f); if (inst.userData.onRail) slot.scale.setScalar(slotRail(tl.id));
f.traverse(m => { if (m.material) [].concat(m.material).forEach(x => { x.clippingPlanes = [barClip]; }); });
}
}
function setSaucePreset(p) {
const t = TOOLS.find(x => x.kind === 'sauce'); t.preset = p;
for (const inst of t.instances) { const tn = inst.userData.tint; if (tn) { tn.color.set(p.color); if (tn.userData.base) tn.userData.base.set(p.color); } }
stream.material.color.set(p.color); if (typeof wheel !== 'undefined') wheel.redim();
}

const rigs = TOOLS.map(createRig);
const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.015, 1, 10, 1, true).translate(0, -0.5, 0), new THREE.MeshPhysicalMaterial({ color: SAUCES.chocolate.color, roughness: 0.18, clearcoat: 1 }));
stream.visible = false; scene.add(stream);
const SNOW_N = 1600, snowPos = new Float32Array(SNOW_N * 3), snowV = new Float32Array(SNOW_N), snowLand = new Float32Array(SNOW_N), snowH = new Float32Array(SNOW_N), snowPh = new Float32Array(SNOW_N), snowAmp = new Float32Array(SNOW_N), snowX = new Float32Array(SNOW_N * 2);
const snowAt = new Array(SNOW_N), snowStep = new Array(SNOW_N);
for (let i = 0; i < SNOW_N; i++) snowPos[i * 3 + 1] = -99;
const sugarSnowGeo = new THREE.BufferGeometry(); sugarSnowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const dotTex = (() => { const c = newCanvas(32, 32), x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(0.5, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
const snowPts = new THREE.Points(sugarSnowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.085, map: dotTex, transparent: true, opacity: 1, depthWrite: false, toneMapped: false }));
snowPts.frustumCulled = false; scene.add(snowPts);
let snowNext = 0, snowLive = 0;
const wheel = createToolWheel(TOOLS, {
onSelect: i => onTool(i), onPick: i => onPicked(i), onToolDrag: (i, e, ph) => toolDrag(i, e, ph), onTapActive: () => { const r = activeRig(); r.pulse = 1; },
isAway: i => rigs[i].drop > 0.001 || rigs[i].mode !== 'rest', activeBox: () => rigBox(activeRig()),
});
{
const mats = new Set(); for (const o of [wheel.root, ...wheel.slots.map(s => s.hang), ...rigs.map(r => r.pivot), ...rigs.map(r => r.glow)]) o.traverse(m => { if (m.material) [].concat(m.material).forEach(x => mats.add(x)); });
for (const m of mats) m.clippingPlanes = [barClip];
}
let tool = TOOLS[1];
wheel.init(1);
refreshTongs(TOOLS.find(t => t.id === 'mint')); refreshTongs(TOOLS.find(t => t.id === 'berry'));

const sv = new THREE.Vector3(), hv = new THREE.Vector3(), tv3 = new THREE.Vector3(), tL = new THREE.Vector3(), pV = new THREE.Vector3();
function screenOf(world) { sv.copy(world).project(camera); return [(sv.x + 1) / 2 * innerWidth, (1 - sv.y) / 2 * innerHeight]; }
const worldOf = (at, extra, out) => ball.localToWorld(anchorPos(at, extra, out));
let dTop = 9, hk = 1;
function heightFor(at, sy, lift = 0) {
const w = worldOf(at, lift, new THREE.Vector3()), fd = new THREE.Vector3().addVectors(at.n, UPV).normalize().transformDirection(ball.matrixWorld); let lo = 0, hi = 6;
for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (screenOf(hv.copy(w).addScaledVector(fd, m))[1] > sy) lo = m; else hi = m; }
return (lo + hi) / 2;
}
function heightUp(w, sy) {
let lo = 0, hi = 8; for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2; if (screenOf(hv.copy(w).addScaledVector(UPV, m))[1] > sy) lo = m; else hi = m; }
return (lo + hi) / 2;
}
function snowBurst(at, sy, count, spread, step) {
const ta = new THREE.Vector3(), tb = new THREE.Vector3(); tangents(at.n, ta, tb);
const h = heightUp(worldOf(at, 0, tL), sy);
for (let k = 0; k < count; k++) {
const i = snowNext++ % SNOW_N, spot = surfaceFrom(at.pos.clone().addScaledVector(ta, gauss() * spread).addScaledVector(tb, gauss() * spread)), w = worldOf(spot, 0.004, tL);
const hh = h * rnd(0.85, 1.05);
snowX[i * 2] = w.x; snowX[i * 2 + 1] = w.z; snowPos[i * 3] = w.x; snowPos[i * 3 + 1] = w.y + hh; snowPos[i * 3 + 2] = w.z;
snowLand[i] = w.y; snowH[i] = hh; snowV[i] = hh / rnd(0.3, 0.5); snowPh[i] = Math.random() * TAU; snowAmp[i] = rnd(0.02, 0.05);
snowAt[i] = spot; snowStep[i] = step;
}
}
function updateSnow(dt, t) {
let live = 0;
for (let i = 0; i < SNOW_N; i++) {
const y = i * 3 + 1; if (snowPos[y] < -50) continue; live++;
snowPos[y] -= snowV[i] * dt;
const left = Math.max(0, (snowPos[y] - snowLand[i]) / Math.max(0.01, snowH[i]));
snowPos[i * 3] = snowX[i * 2] + Math.sin(snowPh[i] + t * 2.6) * snowAmp[i] * left; snowPos[i * 3 + 2] = snowX[i * 2 + 1] + Math.cos(snowPh[i] * 1.3 + t * 2.1) * snowAmp[i] * left;
if (snowPos[y] <= snowLand[i]) {
snowPos[y] = -99; const st = snowStep[i];
if (st && !st.undone && T) { decor.addDot(st, snowAt[i], rnd(0.006, 0.012) * DS); if (Math.random() < 0.6) decor.addDot(st, surfaceFrom(snowAt[i].pos.clone().add(rv(0.025))), rnd(0.004, 0.009) * DS); }
snowAt[i] = snowStep[i] = null;
}
}
snowLive = live; sugarSnowGeo.attributes.position.needsUpdate = true;
}

const TAP = {
sauce: {
prep(j) {
const a = -group.rotation.y, n = j.at.n; j.ax = new THREE.Vector3(1, 0, 0).applyAxisAngle(UPV, a); j.ax.addScaledVector(n, -j.ax.dot(n));
if (j.ax.lengthSq() < 1e-3) j.ax.set(0, 0, 1); j.ax.normalize(); j.az = new THREE.Vector3().crossVectors(n, j.ax).normalize();
j.c = j.at.pos.clone(); j.track = surfaceFrom(j.c.clone().addScaledVector(j.ax, -0.1 * DS));
},
start(r, j) { j.step = decor.begin('sauce'); j.stroke = decor.stroke(r.tool.preset.color, j.step); j.last = null; j.u = 0; j.rad = SAUCE_R * r.tool.preset.width; SFX.squirt(); r.pulse = 1; },
frame(r, j, dt, t) {
const D1 = 0.2, k = Math.min(1, t / D1); j.pouring = t < D1 + 0.02;
while (j.u < k) {
j.u = Math.min(k, j.u + 0.035);
const at = surfaceFrom(tL.copy(j.c).addScaledVector(j.ax, (j.u - 0.5) * 0.2 * DS).addScaledVector(j.az, Math.sin(j.u * TAU * 1.5) * 0.045 * DS));
j.track = at; decor.strokeAdd(j.stroke, at, j.rad * rnd(0.92, 1.06)); j.last = at;
}
setLoop(trickle, j.pouring ? 0.09 : 0, 0.03);
if (actx && trickle) trickle.fl.frequency.setTargetAtTime(r.tool.preset.pitch * 2.6 * rnd(0.9, 1.15), actx.currentTime, 0.03);
const body = r.obj.children[2]; if (body) body.scale.x = body.scale.z = j.pouring ? 0.92 : 1;
return t >= 0.22;
},
end(r, j) { landPop(j.at); j.pouring = false; setLoop(trickle, 0, 0.04); const body = r.obj.children[2]; if (body) body.scale.x = body.scale.z = 1; decor.maybeDrips(j.stroke, j.step, r.tool.preset.color); decor.commit(j.step); },
},
pipe: {
start(r, j) { j.step = decor.begin('cream'); j.piece = decor.place(TOPPINGS.cream(), j.at, { scale: 1, step: j.step, pop: true }); j.piece.sound = null; SFX.cream(); r.pulse = 1; landPop(j.at); },
frame(r, j, dt, t) {
j.hoverW = (0.025 + Math.min(1.1, j.piece.pop < 1 ? easeBack(j.piece.pop) : 1) * 0.17) * DS + smooth(0.14, 0.22, t) * 0.1 * hk;
const bag = r.obj.children[1]; if (bag) bag.scale.x = bag.scale.z = t < 0.16 ? 0.93 : 1;
return t >= 0.22;
},
end(r, j) { const bag = r.obj.children[1]; if (bag) bag.scale.x = bag.scale.z = 1; SFX.creamEnd(); decor.commit(j.step); },
},
drop: {
start(r, j) { j.released = false; },
frame(r, j, dt, t) {
const open = smooth(0, 0.05, t) * (1 - smooth(0.12, 0.2, t));
for (const jw of r.obj.userData.jaws || []) jw.side.rotation.z = jw.sx * jw.open * open;
if (!j.released && t >= 0.04) { j.released = true; dropOne(r, j.at); r.pulse = 1; }
return t >= 0.2;
},
end(r, j) { for (const jw of r.obj.userData.jaws || []) jw.side.rotation.z = 0; r.refill = true; r.obj.userData.slot.visible = false; },
},
shaker: {
start(r, j) { j.step = decor.begin('sprinkles'); j.burst = 0; j.ta = new THREE.Vector3(); j.tb = new THREE.Vector3(); tangents(j.at.n, j.ta, j.tb); },
frame(r, j, dt, t) {
const D2 = 0.7, env = Math.sin(Math.PI * Math.min(1, t / D2)), w = Math.sin(t / D2 * TAU * 2) * env;
r.obj.rotation.z = w * 0.16; r.shakeY = -Math.abs(w) * 5;
const marks = [0.12, 0.3, 0.48];
while (j.burst < marks.length && t >= marks[j.burst]) {
j.burst++; const h = heightFor(j.at, screenOf(r.obj.localToWorld(tv3.set(0, 0, 0)))[1]);
for (let k = 0; k < 11; k++) sprinkleNear(r, j.at, j.ta, j.tb, 0.06 * DS, h, j.step);
if (j.burst === 1) { SFX.sprinkle(); landPop(j.at); } r.pulse = 0.5;
}
return t >= D2;
},
end(r, j) { r.obj.rotation.z = 0; r.shakeY = 0; decor.commit(j.step); },
},
sifter: {
start(r, j) { j.step = decor.begin('sugar'); j.step.pending = true; j.acc = 0; SFX.sugar(); snowBurst(j.at, sifterBottomY(r), 36, 0.13 * DS * 0.55, j.step); },
frame(r, j, dt, t) {
const on = t < 1.05, w = on ? Math.sin(t * TAU * 4.2) : 0;
r.obj.rotation.z = w * 0.13; r.shakeX = w * 16 * (1 - smooth(0.9, 1.05, t));
setLoop(hiss, t < 0.72 ? 0.07 : 0, 0.06);
if (on && dt > 0) { j.acc += dt * 420; const n = Math.floor(j.acc); j.acc -= n; if (n) snowBurst(j.at, sifterBottomY(r), n, 0.13 * DS * 0.55, j.step); }
return t >= 1.1;
},
end(r, j) { setLoop(hiss, 0, 0.05); r.obj.rotation.z = 0; r.shakeX = 0; decor.commit(j.step); landPop(j.at); },
},
};
const sifterBottomY = r => screenOf(r.obj.localToWorld(tv3.set(0, 0.04, 0)))[1];
const dropRay = new THREE.Raycaster(), dropO = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);
function sprinkleNear(r, at, ta, tb, sigma, h, step) {
const sy = screenOf(r.obj.localToWorld(tv3.set(0, 0, 0)))[1], col = r.tool.palette[Math.floor(Math.random() * r.tool.palette.length)];
const x = at.pos.x + gauss() * sigma, z = at.pos.z + gauss() * sigma;
group.updateMatrixWorld(); dropO.set(x, T.info.topY + 4, z); group.localToWorld(dropO); dropRay.set(dropO, DOWN);
const hit = dropRay.intersectObject(T.aim, false)[0];
if (hit && hit.face) {
const ny = hit.face.normal.clone().transformDirection(T.aim.matrixWorld).y;
if (ny < 0.55 && Math.random() < clamp(0.45 + (0.55 - ny) * 1.2, 0, 0.93)) {
const c = group.worldToLocal(ball.localToWorld(T.info.center.clone())), hp = group.worldToLocal(hit.point.clone()), dx = hp.x - c.x, dz = hp.z - c.z, dl = Math.hypot(dx, dz) || 1, R = T.info.maxH * rnd(1.03, 1.3);
const p = new THREE.Vector3(c.x + dx / dl * R, FLOOR + 0.0095 * DS, c.z + dz / dl * R), w = group.localToWorld(p.clone());
decor.tableSprinkle(p, col, { fall: Math.max(0.05, heightUp(w, sy) * rnd(0.9, 1.1)), step });
return;
}
}
if (hit) {
const s = surfaceFrom(group.worldToLocal(hit.point.clone()));
decor.sprinkle(s, col, Math.max(0.05, heightUp(worldOf(s, 0.03, tL), sy) * rnd(0.85, 1.05)), step, true);
} else {
const p = new THREE.Vector3(x, FLOOR + 0.0095 * DS, z), w = group.localToWorld(p.clone());
decor.tableSprinkle(p, col, { fall: Math.max(0.05, heightUp(w, sy) * rnd(0.85, 1.05)), step });
}
}
function dropOne(r, at) {
const tl = r.tool, kind = tl.cycle[tl.next % tl.cycle.length]; tl.next++;
const slot = r.obj.userData.slot, sy = screenOf(slot.getWorldPosition(tv3))[1], obj = TOPPINGS[kind]();
const st = decor.begin(tl.id);
const sc = obj.userData.sound === 'berry' ? 1.25 : 1;
decor.place(obj, at, { fall: Math.max(0.05, heightFor(at, sy, (obj.userData.lift || 0) * DS * sc)), step: st, scale: sc }); decor.commit(st);
slot.visible = false; if (r.mode === 'trail') r.snap = 0.14;
}
const activeRig = () => rigs[TOOLS.indexOf(tool)];
function refillHand(r) { if (!r.refill) return; r.refill = false; refreshTongs(r.tool); if (r.obj.userData.slot) r.obj.userData.slot.visible = true; }
const readyLog = [];
function queueTap(at, r = activeRig()) {
if (!r || step !== DEC || r.queue.length >= 24) return false;
const j = { at, hover: r.tool.hover, t0: clock() }; TAP[r.tool.kind].prep?.(j); r.queue.push(j); return true;
}
function runJob(r, j) {
const k = TAP[r.tool.kind]; if (!j.started) { j.started = true; k.start(r, j); }
for (let i = 0, t = j.t || 0; i < 120; i++) { t += 1 / 60; if (k.frame(r, j, 1 / 60, t)) break; }
k.end(r, j);
}
function flushJobs(r) {
if (r.mode === 'act' && r.job) { r.job.t = r.t; runJob(r, r.job); placedOne(); }
else if (r.mode === 'go' && r.job) { runJob(r, r.job); placedOne(); }
r.job = null; for (const j of r.queue) { runJob(r, j); placedOne(); } r.queue.length = 0;
}
function abortJobs(r) { flushJobs(r); if (r.mode !== 'rest') { r.mode = 'back'; r.t = 0; r.from = [r.sx, r.sy]; } }
const activePx = () => clamp(innerHeight * 0.19, Math.min(120, innerHeight * 0.2), 170);
const restTop = () => wheel.stripY + HOOK_PX;
const decTop = () => restTop() + activePx() * 0.88 + clamp(innerHeight * 0.06, Math.min(40, innerHeight * 0.06), 64);
function startGo(r, aimAt) {
r.job = r.queue.shift(); r.mode = 'go'; r.t = 0; r.from = [r.sx, r.sy];
const a = aimAt(r.job); r.TT = clamp(Math.hypot(a[0] - r.sx, a[1] - r.sy) / 2400, 0.06, 0.13);
if (r.tool.kind === 'pipe') r.TT = clamp(Math.hypot(a[0] - r.sx, a[1] - r.sy) / 700, 0.35, 0.5);
}
const goEase = r => r.tool.kind === 'pipe' ? easeIO : easeOut;
const backTime = r => r.tool.kind === 'pipe' ? 0.45 : 0.3;
function updateRigs(dt, t) {
const p = pxAt(HANG_D), W = innerWidth - SIDE.p, cy = axisY();
camera.updateMatrixWorld(); dTop = Math.max(2, tv3.set(0, T.info.topY + coatT(), 0).applyMatrix4(group.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z * -1); hk = dTop / 7.1;
let otherDown = 0; for (const r of rigs) if (r.tool !== tool) otherDown = Math.max(otherDown, r.drop);
for (const r of rigs) {
const sel = step === DEC && r.tool === tool && wheel.shown > 0.6, held = r.mode === 'held' || r.mode === 'trail';
if (sel) { if (held || r.queue.length || (Math.abs(wheel.offsetOf(r.i)) < 1.3 && otherDown < 0.85)) r.drop = Math.min(1, r.drop + dt / 0.28); }
else r.drop = Math.max(0, r.drop - dt / 0.26);
if (!sel && r.mode !== 'rest' && r.mode !== 'back') abortJobs(r);
const e = smooth(0, 1, r.drop), [hx, hy] = wheel.toolTop(r.i);
r.work += clamp((r.mode === 'rest' || r.mode === 'back' ? 0 : 1) - r.work, -dt / 0.15, dt / 0.15);
r.hooked += clamp((r.mode === 'rest' ? 1 : 0) - r.hooked, -dt / 0.12, dt / 0.12);
if (r.obj.userData.setHooked) r.obj.userData.setHooked(r.hooked);
const home = [hx - r.mOff[0], hy - r.mOff[1]];
const sizePx = lerp(wheel.itemPx * (r.tool.size || 1), activePx() * (r.tool.act || 1) * (0.85 + 0.15 * r.work), e);
r.s = sizePx * p * r.fit; const toolPx = r.top * r.s / p * Math.cos(r.tilt.rotation.x);
r.toolPx = toolPx; r.boxW = Math.max(34, r.wF * sizePx / 2 + 10);
const visible = r.drop > 0.001 || r.mode !== 'rest';
r.pivot.visible = visible; r.glow.visible = visible && sel;
if (!visible) { r.mode = 'rest'; refillHand(r); if (!sel) { r.job = null; r.queue.length = 0; } r.sx = home[0]; r.sy = home[1]; continue; }
const slot = r.obj.userData.slot; if (slot) slot.scale.setScalar(lerp(slotRail(r.tool.id), HANG_D * DS / (dTop * r.s) * (r.tool.id === 'mint' ? 1 : 1.25), e));
const aimAt = r.tool.kind === 'sifter'
? j => { const s = screenOf(worldOf(j.track || j.at, 0, tv3)); return [s[0], hy - r.mOff[1] + 6 + 4 * Math.sin(Math.min(1, r.t / 0.25) * Math.PI / 2)]; }
: j => { const s = screenOf(worldOf(j.track || j.at, 0, tv3).addScaledVector(UPV, j.hoverW ?? j.hover * hk)); return [s[0], s[1] - toolPx]; };
const x0 = r.sx, y0 = r.sy, follow = (x, y, k) => { const f = 1 - Math.exp(-k * dt); r.sx += (x - r.sx) * f; r.sy += (y - r.sy) * f; };
if (r.mode === 'rest') { r.sx = home[0]; r.sy = home[1]; if (sel && r.queue.length) startGo(r, aimAt); }
if (r.mode === 'go') {
r.t += dt; const k = goEase(r)(Math.min(1, r.t / r.TT)), a = aimAt(r.job);
r.sx = r.from[0] + (a[0] - r.from[0]) * k; r.sy = r.from[1] + (a[1] - r.from[1]) * k;
if (r.t >= r.TT) { r.mode = 'act'; r.t = 0; r.job.started = true; TAP[r.tool.kind].start(r, r.job); }
} else if (r.mode === 'act') {
r.t += dt; const done = TAP[r.tool.kind].frame(r, r.job, dt, r.t); [r.sx, r.sy] = aimAt(r.job);
if (done) {
TAP[r.tool.kind].end(r, r.job); readyLog.push(Math.round(clock() - r.job.t0)); if (readyLog.length > 40) readyLog.shift(); placedOne(); r.job = null;
if (r.refill) { r.mode = 'back'; r.t = 0; r.from = [r.sx, r.sy]; }
else if (sel && r.queue.length) startGo(r, aimAt); else { r.mode = 'idle'; r.idleT = 0; }
}
} else if (r.mode === 'idle') {
r.idleT += dt;
if (sel && r.queue.length) startGo(r, aimAt);
else if (r.idleT > 0.6 || !sel) { r.mode = 'back'; r.t = 0; r.from = [r.sx, r.sy]; }
} else if (r.mode === 'back') {
r.t += dt; const bt = backTime(r), k = easeIO(Math.min(1, r.t / bt));
r.sx = r.from[0] + (home[0] - r.from[0]) * k; r.sy = r.from[1] + (home[1] - r.from[1]) * k;
if (r.t >= bt) { r.mode = 'rest'; refillHand(r); }
} else if (r.mode === 'held') follow(r.fx, r.fy - toolPx - 30, 30);
else if (r.mode === 'trail' && trailing && trailing.at) { const a = aimAt({ at: trailing.at, hover: r.tool.hover }); follow(a[0], a[1], 32); }
if (r.mode === 'trail' && r.tool.kind === 'sifter') { const w = Math.sin(t * TAU * 4.2); r.obj.rotation.z = w * 0.13; r.shakeX = w * 14; }
else if (r.mode !== 'act') { r.obj.rotation.z = 0; r.shakeX = 0; r.shakeY = 0; }
if (r.snap > 0) { r.snap = Math.max(0, r.snap - dt); const o = Math.sin((1 - r.snap / 0.14) * Math.PI); for (const jw of r.obj.userData.jaws || []) jw.side.rotation.z = jw.sx * jw.open * o; if (!r.snap) { refreshTongs(r.tool); if (slot) slot.visible = true; } }
const vx = (r.sx - x0) / Math.max(dt, 1e-3), working = r.mode === 'act';
r.lean += ((working ? 0 : clamp(-vx * 0.00035, -0.22, 0.22)) - r.lean) * Math.min(1, 12 * dt);
r.pulse = Math.max(0, r.pulse - dt * 6); const bump = 1 + 0.09 * Math.sin(r.pulse * Math.PI);
r.pivot.position.set((r.sx + r.shakeX - W / 2) * p, (cy - r.sy - r.shakeY) * p, -HANG_D);
r.pivot.rotation.set(0, 0, r.lean);
r.obj.scale.setScalar(r.s * bump); r.obj.position.set(0, -r.top * r.s * bump, 0);
r.obj.rotation.y = lerp(r.tool.yaw || 0, r.tool.rigYaw ?? r.tool.yaw ?? 0, e) + wheel.swayOf(r.i, t) * (1 - e * (1 - 0.5 * r.hooked));
r.pivot.updateMatrixWorld(true); r.pivot.worldToLocal(r.obj.localToWorld(pV.copy(r.hookPt)));
r.mOff[0] = pV.x / p; r.mOff[1] = -pV.y / p;
const gp = pxAt(HANG_D + 0.4), gs = (Math.max(toolPx, r.boxW * 2) * 1.5) * gp;
r.glow.position.set((r.sx - W / 2) * gp, (cy - r.sy - toolPx * 0.5) * gp, -(HANG_D + 0.4)); r.glow.scale.set(gs, gs, 1);
r.glow.material.opacity += ((sel && (r.mode === 'rest' || r.mode === 'idle') ? 0.55 * e : 0) - r.glow.material.opacity) * Math.min(1, 8 * dt);
}
}
function rigBox(r) {
if (!r || !r.pivot.visible || r.drop < 0.5 || (r.mode !== 'rest' && r.mode !== 'idle')) return null;
return { x0: r.sx - r.boxW, x1: r.sx + r.boxW, y0: r.sy - 6, y1: r.sy + r.toolPx + 10 };
}
const inBox = (b, x, y) => !!b && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;

let trailing = null;
const TRAIL_STEP = 0.03;
function trailStart(e, d) {
const r = activeRig(); flushJobs(r);
trailing = { id: e.pointerId, r, kind: r.tool.kind, step: decor.begin(r.tool.id), last: null, lastPx: null, acc: 0, accPx: 0, stroke: null, pourT: -1e9, at: null, sndT: 0 };
if (trailing.kind === 'sifter') trailing.step.pending = true;
r.mode = 'trail';
trailPoint(d.h.p, d.x0, d.y0);
trailMove(e);
}
function trailMove(e) {
const h = hitAt(e.clientX, e.clientY);
if (!h) { trailing.stroke = null; trailing.last = null; trailing.lastPx = [e.clientX, e.clientY]; return; }
trailPoint(h.p, e.clientX, e.clientY);
}
function trailPoint(p, x, y) {
const J = trailing, r = J.r, now = clock(), at = surfaceFrom(p);
const dpx = J.lastPx ? Math.hypot(x - J.lastPx[0], y - J.lastPx[1]) : 0; J.lastPx = [x, y];
const prev = J.last, pts = [];
if (!prev) pts.push(at); else { const dd = prev.pos.distanceTo(at.pos), n = Math.min(40, Math.ceil(dd / TRAIL_STEP)); for (let k = 1; k <= n; k++) pts.push(k === n ? at : surfaceFrom(prev.pos.clone().lerp(at.pos, k / n))); }
J.at = at;
const first = !prev && !J.started; J.started = true;
for (const q of pts) {
const seg = J.last ? J.last.pos.distanceTo(q.pos) : 0; J.last = q;
if (J.kind === 'sauce') {
if (!J.stroke || J.stroke.pts.length >= 71) { const was = J.stroke && J.stroke.pts[J.stroke.pts.length - 1]; J.stroke = decor.stroke(r.tool.preset.color, J.step); if (was) decor.strokeAdd(J.stroke, was, SAUCE_R * r.tool.preset.width); }
decor.strokeAdd(J.stroke, q, SAUCE_R * r.tool.preset.width * rnd(0.92, 1.06)); J.pourT = now;
} else if (J.kind === 'pipe') {
J.acc += seg; if (first || J.acc >= 0.12) { J.acc = 0; decor.place(TOPPINGS.cream(), q, { scale: 0.5, step: J.step, pop: true }).sound = null; if (now > J.sndT) { SFX.cream(); J.sndT = now + 90; } r.pulse = 1; }
} else if (J.kind === 'shaker') {
J.acc += seg; const ta = new THREE.Vector3(), tb = new THREE.Vector3(); tangents(q.n, ta, tb);
const h = () => heightFor(q, screenOf(r.obj.localToWorld(tv3.set(0, 0, 0)))[1]);
if (first) { const hh = h(); for (let k = 0; k < 6; k++) sprinkleNear(r, q, ta, tb, 0.04 * DS, hh, J.step); }
while (J.acc >= 0.045) { J.acc -= 0.045; const hh = h(); for (let k = 0; k < 3; k++) sprinkleNear(r, q, ta, tb, 0.035 * DS, hh, J.step); }
if (now > J.sndT) { SFX.sprinkle(); J.sndT = now + 70; }
} else if (J.kind === 'sifter') {
J.pourT = now;
}
}
if (J.kind === 'drop') { J.accPx += dpx; if (first || J.accPx >= 64) { J.accPx = 0; dropOne(r, at); } }
}
function trailEnd() {
const J = trailing; trailing = null; if (!J) return;
if (J.kind === 'sauce') for (const s of J.step.strokes.slice()) decor.maybeDrips(s, J.step, J.r.tool.preset.color);
decor.commit(J.step); setLoop(trickle, 0, 0.04); setLoop(hiss, 0, 0.05);
J.r.mode = 'idle'; J.r.idleT = 0; placedOne();
}
function toolDrag(i, e, phase) {
const r = rigs[i];
if (phase === 'start') { if (tool !== TOOLS[i]) wheel.goTo(i); flushJobs(r); r.mode = 'held'; r.fx = e.clientX; r.fy = e.clientY; r.drop = Math.max(r.drop, 0.25); return; }
if (phase === 'move') { r.fx = e.clientX; r.fy = e.clientY; return; }
const h = phase === 'up' ? hitAt(e.clientX, e.clientY) : null;
if (h && queueTap(surfaceFrom(h.p), r)) { r.mode = 'idle'; r.idleT = 0; }
else { r.mode = 'back'; r.t = 0; r.from = [r.sx, r.sy]; }
}

const targetRing = new THREE.Mesh(new THREE.RingGeometry(0.075, 0.1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
targetRing.renderOrder = 3; decoG.add(targetRing);
let hoverAt = null, touchedToy = false;
function updateTarget(t, dt) {
const r = activeRig(), want = step === DEC && !demo.on && wheel.shown > 0.9 && r && (r.mode === 'rest' || r.mode === 'idle') && r.drop > 0.6 && (hoverAt || !touchedToy);
const m = targetRing.material; m.opacity += ((want ? 0.42 + 0.22 * Math.sin(t * 4) : 0) - m.opacity) * Math.min(1, 10 * dt);
targetRing.visible = m.opacity > 0.01; if (!targetRing.visible) return;
if (targetRing.parent !== decoG) decoG.add(targetRing);
const at = hoverAt || defaultSpot();
anchorPos(at, 0.012, targetRing.position); targetRing.quaternion.setFromUnitVectors(UPV, at.n);
targetRing.scale.setScalar(DS * 0.9 * (1 + 0.12 * Math.sin(t * 4)));
}
function defaultSpot(side = 0) {
ball.updateMatrixWorld(); const c = ball.localToWorld(T.info.center.clone()), dir = camera.getWorldPosition(new THREE.Vector3()).sub(c).normalize();
dir.y += 0.35; dir.normalize(); const local = ball.worldToLocal(c.clone().add(dir)).sub(T.info.center).normalize();
if (side) local.applyAxisAngle(UPV, side);
return surfaceFrom(T.info.center.clone().add(local));
}

function stepDecor(dt, now, deforming) {
const t = now / 1000;
wheel.frame(dt, t);
decor.update(dt, deforming);
updateRigs(dt, t);
const r = activeRig();
let sl = null;
if (r.mode === 'act' && r.tool.kind === 'sauce' && r.job && r.job.pouring && r.job.last) sl = r.job.last;
else if (trailing && trailing.kind === 'sauce' && now - trailing.pourT < 140 && trailing.last) sl = trailing.last;
stream.visible = !!sl;
if (sl) { const a = r.obj.localToWorld(new THREE.Vector3(0, 0, 0)), b = worldOf(sl, 0.01, tL); const d = b.clone().sub(a), len = d.length(); stream.position.copy(a); stream.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize()); stream.scale.set(1, Math.max(0.01, len), 1); }
if (trailing && trailing.kind === 'sauce') setLoop(trickle, now - trailing.pourT < 140 ? 0.09 : 0, 0.04);
if (trailing && trailing.kind === 'sifter' && trailing.at) {
setLoop(hiss, 0.07, 0.06); trailing.acc += dt * 320; const n = Math.floor(trailing.acc); trailing.acc -= n;
if (n) snowBurst(trailing.at, sifterBottomY(trailing.r), n, 0.09 * DS * 0.55, trailing.step);
}
updateSnow(dt, t);
if (T) updateTarget(t, dt);
updateBarClip();
if (step === DEC) decorUI(now);
}

function onTool(i) { abortJobs(activeRig()); tool = TOOLS[i]; SFX.pick(); toolTip(); renderAsk(); showTapHint(); }
const tapHintEl = (() => { const d = document.createElement('div'); d.className = 'taphint'; d.setAttribute('aria-hidden', 'true');
d.innerHTML = '<svg viewBox="0 0 64 40" width="64" height="40" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"><circle cx="32" cy="20" r="7.5"/><path d="M18.5 11a14 14 0 0 0 0 18M45.5 11a14 14 0 0 1 0 18"/></svg>';
document.body.appendChild(d); return d; })();
let tapHintAnim = null;
function placeTapHint() { if (!T) return; const v = T.info.center.clone(); v.y += 0.15; ball.localToWorld(v); const [x, y] = screenOf(v); tapHintEl.style.left = x + 'px'; tapHintEl.style.top = y + 'px'; }
function showTapHint() {
if (step !== DEC || demo.on || !tapHintEl.animate) return;
if (tapHintAnim) { try { tapHintAnim.cancel(); } catch (e) {} }
placeTapHint();
const f = (s, o, off) => ({ transform: `translate(-50%,-50%) scale(${s})`, opacity: o, offset: off, easing: 'ease-in-out' });
tapHintAnim = tapHintEl.animate([f(0.92, 0, 0), f(1.08, 1, 0.22), f(0.92, 0.8, 0.47), f(1.08, 1, 0.72), f(0.95, 0, 1)], { duration: 2000, easing: 'linear', fill: 'both' });
}
function hideTapHint() { if (tapHintAnim) { try { tapHintAnim.cancel(); } catch (e) {} tapHintAnim = null; } }
const dipHintEl = (() => { const d = document.createElement('div'); d.className = 'taphint diphint'; d.setAttribute('aria-hidden', 'true');
d.innerHTML = '<svg viewBox="0 0 40 76" width="40" height="76" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10v56M13 17l7-7 7 7M13 59l7 7 7-7"/><circle class="dot" cx="20" cy="38" r="7"/></svg>';
document.body.appendChild(d); return d; })();
let dipHintAnim = null, dipHintDot = null, dipHintT = null;
function placeDipHint() { if (!T) return; const v = T.info.center.clone(); ball.localToWorld(v); const [x, y] = screenOf(v); dipHintEl.style.left = x + 'px'; dipHintEl.style.top = y + 'px'; }
function showDipHint() {
if (step !== DIP || demo.on || dunker || D.dipped || !dipHintEl.animate) return;
hideDipHint(); placeDipHint();
const f = (o, off) => ({ transform: 'translate(-50%,-50%)', opacity: o, offset: off, easing: 'ease-in-out' });
dipHintAnim = dipHintEl.animate([f(0, 0), f(1, 0.2), f(1, 0.8), f(0, 1)], { duration: 2000, fill: 'both' });
const dot = dipHintEl.querySelector('.dot');
if (dot && dot.animate) dipHintDot = dot.animate([{ transform: 'translateY(-14px)' }, { transform: 'translateY(16px)' }, { transform: 'translateY(-14px)' }, { transform: 'translateY(16px)' }, { transform: 'translateY(-14px)' }], { duration: 2000, easing: 'ease-in-out', fill: 'both' });
}
function hideDipHint() { clearTimeout(dipHintT); for (const a of [dipHintAnim, dipHintDot]) if (a) { try { a.cancel(); } catch (e) {} } dipHintAnim = dipHintDot = null; }
function onPicked(i) { const r = rigs[i]; r.pulse = 1; if (r.mode === 'rest' && r.drop >= 1) toolTip(); }
function enterDecorate() {
if (T.seal && !T.sealed) finishSeal();
if (D.pot) { D.potTo = 6; D.liftTo = 0; }
clearDryRing();
setSaucePreset(sauceFor(sel.coat));
step = DEC; decT0 = clock(); wheel.show(true); renderUI(); layoutWheel();
if (!seen('decorate')) setTimeout(() => { if (step === DEC) demo.play('decorate'); }, 700);
else { toolTip(); setTimeout(showTapHint, 450); }
}
function leaveDecorate() { hideTapHint(); for (const r of rigs) abortJobs(r); dpend = null; wheelPtr = null; toolPtr = null; if (trailing) trailEnd(); wheel.show(false); setLoop(trickle, 0); setLoop(hiss, 0); }
let dockGap = 150;
function layoutWheel() {
const tb = document.querySelector('.top'), dk = document.getElementById('strip'), st = document.getElementById('steps'); barBottom = tb ? tb.getBoundingClientRect().bottom : 56; { const cd = document.querySelector('.wscard'); if (cd && cd.getClientRects().length) barBottom = Math.max(barBottom, cd.getBoundingClientRect().bottom); }
const top = Math.min(...[dk, st && !st.closest('.wscard') && st.parentNode !== document.body ? st : null].filter(e => e && e.offsetParent).map(e => e.getBoundingClientRect().top)); if (isFinite(top) && top > innerHeight * 0.5) dockGap = innerHeight - top + 10;
if (SIDE.on) dockGap = 18;
wheel.layout(innerWidth - SIDE.p, innerHeight, barBottom);
if (tipEl) placeTip();
}

let wheelPtr = null, dpend = null, toolPtr = null;
function decDown(e) {
const x = e.clientX, y = e.clientY;
if (wheel.down(e)) { wheelPtr = e.pointerId; return; }
const h = hitAt(x, y);
if (h) { dpend = { id: e.pointerId, x0: x, y0: y, h }; touchedToy = true; if (e.pointerType !== 'mouse') hoverAt = null; return; }
const r = activeRig(); if (inBox(rigBox(r), x, y)) { toolPtr = { id: e.pointerId, x0: x, y0: y, i: r.i, on: false }; return; }
rotating = { id: e.pointerId, x, r: getTurn() };
}
function decMove(e) {
if (wheelPtr === e.pointerId) { wheel.move(e); return; }
if (toolPtr && toolPtr.id === e.pointerId) {
if (!toolPtr.on && Math.hypot(e.clientX - toolPtr.x0, e.clientY - toolPtr.y0) >= 8) { toolPtr.on = true; toolDrag(toolPtr.i, e, 'start'); }
if (toolPtr.on) toolDrag(toolPtr.i, e, 'move'); return;
}
if (dpend && dpend.id === e.pointerId) { if (Math.hypot(e.clientX - dpend.x0, e.clientY - dpend.y0) < 10) return; const d = dpend; dpend = null; trailStart(e, d); return; }
if (trailing && trailing.id === e.pointerId) { trailMove(e); return; }
if (rotating && rotating.id === e.pointerId) { orbit(rotating.r + (e.clientX - rotating.x) * 0.008); return; }
if (e.pointerType === 'mouse' && !e.buttons && T) { const h = hitAt(e.clientX, e.clientY); hoverAt = h ? surfaceFrom(h.p) : null; }
}
function decUp(e) {
if (wheelPtr === e.pointerId) { wheel.up(e); wheelPtr = null; return; }
if (toolPtr && toolPtr.id === e.pointerId) { const tp = toolPtr; toolPtr = null; if (tp.on) toolDrag(tp.i, e, e.type === 'pointerup' ? 'up' : 'cancel'); else rigs[tp.i].pulse = 1; return; }
if (dpend && dpend.id === e.pointerId) { const d = dpend; dpend = null; if (e.type === 'pointerup') queueTap(surfaceFrom(d.h.p)); return; }
if (trailing && trailing.id === e.pointerId) { trailEnd(); return; }
if (rotating && rotating.id === e.pointerId) rotating = null;
}

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function hitAt(x, y) {
ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
const hit = ray.intersectObject(T.aim, false)[0];
if (step === DEC) {
let ch = null;
for (const it of decor.items) { if (it.kind !== 'cream' || it.state !== 'rest' || it.flat > 0.6) continue; const h2 = ray.intersectObject(it.obj, true)[0]; if (h2 && (!ch || h2.distance < ch.h.distance)) ch = { it, h: h2 }; }
if (ch && (!hit || ch.h.distance < hit.distance)) {
const c = ch.it, R = 0.135 * c.scale * DS, q = group.worldToLocal(ch.h.point.clone()), d = q.sub(T.info.center);
const surf = surfaceFrom(T.info.center.clone().add(d)).pos, off = surf.sub(c.at.pos); if (off.length() > R * 0.7) off.setLength(R * 0.7);
return { p: c.at.pos.clone().add(off), n: c.at.n.clone(), cream: c };
}
}
if (step === SQ && decor.items.length) {
let tb = null;
for (const it of decor.items) { if (it.state === 'undo' || it.kind === 'juice') continue; const h2 = ray.intersectObject(it.obj, true)[0]; if (h2 && (!tb || h2.distance < tb.h.distance)) tb = { it, h: h2 }; }
if (tb && (!hit || tb.h.distance < hit.distance + 0.05)) return { p: tb.it.at.pos.clone(), n: tb.it.at.n.clone(), top: tb.it };
}
if (!hit) return null;
const p = group.worldToLocal(hit.point.clone()), n = hit.face.normal.clone();
if (p.y < FLOOR + 0.06) p.y = FLOOR + 0.06;
return { p, n };
}
function down(e) {
initAudio(); try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
if (shelf && shelf.browsing) { shelf.down(e); return; }
if (step === DEC) { decDown(e); return; }
if (step === DIP && sel.coat && sel.coat !== 'none' && !dunker) {
dunker = { id: e.pointerId }; clearTimeout(dipAutoT); clearTimeout(autoT); autoT = null; hideDipHint();
if (D.goal != null) D.goal += (T.info.topY + 0.06 - FLOOR) / 3; else D.armGoal = true;
return;
}
if (step === DRY && T.dry && !T.dry.done && !blower) { blower = { id: e.pointerId }; return; }
const h = step === SQ ? hitAt(e.clientX, e.clientY) : null;
if (!h) { if (!rotating) rotating = { id: e.pointerId, x: e.clientX, r: getTurn() }; return; }
presses.set(e.pointerId, { id: e.pointerId, p: h.p, n: h.n, depth: 0, target: 0, t0: clock(), x: e.clientX, y: e.clientY, held: true, nextGrain: 0, nextCrack: 0, nextCreak: 0, moved: 0, load: 0, cracks: 0, scraped: 0, lc: 0, r: 0.6, bulge: 0.3 });
coach.touched();
}
function move(e) {
if (shelf && shelf.browsing) { shelf.move(e); return; }
if (step === DEC) { decMove(e); return; }
if (rotating && rotating.id === e.pointerId) { orbit(rotating.r + (e.clientX - rotating.x) * 0.008); if (Math.abs(e.clientX - rotating.x) > 30) coach.done('turn'); return; }
const pr = presses.get(e.pointerId); if (!pr || !pr.held) return;
pr.moved += Math.hypot(e.clientX - pr.x, e.clientY - pr.y); pr.x = e.clientX; pr.y = e.clientY;
const h = hitAt(e.clientX, e.clientY); if (!h) return;
const old = pr.p.clone(), d = pr.p.distanceTo(h.p); pr.p.lerp(h.p, 0.35); pr.n.lerp(h.n, 0.35).normalize();
if (pr.depth > 0.06) decor.smear(pr.p, pr.p.clone().sub(old), pr.r * 0.7);
if (T.inDeb) dragBits(toward(pr.p, 0.78), pr.p.clone().sub(old));
if (T.crust && pr.lc > 0.15 && d > 0.004 && pr.depth > 0.05) {
const C = T.crust.C; pr.load += d * C.scrape * (0.5 + pr.depth * 4) / thickness();
pr.scraped += d; if (pr.scraped > 0.6) coach.done('rub');
if (pr.load >= 1) { pr.load = 0; crackAt(pr.p, C.crackR * 0.7, pr.id); }
}
if (d > 0.01 && presses.size === 1) { knead(pr.p, d); if (pr.lc < 0.6 || sel.coat === 'softwax') squishSound(pr, clock(), d * 3 + pr.depth); }
}
function up(e) {
if (shelf && shelf.browsing) { shelf.up(e); return; }
if (step === DEC || wheelPtr === e.pointerId || (dpend && dpend.id === e.pointerId)) { decUp(e); if (step === DEC) return; }
if (dunker && dunker.id === e.pointerId) { dunker = null; return; }
if (blower && blower.id === e.pointerId) { blower = null; return; }
if (rotating && rotating.id === e.pointerId) { rotating = null; return; }
const pr = presses.get(e.pointerId); if (!pr) return;
stopOwned(pr.id);
if (clock() - pr.t0 < 200 && pr.moved < 12) tap(pr);
pr.held = false; pr.target = 0;
}
canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move);
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
const thickness = () => (T.crust && T.crust.level >= 2 ? 1.6 : 1);
function tap(pr) {
coach.done('tap');
if (T.crust && pr.lc > 0.15) { const C = T.crust.C; if (Math.random() < C.tapCrack / thickness()) crackAt(pr.p, C.crackR * 0.7, null); return; }
const core = nearestCore(pr.p, 0.7);
if (core) { hurtCore(core, 0.08); waxCrack(0.75); return; }
if (T.inDeb) { const n = crumble(toward(pr.p, 0.72), 0.7, 3); if (n) waxCrack(Math.min(1.1, 0.5 + n * 0.15)); else knead(pr.p, 0.25); }
}

let camPose = 0, camBase = null;
const PAPER_LOOK = !/classic/.test(location.search + location.hash);
function measureSide() {
SIDE.on = sideMQ.matches && !document.body.classList.contains('fullplay') && !document.body.classList.contains('decorating');
const dk = document.querySelector('.dock'); SIDE.p = SIDE.on && dk ? Math.max(0, innerWidth - dk.getBoundingClientRect().left) : 0;
document.documentElement.style.setProperty('--sidep', SIDE.p + 'px');
const st = document.getElementById('steps'), sp = document.getElementById('strip');
{ const cd = document.querySelector('.wscard'); if (st && cd && st.parentNode !== cd) cd.appendChild(st); }
}
function resize() {
if (shelf && shelf.browsing) { shelf.layout(); return; }
renderer.setSize(innerWidth, innerHeight, false); measureSide();
const look = new THREE.Vector3(0, FLOOR + RB * 0.85, 0); fitSphere(camera, innerWidth, innerHeight, look, RB * 1.75, { root: group });
if (SIDE.on) {
const top = 64, bot = 18, h = innerHeight, band = Math.max(120, h - top - bot), tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
const asp = (innerWidth - SIDE.p) / h, dist = (RB * 1.75) / Math.sin(Math.min(Math.atan(tv * band / h), Math.atan(tv * asp * 0.86)) * 1.02);
const dir = camera.position.clone().sub(look).normalize(); camera.position.copy(look).addScaledVector(dir, dist); camera.lookAt(look);
camera.view.offsetY = -((top + h - bot) / 2 - h / 2); camera.updateProjectionMatrix();
}
camBase = { pos: camera.position.clone(), look, off: camera.view ? camera.view.offsetY : 0, bottom: 150 }; layoutWheel(); applyCam();
}
const camDir = new THREE.Vector3();
function applyCam() {
if (!camBase) return;
const dir = camDir.subVectors(camBase.pos, camBase.look), dist0 = dir.length(); dir.normalize();
if (fillPose > 0) { const el = Math.asin(clamp(dir.y, -1, 1)) + 0.24 * smooth(0, 1, fillPose), hl = Math.hypot(dir.x, dir.z) || 1; dir.set(dir.x / hl * Math.cos(el), Math.sin(el), dir.z / hl * Math.cos(el)); }
const look = camBase.look.clone(); let dist = dist0, off = camBase.off;
if (camPose > 0 && T) {
const H = T.info.topY - FLOOR, potH = D.potH || H + 0.4, top = FLOOR + potH + 0.16 + H, R = Math.max((top - FLOOR) / 2, D.potR || T.info.maxH + 0.32) * 1.04;
const f = bandFit(barBottom + 6, dockGap, R), k = smooth(0, 1, camPose);
look.y = lerp(look.y, (FLOOR + top) / 2, k); dist = lerp(dist, f.dist, k); off = lerp(off, f.off, k);
}
if (decPose > 0) { const f = bandFit(decTop(), Math.min(dockGap, 96), RB * 1.02); dist = lerp(dist, f.dist, decPose); off = lerp(off, f.off, decPose); }
if (playPose > 0) { const f = bandFit(24, 104, RB * 1.32), k = smooth(0, 1, playPose); dist = lerp(dist, f.dist, k); off = lerp(off, f.off, k); }
camera.position.copy(look).addScaledVector(dir, dist);
camera.lookAt(look);
if (camera.view && camera.view.enabled && camera.view.offsetY !== off) { camera.view.offsetY = off; camera.updateProjectionMatrix(); }
}
let decPose = 0, fillPose = 0, playPose = 0;
function bandFit(top, bottom, R) {
const h = innerHeight, band = Math.max(120, h - top - bottom), tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
return { dist: R / Math.sin(Math.min(Math.atan(tv * band / h), Math.atan(tv * camera.aspect * 0.86)) * 0.8), off: -((top + h - bottom) / 2 - h / 2) };
}
addEventListener('resize', resize);
group.rotation.y = -0.3;
const turnBase = group.rotation.y, key0 = key.position.clone();
function orbit(a) {
setTurn(a); group.rotation.y = turnBase + a;
key.position.copy(key0).applyAxisAngle(UPV, a);
if (scene.environmentRotation) scene.environmentRotation.y = a;
}

const toastEl = document.getElementById('toast');
let toastTimer = null;
function toast(t) { if (window.__cardSay) { window.__cardSay(t, 1800); return; } toastEl.textContent = t; toastEl.style.opacity = 1; clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.style.opacity = 0, 1600); }
const ICON = {
hold: '<svg viewBox="0 0 34 34" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="17" cy="17" r="3.4" fill="currentColor" stroke="none"/><circle cx="17" cy="17" r="8"/><circle cx="17" cy="17" r="12.5" opacity=".4"/></svg>',
tap: '<svg viewBox="0 0 34 34" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="17" cy="17" r="3.2" fill="currentColor" stroke="none"/><path d="M10.5 12.5a8 8 0 0 0 0 9M23.5 12.5a8 8 0 0 1 0 9"/><path d="M6.5 9.5a13 13 0 0 0 0 15M27.5 9.5a13 13 0 0 1 0 15" opacity=".45"/></svg>',
spread: '<svg viewBox="0 0 34 34" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="17" r="3" fill="currentColor" stroke="none"/><circle cx="22" cy="17" r="3" fill="currentColor" stroke="none"/><path d="M7 17H3.5M5.5 14.5 3 17l2.5 2.5M27 17h3.5M28.5 14.5 31 17l-2.5 2.5"/></svg>',
rub: '<svg viewBox="0 0 34 34" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="3.2" fill="currentColor" stroke="none"/><path d="M13 20c2.5 0 3-5 5.5-5s3 5 5.5 5 3-5 4.5-5"/></svg>',
turn: '<svg viewBox="0 0 34 34" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 14a10 6 0 0 1 18 0"/><path d="M26 20a10 6 0 0 1-18 0"/><path d="M23.5 11l2.7 3-3.6.9M10.5 23l-2.7-3 3.6-.9"/></svg>',
};
const SW = {
ball: '<svg viewBox="0 0 30 30"><circle cx="15" cy="15" r="11" fill="currentColor"/></svg>',
bar: '<svg viewBox="0 0 30 30"><rect x="3" y="9" width="24" height="12" rx="4" fill="currentColor"/></svg>',
heart: '<svg viewBox="0 0 30 30"><path d="M15 25C6 19 3 14 3 10.5 3 7 5.7 5 8.6 5c2.8 0 4.8 1.8 6.4 4 1.6-2.2 3.6-4 6.4-4C24.3 5 27 7 27 10.5 27 14 24 19 15 25z" fill="currentColor"/></svg>',
bean: '<svg viewBox="0 0 30 30"><path d="M9 7c3.5 0 4.5 3 6 3s2.5-3 6-3c4 0 6.5 3.6 6.5 8S25 23 21 23c-3.5 0-4.5-3-6-3s-2.5 3-6 3c-4 0-6.5-3.6-6.5-8S5 7 9 7z" fill="currentColor"/></svg>',
wax: '<svg viewBox="0 0 30 30"><circle cx="15" cy="15" r="10" fill="#F6F3EA" stroke="rgba(60,47,34,.25)"/><path d="M11 12l4 3-2 4M15 15l5-1" stroke="rgba(60,47,34,.3)" fill="none" stroke-linecap="round"/></svg>',
dough: '<svg viewBox="0 0 30 30"><path d="M5 18c0-6 4.5-10 10-10s10 4 10 10c0 3-3 5-10 5S5 21 5 18z" fill="#DDA341"/><ellipse cx="11" cy="13" rx="3" ry="1.6" fill="#fff" opacity=".45"/></svg>',
beads: '<svg viewBox="0 0 30 30"><circle cx="10" cy="11" r="4.2" fill="#C4254C" opacity=".85"/><circle cx="19.5" cy="10" r="3.6" fill="#2E7FC2" opacity=".85"/><circle cx="14" cy="19.5" r="4.4" fill="#3E9E5E" opacity=".85"/><circle cx="22" cy="19" r="3.2" fill="#D6A21E" opacity=".85"/></svg>',
glitter: '<svg viewBox="0 0 30 30"><path d="M9 6l3.5 2v4L9 14l-3.5-2V8z" fill="#E0457B"/><path d="M21 9l3 1.7v3.5L21 16l-3-1.8v-3.5z" fill="#E8A91E"/><path d="M14 17l3.5 2v4L14 25l-3.5-2v-4z" fill="#3E8FD6"/><path d="M23 20l2 1.2v2.3L23 24.7l-2-1.2v-2.3z" fill="#8E5BD0"/></svg>',
snow: '<svg viewBox="0 0 30 30" stroke="#5E84AE" stroke-width="2" stroke-linecap="round" fill="none"><path d="M15 4v22M5.5 9.5l19 11M5.5 20.5l19-11M12 6.5l3 3 3-3M12 23.5l3-3 3 3"/></svg>',
penguins: '<svg viewBox="0 0 30 30"><ellipse cx="15" cy="16" rx="8" ry="10" fill="#1F2630"/><ellipse cx="15" cy="17.5" rx="5.2" ry="7" fill="#FBFAF6"/><circle cx="12.6" cy="12.5" r="1.1" fill="#1F2630"/><circle cx="17.4" cy="12.5" r="1.1" fill="#1F2630"/><path d="M13.6 14.4h2.8L15 16.2z" fill="#F29A2E"/></svg>',
none: '<svg viewBox="0 0 30 30" fill="none" stroke="rgba(60,47,34,.45)" stroke-width="1.6"><circle cx="15" cy="15" r="10" stroke-dasharray="3 3"/></svg>',
};
const swClear = c => `background:radial-gradient(circle at 34% 30%,rgba(255,255,255,.9) 0 10%,rgba(255,255,255,0) 34%),radial-gradient(circle at 50% 60%,${c}cc,${c}55 72%);box-shadow:inset 0 0 0 1.5px ${c}`;
const swCoat = (k, c) => k === 'plaster' ? `background:${c}` : k === 'sugar'
? `background:radial-gradient(circle at 30% 62%,#fff 0 1.2px,transparent 1.7px),radial-gradient(circle at 66% 38%,#fff 0 1px,transparent 1.5px),radial-gradient(circle at 58% 72%,#fff 0 1px,transparent 1.5px),radial-gradient(circle at 40% 32%,#fff 0 .8px,transparent 1.3px),${c}`
: `background:radial-gradient(circle at 34% 30%,rgba(255,255,255,${k === 'polish' ? '.85' : '.5'}) 0 ${k === 'polish' ? 12 : 8}%,rgba(255,255,255,0) 32%),${c}`;
const chipsEl = document.getElementById('chips'), nextEl = document.getElementById('next'), stepsEl = document.getElementById('steps'), askEl = document.getElementById('ask');
const stripEl = document.getElementById('strip'), coachEl = document.getElementById('coach'), tipEl = document.getElementById('tip'), replayEl = document.getElementById('replay');
const trayCanvas = document.createElement('canvas'); trayCanvas.id = 'tray'; trayCanvas.hidden = true; chipsEl.after(trayCanvas);
let tray = null;
function trayOn() {
if (!tray) tray = createTray({ canvas: trayCanvas, keys: Object.keys(SHAPES), geoOf: k => shapeInfo(k).geo,
colorOf: () => ({ color: SKINS[sel.skin].color, atten: SKINS[sel.skin].atten }), onPick: k => { kickAudio(); pick('shape', k); } });
tray.show(sel.shape, shapePicked);
}
function chip(k, name, swHTML, swStyle, on, dis = false, badge = 0, cls = '') {
return `<button class="chip${cls ? ' ' + cls : ''}${on ? ' on' : ''}" data-k="${k}"${dis ? ' disabled' : ''} aria-pressed="${on}"><span class="sw" style="${swStyle || ''}">${swHTML || ''}</span><b>${name}</b>${badge ? `<em>${badge}</em>` : ''}</button>`;
}
let nextWasOn = null, decT0 = 0, fullPlay = false;
const fam = (label, inner) => `<div class="fam"><i>${label}</i><div>${inner}</div></div>`;
const swSkin = (type, c) => type === 'slime' ? `background:radial-gradient(ellipse 38% 26% at 36% 28%,rgba(255,255,255,.95),rgba(255,255,255,0) 100%),radial-gradient(ellipse 22% 12% at 64% 74%,rgba(255,255,255,.7),rgba(255,255,255,0) 100%),radial-gradient(circle at 46% 42%,color-mix(in srgb,${c} 35%,#fff) 0,color-mix(in srgb,${c} 55%,#fff) 58%,${c} 100%);box-shadow:inset 0 -3px 5px ${c}88,inset 0 0 0 1.5px ${c}` : swClear(c);
function measureDock() { if (stripEl.hidden) return; if (SIDE.on) { dockGap = 18; return; } const top = stripEl.getBoundingClientRect().top; if (isFinite(top) && top > innerHeight * 0.5) dockGap = innerHeight - top + 10; if (tipEl) placeTip(); }
function renderUI() {
stepsEl.innerHTML = STEP_NAMES.map((n, i) => `<b class="${i === step ? 'on' : i < step ? 'past' : ''}${i === DRY && step >= DEC && !T.dry ? ' skip' : ''}">${n}</b>`).join('<span>·</span>');
const playing = step === SQ, full = playing && fullPlay, B = document.body;
stripEl.hidden = full; coachEl.hidden = !full;
B.classList.toggle('trayon', step === SHAPE && !full); if (step === SHAPE && !full) trayOn(); else if (tray) tray.hide();
B.classList.toggle('playing', playing); B.classList.toggle('decorating', step === DEC); B.classList.toggle('fullplay', full); B.classList.toggle('ending', playing && !full);
playBackEl.hidden = !full;
if (camBase && sideMQ.matches) { const dk = document.querySelector('.dock'), pw = dk ? innerWidth - dk.getBoundingClientRect().left : 0; if (SIDE.on === (full || step === DEC) || (SIDE.on && Math.abs(pw - SIDE.p) > 2)) resize(); }
const bk = document.getElementById('back'); if (bk) { bk.disabled = !trail.length; bk.hidden = !trail.length; }
if (undoBtn) { undoBtn.hidden = step !== DEC; undoBtn.disabled = !decor.canUndo; }
if (full) return;
let html = '', next = 'Next', nextOn = true, hideNext = false;
const plain = 'background:rgba(255,255,255,.45)';
if (step === SHAPE) {
html = Object.entries(SHAPES).map(([k, s]) => chip('shape:' + k, s.name, SW[k], plain, shapePicked && sel.shape === k)).join('');
nextOn = shapePicked;
} else if (step === SHELL) {
html = fam('Feel', Object.entries(SHELLS).map(([k, s]) => chip('shell:' + k, s.name, '', swSkin(k, SKINS[sel.skin].sw), sel.shell === k, false, 0, 'feel')).join(''))
+ fam('Colour', Object.entries(SKINS).map(([k, c]) => chip('skin:' + k, c.name, '', swSkin(sel.shell, c.sw), sel.skin === k, false, 0, 'col')).join(''));
} else if (step === FILL) {
html = Object.entries(FILLS).map(([k, f]) => chip('fill:' + k, f.name, SW[k], plain, false, (T.counts[k] || 0) >= f.max, T.counts[k] || 0)).join('');
nextOn = Object.values(T.counts).some(c => c > 0);
} else if (step === DIP) {
const coat = sel.coat;
if (coat && coat !== 'none' && D.dipped) {
html = `<div class="msg"><i><u style="width:${(D.full ? 100 : coverFrac() * 100).toFixed(1)}%"></u></i></div>`; nextOn = false;
} else if (coat && coat !== 'none') {
html = chip('coatback:', '‹ ' + COATS[coat].name, '', swCoat(coat, coatHex()), false, false, 0, 'back')
+ COAT_COLS[coat].map(([n, h], i) => chip('coatcol:' + i, n, '', swCoat(coat, h), sel.coatCol === i, false, 0, 'col')).join('');
nextOn = false;
} else {
html = Object.entries(COATS).map(([k, c]) => chip('coat:' + k, c.name, k === 'none' ? SW.none : '', k === 'none' ? 'background:rgba(255,255,255,.35)' : swCoat(k, COAT_COLS[k][0][1]), coat === k)).join('');
if (!coat) nextOn = false; else next = 'Decorate';
}
} else if (step === DRY) {
const done = T.dry && T.dry.done;
html = `<div class="msg"><i><u style="width:${done ? 100 : (T.dry ? T.dry.prog * 100 : 0)}%"></u></i></div>`;
next = 'Decorate'; nextOn = !!done;
} else if (step === DEC) {
next = 'Done decorating';
} else if (step === SQ) {
html = '<div class="endrow"><button class="endbtn" data-k="end:again">Make another</button><button class="endbtn main" data-k="end:play">Play with it</button>'
+ (shelved ? '<button class="endbtn shelved" data-k="end:shelf" disabled>On shelf <span aria-hidden="true">✓</span></button>'
: '<button class="endbtn" data-k="end:shelf"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>Add to shelf</button>') + '</div>';
hideNext = true;
}
chipsEl.innerHTML = html; chipsEl.hidden = step === DEC;
nextEl.textContent = next; nextEl.disabled = !nextOn; nextEl.hidden = hideNext;
if (nextOn && nextWasOn === false && !hideNext) {
nextEl.classList.remove('lit'); void nextEl.offsetWidth; nextEl.classList.add('lit');
if (!autoT && (step === SHAPE || step === FILL || (step === DIP && sel.coat === 'none'))) { sparkBurst(...btnMid(nextEl), 7, 34); }
}
nextWasOn = nextOn;
stepsEl.querySelectorAll('b').forEach((b, i) => b.classList.toggle('go', i === step + 1 && nextOn && !hideNext));
if (arrowR) { const on = nextOn && !hideNext; if (on && arrowR.disabled) { arrowR.classList.remove('lit'); void arrowR.offsetWidth; arrowR.classList.add('lit'); } arrowR.disabled = !on; arrowR.hidden = hideNext && step === SQ; arrowR.setAttribute('aria-label', next); }
if (arrowL) { arrowL.disabled = !trail.length; arrowL.hidden = step === SQ; }
renderAsk(); measureDock();
}
function renderAsk() {
if (!askEl) return;
let t = STEP_NAMES[step], q = '';
if (step === SHAPE) q = 'Pick a shape';
else if (step === SHELL) q = 'Pick a feel and a colour';
else if (step === FILL) q = Object.values(T.counts).some(c => c > 0) ? 'Add more, or tap Next' : 'Tap one to pour it in';
else if (step === DIP) q = !sel.coat ? 'Pick what to dip it in' : sel.coat === 'none' ? 'No dip. Tap Decorate' : D.full ? '' : D.dipped ? 'Dip again to cover it all' : 'Pick a colour, then hold to dip';
else if (step === DRY) q = T.dry && T.dry.done ? '' : 'Hold anywhere to blow it dry';
else if (step === DEC) q = tool.verb[0].toUpperCase() + tool.verb.slice(1);
else if (step === SQ) { t = 'Your squishy is done!'; q = 'Squeeze it'; }
if (PAPER_LOOK) {
const has = Object.values(T.counts).some(c => c > 0), coat = sel.coat && sel.coat !== 'none';
if (step === SHAPE) q = T.shown ? ['Tap another shape to swap it', ''] : ['Tap a shape to set it on the board', ''];
else if (step === SHELL) q = ['Tap a feel, then a colour', ''];
else if (step === FILL) q = has ? ['Tap it again for more', 'Or mix in a different one'] : ['Tap a filling to pour it in', ''];
else if (step === DIP) q = !sel.coat ? ['Pick a coat', 'At the end, keep squeezing and it cracks'] : sel.coat === 'none' ? ['No coat this time', ''] : D.full ? '' : D.dipped ? ['Hold again to cover the bare spots', ''] : ['Hold anywhere to dip it', 'Hold longer for a thicker coat'];
else if (step === DRY) q = T.dry && T.dry.done ? '' : ['Hold anywhere to blow it dry', ''];
else if (step === SQ) q = ['Press and hold to squeeze', coat ? 'Keep holding and the coat cracks' : 'Let go and it bounces back'];
if (Array.isArray(q)) q = q.filter(Boolean).join('\n');
}
const cap = step === SHELL ? `${SHELLS[sel.shell].name}: ${SHELLS[sel.shell].note}` : '';
askEl.innerHTML = `<b>${t}</b>${cap ? `<span>${cap}</span>` : ''}`;
if (step === DEC) return;
if (q !== lastHint) { lastHint = q; if (q) hint(q); else hintOff(); }
}
let lastHint = null, hintAnim = null;
var tipBox = new THREE.Box3(), tipV = new THREE.Vector3();
function placeTip() {
if (!tipEl || !ball || !tipBox) { if (tipEl) tipEl.style.bottom = (dockGap + 4) + 'px'; return; }
tipEl.style.top = ''; tipEl.style.bottom = (dockGap + 4) + 'px';
tipBox.setFromObject(ball); if (tipBox.isEmpty()) return;
let top = Infinity, bot = -Infinity;
for (let i = 0; i < 8; i++) { tipV.set(i & 1 ? tipBox.max.x : tipBox.min.x, i & 2 ? tipBox.max.y : tipBox.min.y, i & 4 ? tipBox.max.z : tipBox.min.z).project(camera); const y = (1 - tipV.y) / 2 * innerHeight; top = Math.min(top, y); bot = Math.max(bot, y); }
const r = tipEl.getBoundingClientRect(), h = r.height || 22;
const tipTop = innerHeight - (dockGap + 4) - h;
if (tipTop > bot + 4) return;
const dockTop = innerHeight - dockGap;
if (bot + 8 + h < dockTop - 2) { tipEl.style.bottom = (innerHeight - (bot + 8 + h)) + 'px'; return; }
const st = document.querySelector('.wscard') || document.getElementById('steps'), floor = st && st.getClientRects().length ? st.getBoundingClientRect().bottom + 8 : 110;
if (top - 10 - h > floor) { tipEl.style.bottom = 'auto'; tipEl.style.top = (top - 10 - h) + 'px'; }
}
function hint(text) {
if (text && window.__cardSay) { window.__cardSay(text); return; }
if (!tipEl || !text) return; tipEl.textContent = text;
const two = text.includes('\n');
if (two) { const [d, t] = text.split('\n'); tipEl.innerHTML = ''; const b = document.createElement('b'), sm = document.createElement('small'); b.textContent = d; sm.textContent = t; tipEl.append(b, sm); }
if (hintAnim) { try { hintAnim.cancel(); } catch (e) {} hintAnim = null; }
tipEl.classList.remove('on'); placeTip();
if (!tipEl.animate) { tipEl.classList.add('on'); clearTimeout(tipTimer); tipTimer = setTimeout(() => tipEl.classList.remove('on'), 2000); return; }
hintAnim = tipEl.animate([{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.16 }, { opacity: 1, offset: 0.3 }, { opacity: 0.12, offset: 0.48 }, { opacity: 1, offset: 0.64 }, { opacity: 1, offset: 0.8 }, { opacity: 0, offset: 1 }], { duration: text.includes('\n') ? 3600 : 2000, easing: 'ease-in-out' });
}
function hintOff() { if (hintAnim) { try { hintAnim.cancel(); } catch (e) {} hintAnim = null; } if (tipEl) tipEl.classList.remove('on'); }
chipsEl.addEventListener('click', e => {
const b = e.target.closest('[data-k]'); if (!b || b.disabled) return;
const [kind, k] = b.dataset.k.split(':');
pick(kind, k);
});
nextEl.addEventListener('click', () => { kickAudio(); SFX.ui(); goNext(); });
const arrowL = document.getElementById('wsPrev'), arrowR = document.getElementById('wsNext');
if (arrowR) arrowR.addEventListener('click', e => { e.stopPropagation(); if (arrowR.disabled) return; kickAudio(); SFX.ui(); goNext(); });
if (arrowL) arrowL.addEventListener('click', e => { e.stopPropagation(); if (arrowL.disabled) return; kickAudio(); SFX.ui(); goBack(); });
stepsEl.addEventListener('click', e => {
const b = e.target.closest('b'); if (!b) return; e.stopPropagation();
const i = [...stepsEl.querySelectorAll('b')].indexOf(b);
if (i === step + 1 && b.classList.contains('go')) { kickAudio(); SFX.ui(); goNext(); }
else if (i < step && trail.length) { kickAudio(); SFX.ui(); goBack(); }
});
document.getElementById('restart')?.addEventListener('click', e => { e.stopPropagation(); askStartOver(); });
function askStartOver() {
if (!confirmEl.hidden) return;
if (!shapePicked && step === SHAPE) { startOver(); return; }
askConfirm(step === SQ ? 'Start a new one? This squishy goes away.' : 'Start over? What you made so far goes away.', 'Start over', 'Keep it', ok => { if (ok) startOver(); });
}

function pick(kind, k) {
kind = ({ 0: 'shape', 1: 'shell', 2: 'fill', 3: 'coat', fills: 'fill', filling: 'fill', mix: 'fill', dip: 'coat', colour: 'skin', color: 'skin', feel: 'shell' })[kind] || kind;
if (kind === 'shape') {
if (step !== SHAPE || !SHAPES[k]) return api.state;
if (shapePicked && sel.shape === k && T.shown) { SFX.tap(); renderUI(); return api.state; }
const keep = T && T.shown ? { ...T.counts } : null;
sel.shape = k; shapePicked = true; save(); newToy(); if (keep) refill(keep); T.enter = { t0: clock() }; renderUI();
} else if (kind === 'shell' || kind === 'skin') {
if (!(kind === 'shell' ? SHELLS : SKINS)[k] || step > SHELL) return api.state;
if (step === SHAPE) { if (!shapePicked) pick('shape', sel.shape); goNext(); }
const changed = sel[kind] !== k; sel[kind] = k; save(); SFX.tap(); if (changed) applySkin(); renderUI();
} else if (kind === 'fill') { while (step < FILL) { const w = step; if (step === SHAPE && !shapePicked) pick('shape', sel.shape); goNext(); if (step === w) break; } pour(k); }
else if (kind === 'coat') { if (step < DIP) api.setStep(DIP); pickCoat(k); }
else if (kind === 'coatcol') { if (step === DIP && sel.coat && sel.coat !== 'none' && !D.dipped) pickCoat(sel.coat, +k); }
else if (kind === 'coatback') { if (step === DIP && !D.dipped) { sel.coat = null; if (T.crust) dropCrust(); D.liftTo = 0; D.potTo = 6; SFX.tap(); renderUI(); } }
else if (kind === 'end') { if (k === 'play') playFull(true); else if (k === 'again') { SFX.ui(); startOver(); } else if (k === 'shelf') shelveIt(); }
return api.state;
}
function goNext() { const was = step; slideUI(1, () => { stepOn(); if (step !== was) { trail.push(was); renderUI(); maybeDemo(); } return step !== was; }); }
function doneMoment(from) {
const w = stepsEl.querySelectorAll('b')[from];
if (w && !stripEl.hidden) { const [x, y] = btnMid(w); twinkleBurst(x, y); }
const top = toyTopOnScreen();
if (top) { twinkleBurst(top[0], top[1], 16, 2.1); setTimeout(() => twinkleBurst(top[0] + rnd(-40, 40), top[1] - rnd(10, 30), 11, 1.4), 220); }
SFX.done();
clearTimeout(autoT);
const go = () => { autoT = null; if (step !== from) return; if (dunker || blower) { autoT = setTimeout(go, 150); return; } goNext(); };
autoT = setTimeout(go, 1000);
}
function toyTopOnScreen() {
if (typeof tipBox === 'undefined' || !tipBox) return null;
tipBox.setFromObject(ball); if (tipBox.isEmpty()) return null;
let top = Infinity, l = Infinity, r = -Infinity;
for (let i = 0; i < 8; i++) { tipV.set(i & 1 ? tipBox.max.x : tipBox.min.x, i & 2 ? tipBox.max.y : tipBox.min.y, i & 4 ? tipBox.max.z : tipBox.min.z).project(camera); const x = (tipV.x + 1) / 2 * innerWidth, y = (1 - tipV.y) / 2 * innerHeight; top = Math.min(top, y); l = Math.min(l, x); r = Math.max(r, x); }
const st = document.getElementById('steps'), floor = st ? st.getBoundingClientRect().bottom + 48 : 150;
return [(l + r) / 2, Math.max(floor, top - 26)];
}
function starPop(x, y) {
if (!sparkEl.animate) return;
const s = document.createElement('b'); s.className = 'star'; s.textContent = '★'; s.style.left = x + 'px'; s.style.top = y + 'px'; sparkEl.appendChild(s);
s.animate([{ transform: 'translate(-50%,-50%) scale(.2) rotate(-40deg)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.25) rotate(8deg)', opacity: 1, offset: 0.28 }, { transform: 'translate(-50%,-50%) scale(1) rotate(0)', opacity: 1, offset: 0.45 }, { transform: 'translate(-50%,-60%) scale(1)', opacity: 1, offset: 0.8 }, { transform: 'translate(-50%,-70%) scale(.85)', opacity: 0 }],
{ duration: 1050, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both' });
setTimeout(() => sparkBurst(x, y, 12, 58), 200); setTimeout(() => sparkBurst(x, y, 9, 40), 380);
setTimeout(() => s.remove(), 1150);
}
const sparkEl = (() => { const d = document.createElement('div'); d.className = 'sparks'; document.body.appendChild(d); return d; })();
const TWINKLE = '<svg viewBox="-10 -10 20 20" width="100%" height="100%" aria-hidden="true"><path d="M0-10C.7-3 3-.7 10 0 3 .7.7 3 0 10-.7 3-3 .7-10 0-3-.7-.7-3 0-10Z" fill="currentColor"/></svg>';
function twinkleBurst(x, y, n = 11, R = 1) {
if (!sparkEl.animate) return;
for (let k = 0; k < n; k++) {
const s = document.createElement('b'), z = rnd(7, 12); s.className = 'tw'; s.innerHTML = TWINKLE; Object.assign(s.style, { left: x + 'px', top: y + 'px', width: z + 'px', height: z + 'px' }); sparkEl.appendChild(s);
const a = (k / n) * TAU + rnd(-0.3, 0.3), r = rnd(16, 40) * R, dx = (Math.cos(a) * r * 1.5).toFixed(1), dy = (Math.sin(a) * r * 0.85 - 6).toFixed(1);
s.animate([{ transform: 'translate(-50%,-50%) scale(.2) rotate(0)', opacity: 0, easing: 'cubic-bezier(.2,.7,.3,1)' }, { transform: `translate(calc(-50% + ${dx * 0.7}px),calc(-50% + ${dy * 0.7}px)) scale(1) rotate(45deg)`, opacity: 1, offset: 0.4, easing: 'ease-out' }, { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.35) rotate(90deg)`, opacity: 0 }],
{ duration: rnd(650, 900), delay: k * 16, easing: 'linear', fill: 'both' });
setTimeout(() => s.remove(), 1100);
}
}
function btnMid(el) { const b = el.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }
function sparkBurst(x, y, n = 10, R = 70) {
if (!sparkEl.animate) return;
for (let k = 0; k < n; k++) {
const s = document.createElement('i'); s.textContent = '✦'; s.style.left = x + 'px'; s.style.top = y + 'px'; sparkEl.appendChild(s);
const a = Math.random() * Math.PI * 2, r = R * (0.45 + Math.random() * 0.55), z = 0.6 + Math.random() * 0.7;
s.animate([{ transform: 'translate(-50%,-50%) scale(.2)', opacity: 0 }, { opacity: 1, offset: 0.25 }, { transform: `translate(calc(-50% + ${(Math.cos(a) * r).toFixed(1)}px), calc(-50% + ${(Math.sin(a) * r).toFixed(1)}px)) scale(${z.toFixed(2)}) rotate(90deg)`, opacity: 0 }],
{ duration: 550 + Math.random() * 250, delay: k * 18, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' });
setTimeout(() => s.remove(), 1000);
}
}
let lastPop = 0;
function landPop(at) {
if (!at || !T || !sparkEl.animate || step !== DEC) return; const now = performance.now(); if (now - lastPop < 70) return; lastPop = now;
const [x, y] = screenOf(worldOf(at, 0.03, new THREE.Vector3())), e = document.createElement('b'); e.className = 'lpop'; e.style.left = x + 'px'; e.style.top = y + 'px'; sparkEl.appendChild(e);
e.animate([{ transform: 'translate(-50%,-50%) scale(.35)', opacity: 0.95 }, { transform: 'translate(-50%,-50%) scale(1.9)', opacity: 0 }], { duration: 380, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' });
setTimeout(() => e.remove(), 450);
}
const SLIDE_MS = 350, SLIDE_EASE = 'cubic-bezier(.33,0,.15,1)';
function slideUI(dir, change) {
let ghost = null;
if (!stripEl.hidden && !chipsEl.hidden && chipsEl.animate) {
for (const g of stripEl.querySelectorAll('.chipghost')) g.remove();
const sr = stripEl.getBoundingClientRect(), cr = chipsEl.getBoundingClientRect();
ghost = chipsEl.cloneNode(true); ghost.removeAttribute('id'); ghost.classList.add('chipghost'); ghost.setAttribute('aria-hidden', 'true');
Object.assign(ghost.style, { left: (cr.left - sr.left) + 'px', top: (cr.top - sr.top) + 'px', width: cr.width + 'px', height: cr.height + 'px' });
}
const moved = change();
if (!moved || stripEl.hidden) return;
if (ghost) { stripEl.appendChild(ghost); ghost.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${-dir * 40}%)`, opacity: 0 }], { duration: SLIDE_MS * 0.8, easing: SLIDE_EASE, fill: 'forwards' }); setTimeout(() => ghost.remove(), SLIDE_MS + 30); }
if (!chipsEl.hidden && chipsEl.animate) {
const a = chipsEl.animate([{ transform: `translateX(${dir * 40}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: SLIDE_MS, easing: SLIDE_EASE });
setTimeout(() => { try { a.finish(); } catch (e) {} }, SLIDE_MS + 60);
}
}
function stepOn() {
if (step === SHAPE) { if (!shapePicked) return; step = SHELL; }
else if (step === SHELL) { step = FILL; T.opening = clock(); T.openT = 0; }
else if (step === FILL) { if (T.opening) { T.opening = 0; T.closed = false; T.plane.constant = T.info.cutY; T.rim.visible = true; T.rim.material.opacity = 0.6; } startSeal(); step = DIP; }
else if (step === DIP) {
if (!sel.coat || sel.coat === 'none') { if (T.crust && !D.dipped) dropCrust(); D.liftTo = 0; D.potTo = 6; enterDecorate(); return; }
if (!D.full) return;
step = DRY; startDry();
} else if (step === DRY) { if (!T.dry || !T.dry.done) return; enterDecorate(); return; }
else if (step === DEC) { enterSqueeze(); return; }
renderUI();
}
function dropCrust() { T.crust.mesh.removeFromParent(); T.crust = null; T.coat = null; }
function enterSqueeze() {
if (step === DEC) leaveDecorate();
if (T.seal && !T.sealed) finishSeal();
sqSnap = { pieces: T.pieces.slice(), cores: T.cores.map(c => ({ c, shards: c.shards.slice() })), milk: T.milk };
if (D.pot) { D.potTo = 6; D.liftTo = 0; }
clearDryRing();
doneRecipe = recipeOf(); shelved = false;
step = SQ; fullPlay = false; renderUI();
SFX.ding(); T.jig = clock(); T.jigT = 0;
const v = T.info.center.clone(); ball.localToWorld(v); const [x, y] = screenOf(v); sparkBurst(x, y - 10, 16, Math.min(140, innerWidth * 0.3));
}
function playFull(on) { if (step !== SQ) on = false; if (on === fullPlay) return; fullPlay = on; SFX.ui(); if (on) coach.mount(); else coach.unmount(); renderUI(); }
const playBackEl = (() => { const b = document.createElement('button'); b.className = 'pback glass'; b.hidden = true; b.setAttribute('aria-label', SHELF ? 'Back to the shelf' : 'Back to the finished squishy'); b.innerHTML = '<span aria-hidden="true">‹</span> ' + (SHELF ? 'Shelf' : 'Back'); b.addEventListener('click', e => { e.stopPropagation(); if (SHELF) backToShelf(); else playFull(false); }); document.body.appendChild(b); return b; })();

let doneRecipe = null, shelved = false;
function recipeOf() {
const c = T.crust; let coat = null;
if (c && sel.coat && sel.coat !== 'none' && c.covered) {
let line = -Infinity; for (let k = 0; k < T.n; k++) if (c.cover[k]) line = Math.max(line, T.base[k * 3 + 1]);
coat = { key: c.key, col: sel.coatCol | 0, hex: coatHex(), line: Math.round((line + 1e-4) * 1e4) / 1e4, level: c.level };
}
const fills = {}; for (const k in T.counts) if (T.counts[k] > 0) fills[k] = T.counts[k];
return { v: 1, shape: sel.shape, shell: sel.shell, skin: sel.skin, turn: Math.round(group.rotation.y * 1000) / 1000, fills, coat, deco: decor.record() };
}
const gToastEl = (() => { const d = document.createElement('div'); d.className = 'gtoast glass'; d.setAttribute('role', 'status'); document.body.appendChild(d); return d; })();
let gToastT = null;
function glassToast(t) { gToastEl.textContent = t; gToastEl.classList.add('on'); clearTimeout(gToastT); gToastT = setTimeout(() => gToastEl.classList.remove('on'), 1700); }
function shelveIt() {
if (shelved || step !== SQ || !doneRecipe) return;
const r = addToShelf(doneRecipe);
if (!r) { glassToast('The shelf could not be saved'); return; }
shelved = true; SFX.ui(); glassToast('Added to shelf'); renderUI();
}
function buildRecipe(r) {
if (step === DEC) leaveDecorate();
demo.stop(); hideConfirm(); clearTimeout(dipAutoT); clearTimeout(autoT); autoT = null;
resetDip(); dunker = null; blower = null; rotating = null; trail.length = 0; fullPlay = false; coach.unmount(); coach.reset();
if (SHAPES[r.shape]) sel.shape = r.shape;
if (SHELLS[r.shell]) sel.shell = r.shell;
if (SKINS[r.skin]) sel.skin = r.skin;
const co = r.coat && COATS[r.coat.key] && r.coat.key !== 'none' ? r.coat : null;
sel.coat = co ? co.key : 'none'; sel.coatCol = co && COAT_COLS[co.key] ? clamp(co.col | 0, 0, COAT_COLS[co.key].length - 1) : 0;
shapePicked = true; step = SQ; newToy(); T.shown = true; T.enter = null;
const counts = {}; for (const [k, n] of Object.entries(r.fills || {})) if (FILLS[k]) counts[k] = clamp(n | 0, 0, FILLS[k].max);
refill(counts); startSeal(); finishSeal();
if (co) {
makeCrust(co.key); const c = T.crust;
for (let k = 0; k < T.n; k++) if (T.base[k * 3 + 1] < co.line) c.cover[k] = 1;
c.level = Math.max(1, co.level | 0); c.ct = c.level >= 2 ? 0.04 : 0.024; paintCrust();
T.wet = 0; applyWet(); if (c.C.sparkle) makeSparkle();
D.dipped = true; D.full = true; D.line = co.line; T.dry = { prog: 1, done: true };
}
decor.restore(r.deco, surfaceFrom);
T.dirtyGeo = true; updateBody(); T.needUpdate = false;
for (let i = 0; i < 4; i++) decor.update(1 / 30, true);
sqSnap = { pieces: T.pieces.slice(), cores: T.cores.map(c => ({ c, shards: c.shards.slice() })), milk: T.milk };
}
function toyBox(o) {
o.updateMatrixWorld(true); const box = new THREE.Box3(), b = new THREE.Box3();
o.traverseVisible(m => {
if (!m.isMesh) return;
if (m.isInstancedMesh) { if (!m.count) return; m.computeBoundingBox(); b.copy(m.boundingBox).applyMatrix4(m.matrixWorld); }
else { if (m.geometry.drawRange.count !== Infinity) return; m.geometry.computeBoundingBox(); b.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld); }
box.union(b);
});
return box;
}
function snapshot(r) {
try {
buildRecipe(r);
const rp = targetRing.parent; if (rp) targetRing.removeFromParent();
const o = ball.clone(true); if (rp) rp.add(targetRing);
o.position.set(0, 0, 0); o.scale.set(1, 1, 1); o.rotation.set(0, r.turn || 0, 0); o.visible = true;
const inner = new THREE.Group(); inner.add(o);
const box = toyBox(inner);
return { obj: inner, box: box.isEmpty() ? new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1)) : box };
} catch (err) { console.warn('shelf: could not build', r && r.id, err); return null; }
}
const shelf = SHELF ? createShelf({
scene, camera, renderer, key, canvas, wall: sceneWall(),
snapshot,
onShow(on) {
document.body.classList.toggle('shelfbrowse', on);
tableG.visible = !on; group.visible = !on;
if (on) { stripEl.hidden = true; coachEl.hidden = true; playBackEl.hidden = true; }
},
onOpen(r) { openFromShelf(r); },
confirm: askConfirm,
}) : null;
if (SHELF) document.body.classList.add('shelfmode');
function openFromShelf(r) {
shelf.leave();
buildRecipe(r);
orbit((r.turn ?? turnBase) - turnBase);
resize();
step = SQ; doneRecipe = null; shelved = true; fullPlay = false;
playFull(true);
T.jig = clock(); T.jigT = 0;
}
function backToShelf() {
for (const id of presses.keys()) stopOwned(id);
presses.clear(); squash = stretch = 0;
fullPlay = false; coach.unmount(); playBackEl.hidden = true;
shelf.enter();
}
function startOver() {
doneRecipe = null; shelved = false;
if (step === DEC) leaveDecorate();
demo.stop(); hideConfirm();
sel.coat = null; sel.coatCol = 0; resetDip(); dunker = null; blower = null; rotating = null; step = SHAPE; trail.length = 0; shapePicked = false; fullPlay = false;
coach.reset(); newToy(); renderUI();
}

const trail = [];
let sqSnap = null;
const confirmEl = (() => {
const d = document.createElement('div'); d.className = 'wsconfirm'; d.hidden = true;
d.innerHTML = '<div class="card glass" role="alertdialog" aria-modal="true"><p></p><div class="crow"><button class="cno"></button><button class="cyes"></button></div></div>';
document.body.appendChild(d); return d;
})();
let confirmCb = null;
function askConfirm(text, yes, no, cb) { confirmEl.querySelector('p').textContent = text; confirmEl.querySelector('.cyes').textContent = yes; confirmEl.querySelector('.cno').textContent = no; confirmCb = cb; confirmEl.hidden = false; }
function answerConfirm(ok) { if (confirmEl.hidden) return; confirmEl.hidden = true; const cb = confirmCb; confirmCb = null; SFX.ui(); if (cb) cb(ok); }
function hideConfirm() { confirmEl.hidden = true; confirmCb = null; }
confirmEl.addEventListener('click', e => { e.stopPropagation(); if (e.target.closest('.cyes')) answerConfirm(true); else if (e.target.closest('.cno') || e.target === confirmEl) answerConfirm(false); });
function goBack() {
if (!trail.length || !confirmEl.hidden) return api.state;
const from = step, to = trail[trail.length - 1];
if (to <= DIP && from >= DRY && decor.history.length) {
askConfirm('Going back to Dip takes your toppings off.', 'Take them off', 'Keep them', ok => { if (ok) goBackSlide(); });
return api.state;
}
return goBackSlide();
}
function goBackSlide() { let out = api.state; clearTimeout(autoT); autoT = null; clearTimeout(dipAutoT); slideUI(-1, () => { const w = step; out = goBackNow(); return step !== w; }); return out; }
function goBackNow() {
if (!trail.length) return api.state;
const from = step, to = trail.pop();
dunker = null; blower = null; rotating = null; demo.stop(); hideConfirm();
if (from === SQ) { undoSqueeze(); fullPlay = false; coach.unmount(); }
if (from === DEC) leaveDecorate();
if (to <= DIP && from >= DRY) decor.clear();
if (from >= DRY && to <= DIP) { T.dry = null; clearDryRing(); }
if (from === DIP) undoDip();
if (from === FILL) closeLid();
step = to;
if (to === DIP && from >= DRY) redip();
if (to === DRY) { startDry(); finishDryNow(); }
if (to === DEC) { setSaucePreset(sauceFor(sel.coat)); decT0 = clock() - 20000; wheel.show(true); renderUI(); layoutWheel(); }
renderUI();
return api.state;
}
function clearCoat() {
if (T.crust) dropCrust();
if (T.sparkle) { T.sparkle.im.removeFromParent(); T.twinkles = T.twinkles.filter(t => t !== T.sparkle); T.sparkle = null; }
T.drips = []; if (T.dripIM) { T.dripIM.removeFromParent(); T.dripIM = null; }
T.wet = 0; T.popped = false;
}
function redip() {
clearCoat();
Object.assign(D, { dipped: false, full: false, goal: null, armGoal: false, wasIn: false, line: -Infinity, d: 0, sub: 0, dripsLeft: 0 });
const k = sel.coat;
if (k && k !== 'none') { if (!D.pot) buildPot(); makeCrust(k); D.liquid.material.color.set(coatHex()).multiplyScalar(0.86); D.potTo = 0; D.liftTo = 1; }
else { D.liftTo = 0; D.potTo = 6; }
}
function closeLid() {
for (const job of T.queue) job.fn(); T.queue = [];
for (const q of T.pieces) if (q.p.y > T.info.cutY - q.r) { q.p.y = T.info.cutY - q.r - 0.05; q.v.y = Math.min(q.v.y, 0); if (q.tgt) q.tgt.y = Math.min(q.tgt.y, q.p.y); }
T.opening = 0; T.openT = 0; T.closed = true; T.plane.constant = T.info.topY + 0.06; T.rim.visible = false; T.needUpdate = true;
}

const SEEN_KEY = 'nie-ws-seen';
let seenSet = (() => { try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]')); } catch (e) { return new Set(); } })();
const seen = k => seenSet.has(k);
function markSeen(k) { seenSet.add(k); try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seenSet])); } catch (e) {} }
const ghostEl = document.getElementById('ghost');
const demo = (() => {
let timers = [], on = null;
const at = (ms, fn) => timers.push(setTimeout(() => { if (on) fn(); }, ms));
const put = (x, y, ms = 0) => { ghostEl.style.transition = `transform ${ms}ms cubic-bezier(.45,0,.25,1), opacity .25s`; ghostEl.style.transform = `translate(${x - 14}px,${y - 6}px)`; };
const press = (v, ring = false) => { ghostEl.classList.toggle('down', v); ghostEl.classList.toggle('ring', ring && v); };
const toyScreen = () => { const w = worldOf(defaultSpot(), 0, new THREE.Vector3()); return screenOf(w); };
const toyMid = () => { const v = T.info.center.clone(); ball.localToWorld(v); return screenOf(v); };
const chipAt = n => { const c = chipsEl.querySelectorAll('.chip')[n], b0 = c && c.getBoundingClientRect(); if (!c || !b0.width) { const t = document.getElementById('tray'), r = t && t.getBoundingClientRect(); return r && r.width ? [r.left + r.width * (0.2 + 0.2 * (n % 4)), r.top + r.height * 0.45] : [innerWidth - SIDE.p / 2, innerHeight - 80]; } const b = b0; return [b.left + b.width / 2, b.top + b.height / 2]; };
const SCRIPTS = {
decorate() {
const y = wheel.stripY + HOOK_PX + wheel.itemPx * 0.45, [tx, ty] = screenOf(worldOf(defaultSpot(-0.7), 0, new THREE.Vector3()));
put(innerWidth * 0.7, y + 60); at(60, () => put(innerWidth * 0.7, y));
at(420, () => { press(true); }); at(470, () => { put(innerWidth * 0.36, y, 520); wheel.kick(-3.2); });
at(1000, () => press(false));
at(1150, () => put(tx, ty, 450));
at(1650, () => press(true)); at(1760, () => { press(false); });
return 2200;
},
dip() { const [x, y] = toyMid(); put(x + 40, y + 90); at(60, () => put(x, y, 380)); at(480, () => press(true, true)); at(1700, () => press(false)); return 2000; },
dry() {
const [x, y] = toyMid(); put(x + 40, y + 120); at(60, () => put(x, y + 60, 380));
at(480, () => { press(true, true); if (!blower) blower = { id: 'demo' }; }); at(1150, () => { press(false); if (blower && blower.id === 'demo') blower = null; }); return 1500;
},
squeeze() { const [x, y] = toyMid(); put(x + 40, y + 80); at(60, () => put(x, y, 380)); at(480, () => press(true, true)); at(1500, () => press(false)); at(1650, () => put(x + 30, y - 10, 200)); at(1850, () => press(true)); at(1950, () => press(false)); return 2200; },
shape() { const [x, y] = chipAt(0); put(x + 30, y + 60); at(60, () => put(x, y, 400)); at(520, () => press(true)); at(640, () => press(false)); return 1000; },
shell() { return SCRIPTS.shape(); }, fill() { return SCRIPTS.shape(); },
};
function play(k) {
stop(); if (!SCRIPTS[k] || !T) return;
on = k; ghostEl.hidden = false; ghostEl.classList.remove('down', 'ring'); void ghostEl.offsetWidth; ghostEl.classList.add('on');
const len = SCRIPTS[k](); markSeen(k);
at(len, () => stop(true));
}
function stop(natural) {
for (const t of timers) clearTimeout(t); timers = [];
const was = on; on = null; ghostEl.classList.remove('on', 'down', 'ring');
if (blower && blower.id === 'demo') blower = null;
if (was === 'decorate') { firstTip(true); showTapHint(); }
}
addEventListener('pointerdown', e => { if (on && !(e.target && e.target.closest && e.target.closest('#replay'))) stop(); }, { capture: true, passive: true });
return { play, stop, get on() { return !!on; } };
})();
function maybeDemo() {
const k = step === DRY ? 'dry' : step === SQ ? 'squeeze' : null;
if (k && !seen(k)) setTimeout(() => { if (STEP_KEYS[step] === k) demo.play(k); }, 650);
}
if (replayEl) replayEl.addEventListener('click', e => { e.stopPropagation(); kickAudio(); demo.play(STEP_KEYS[step]); if (step === DEC) { if (placedCount === 0) firstTip(true); else toolTip(); } else { lastHint = null; renderAsk(); } });
let tipFirst = false, tipTimer = null, placedCount = 0;
function firstTip(v) { tipFirst = v && placedCount === 0; if (tipFirst) hint(PAPER_LOOK ? 'Pick a tool, then touch your squishy with it' : 'Tap a tool, then tap your squishy'); }
function showTip(text) { hint(text); }
const PAPER_TOOL = {
sauce: ['Drag over your squishy to drizzle sauce', ''],
cream: ['Touch your squishy with the bag', 'Tap for a dot, drag for a line'],
berry: ['Tap your squishy to place a berry', 'Each tap brings a different one'],
mint: ['Tap your squishy to place a mint leaf', ''],
shaker: ['Tap your squishy to sprinkle', 'Drag to spread them along'],
sifter: ['Tap your squishy to dust sugar', 'It drifts down like snow'],
};
function toolTip() { if (step === DEC && !demo.on) hint(PAPER_LOOK && PAPER_TOOL[tool.id] ? PAPER_TOOL[tool.id].filter(Boolean).join('\n') : `${tool.name} · ${tool.verb}`); }
function placedOne() {
if (step !== DEC || demo.on) return;
placedCount++;
if (tipFirst) { tipFirst = false; hintOff(); }
}
function decorUI(now) {
if (tapHintAnim && tapHintAnim.playState === 'running') placeTapHint();
if (undoBtn && undoBtn.disabled === decor.canUndo) undoBtn.disabled = !decor.canUndo;
}
function undoDip() {
if (T.crust) dropCrust();
if (T.sparkle) { T.sparkle.im.removeFromParent(); T.twinkles = T.twinkles.filter(t => t !== T.sparkle); T.sparkle = null; }
T.drips = []; if (T.dripIM) { T.dripIM.removeFromParent(); T.dripIM = null; }
for (const o of [...potG.children]) potG.remove(o);
resetDip(); sel.coat = null; T.wet = 0; T.dry = null; clearDryRing();
T.sealed = false; T.seal = 0; T.plane.constant = T.info.cutY; for (const mm of [T.shellMat, T.filmMat, T.innerMat]) { mm.clippingPlanes = [T.plane]; mm.needsUpdate = true; }
T.rim.material.opacity = 0.6; if (!T.rim.parent) ball.add(T.rim);
T.needUpdate = true;
}
function undoSqueeze() {
for (const id of presses.keys()) stopOwned(id);
presses.clear(); squash = stretch = 0; spread.prev = spread.start = null;
const sn = sqSnap; sqSnap = null;
if (sn) { T.pieces = sn.pieces.slice(); for (const { c, shards } of sn.cores) { c.broken = false; c.hp = 1; c.shards = shards; for (const sh of shards) sh.off = 0; if (!c.obj.parent) ball.add(c.obj); } T.milk = sn.milk; }
if (T.inDeb) { for (const k in T.inDeb.IM) T.inDeb.IM[k].removeFromParent(); T.inDeb = null; }
if (T.deb) { for (const k in T.deb) T.deb[k].im.removeFromParent(); T.deb = null; }
if (T.crust) { T.crust.reveal.fill(0); T.crust.craze.fill(0); paintCrust(); }
if (T.sparkle) for (const it of T.sparkle.items) it.on = true;
T.popped = false; T.shellMat.color.set(T.S.color); T.shellMat.transmission = T.S.transmission; T.shellMat.roughness = T.S.rough;
decor.unsqueeze();
T.dirtyGeo = true; T.needUpdate = true; coach.reset();
}
const backEl = document.getElementById('back');
{ const acts = document.querySelector('.uk-acts'), rp = document.getElementById('replay'), hp = document.getElementById('help');
if (acts && rp) { acts.prepend(rp); rp.classList.add('uk-ib'); }
if (acts && hp) { hp.style.display = 'none'; } }
if (backEl) { const row = document.querySelector('.askrow'); if (row) { row.insertBefore(backEl, row.firstChild); backEl.classList.add('rowback'); } }
if (backEl) backEl.addEventListener('click', e => { e.stopPropagation(); kickAudio(); SFX.ui(); goBack(); });

const coach = (() => {
const body = document.body, help = document.getElementById('help'); let timer = null, touched = false;
const fold = () => { clearTimeout(timer); if (step === SQ && fullPlay) body.classList.add('folded'); };
const open = () => { clearTimeout(timer); body.classList.remove('folded'); timer = setTimeout(fold, 6000); };
help.addEventListener('click', e => { e.stopPropagation(); if (body.classList.contains('folded')) { open(); demo.play('squeeze'); } else fold(); });
return {
mount() {
const items = [['hold', 'Hold', ''], ['tap', 'Tap', ''], ['spread', 'Stretch', '']];
if (T.crust) items.push(['rub', 'Rub', '']); else if (T.cores.length) items.push(['rub', 'Rub', 'later']);
items.push(['turn', 'Turn', '']);
coachEl.innerHTML = items.map(([k, l, c]) => `<div class="g ${c}" data-g="${k}">${ICON[k]}<b>${l}</b><i class="ok">✓</i></div>`).join('');
touched = false; open();
},
touched() { if (step === SQ && !touched) { touched = true; clearTimeout(timer); timer = setTimeout(fold, 3500); } },
done(g) { if (step !== SQ) return; const el = coachEl.querySelector('.g[data-g="' + g + '"]'); if (el && !el.classList.contains('done')) { el.classList.add('done'); help.classList.add('ping'); setTimeout(() => help.classList.remove('ping'), 500); } },
soft() { body.classList.add('soft'); if (step === SQ) open(); },
reset() { clearTimeout(timer); body.classList.remove('soft', 'folded'); coachEl.innerHTML = ''; touched = false; },
unmount() { clearTimeout(timer); body.classList.remove('folded'); },
};
})();

const PROP_K = 1.4; let propsR = -1;
function fitProps() {
const props = tableG.children.filter(c => c.isGroup)[0]; if (!props || !T) return;
for (const c of [...props.children]) if (c.userData.tomato) props.remove(c);
const R0 = T.info.maxH + 0.32 + 0.12; let todo = Math.abs(R0 - propsR) > 1e-3;
if (!todo) for (const c of props.children) if (!c.userData.ws0) { todo = true; break; }
if (!todo) return; propsR = R0; const bx = new THREE.Box3(), sz = new THREE.Vector3();
for (const c of props.children) {
let u = c.userData.ws0;
if (!u) {
bx.setFromObject(c); bx.getSize(sz); const ext = Math.max(sz.x, sz.z);
u = c.userData.ws0 = { pos: c.position.clone(), scale: c.scale.clone(), small: ext < 2.2 && sz.y < 1.2, minY: bx.min.y, rad: ext / 2 };
if (u.small) { c.scale.copy(u.scale).multiplyScalar(PROP_K); c.position.y = u.minY - (u.minY - u.pos.y) * PROP_K; }
}
if (!u.small) continue;
const d = Math.hypot(u.pos.x, u.pos.z), need = R0 + u.rad * PROP_K * 0.8;
const f = d > 1e-3 && d < need ? need / d : 1; c.position.x = u.pos.x * f; c.position.z = u.pos.z * f;
}
const sm = props.children.filter(c => c.userData.ws0 && c.userData.ws0.small && c.userData.ws0.rad > 0.15);
for (let it = 0; it < 4; it++) for (let i = 0; i < sm.length; i++) for (let j = i + 1; j < sm.length; j++) {
const a = sm[i], b = sm[j], m = (a.userData.ws0.rad + b.userData.ws0.rad) * PROP_K * 1.08, dx = b.position.x - a.position.x, dz = b.position.z - a.position.z, d = Math.hypot(dx, dz);
if (d < m && d > 1e-3) { const far = Math.hypot(b.position.x, b.position.z) >= Math.hypot(a.position.x, a.position.z) ? b : a, sg = far === b ? 1 : -1; far.position.x += sg * dx / d * (m - d); far.position.z += sg * dz / d * (m - d); }
}
}

let last = clock();
function stepFrame(now) { shadeByClarity();
const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
if (shelf && shelf.browsing) { shelf.frame(dt); renderer.render(scene, camera); frameDrawn(); return; }
fitProps();
if (T.queue.length) { const due = T.queue.filter(j => j.at <= now); T.queue = T.queue.filter(j => j.at > now); for (const j of due) j.fn(); }
if (T.seal && !T.sealed) { const s = smooth(0, 1, (now - T.sealT0) / 700); T.plane.constant = lerp(T.info.cutY, T.info.topY + 0.06, s); T.rim.material.opacity = 0.6 * (1 - s); if (s >= 1) finishSeal(); }
if (T.opening) { T.openT = (T.openT || 0) + dt; const s = smooth(0, 1, T.openT / 0.65); T.plane.constant = lerp(T.info.topY + 0.06, T.info.cutY, s); T.rim.visible = s > 0.05; T.rim.material.opacity = 0.6 * s; if (s >= 1) { T.opening = 0; T.closed = false; } }
const moving = stepPieces(dt);
stepDip(dt, now); if (step === DRY) stepDry(dt); dryer.frame(dt, now / 1000);
const camWant = (step === DIP && D.liftTo) || (step === DRY && D.lift > 0.05) ? 1 : 0;
camPose += clamp(camWant - camPose, -2.2 * dt, 2.2 * dt);
decPose += clamp((step === DEC ? 1 : 0) - decPose, -2.4 * dt, 2.4 * dt);
fillPose += clamp((step === FILL ? 1 : 0) - fillPose, -2 * dt, 2 * dt);
playPose += clamp((step === SQ && fullPlay ? 1 : 0) - playPose, -2.4 * dt, 2.4 * dt);
applyCam();
const S = T.S, crust = T.crust && step === SQ ? T.crust : null, C = crust && crust.C;
const held = [...presses.values()].filter(p => p.held);
if (held.length === 2) {
const [a, b] = held, dist = Math.hypot(a.x - b.x, a.y - b.y);
if (spread.start == null) spread.start = dist;
const want = clamp((dist - spread.start) / 300, 0, 0.6);
if (want > 0.12) coach.done('spread');
if (spread.prev != null && dist - spread.prev > 1.5) {
const g = dist - spread.prev, mid = a.p.clone().add(b.p).multiplyScalar(0.5);
hurtCore(nearestCore(mid, 0.9), g * 0.0016);
knead(mid, g * 0.004);
if (crust) { a.load += g * 0.012 * C.rate / thickness(); b.load += g * 0.012 * C.rate / thickness(); }
if (!crust || revealFrac() > 0.5) squishSound(a, now, g * 0.05);
}
spread.prev = dist; stretch += (want - stretch) * Math.min(1, 10 * dt);
const ax = Math.abs(b.x - a.x) > Math.abs(b.y - a.y) ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
stretchAxis.lerp(ax, 0.2);
} else { spread.prev = null; spread.start = null; stretch += (0 - stretch) * Math.min(1, 6 * dt); }
let total = 0;
for (const [id, pr] of presses) {
const lc = crust ? crustNear(pr.p) : 0; pr.lc = lc;
const maxD = lerp(S.dent, crust ? C.maxDent : S.dent, lc);
pr.r = lerp(S.r, crust ? C.r : S.r, lc); pr.bulge = lerp(S.bulge, 0.18, lc);
if (pr.held) pr.target = Math.min(maxD, (now - pr.t0) / 1000 * 0.55 + 0.06);
const before = pr.depth; pr.depth += (pr.target - pr.depth) * Math.min(1, (pr.held ? 8 : S.spring) * dt);
total += pr.depth;
if (pr.held && now - pr.t0 > 150) {
const core = pr.depth > 0.32 ? nearestCore(pr.p, 0.55) : null;
if (crust && lc > 0.15) {
pr.load += dt * Math.max(0, pr.depth - C.thr) * C.rate * 4 / thickness();
if (pr.load >= 1) { pr.load = 0; if (crackAt(pr.p, C.crackR * (1 + 0.3 * Math.min(pr.cracks, 4)), id)) coach.done('hold'); pr.cracks++; }
else if (pr.load > 0.35 && now > pr.nextCreak) { crackSound(C.vol * (0.12 + pr.load * 0.22), C.pitch * 1.05, id, C.round); pr.nextCreak = now + 160 + Math.random() * 180; }
else if (sel.coat === 'softwax' && pr.depth > before + 2e-4) squishSound(pr, now, pr.depth);
} else if (core) {
hurtCore(core, dt * (pr.depth - 0.3) * 1.6); coach.done('hold');
if (now > pr.nextGrain && pr.depth > 0.38) { waxCrack(0.3 + (pr.depth - 0.38) * 2.4, id); pr.nextGrain = now + 130 + Math.random() * 170; }
} else if (T.inDeb && pr.depth > 0.18 && now > pr.nextCrack) {
const n = crumble(toward(pr.p, 0.72), 0.45 + pr.depth * 0.5, 2);
if (n) { waxCrack(Math.min(1.1, 0.4 + n * 0.2 + pr.depth * 0.4), id); coach.done('hold'); }
else if (pr.depth > before + 2e-4) squishSound(pr, now, pr.depth);
pr.nextCrack = now + (n ? 120 + Math.random() * 140 : 90);
} else if (pr.depth > before + 2e-4) { squishSound(pr, now, pr.depth); if (now - pr.t0 > 700) coach.done('hold'); }
}
if (!pr.held && pr.depth < 0.002) { presses.delete(id); T.dirtyGeo = true; T.needUpdate = true; }
}
for (const pr of presses.values()) if (T.inDeb && pr.depth > 0.05) pushBits(toward(pr.p, 0.8), pr.depth * 6 * dt);
if (step === SQ) for (const pr of presses.values()) if (pr.held) decor.squeeze(pr.p, pr.depth, dt, pr.r * 0.75);
const rf = revealFrac(), soft = crust ? lerp(C.soft, 1, rf) : 1, stretchK = crust ? lerp(0.25, S.stretch, rf) : S.stretch;
squash += (Math.min(0.35, total * 0.4) * soft - squash) * Math.min(1, 8 * dt);
const sx = 1 + squash * 0.35 + stretch * Math.abs(stretchAxis.x) * stretchK, sz = 1 + squash * 0.35 + stretch * Math.abs(stretchAxis.z) * stretchK;
ball.scale.set(sx, 1 - squash * 0.45 - stretch * 0.35 * (stretchK / 0.75), sz);
let enterY = 0, enterSq = 0;
if (T.enter) {
T.enter.t = (T.enter.t || 0) + dt;
const tau = T.enter.t, G = 22, H0 = 2.6, tl = Math.sqrt(2 * H0 / G);
if (tau < tl) { enterY = H0 - 0.5 * G * tau * tau; enterSq = -0.06 * smooth(0, tl, tau); }
else {
const u = tau - tl, vb = G * tl * 0.16; enterY = Math.max(0, vb * u - 0.5 * G * u * u); enterSq = 0.22 * Math.exp(-6.5 * u) * Math.cos(18 * u);
if (!T.enter.landed) { T.enter.landed = true; SFX.thud(); }
if (u > 1.3) T.enter = null;
}
} else if (T.jig) { T.jigT = (T.jigT || 0) + dt; const u = T.jigT; enterSq = 0.1 * Math.exp(-6 * u) * Math.sin(17 * u); if (u > 1) { T.jig = null; T.jigT = 0; } }
if (enterSq) { ball.scale.y *= 1 - enterSq; ball.scale.x *= 1 + enterSq * 0.45; ball.scale.z *= 1 + enterSq * 0.45; }
ball.visible = T.shown;
ball.position.y = FLOOR * (1 - ball.scale.y) + toyLift() + enterY;
const deforming = presses.size > 0 || !!T.dirtyGeo;
if (presses.size || T.needUpdate || moving || T.dirtyGeo) { updateBody(); T.needUpdate = false; }
stepDecor(dt, now, deforming);
updateInnerDebris(dt); updateFallen(dt); updateDropping(dt); updateDrips(dt);
twinkle(dt, presses.size > 0 || stretch > 0.05);
if (T.milk > 0) { T.shellMat.color.set(S.color).lerp(new THREE.Color(S.milk), T.milk * 0.55); T.shellMat.transmission = S.transmission * (1 - T.milk * 0.3); T.shellMat.roughness = S.rough + T.milk * 0.15; }
if (tray) tray.frame(dt);
renderer.render(scene, camera); frameDrawn();
}
let shadowK = -1;
function shadeByClarity() {
const m = T && T.shellMat; if (!m) return;
const k = 0.62 * (1 - 0.55 * (m.transmission || 0));
if (Math.abs(k - shadowK) > 0.005) { shadowK = k; setShadowStrength(k); }
}
function frame() { stepFrame(clock()); requestAnimationFrame(frame); }

let fakeId = 900;
const api = {
setStep(n) {
if (typeof n === 'string') { n = n.toLowerCase(); n = STEP_KEYS.indexOf(n === 'skin' ? 'shell' : n); }
n = clamp(n | 0, 0, 6);
if (n === 0) { startOver(); return api.state; }
while (step < n) {
if (step === SHAPE && !T.shown) pick('shape', sel.shape);
if (step === DIP && n >= DRY && sel.coat && sel.coat !== 'none' && !D.dipped) api.dip(1500);
if (step === DIP && n === DRY && (!sel.coat || sel.coat === 'none')) break;
if (step === DRY) finishDryNow();
const was = step; goNext(); if (step === was) break;
if (step === DIP && T.seal && !T.sealed) finishSeal();
}
return api.state;
},
pick,
dip(holdMs = 800) {
if (step < DIP) api.setStep(DIP);
if (step !== DIP) return api.state;
if (!sel.coat || sel.coat === 'none') pickCoat('hardwax');
for (let i = 0; i < 120 && !(D.lift > 0.97 && Math.abs(D.potX) < 0.05); i++) api.tick(1);
const id = fakeId++; down({ pointerId: id, clientX: innerWidth / 2, clientY: innerHeight / 2 });
api.tick(Math.ceil(holdMs / 33)); up({ pointerId: id });
api.tick(40); return api.state;
},
back: () => goBack(),
confirm: yes => { answerConfirm(!!yes); return api.state; },
restart: () => { askStartOver(); return api.state; },
play: on => { playFull(on !== false); return api.state; },
get ui() { return { title: askEl.querySelector('b')?.textContent, line: askEl.querySelector('span')?.textContent, next: nextEl.hidden ? null : nextEl.textContent, nextOn: !nextEl.disabled, chips: [...chipsEl.querySelectorAll('[data-k]')].map(b => b.dataset.k + (b.classList.contains('on') ? '*' : '') + (b.disabled ? '-' : '')), steps: stepsEl.textContent, confirm: confirmEl.hidden ? null : confirmEl.querySelector('p').textContent, full: fullPlay }; },
select(id) { const i = TOOLS.findIndex(t => t.id === id); if (i < 0) return null; if (step !== DEC) api.setStep(DEC); wheel.goTo(i); return tool.id; },
slot(id) { const i = TOOLS.findIndex(t => t.id === id); const [x, y] = wheel.toolTop(i); return { x: Math.round(x), y: Math.round(y + wheel.itemPx * 0.35), away: rigs[i].drop > 0.001 || rigs[i].mode !== 'rest', off: +wheel.offsetOf(i).toFixed(2) }; },
get ready() { return readyLog.slice(); },
get toppings() { const its = decor.items; return { cream: its.filter(i => i.kind === 'cream').length, flat: +Math.max(0, ...its.map(i => i.flat)).toFixed(2), berries: its.filter(i => i.kind === 'berry').length, burst: its.filter(i => i.burst).length, juice: its.filter(i => i.kind === 'juice').length, sink: decor.sinkMax, sugar: decor.dotCount, snow: snowLive }; },
get demo() { return demo.on; },
tap(x, y) {
if (x == null) return api.tapDir(0.15, 1, 0.35);
const id = fakeId++, e = { pointerId: id, clientX: x * innerWidth, clientY: y * innerHeight, type: 'pointerdown' };
down(e); api.tick(2); up({ ...e, type: 'pointerup' }); return decor.history.length;
},
tapDir(x, y, z) { const at = surfaceFrom(T.info.center.clone().add(new THREE.Vector3(x, y, z))); const v = worldOf(at, 0, new THREE.Vector3()).project(camera); return api.tap((v.x + 1) / 2, (1 - v.y) / 2); },
undo: () => decor.undo(),
get decor() { const r = activeRig(); return { tool: tool.id, steps: decor.history.length, items: decor.items.length, sprinkles: decor.sprinkleCount, sugar: decor.dotCount, sauce: decor.strokes.length, wheel: +wheel.shown.toFixed(2), stripY: Math.round(wheel.stripY), barBottom: Math.round(barBottom), rig: { mode: r.mode, x: Math.round(r.sx), y: Math.round(r.sy), drop: +r.drop.toFixed(2), queue: r.queue.length }, ring: { pos: +wheel.pos.toFixed(3), vel: +wheel.vel.toFixed(2), target: wheel.target }, squeezeBtn: !nextEl.hidden }; },
dry() { if (step === DIP && D.dipped) goNext(); if (step === DRY) { finishDryNow(); renderUI(); } return api.state; },
press(x, y, ms = 800) {
if (x == null) { const v = T.info.center.clone(); ball.localToWorld(v); v.project(camera); x = (v.x + 1) / 2; y = (1 - v.y) / 2; }
const id = fakeId++, e = { pointerId: id, clientX: x * innerWidth, clientY: y * innerHeight };
down(e); api.tick(Math.ceil(ms / 33)); up(e); api.tick(15); return api.state;
},
tick(n = 1) { for (let i = 0; i < n; i++) { skew += 33; stepFrame(clock()); } },
get state() {
return { step: STEP_KEYS[step], shape: sel.shape, shell: sel.shell, skin: sel.skin, coat: sel.coat, coatColour: coatHex(), cover: +coverFrac().toFixed(2), full: D.full, poured: { ...T.counts }, pieces: T.pieces.length, settling: T.pieces.filter(q => !q.rest).length,
sealed: T.sealed, dipped: D.dipped, coatLevel: T.crust ? T.crust.level : 0, covered: T.crust ? T.crust.covered : 0, wet: +T.wet.toFixed(2), dry: !!(T.dry && T.dry.done),
cracked: +revealFrac().toFixed(2), waxBalls: T.cores.length, burst: T.cores.filter(c => c.broken).length, chipsOnTable: T.deb ? Object.values(T.deb).reduce((s, d) => s + d.list.length, 0) : 0,
sounds: Object.fromEntries(Object.entries(pools).map(([k, v]) => [k, v.length])), audio: actx && actx.state };
},
};
api.shelf = shelf;
api.recipe = () => recipeOf();
api.twinkle = (i = step) => { const w = stepsEl.querySelectorAll('b')[i]; if (w) { const [x, y] = btnMid(w); twinkleBurst(x, y); SFX.twinkle(); } return sparkEl.querySelectorAll('b.tw').length; };
window.__ws = api;
window.__tick = n => api.tick(n);
window.__dbg = { scene, camera, ball, group, presses, get T() { return T; }, D, decor, wheel, rigs, decoG, get trail() { return trail.slice(); }, SFX, get actx() { return actx; }, get round() { return round; }, get master() { return master; } };

newToy(); resize(); renderUI();
if (shelf) shelf.enter();
requestAnimationFrame(frame);
