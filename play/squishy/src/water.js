import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { table, frameCamera, fitToy, getTurn, setTurn, setHomeView } from './stage.js';
setHomeView({ yaw: 0, pitch: 0.12 });   // 12-10 21:4x she: start low, nearly eye level with the bag (matched to her screenshot)
import { playCoach } from './chrome.js';
import { afterFirstFrame } from './nav.js';
import { entrance } from './entrance.js';

// Water bag: a clear plastic pouch (heat-crimped top, bottom seam folded under) standing up on the table, full of blue liquid,
// snowflake sequins and 8 white-and-blue wax balls. Press a ball until it cracks into fluffy white flakes;
// rub and the white swirls through the blue as soft milky wisps.

// one game clock; the test stepper can fast-forward it without breaking real frames
let skew = 0; const clock = () => performance.now() + skew;
const rnd = (a, b) => a + Math.random() * (b - a);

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

const FLOOR = -0.9;                     // table top
const tableGroup = table(FLOOR); scene.add(tableGroup);
// 12-10 r4 she: the table's back edge cut across the bag as a crisp line. On this page that rolled edge sits in the far haze:
// it keeps its shape but takes on 45% of the room's haze colour, so it reads as far away and its edge is less hard.
// It gets its own material that copies stage.js's shared one each frame, so scene switches still recolour it.
{
  const lip = tableGroup.children.find(o => o.isMesh && o.geometry && o.geometry.type === 'CylinderGeometry');
  if (lip) {
    const shared = lip.material, own = shared.clone(), hazeC = new THREE.Color(), LIP_HAZE = 0.45;
    lip.material = own;
    lip.onBeforeRender = (r, sc) => {
      own.color.copy(shared.color); own.roughness = shared.roughness;
      if (sc.fog) own.color.lerp(hazeC.copy(sc.fog.color), LIP_HAZE);
    };
  }
}
// 12-10 ux: the two star cookie cutters of the baking-tray scene stood right behind the pouch and poked out on both sides.
// Moved aside they were still cut off at the screen edge, so on this page they are put away. stage.js rebuilds the props on
// every scene change, so this runs each frame. It looks one level into each child of the table (the props group among them),
// not at a fixed index: stage.js adds parts to the table now and then.
function tuckProps() {
  for (const grp of tableGroup.children) for (const m of grp.children) if (m.isMesh && m.visible && isStarCutter(m.geometry)) m.visible = false;
}
function isStarCutter(g) {   // an extruded ring with 10 corners (the cutting board is extruded too, so the shape is checked)
  if (!g || g.type !== 'ExtrudeGeometry') return false;
  if (g.userData.star === undefined) { const sh = [].concat(g.parameters.shapes)[0]; g.userData.star = !!sh && sh.holes.length === 1 && sh.getPoints().length === 11; }
  return g.userData.star;
}

const group = new THREE.Group(); scene.add(group);   // turns with the drag
// 12-10b: the pouch stands up on the table. Everything inside is built in the pouch's own frame
// (x across, z from the top seam -HZ down to the bottom +HZ, y = out of the front face) and this
// pivot stands that frame upright: local +y faces the camera, local +z points down at the table.
const HX = 0.92, HZ = 1.22;      // half width / half height of the liquid part
const pivot = new THREE.Group(); pivot.rotation.x = Math.PI / 2; pivot.position.y = FLOOR + HZ + 0.004; group.add(pivot);
const bag = new THREE.Group(); pivot.add(bag);       // squashes under the fingers

// ---------- bag shape: a standing pillow. u across (x), v top-to-bottom (z), both -1..1 ----------
const T = 0.56, B = 0.32;         // how far the front / the back bulge out, at the fattest point. 12-11 r6 she: "from the side it looks like one thin sheet": was 0.44 / 0.22
const Y0 = 0;                     // the seam plane
const CRIMP = 0.24;               // crimped strip along the top
// the water sinks: the bag is fattest a little below the middle, rounds off onto the table at the bottom
// and thins out gently up to the crimped top
const vProfile = v => {
  const c = 0.28;
  if (v < c) { const w = (c - v) / (1 + c); return Math.pow(Math.max(0, 1 - Math.pow(w, 3.5)), 0.6); }
  const w = (v - c) / (1 - c); return Math.pow(Math.max(0, 1 - w * w), 0.5);
};
const puffF = (u, v) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 3.4)), 0.5) * vProfile(v);   // 12-11 r6: rounder across (was ^6, a flat slab with a sudden edge)
const topBase = (x, z) => Y0 + T * puffF(x / HX, z / HZ);
const bottomAt = (x, z) => Y0 - B * puffF(x / HX, z / HZ);   // the back face (still called "bottom": the far side of the liquid)

const NU = 40, NV = 54;
function gridGeo(withBottom) {
  const pos = [], uv = [], idx = [];
  const faces = withBottom ? [1, -1] : [1];
  for (const side of faces) {
    const base = pos.length / 3;
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const u = i / NU * 2 - 1, v = j / NV * 2 - 1, x = u * HX, z = v * HZ;
      pos.push(x, side > 0 ? topBase(x, z) : bottomAt(x, z), z); uv.push((u + 1) / 2, 1 - (v + 1) / 2);
    }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
      const a = base + j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d = c + 1;
      if (side > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
const TOPN = (NU + 1) * (NV + 1);     // first TOPN vertices of the shell are the top face
const shellGeo = gridGeo(true);
const topRest = shellGeo.attributes.position.array.slice(0, TOPN * 3);
const topNrm = shellGeo.attributes.normal.array.slice(0, TOPN * 3);
const topPuff = new Float32Array(TOPN); for (let i = 0; i < TOPN; i++) topPuff[i] = puffF(topRest[i * 3] / HX, topRest[i * 3 + 2] / HZ);

// the liquid: deep blue (it renders lighter than picked), a little of its own colour so it reads blue on any table
const BLUE = new THREE.Color(0x1a73c4), MILKY = new THREE.Color(0x9cc4ec);
const liquidMat = new THREE.MeshPhysicalMaterial({
  color: BLUE.clone(), transmission: 0.84, thickness: 0.45, roughness: 0.08, ior: 1.33,
  attenuationColor: new THREE.Color(0x0e55a8), attenuationDistance: 1.3,   // 12-11 16:5x she: a touch lighter and a touch more blue-green (was 1556b8 / 0a3f9e / 06245e)   // 12-10 r5: was 0.55; with SEE.clear below, the room reads softly through the water again
  emissive: new THREE.Color(0x073266), emissiveIntensity: 0.35,
  clearcoat: 1, clearcoatRoughness: 0.05, specularIntensity: 1,
});
liquidMat.depthWrite = false;   // things inside draw over the liquid so their colours stay true
const shell = new THREE.Mesh(shellGeo, liquidMat); shell.castShadow = true; bag.add(shell);
// 12-10 r4 she: a crisp horizontal line cut across the whole bag. Measured cause: the room behind the table has two see-through layers
// (rooms.js, transparent, renderOrder -32 / -22). three draws see-through things after the water, and the water writes no depth
// (so the balls inside stay visible), so those two layers were painted straight over the bag, sharp and unrefracted, and they end
// exactly at the table's back edge. This invisible copy of the bag's back wall writes depth first in the see-through pass:
// anything behind the bag is now hidden behind it, anything inside it still shows. The room then only reaches the eye through
// the water's own refraction, which blurs and bends it (SEE below).
const shellDepth = new THREE.Mesh(shellGeo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, transparent: true, side: THREE.BackSide }));
shellDepth.renderOrder = -100; shellDepth.userData.noFit = true; bag.add(shellDepth);

// the plastic film on top: a faint glossy sheet drawn after the contents, so its glare sits over them
const filmGeo = gridGeo(false);
const film = new THREE.Mesh(filmGeo, new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.06, depthWrite: false, specularIntensity: 1 }));
film.renderOrder = 5; bag.add(film);

// heat-crimped ends: flat ribbed plastic with a zigzag cut edge
function crimpTexture() {   // 12-10 13:5x: she said the top seam didn't read as plastic. Now a clear film: pressed seal ribs, glossy streaks, a bright cut edge
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = 'rgba(214,224,236,0.28)'; x.fillRect(0, 0, 512, 128);
  for (let y = 8; y < 112; y += 3.2) { x.fillStyle = `rgba(255,255,255,${rnd(0.5, 0.75)})`; x.fillRect(0, y, 512, 1); x.fillStyle = `rgba(80,95,120,${rnd(0.22, 0.34)})`; x.fillRect(0, y + 1.3, 512, 0.9); }   // heat-seal ribs
  for (let i = 0; i < 9; i++) { const cx = rnd(0, 512), w = rnd(10, 40); const g = x.createLinearGradient(cx - w, 0, cx + w, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${rnd(0.25, 0.5)})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(cx - w, 0, w * 2, 128); }   // glossy crinkle streaks
  x.fillStyle = 'rgba(120,140,170,0.35)'; x.fillRect(0, 0, 512, 4);   // the line where the film meets the water
  const g = x.createLinearGradient(0, 110, 0, 128); g.addColorStop(0, 'rgba(255,255,255,0.1)'); g.addColorStop(1, 'rgba(255,255,255,0.85)'); x.fillStyle = g; x.fillRect(0, 110, 512, 18);   // the cut edge catches light
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; return t;
}
const crimpMat = new THREE.MeshPhysicalMaterial({ map: crimpTexture(), color: 0xffffff, transparent: true, opacity: 1, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, specularIntensity: 1, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false });
function crimpStrip(sign) {
  const K = 46, pos = [], uv = [], idx = [];
  for (let i = 0; i <= K; i++) {
    const s = i / K, x = (s * 2 - 1) * HX;
    const zig = (i % 2 ? 0.045 : 0), wav = Math.sin(s * 19) * 0.01 + Math.sin(s * 53 + 1.7) * 0.012 + (i % 4 < 2 ? 0.008 : -0.008);   // thin film crinkles, so the light breaks across it
    // a flat fin standing out of the seam (sign -1 = the top), zigzag cut edge, a little wavy, leaning back a touch
    pos.push(x, Y0, sign * HZ); uv.push(s * 3, 0);
    pos.push(x, Y0 + wav, sign * (HZ + CRIMP * 0.5)); uv.push(s * 3, 0.5);
    pos.push(x, Y0 - 0.02 + wav * 2, sign * (HZ + CRIMP + zig)); uv.push(s * 3, 1);
  }
  for (let i = 0; i < K; i++) for (let r = 0; r < 2; r++) { const a = i * 3 + r, b = a + 3; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, crimpMat); m.castShadow = true; m.renderOrder = 4; return m;
}
bag.add(crimpStrip(-1));   // only the top: the bottom seam sits on the table (a folded-under strip showed through the clear liquid)

// ---------- milk in the water (12-10b) ----------
// The white that comes out of a cracked ball is painted as density into one canvas (only its alpha counts).
// Three thin sheets at different depths in the liquid read that canvas through a slowly drifting warp and a
// marble-vein mask, and their opacity saturates softly: so it shows as layered translucent wisps with the blue
// always coming through, never as an opaque white mass or a flat disc.
const MW = 512, MH = Math.round(512 * HZ / HX);
const mCan = document.createElement('canvas'); mCan.width = MW; mCan.height = MH;
const mx = mCan.getContext('2d', { willReadFrequently: true });
const marbleTex = new THREE.CanvasTexture(mCan); marbleTex.colorSpace = THREE.SRGBColorSpace;
const canBlur = typeof mx.filter === 'string';   // Safari 18+ / Chrome; older phones get the layered-stroke fallback
// tileable fbm noise: r,g drive the drift warp, b the marble veins
const noiseT = (() => {
  const N = 128, data = new Uint8Array(N * N * 4);
  for (let ch = 0; ch < 3; ch++) {
    const oct = [4, 8, 16, 32].map(L => ({ L, v: Float32Array.from({ length: L * L }, Math.random) }));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let s = 0, amp = 0.5, tot = 0;
      for (const { L, v } of oct) {
        const fx = x / N * L, fy = y / N * L, i0 = Math.floor(fx), j0 = Math.floor(fy), i1 = (i0 + 1) % L, j1 = (j0 + 1) % L;
        let tx = fx - i0, ty = fy - j0; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        const a = v[j0 * L + i0] + (v[j0 * L + i1] - v[j0 * L + i0]) * tx, b = v[j1 * L + i0] + (v[j1 * L + i1] - v[j1 * L + i0]) * tx;
        s += (a + (b - a) * ty) * amp; tot += amp; amp *= 0.5;
      }
      data[(y * N + x) * 4 + ch] = Math.round(s / tot * 255);
    }
  }
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
})();

// ---------- the water moves (12-10 flow) ----------
// She said: the water inside doesn't flow at all, no reflection, just flat pure blue. Now the liquid carries slow
// currents (darker and lighter bands, bright caustic threads), is pale where it's thin and deep blue where it's thick,
// has a little air under the top seam with a sloshing waterline, and a finger pushes the liquid away, rubbing stirs
// swirls, letting go sends a ripple back that settles in about 1.5 s. One flow field drives it all: the shaders warp
// their patterns with it, and the sequins, balls and flakes are moved by the same numbers on the CPU.
const AIR = 0.12;   // height of the air pocket under the top seam, at rest
const flow = { t: 0, act: 0, level: 0, levelV: 0, tilt: 0, tiltV: 0, rip: 0.006, swirls: [], waves: [], camA: null };
const v4s = n => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0.34));
const flowU = { uNoise: { value: noiseT }, uFT: { value: 0 }, uPush: { value: v4s(4) }, uSwirl: { value: v4s(6) }, uWave: { value: v4s(4) }, uLine: { value: new THREE.Vector4(-HZ + AIR, 0, 0.006, 0.003) }, uR0: { value: new THREE.Vector3(0, 0, 1) } };
const FLOW_GLSL = `
#define FHX ${HX.toFixed(4)}
#define FHZ ${HZ.toFixed(4)}
uniform sampler2D uNoise; uniform float uFT; uniform vec4 uPush[4]; uniform vec4 uSwirl[6]; uniform vec4 uWave[4]; uniform vec4 uLine; uniform vec3 uR0;
// where to read the liquid's pattern for the point p (pouch x, z): fingers push it out, release ripples, rubbing twists it
vec2 flowWarp(vec2 p, out float stir) {
  vec2 q = p; stir = 0.0;
  for (int i = 0; i < 4; i++) { vec4 s = uPush[i]; vec2 d = p - s.xy; float g = exp(-dot(d, d) * 6.0); q -= d * g * s.z * 2.4; stir += g * s.z * 2.5; }
  for (int i = 0; i < 4; i++) { vec4 s = uWave[i]; vec2 d = p - s.xy; float r = length(d) + 1e-3; float k = (r - s.z * 0.9) * 5.5; float ring = exp(-k * k); float w = s.w * exp(-s.z * 2.2) * sin(r * 16.0 - s.z * 14.0); q -= d / r * ring * w * 0.12; stir += ring * abs(w) * 2.0; }
  for (int i = 0; i < 6; i++) { vec4 s = uSwirl[i]; vec2 d = q - s.xy; float g = exp(-dot(d, d) / (s.w * s.w + 1e-4)); float a = s.z * g; float c = cos(a), sn = sin(a); q = s.xy + vec2(c * d.x - sn * d.y, sn * d.x + c * d.y); stir += abs(s.z) * g * 0.5; }
  return q;
}
float waterLine(float x) { return uLine.x + uLine.y * x + uLine.z * sin(x * 5.0 - uFT * 1.6) + uLine.w * sin(x * 13.0 + uFT * 2.7); }
`;
// per-vertex: rest x, rest z, how thick the liquid is there right now (0 thin .. 1 the fattest point at rest)
function addFlowAttr(geo, n) {
  const p = geo.attributes.position.array, a = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < geo.attributes.position.count; i++) { a[i * 3] = p[i * 3]; a[i * 3 + 1] = p[i * 3 + 2]; a[i * 3 + 2] = i < n ? puffF(p[i * 3] / HX, p[i * 3 + 2] / HZ) : 1; }
  const at = new THREE.BufferAttribute(a, 3); at.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aFlow', at); return at;
}
const shellFlow = addFlowAttr(shellGeo, TOPN); addFlowAttr(filmGeo, TOPN);
const FLOW_VERT = s => 'attribute vec3 aFlow;\nvarying vec3 vRest;\n' + s.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvRest = aFlow;');
// the liquid: currents, caustics, thin = pale / thick = deep, air above the waterline with a bright meniscus
const SEE = { blur: 0.42, wobble: 0.12, clear: 0.45 };   // 12-10 r5 she: "a bit too non-transparent now": clear = how much of the blue tint is lifted off what is seen through (0 = the r4 even blue)   // 12-10 r4: how blurred / how bent the room and table look through the water (see the transmission replace below)
liquidMat.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, flowU);
  sh.vertexShader = FLOW_VERT(sh.vertexShader);
  sh.fragmentShader = FLOW_GLSL + 'varying vec3 vRest;\n#define SEE_BLUR ' + SEE.blur.toFixed(2) + '\n#define SEE_WOBBLE ' + SEE.wobble.toFixed(2) + '\n#define SEE_CLEAR ' + SEE.clear.toFixed(2) + '\n' + sh.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>
	float fStir; vec2 fq = flowWarp(vRest.xy, fStir);
	float ft = uFT;
	vec2 fw = texture2D(uNoise, fq * 0.32 + vec2(ft * 0.010, -ft * 0.016)).rg - 0.5;
	float fn1 = texture2D(uNoise, fq * 0.45 + fw * 0.9 + vec2(-ft * 0.018, ft * 0.027)).b;
	float fn2 = texture2D(uNoise, fq * 0.95 - fw * 0.6 + vec2(ft * 0.024, ft * 0.011)).r;
	float cur = smoothstep(0.34, 0.66, fn1 * 0.65 + fn2 * 0.35);
	float fc1 = texture2D(uNoise, fq * 1.25 + fw * 1.2 + vec2(ft * 0.045, -ft * 0.035)).g;
	float fc2 = texture2D(uNoise, fq * 1.55 - fw * 1.0 + vec2(-ft * 0.04, -ft * 0.028)).b;
	float cmask = smoothstep(0.42, 0.62, texture2D(uNoise, fq * 0.22 + vec2(ft * 0.006, ft * 0.009)).g);   // light gathers in patches
	float caus = pow(max(0.0, 1.0 - abs(fc1 - fc2) * 4.0), 4.0) * (0.3 + 0.7 * cmask);
	float below = vRest.y - waterLine(vRest.x);
	float wet = smoothstep(-0.004, 0.012, below);
	float menis = exp(-(below / 0.011) * (below / 0.011));
	float fTh = clamp(vRest.z, 0.0, 1.2);
	vec3 deep = diffuseColor.rgb * mix(0.45, 1.35, cur);
	deep = mix(deep, vec3(0.42, 0.66, 0.95), (1.0 - smoothstep(0.0, 0.75, fTh)) * 0.32);
	// 12-11 r6: where the bag curves away from you, you look through more water at a slant, so it reads deeper there. That gradient is the volume
	float fRim = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
	deep *= mix(1.0, 0.5, smoothstep(0.25, 0.85, fRim));
	float fUnder = (below - 0.03) / 0.022; deep *= 1.0 - 0.4 * exp(-fUnder * fUnder);   // the curved surface just under the waterline reads darker
	diffuseColor.rgb = mix(vec3(0.74, 0.82, 0.92), deep, wet);
	float fThick = mix(0.03, (0.2 + 1.3 * fTh) * mix(0.75, 1.3, cur), wet);
	totalEmissiveRadiance = totalEmissiveRadiance * wet * mix(0.5, 1.4, cur)
	  + wet * smoothstep(0.55, 1.0, cur) * vec3(0.03, 0.1, 0.25)
	  + wet * caus * vec3(0.4, 0.72, 1.0) * (0.15 + 0.6 * min(1.0, fStir)) * (0.35 + 0.65 * min(1.0, fTh))
	  + menis * vec3(0.85, 0.93, 1.0) * 0.9;`)
    // 12-10 r4 she: the table's back edge showed through the bag as one crisp line. What is seen through the water is now blurred
    // (as if rough 0.9; the surface itself keeps its 0.08 gloss) and bent a little by a slow wobble, the way real water and soft plastic smear it
    .replace('#include <transmission_fragment>', THREE.ShaderChunk.transmission_fragment.replace('material.thickness = thickness;', 'material.thickness = thickness * fThick;')
      .replace('vec4 transmitted = getIBLVolumeRefraction(\n\t\tn, v, material.roughness,', `vec2 fWob = texture2D(uNoise, vRest.xy * vec2(0.55, 0.4) + vec2(uFT * 0.004, -uFT * 0.003)).rg - 0.5;
	n = normalize(n + vec3(fWob * SEE_WOBBLE, 0.0));
	vec4 transmitted = getIBLVolumeRefraction(\n\t\tn, v, max(material.roughness, SEE_BLUR),`).replace('material.diffuseContribution, material.specularColorBlended', 'mix(material.diffuseContribution, vec3(0.86, 0.93, 1.0), SEE_CLEAR), material.specularColorBlended') + `
	// the air pocket: where nothing solid is behind it, three's refraction buffer is blank white, so let the page show through instead
	float fClear = (1.0 - wet) * clamp((1.0 - transmitted.a) / 0.4, 0.0, 1.0);
	totalDiffuse *= 1.0 - 0.85 * fClear;
	material.transmissionAlpha = mix(material.transmissionAlpha, 0.14, fClear);`);
};
// the film: real environment reflections at full strength (no longer scaled down by the film's 7% opacity),
// plus a soft window reflection that bends with the bag's dents, fresnel glints at the sides and bright seam edges
film.material.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, flowU);
  sh.vertexShader = FLOW_VERT(sh.vertexShader);
  sh.fragmentShader = FLOW_GLSL + `varying vec3 vRest;
float pane(vec2 p, vec2 c, vec2 h, float s) { vec2 d = abs(p - c) - h; float o = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); return 1.0 - smoothstep(-s, s, o); }
` + sh.fragmentShader.replace('#include <opaque_fragment>', `
	vec3 fN = normal; vec3 fV = geometryViewDir;
	float fres = pow(1.0 - clamp(dot(fN, fV), 0.0, 1.0), 4.0);
	vec3 fR = reflect(-fV, fN);
	vec3 fez = normalize(uR0), fex = normalize(cross(vec3(0.0, 1.0, 0.0), fez)), fey = cross(fez, fex);
	vec2 fp = vec2(dot(fR, fex), dot(fR, fey));   // the reflected direction, measured around the one at the middle of the front
	fp.x += (texture2D(uNoise, vRest.xy * vec2(0.6, 0.25) + vec2(0.0, uFT * 0.004)).r - 0.5) * 0.07;   // the film isn't perfectly flat
	// a tall window to the left (two panes) and a thin bright strip to the right; the bag's curve and dents bend them
	float win = pane(fp, vec2(-0.12, 0.05), vec2(0.022, 0.55), 0.02) + 0.8 * pane(fp, vec2(-0.07, 0.05), vec2(0.01, 0.55), 0.01) + 0.6 * pane(fp, vec2(0.16, 0.1), vec2(0.005, 0.6), 0.006);
	float fu = abs(vRest.x) / FHX, fv = vRest.y / FHZ;
	float seam = smoothstep(0.965, 0.997, fu) * (0.35 + 0.65 * fres) + smoothstep(0.97, 0.997, fv) * 0.5;
	seam *= 0.5 + texture2D(uNoise, vec2(vRest.y * 1.3 + fp.y * 0.6, vRest.x * 1.3 + fp.x * 0.6)).g;
	float glint = win * (0.26 + 0.74 * fres) + fres * 0.4 + seam * 0.45;
	vec3 fSpec = max(outgoingLight - totalDiffuse, vec3(0.0));
	vec3 fS = fSpec * 1.3;
	vec3 fAdd = fS / (1.0 + fS) * 0.85 + vec3(1.0, 0.99, 0.97) * glint;   // highlights (the lamp's hot spot rolled off softly), added on screen after the colour conversion
	gl_FragColor = vec4(totalDiffuse, diffuseColor.a);`).replace('#include <colorspace_fragment>', `#include <colorspace_fragment>
	gl_FragColor.rgb = gl_FragColor.rgb * gl_FragColor.a + fAdd;   // the faint film veil as before, plus the glints at full strength`);
};
Object.assign(film.material, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
// the same flow on the CPU, for the things floating in it
const fclamp = THREE.MathUtils.clamp;
function jsLine(x) { const L = flowU.uLine.value; return L.x + L.y * x + L.z * Math.sin(x * 5 - flow.t * 1.6); }
function carry(x, z, out) {   // where a point in the liquid is carried to by fingers right now (the inverse of flowWarp)
  let ox = 0, oz = 0;
  for (const s of flowU.uPush.value) { if (s.z <= 0) continue; const dx = x - s.x, dz = z - s.y, g = Math.exp(-(dx * dx + dz * dz) * 6) * s.z * 2.4; ox += dx * g; oz += dz * g; }
  for (const s of flowU.uWave.value) { if (s.w <= 0) continue; const dx = x - s.x, dz = z - s.y, r = Math.hypot(dx, dz) + 1e-3, k = (r - s.z * 0.9) * 5.5, w = Math.exp(-k * k) * s.w * Math.exp(-s.z * 2.2) * Math.sin(r * 16 - s.z * 14) * 0.12 / r; ox += dx * w; oz += dz * w; }
  x += ox; z += oz;
  for (const s of flowU.uSwirl.value) { if (!s.z) continue; const dx = x - s.x, dz = z - s.y, a = -s.z * Math.exp(-(dx * dx + dz * dz) / (s.w * s.w)), c = Math.cos(a), sn = Math.sin(a); x = s.x + c * dx - sn * dz; z = s.y + sn * dx + c * dz; }
  out.x = fclamp(x, -HX * 0.93, HX * 0.93); out.y = fclamp(z, -HZ * 0.93, HZ * 0.93); return out;
}
// the slow current that never stops: curl of a drifting stream function that is zero at the bag's walls
function psi(x, z, t) {
  const u = x / HX, v = z / HZ, wall = Math.max(0, (1 - u * u) * (1 - v * v));
  return wall * (0.06 * Math.sin(1.7 * x + 0.31 * t) * Math.sin(1.4 * z - 0.23 * t + 0.5) + 0.035 * Math.sin(2.9 * x - 0.43 * t + 1.3) * Math.cos(2.3 * z + 0.37 * t));
}
function current(x, z, out) { const e = 0.02, t = flow.t, s = (1 + 3 * flow.act) / (2 * e); out.x = (psi(x, z + e, t) - psi(x, z - e, t)) * s; out.y = -(psi(x + e, z, t) - psi(x - e, z, t)) * s; return out; }
function stir(p, delta, d) {   // rubbing: feed a swirl under the finger
  const cross = p.x * delta.z - p.z * delta.x, inc = Math.sign(cross || 1) * Math.min(1.2, d * 14);
  let s = flow.swirls.find(s => s.age < 0.4 && Math.hypot(s.x - p.x, s.z - p.z) < 0.22);
  if (!s) { if (flow.swirls.length >= 6) flow.swirls.shift(); s = { x: p.x, z: p.z, w: 0, ang: 0, age: 0 }; flow.swirls.push(s); }
  s.w = fclamp(s.w + inc * 6, -5, 5); s.age = 0; s.x += (p.x - s.x) * 0.25; s.z += (p.z - s.z) * 0.25;
  flow.tiltV += delta.x * 1.2; flow.rip = Math.min(0.03, flow.rip + d * 0.04);
}
const fN0 = new THREE.Vector3(), fP0 = new THREE.Vector3(), fV0 = new THREE.Vector3(), fQ0 = new THREE.Quaternion();
function updateFlow(dt, presses) {
  let total = 0, k = 0; const P = flowU.uPush.value;
  for (const pr of presses.values()) { total += pr.depth; if (k < 4) P[k++].set(pr.p.x, pr.p.z, pr.depth, 0); }
  for (; k < 4; k++) P[k].set(0, 0, 0, 0);
  let spin = 0;
  for (const s of flow.swirls) { s.age += dt; s.w *= Math.exp(-dt / 0.8); s.ang = fclamp(s.ang + s.w * dt, -3.2, 3.2); spin += Math.abs(s.w); }
  flow.swirls = flow.swirls.filter(s => s.age < 4.5);
  const SW = flowU.uSwirl.value;
  for (let i = 0; i < 6; i++) { const s = flow.swirls[i]; if (s) SW[i].set(s.x, s.z, s.ang * Math.exp(-s.age / 1.1), 0.34); else SW[i].set(0, 0, 0, 0.34); }
  for (const w of flow.waves) w.age += dt;
  flow.waves = flow.waves.filter(w => w.age < 1.8);
  const WV = flowU.uWave.value;
  for (let i = 0; i < 4; i++) { const w = flow.waves[flow.waves.length - 1 - i]; if (w) WV[i].set(w.x, w.z, w.age, w.amp); else WV[i].set(0, 0, 0, 0); }
  // turning the view swings the water sideways
  const a = Math.atan2(camera.position.x, camera.position.z) - group.rotation.y;
  if (flow.camA != null) { let da = a - flow.camA; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; flow.tiltV += fclamp(da, -0.2, 0.2) * 3; flow.rip = Math.min(0.03, flow.rip + Math.abs(da) * 0.1); }
  flow.camA = a;
  // the waterline is a damped spring: pressing raises it (the water has to go somewhere), letting go sloshes it back
  const tgt = Math.min(0.1, total * 0.22);
  flow.levelV += (-(flow.level - tgt) * 70 - flow.levelV * 4.5) * dt; flow.level += flow.levelV * dt;
  flow.tiltV += (-flow.tilt * 45 - flow.tiltV * 3.2) * dt; flow.tilt = fclamp(flow.tilt + flow.tiltV * dt, -0.12, 0.12);
  flow.rip += (0.006 - flow.rip) * Math.min(1, 1.4 * dt);
  flowU.uLine.value.set(-HZ + AIR - flow.level, flow.tilt, flow.rip, flow.rip * 0.45);
  // more going on = the currents run faster, then calm down
  const want = Math.min(1, total * 2.5 + spin * 0.25 + flow.waves.length * 0.25);
  flow.act += (want - flow.act) * Math.min(1, (want > flow.act ? 6 : 1.2) * dt);
  flow.t += dt * (1 + 2.5 * flow.act); flowU.uFT.value = flow.t;
  // the window reflection is placed relative to how the camera sees the middle of the bag's front
  pivot.updateWorldMatrix(true, false); camera.updateMatrixWorld();
  fP0.set(0, T * 0.9, 0.2); pivot.localToWorld(fP0);
  fN0.set(0, 1, 0).applyQuaternion(pivot.getWorldQuaternion(fQ0));
  fV0.copy(camera.position).sub(fP0).normalize();
  const R = flowU.uR0.value.copy(fN0).multiplyScalar(2 * fN0.dot(fV0)).sub(fV0);
  R.transformDirection(camera.matrixWorldInverse);
}
const milkVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const milkFrag = FLOW_GLSL + `
uniform sampler2D map; uniform sampler2D noise; uniform float time; uniform float maxA; uniform float bright; uniform vec2 seed; uniform vec3 tint;
varying vec2 vUv;
void main(){
  vec2 fp0 = vec2((vUv.x * 2.0 - 1.0) * FHX, (1.0 - 2.0 * vUv.y) * FHZ); float fst; vec2 fq = flowWarp(fp0, fst);
  vec2 uvF = vUv + vec2((fq.x - fp0.x) / (2.0 * FHX), -(fq.y - fp0.y) / (2.0 * FHZ));   // the milk is carried by the same flow as the water
  vec2 w1 = texture2D(noise, uvF * vec2(1.1, 1.4) + seed + vec2(time * 0.013, -time * 0.009)).rg - 0.5;
  vec2 w2 = texture2D(noise, uvF * vec2(2.7, 3.3) - seed * 1.3 + vec2(-time * 0.021, time * 0.017)).gb - 0.5;
  vec2 q = uvF + w1 * 0.10 + w2 * 0.035;
  float d = texture2D(map, q).a;
  float n = texture2D(noise, q * vec2(0.8, 1.0) + seed * 2.1 + w1 * 0.5).b;
  float ridge = 1.0 - abs(2.0 * n - 1.0);
  float vein = mix(0.3, 1.0, ridge * ridge * ridge);
  float a = maxA * (1.0 - exp(-3.0 * d)) * vein;
  vec2 e = abs(vUv * 2.0 - 1.0);
  a *= (1.0 - smoothstep(0.8, 1.0, e.x)) * (1.0 - smoothstep(0.8, 1.0, e.y));
  a *= smoothstep(0.0, 0.04, fp0.y - waterLine(fp0.x));   // no milk in the air pocket
  vec3 col = mix(tint, vec3(1.0), smoothstep(0.15, 0.85, d * vein)) * bright;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;
// [depth between back and front, shrink, max opacity, brightness]
const milkLayers = [[0.3, 0.93, 0.46, 0.86], [0.52, 0.95, 0.5, 0.94], [0.74, 0.94, 0.4, 1.0]].map(([depth, shrink, maxA, bright], i) => {
  const geo = gridGeo(false);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...flowU, map: { value: marbleTex }, noise: { value: noiseT }, time: { value: 0 }, maxA: { value: maxA }, bright: { value: bright }, seed: { value: new THREE.Vector2(i * 0.37 + 0.1, i * 0.61 + 0.2) }, tint: { value: new THREE.Color(0xb9d3f2) } },
    vertexShader: milkVert, fragmentShader: milkFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
  const m = new THREE.Mesh(geo, mat); m.renderOrder = 3; bag.add(m);
  return { geo, mat, depth, shrink };
});
let marbleDirty = false;
const toCanvas = (x, z) => [((x / HX) + 1) / 2 * MW, ((z / HZ) + 1) / 2 * MH];
function softDot(cx, cy, rad, al) {   // a round blob whose gradient really reaches zero at its edge: no rim
  const g = mx.createRadialGradient(cx, cy, 0, cx, cy, rad);
  g.addColorStop(0, `rgba(250,252,255,${al})`); g.addColorStop(0.5, `rgba(250,252,255,${al * 0.45})`); g.addColorStop(1, 'rgba(250,252,255,0)');
  mx.fillStyle = g; mx.beginPath(); mx.arc(cx, cy, rad, 0, 7); mx.fill();
}
// a puff of milk: a faint soft core and a few curling streaks unwinding out of it
function wisp(x, z, r, a = 0.5) {
  const [cx, cy] = toCanvas(x, z), R = r / HX * MW / 2;
  mx.save(); mx.lineCap = 'round'; mx.lineJoin = 'round';
  softDot(cx, cy, R * 0.5, a * 0.18);
  const n = 4 + (Math.random() * 3 | 0);
  for (let k = 0; k < n; k++) {
    let px = cx + rnd(-0.3, 0.3) * R, py = cy + rnd(-0.3, 0.3) * R, ang = rnd(0, 6.3);
    const curl = rnd(-0.9, 0.9), stepL = R * rnd(0.3, 0.55), pts = [[px, py]];
    for (let s = 0; s < 6; s++) { ang += curl * rnd(0.4, 1.2); px += Math.cos(ang) * stepL; py += Math.sin(ang) * stepL; pts.push([px, py]); }
    const passes = canBlur ? [[R * 0.32, a * 0.3, R * 0.16], [R * 0.09, a * 0.4, R * 0.04]] : [[R * 0.5, a * 0.07, 0], [R * 0.25, a * 0.12, 0], [R * 0.08, a * 0.25, 0]];
    for (const [w, al, bl] of passes) {
      if (canBlur) mx.filter = `blur(${Math.max(1, bl).toFixed(1)}px)`;
      mx.lineWidth = w * rnd(0.7, 1.2); mx.strokeStyle = `rgba(250,252,255,${al * rnd(0.6, 1)})`;
      mx.beginPath(); mx.moveTo(pts[0][0], pts[0][1]);
      for (let s = 1; s < pts.length - 1; s++) mx.quadraticCurveTo(pts[s][0], pts[s][1], (pts[s][0] + pts[s + 1][0]) / 2, (pts[s][1] + pts[s + 1][1]) / 2);
      mx.stroke();
    }
  }
  if (canBlur) mx.filter = 'none';
  mx.restore(); marbleDirty = true;
}
// rubbing: the milk under the finger is carried along (with a soft edge) and turned a little, like stirring,
// and thin white / clear veins get pulled through it
const sCan = document.createElement('canvas'), sx = sCan.getContext('2d');
function softMask(ctx, cx, cy, R) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.5, 'rgba(0,0,0,0.65)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
}
function smear(x, z, dx, dz) {
  const [cx, cy] = toCanvas(x, z), R = Math.round(0.42 / HX * MW / 2), S = R * 2;
  const ddx = dx / HX * MW / 2, ddy = dz / HZ * MH / 2, len = Math.hypot(ddx, ddy); if (len < 0.5) return;
  const here = mx.getImageData(Math.max(0, Math.min(MW - 1, cx | 0)), Math.max(0, Math.min(MH - 1, cy | 0)), 1, 1).data[3] / 255;
  if (sCan.width !== S) { sCan.width = S; sCan.height = S; }
  sx.globalCompositeOperation = 'source-over'; sx.clearRect(0, 0, S, S);
  const cross = (cx - MW / 2) * ddy - (cy - MH / 2) * ddx, spin = Math.sign(cross || 1) * Math.min(0.3, len / R * 0.8);
  sx.save(); sx.translate(R, R); sx.rotate(-spin);
  try { sx.drawImage(mCan, cx - R - ddx * 1.4, cy - R - ddy * 1.4, S, S, -R, -R, S, S); } catch (e) {}
  sx.restore();
  sx.globalCompositeOperation = 'destination-in'; softMask(sx, R, R, R); sx.globalCompositeOperation = 'source-over';
  mx.save(); mx.globalAlpha = 0.45;
  mx.globalCompositeOperation = 'destination-out'; softMask(mx, cx, cy, R);
  mx.globalAlpha = 0.6; mx.globalCompositeOperation = 'source-over'; mx.drawImage(sCan, cx - R, cy - R);
  mx.restore();
  const nx = -ddy / len, ny = ddx / len;
  mx.save(); mx.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const off = rnd(-0.7, 0.7) * R, w = rnd(2, 7), bend = rnd(-1, 1) * R * 0.6;
    mx.beginPath(); mx.moveTo(cx - ddx * 3 + nx * off, cy - ddy * 3 + ny * off);
    mx.quadraticCurveTo(cx + nx * (off + bend), cy + ny * (off + bend), cx + ddx * 3 + nx * off * 0.8, cy + ddy * 3 + ny * off * 0.8);
    mx.lineWidth = w; if (canBlur) mx.filter = 'blur(1.5px)';
    if (Math.random() < 0.4) { mx.globalCompositeOperation = 'destination-out'; mx.strokeStyle = `rgba(0,0,0,${0.15 + here * 0.2})`; }   // a clear blue vein
    else { mx.globalCompositeOperation = 'source-over'; mx.strokeStyle = `rgba(248,251,255,${Math.min(0.3, here * 0.4 + mix * 0.1)})`; }   // a white streak pulled out of the milk
    mx.stroke();
  }
  mx.restore();
  marbleDirty = true;
}
// the milk thins out very slowly by itself, so the blue always wins in the end
let fadeAcc = 0;
function fadeMilk(dt) {
  fadeAcc += dt; if (fadeAcc < 0.5) return; fadeAcc = 0;
  mx.save(); mx.globalCompositeOperation = 'destination-out'; mx.fillStyle = 'rgba(0,0,0,0.005)'; mx.fillRect(0, 0, MW, MH); mx.restore();
  marbleDirty = true;
}
function milkAmount() {   // mean density of the milk canvas, 0..1 (test hook)
  const d = mx.getImageData(0, 0, MW, MH).data; let s = 0, mxv = 0;
  for (let i = 3; i < d.length; i += 4) { s += d[i]; if (d[i] > mxv) mxv = d[i]; }
  return { mean: +(s / (d.length / 4) / 255).toFixed(3), max: +(mxv / 255).toFixed(3) };
}

// ---------- deformation ----------
const presses = new Map(); let squash = 0;
function deformPoint(x, y, z, nx, ny, nz, out, reach = 1) {
  out.set(x, y, z);
  for (const pr of presses.values()) {
    if (pr.depth < 1e-4) continue;
    const r = 0.42, dx = x - pr.p.x, dy = (y - pr.p.y) * 0.5, dz = z - pr.p.z, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2);
    const dent = Math.exp(-d2 / (r * r)) * pr.depth * reach;
    out.addScaledVector(pr.n, -dent);
    const ring = Math.exp(-Math.pow((d - r * 1.35) / (r * 0.55), 2)) * pr.depth * 0.22 * reach;   // the liquid pushed aside bulges round the finger
    out.x += nx * ring; out.y += ny * ring; out.z += nz * ring;
  }
  return out;
}
const tmp = new THREE.Vector3();
// the top of the liquid right now, at (x, z)
function topAt(x, z) {
  const f = puffF(x / HX, z / HZ), y = Y0 + T * f;
  deformPoint(x, y, z, 0, 1, 0, tmp, f);
  return Math.max(bottomAt(x, z) + 0.035 * f, tmp.y + puff * f);
}
let puff = 0;   // pressing one spot makes the rest of the pillow rise a little (the water has to go somewhere)
function updateSkin() {
  const sp = shellGeo.attributes.position.array, fp = filmGeo.attributes.position.array, af = shellFlow.array;
  for (let i = 0; i < TOPN; i++) {
    const k = i * 3, f = topPuff[i], x0 = topRest[k], z0 = topRest[k + 2];
    deformPoint(x0, topRest[k + 1], z0, topNrm[k], topNrm[k + 1], topNrm[k + 2], tmp, f);
    const bot = bottomAt(x0, z0), y = Math.max(bot + 0.035 * f, tmp.y + puff * f);
    sp[k] = tmp.x; sp[k + 1] = y; sp[k + 2] = tmp.z; af[k + 2] = (y - bot) / (T + B);   // a dent makes the liquid there thinner = paler
    fp[k] = tmp.x; fp[k + 1] = y + 0.002; fp[k + 2] = tmp.z;
    for (const L of milkLayers) { const mp = L.geo.attributes.position.array; mp[k] = tmp.x * L.shrink; mp[k + 1] = bot + (y - bot) * L.depth; mp[k + 2] = tmp.z * L.shrink; }
  }
  for (const g of [shellGeo, filmGeo]) { g.attributes.position.needsUpdate = true; g.computeVertexNormals(); }
  shellFlow.needsUpdate = true;
  for (const L of milkLayers) L.geo.attributes.position.needsUpdate = true;   // unlit sheets: no normals needed
  shellGeo.computeBoundingSphere();
}

// ---------- wax balls: white wax, the lower part blue from the liquid, each one its own lumpy shape ----------
// 12-10 ux: they read as flat white cotton pads. Now soft translucent wax: a mid-tone body that takes real light and shade,
// a soft satin sheen, edges that thin out and let the blue water through, and a faint glow from inside (light scattered in the wax).
const ballMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, transparent: true, opacity: 1, roughness: 0.46, metalness: 0, sheen: 0.22, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xeef4ff), clearcoat: 0.3, clearcoatRoughness: 0.32, specularIntensity: 0.65 });
ballMat.onBeforeCompile = s => {
  s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
    {
      float facing = clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0);
      float rim = pow(1.0 - facing, 1.7);
      // seen through a little water: everything a touch cooler
      outgoingLight *= vec3(0.79, 0.85, 0.94);
      // inner glow: the middle of the wax holds a soft cool-white light
      outgoingLight += vec3(0.10, 0.13, 0.18) * pow(facing, 2.5);
      // thin edges: the blue liquid shows through
      outgoingLight = mix(outgoingLight, vec3(0.05, 0.16, 0.42), rim * 0.7);
      diffuseColor.a *= mix(0.96, 0.4, rim);
    }
    #include <opaque_fragment>`);
};
const WHITE = new THREE.Color(0xc9d2dd), DEEP = new THREE.Color(0x2a62b0), MID = new THREE.Color(0x86acd9);
function ballGeo() {
  let g = new THREE.IcosahedronGeometry(1, 5); g.deleteAttribute('normal'); g.deleteAttribute('uv'); const p = g.attributes.position, col = [];
  const w = [rnd(0, 6), rnd(0, 6), rnd(0, 6)], tilt = rnd(-0.35, 0.35), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const bump = 1 + 0.035 * Math.sin(x * 5 + w[0]) * Math.sin(y * 4 + w[1]) + 0.025 * Math.sin(z * 7 + w[2]);
    p.setXYZ(i, x * bump, y * bump, z * bump);
    // snowball look: white crown, blue below; the line wanders and is blotchy
    const h = y + tilt * x + 0.18 * Math.sin(x * 6 + w[1]) * Math.sin(z * 5 + w[2]);
    const t = THREE.MathUtils.smoothstep(h, -0.55, 0.35);
    c.copy(DEEP).lerp(MID, THREE.MathUtils.smoothstep(h, -0.9, -0.1)).lerp(WHITE, t);
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g = mergeVertices(g, 1e-4);   // 12-10 ux: shared corners, so the normals come out smooth (it was faceted)
  // the pouch stands up (its local -z is up, +y faces the camera): turn the white crown up and toward the viewer,
  // so the blue lower part shows as a band underneath
  g.rotateY(rnd(0, 6.3)); g.rotateX(rnd(-2.25, -0.95));   // 12-10 ux: some turn more of their blue side forward, so they don't all look the same
  g.computeVertexNormals(); return g;
}
let balls = [];
// 12-10 ux: loose, random spots instead of a 3 x 3 grid. Sizes vary about ±15%. Kept inside the fat part of the pouch,
// so a big ball near the edge isn't already pinched (and cracking) before anyone touches it.
function looseSpots(n) {
  for (let gap = 1.1; gap > 0.6; gap -= 0.05) {
    const out = [];
    for (let tries = 0; tries < 3000 && out.length < n; tries++) {
      const r = 0.21 * rnd(0.85, 1.15), x = rnd(-0.56, 0.56), z = rnd(-0.72, 0.8);
      if (out.every(o => Math.hypot(o.x - x, o.z - z) > (o.r + r) * gap + 0.02)) out.push({ x, z, r });
    }
    if (out.length === n) return out;
  }
  return Array.from({ length: n }, (_, i) => ({ x: ((i % 3) - 1) * 0.46, z: (Math.floor(i / 3) - 1) * 0.67, r: 0.21 }));
}
function buildBalls() {
  for (const b of balls) { b.mesh.removeFromParent(); b.mesh.geometry.dispose(); }
  balls = [];
  for (const { x, z, r } of looseSpots(8)) {
    const mesh = new THREE.Mesh(ballGeo(), ballMat);
    const shape = new THREE.Vector3(rnd(0.88, 1.12), rnd(0.86, 1.06), rnd(0.88, 1.12));
    mesh.rotation.set(rnd(-0.25, 0.25), rnd(-0.25, 0.25), rnd(-0.3, 0.3)); mesh.castShadow = true; mesh.renderOrder = 1;
    const p = new THREE.Vector3(x, 0, z);
    bag.add(mesh);
    const home = p.clone(); home.z += 0.08;   // where it floats when left alone: a little low, the wax is a touch heavier than the water
    balls.push({ mesh, p, home, v: new THREE.Vector3(), r, shape, sy: 1, hp: 1, nextCrack: 0, bob: rnd(0, 6.3), lastHp: 1 });
  }
}

// ---------- sequins: colourful snowflakes + fine holographic glitter, each one batch, twinkling ----------
function flakeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.translate(64, 64); x.strokeStyle = '#fff'; x.lineCap = 'round'; x.lineWidth = 10;
  for (let k = 0; k < 6; k++) { x.rotate(Math.PI / 3); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -56); x.moveTo(0, -32); x.lineTo(-17, -46); x.moveTo(0, -32); x.lineTo(17, -46); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const PAL = [0xff3d8e, 0xf0b81c, 0x18b8ec, 0x8c55ff, 0x2fd477, 0xc8d8ff, 0xff6a2c, 0x5a86ff, 0xff7ad0, 0x35e0d0];
function sparkleSet(geo, mat, n, sizeFn) {
  const im = new THREE.InstancedMesh(geo, mat, n); im.frustumCulled = false; im.renderOrder = 2;
  const S = { im, n, home: [], quat: [], size: [], aspect: [], base: [], phase: [], rate: [], ax: [] };
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < n; i++) {
    S.home.push(new THREE.Vector3(rnd(-0.9, 0.9), rnd(0.12, 0.88), rnd(-0.72, 0.9)));   // (u, height fraction, v); v starts below the waterline
    S.ax.push(new THREE.Vector3().randomDirection());   // each one tumbles slowly in the current
    S.quat.push(q.setFromEuler(e.set(rnd(0, 6.3), rnd(0, 6.3), rnd(0, 6.3))).clone());
    S.size.push(sizeFn()); S.aspect.push(rnd(0.75, 1.25));
    S.base.push(new THREE.Color(PAL[Math.floor(Math.random() * PAL.length)])); S.phase.push(rnd(0, 100)); S.rate.push(rnd(1.5, 4.5));
    im.setColorAt(i, S.base[i]);
  }
  bag.add(im); return S;
}
const snowflakes = sparkleSet(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: flakeTexture(), alphaTest: 0.35, transparent: true, side: THREE.DoubleSide, toneMapped: false }), 70, () => rnd(0.06, 0.12));
const glitter = sparkleSet(new THREE.CircleGeometry(1, 6), new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, toneMapped: false }), 320, () => Math.random() < 0.2 ? rnd(0.022, 0.034) : rnd(0.009, 0.018));
const gM = new THREE.Matrix4(), gS = new THREE.Vector3(), gP = new THREE.Vector3(), gC = new THREE.Color(), HOT = new THREE.Color(1.6, 1.6, 1.6);
let gClock = 0;
const fv2 = new THREE.Vector2(), gQ = new THREE.Quaternion();
function placeSparkles(S) {
  for (let i = 0; i < S.n; i++) {
    const h = S.home[i]; carry(h.x * HX, h.z * HZ, fv2);   // fingers push them away / swirl them, they spring back with the water
    const x = fv2.x, z = Math.max(fv2.y, jsLine(x) + 0.03), bot = bottomAt(x, z), top = topAt(x, z);
    const f = fclamp(h.y + 0.07 * Math.sin(flow.t * 0.45 + S.phase[i]), 0.06, 0.94);   // and bob slowly toward and away from the front
    gP.set(x, bot + (top - bot) * f, z);
    gQ.setFromAxisAngle(S.ax[i], flow.t * S.rate[i] * 0.12).multiply(S.quat[i]);
    gM.compose(gP, gQ, gS.set(S.size[i] * S.aspect[i], S.size[i] / S.aspect[i], S.size[i])); S.im.setMatrixAt(i, gM);
  }
  S.im.instanceMatrix.needsUpdate = true;
}
// the slow current carries every sequin along all the time; it never crosses the walls or the waterline
function driftSparkles(S, dt) {
  for (const h of S.home) {
    const x = h.x * HX, z = h.z * HZ; current(x, z, fv2);
    h.x = fclamp(h.x + fv2.x * dt / HX, -0.92, 0.92);
    h.z = fclamp(h.z + fv2.y * dt / HZ, Math.max(-0.92, (jsLine(x) + 0.05) / HZ), 0.92);
  }
}
function twinkle(S, busy) {
  for (let i = 0; i < S.n; i++) {
    const f = Math.pow(Math.max(0, Math.sin(gClock * S.rate[i] + S.phase[i])), 18);
    gC.copy(S.base[i]).multiplyScalar(0.6 + f * 2.4); if (f > 0.5) gC.lerp(HOT, f - 0.5);
    S.im.setColorAt(i, gC);
  }
  S.im.instanceColor.needsUpdate = true;
}

// ---------- after a ball cracks: fluffy white flakes + a few curved wax chips, each drawn as one batch ----------
const fluffGeo = (() => {
  const g = new THREE.IcosahedronGeometry(0.06, 1); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = rnd(0.6, 1.35); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
  g.computeVertexNormals(); return g;
})();
const chipGeo = (() => {
  const g = new THREE.CylinderGeometry(0.08, 0.08, 0.018, 7, 1); const p = g.attributes.position;
  const jit = Array.from({ length: 8 }, () => rnd(0.55, 1.15));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = jit[Math.round(((a + Math.PI) / (2 * Math.PI)) * 7) % 7];
    p.setX(i, x * k); p.setZ(i, z * k); p.setY(i, p.getY(i) + (x * x + z * z) * 1.4);   // curved: it came off a ball
  }
  g.computeVertexNormals(); return g;
})();
// 12-10b: the flakes are see-through and few, and most melt into milk wisps within seconds (see updateDebris)
const fluffMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, transparent: true, opacity: 0.62, depthWrite: false, emissive: 0xdfe9ff, emissiveIntensity: 0.1 });
const chipMat = new THREE.MeshPhysicalMaterial({ vertexColors: false, color: 0xffffff, transparent: true, opacity: 0.94, roughness: 0.5, sheen: 0.2, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xeef4ff), specularIntensity: 0.65, side: THREE.DoubleSide });   // 12-10 ux: toned down to the balls' wax (the instance colour sets the shade)
const MAXD = { fluff: 260, chip: 90 };
const IM = { fluff: new THREE.InstancedMesh(fluffGeo, fluffMat, MAXD.fluff), chip: new THREE.InstancedMesh(chipGeo, chipMat, MAXD.chip) };
for (const k in IM) { IM[k].count = 0; IM[k].castShadow = true; IM[k].frustumCulled = false; IM[k].renderOrder = 1; bag.add(IM[k]); }
const debris = { fluff: [], chip: [] };
const rv = a => new THREE.Vector3().randomDirection().multiplyScalar(a);
const TINTS = [0xffffff, 0xf4f8ff, 0xe8f1ff, 0xdce9fb, 0xffffff, 0xc9dcf6];
function addBit(kind, pos, vel, size) {
  if (debris[kind].length >= MAXD[kind]) return null;
  // every bit gets its own uneven proportions so nothing looks stamped out
  const shape = kind === 'chip' ? new THREE.Vector3(rnd(0.6, 1.4), 1, rnd(0.5, 1.3)) : new THREE.Vector3(rnd(0.6, 1.5), rnd(0.45, 1.0), rnd(0.6, 1.5));
  const col = new THREE.Color(kind === 'chip' ? (Math.random() < 0.4 ? 0x9fb6d6 : 0xc6cfda) : TINTS[Math.floor(Math.random() * TINTS.length)]);
  // a flake lives a few seconds, then melts into the water as a wisp; one in five stays around until rubbed
  const life = kind === 'fluff' ? (Math.random() < 0.2 ? rnd(40, 120) : rnd(1.2, 6)) : rnd(20, 60);   // chips settle at the bottom, then wear away too
  const q = { p: pos.clone(), v: vel.clone(), size, shape, rot: new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6)), spin: rv(2), drift: rv(1), col, age: 0, life };
  debris[kind].push(q);
  IM[kind].setColorAt(debris[kind].length - 1, col);
  if (IM[kind].instanceColor) IM[kind].instanceColor.needsUpdate = true;
  return q;
}
let cracked = 0;
function burst(b) {
  cracked++;
  b.mesh.removeFromParent(); b.mesh.geometry.dispose(); balls.splice(balls.indexOf(b), 1);
  // the flakes spread out flat through the liquid (the bag is thin), a few wax chips go with them
  for (let i = 0; i < 22; i++) {
    const a = rnd(0, 6.3), sp = rnd(0.4, 1.5);
    addBit('fluff', b.p.clone().add(rv(b.r * 0.6)), new THREE.Vector3(Math.cos(a) * sp, rnd(-0.3, 0.4), Math.sin(a) * sp), rnd(0.5, 1.15));
  }
  for (let i = 0; i < 5; i++) { const d = new THREE.Vector3().randomDirection(); d.y *= 0.3; addBit('chip', b.p.clone().addScaledVector(d, b.r * 0.8), d.multiplyScalar(rnd(0.8, 2)), rnd(0.6, 1.1)); }
  wisp(b.p.x, b.p.z, b.r * 2.4, 0.7);   // the milk curls out of where the ball was
  // 12-11 r6 she: "when the ball bursts there's no sound, or you can't really hear it". The pop was there, but the finger is still pressing, so the
  // bag's squish was playing at the same time and the limiter squeezed both to the same level. Now the squish stops for 0.3 s at the burst,
  // and the break is two pops stacked (a crisp one and a lower one 25 ms later) with the cracks a little louder after them
  if (actx) { const t = actx.currentTime; for (const h of [...live]) if (h.kind === 'squish') { h.g.gain.setTargetAtTime(0, t, 0.012); try { h.src.stop(t + 0.08); } catch (e) {} live.delete(h); } }
  squishHushUntil = clock() + 450;
  // 12-11 16:3x she: the burst is the best bit, a bit louder. Pops 1.0/0.8 to 1.3/1.05 plus a third one, the trailing cracks 3 to 5 and no longer capped at 0.8 (the limiter keeps it from clipping)
  // 12-11 16:5x she: louder still. The limiter squashes plain gain, so it gets more body instead: a low thump under the pop and one more pop, and the squish stays quiet longer
  play('pop', 1.5, 1); play('pop', 1.0, 0.62);
  setTimeout(() => play('pop', 1.2, 0.82), 25);
  setTimeout(() => play('pop', 0.95, 1.15), 45);
  setTimeout(() => play('pop', 0.7, 0.9), 70);
  for (let i = 0; i < 5; i++) setTimeout(() => play('crack', 1.1 - i * 0.15, 0.95 + Math.random() * 0.12), 55 + i * 45 + Math.random() * 20);   // the cracks now trail the pop   // 12-10: one step above the last crack, not a jump
  hint.popped();
  if (cracked === 1) { toast.style.opacity = 1; setTimeout(() => toast.style.opacity = 0, 1500); }
}
// rubbing over flakes breaks them smaller; the smallest dissolve into the marble
function crumble(at, reach) {
  let n = 0;
  for (const q of debris.fluff) {
    if (n >= 2) break;
    if (q.size < 0.4 || Math.hypot(q.p.x - at.x, q.p.z - at.z) > reach) continue;
    q.size *= 0.65; q.v.add(rv(0.5)); n++;
    addBit('fluff', q.p.clone().add(rv(0.03)), rv(0.6), q.size * rnd(0.7, 1));
  }
  return n;
}
function dissolveSmall(at, reach) {
  for (let i = debris.fluff.length - 1; i >= 0; i--) {
    const q = debris.fluff[i];
    if (q.size >= 0.45 || Math.hypot(q.p.x - at.x, q.p.z - at.z) > reach || Math.random() > 0.15) continue;
    wisp(q.p.x, q.p.z, 0.1 + q.size * 0.1, 0.22);
    debris.fluff.splice(i, 1); mix = Math.min(1, mix + 0.004);
  }
}
function dragBits(at, delta) {
  const R = 0.45;
  for (const k in debris) for (const q of debris[k]) { const d = Math.hypot(q.p.x - at.x, q.p.z - at.z); if (d > R) continue; const w = 1 - d / R; q.v.x += delta.x * 22 * w; q.v.z += delta.z * 22 * w; q.spin.add(rv(3 * w)); }
  // sequins swirl along with the liquid
  for (const S of [snowflakes, glitter]) for (const h of S.home) {
    const d = Math.hypot(h.x * HX - at.x, h.z * HZ - at.z); if (d > R) continue; const w = (1 - d / R) * 0.6;
    h.x = THREE.MathUtils.clamp(h.x + delta.x / HX * w, -0.92, 0.92); h.z = THREE.MathUtils.clamp(h.z + delta.z / HZ * w, -0.92, 0.92);
  }
  for (const b of balls) { const d = Math.hypot(b.p.x - at.x, b.p.z - at.z); if (d < R + b.r) { const w = 1 - d / (R + b.r); b.v.x += delta.x * 10 * w; b.v.z += delta.z * 10 * w; } }
}
const dM = new THREE.Matrix4(), dQ = new THREE.Quaternion(), dS = new THREE.Vector3();
function inside(p, pad) {   // keep a point inside the pouch: within the outline, between bottom and the (dented) top
  const lx = HX * 0.9 - pad, lz = HZ * 0.9 - pad;
  if (p.x > lx || p.x < -lx) { p.x = THREE.MathUtils.clamp(p.x, -lx, lx); return 'x'; }
  const zt = Math.max(-lz, jsLine(p.x) + pad + 0.02);   // nothing floats up into the air pocket
  if (p.z > lz || p.z < zt) { p.z = THREE.MathUtils.clamp(p.z, zt, lz); return 'z'; }
  return null;
}
function updateDebris(dt, now) {
  for (const k in debris) {
    const arr = debris[k], im = IM[k]; let w = 0;
    for (let i = 0; i < arr.length; i++) {
      const q = arr[i];
      q.age += dt;
      if (q.age > q.life) {   // melting: it shrinks, and when it's tiny it becomes a wisp of milk
        q.size *= Math.pow(0.3, dt);
        if (q.size < 0.22) { wisp(q.p.x, q.p.z, 0.09 + q.size * 0.25, k === 'chip' ? 0.08 : 0.14); continue; }
      }
      q.v.addScaledVector(q.drift, 0.06 * dt);   // slow wandering in the liquid
      current(q.p.x, q.p.z, fv2); q.p.x += fv2.x * dt; q.p.z += fv2.y * dt;   // and the current takes it along
      q.v.z += (k === 'chip' ? 0.3 : 0.04) * dt;   // the bag stands up: chips sink, flakes barely
      q.p.addScaledVector(q.v, dt); q.v.multiplyScalar(Math.pow(0.1, dt)); q.spin.multiplyScalar(Math.pow(0.25, dt));
      const hit = inside(q.p, 0.02); if (hit) q.v[hit] *= -0.3;
      const bot = bottomAt(q.p.x, q.p.z), top = topAt(q.p.x, q.p.z), half = 0.04 * q.size * q.shape.y;
      q.p.y = THREE.MathUtils.clamp(q.p.y, bot + half + 0.01, Math.max(bot + half + 0.01, top - half - 0.01));
      q.rot.x += q.spin.x * dt; q.rot.y += q.spin.y * dt; q.rot.z += q.spin.z * dt;
      dM.compose(q.p, dQ.setFromEuler(q.rot), dS.copy(q.shape).multiplyScalar(q.size)); im.setMatrixAt(w, dM); im.setColorAt(w, q.col);
      arr[w++] = q;
    }
    arr.length = w;
    im.count = w; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }
}
// balls: float in the liquid, get pushed by fingers and each other, crack when squeezed between top and bottom
function nearestBall(pr) { let best = null, bd = 1e9; for (const o of balls) { const d = Math.hypot(o.p.x - pr.p.x, o.p.z - pr.p.z) - o.r; if (d < bd) { bd = d; best = o; } } return best; }
function updateBalls(dt, now) {
  const popped = [];
  for (const b of balls) {
    let push = 0;   // 12-10 flow: how hard a finger is pressing right on this ball, 0..1
    for (const pr of presses.values()) {   // a press near a ball shoves it sideways out of the dent
      if (pr.depth < 0.02) continue;
      const dx = b.p.x - pr.p.x, dz = b.p.z - pr.p.z, d = Math.hypot(dx, dz) || 1e-3;
      // only a press on the ball's edge rolls it away; once the wax is pinned under the finger it stays put
      if (d <= b.r + 0.32 && nearestBall(pr) === b) { const k = Math.min(1, 6 * dt * pr.depth / 0.2); b.p.x -= dx * k; b.p.z -= dz * k; b.v.multiplyScalar(0.5); push = Math.max(push, pr.depth / 0.42 * fclamp(1 - (d - b.r * 0.6) / 0.3, 0, 1)); continue; }   // under the finger: the ball gets caught and pinned, so it can be squeezed
      if (d < 0.45 + b.r) { const s = pr.depth * 2.2 * (1 - d / (0.45 + b.r)) * Math.max(0, 1 - (1 - b.sy) * 3); b.v.x += dx / d * s * dt * 5; b.v.z += dz / d * s * dt * 5; }
    }
    for (const o of balls) if (o !== b) {
      const dx = b.p.x - o.p.x, dz = b.p.z - o.p.z, d = Math.hypot(dx, dz) || 1e-3, m = b.r + o.r;
      if (d < m) { const s = (m - d) * 0.5; b.p.x += dx / d * s; b.p.z += dz / d * s; }
    }
    // standing up: the ball drifts slowly back down to where it floats (local +z is down), never snapping
    b.v.x += (b.home.x - b.p.x) * 0.35 * dt; b.v.z += ((b.home.z - b.p.z) * 0.8 + 0.03) * dt;
    current(b.p.x, b.p.z, fv2); b.v.x += fv2.x * 0.6 * dt; b.v.z += fv2.y * 0.6 * dt;   // the current nudges the balls too
    b.p.addScaledVector(b.v, dt); b.v.multiplyScalar(Math.pow(0.08, dt));
    const hit = inside(b.p, b.r * 0.85); if (hit) b.v[hit] *= -0.3;
    // squeeze: how much room is there between bottom and the top right above the ball
    const bot = bottomAt(b.p.x, b.p.z), top = topAt(b.p.x, b.p.z), room = top - bot - 0.02, want = 2 * b.r * b.shape.y;
    const sq = THREE.MathUtils.clamp(room / want, 0.55, 1);
    b.sy += (sq - b.sy) * Math.min(1, 14 * dt);
    const pinch = Math.max(0, 1 - room / want);   // > 0 means the finger is pushing the wax ball flat
    // 12-10 flow: she had to hold too long, and how long depended on where the ball sat (thin or fat part of the bag).
    // Now a finger right on the ball wears it down by how hard it presses, wherever it is: a firm hold breaks it in about
    // 1.2 s (with the tap below), a two-finger squish over it sooner; how flat it gets only adds a little on top.
    const flat = Math.max(0, pinch - 0.06);
    const rate = push > 0.05 ? Math.pow(push, 1.5) * 0.6 + flat * 0.6 + Math.max(0, squash - 0.06) * 5 : (pinch > 0.08 ? flat * 2 : 0);
    // a finger kept on this ball (it was tapped, or it got pinned under the finger): ~0.95 hp per second, so with the first touch it breaks in ~0.7 s
    let held = false;
    for (const pr of presses.values()) if (pr.held && (pr.ball === b || (push > 0.3 && nearestBall(pr) === b && (pr.ball = b)))) { if (now - pr.t0 > 80) held = true; }
    if (held) { b.hp -= dt * 0.95; b.wob = Math.max(b.wob || 0, 0.35); }
    if (rate > 0 || held) {
      b.hp -= dt * rate;
      // the cracks before the break get louder as it weakens, so the break itself isn't a sudden jump in volume
      if (b.hp < b.lastHp - 0.12 && now > b.nextCrack) { b.lastHp = b.hp; crackSound(0.55 + (1 - b.hp) * 0.4); b.nextCrack = now + 70 + Math.random() * 90; flick(b); b.wob = 1; }
    }
    if (b.hp <= 0) { popped.push(b); continue; }
    const hgt = b.r * b.shape.y * b.sy;
    b.p.y = THREE.MathUtils.clamp(bot + (top - bot) * 0.5, bot + hgt + 0.005, Math.max(bot + hgt + 0.005, top - hgt));
    const spread = 1 + (1 - b.sy) * 0.55;   // flattened wax bulges sideways
    b.mesh.position.copy(b.p); b.mesh.position.z += Math.sin(now * 0.0012 + b.bob) * 0.016 * b.sy;   // a slow up-and-down bob
    // damage shows: the ball stays a little flatter the more it is cracked, and jolts (wobbles) on every tap and crack
    b.wob = (b.wob || 0) * Math.exp(-dt * 5); const wo = b.wob * Math.sin(now * 0.05) * (0.1 + (1 - b.hp) * 0.12), dent = 0.84 + 0.16 * Math.max(0, b.hp);
    b.mesh.scale.set(b.r * b.shape.x * spread * (1 + wo), b.r * b.shape.y * b.sy * dent * (1 - wo), b.r * b.shape.z * spread * (1 + wo));
  }
  for (const b of popped) burst(b);
}
function flick(b) {   // a crack sends a crumb or two off the ball
  for (let k = 0; k < 2; k++) { const d = new THREE.Vector3().randomDirection(); d.y = Math.abs(d.y) * 0.3; addBit(Math.random() < 0.5 ? 'chip' : 'fluff', b.p.clone().addScaledVector(d, b.r * 1.05), d.multiplyScalar(rnd(0.3, 0.8)), rnd(0.3, 0.6)); }
  if (Math.random() < 0.6) wisp(b.p.x, b.p.z, b.r * 0.9, 0.12);
}

// ---------- sound (cut from the sea-salt snowball bag video) ----------
let actx = null, master = null, muffle = null, bright = null, wet = null; const SND = { plays: 0, synth: 0, errors: [] }; const pools = { crack: [], squish: [], pop: [] }; const live = new Set();
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
let unlocked = false;
function unlockIOS() { if (unlocked) return; try { const a = new Audio('data:audio/wav;base64,UklGRl4RAABXQVZFZm10IBAAAAABAAEAIlYAAESsAAACABAAZGF0YToRAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='); a.setAttribute('playsinline', ''); const pr = a.play(); if (pr && pr.then) pr.then(() => { unlocked = true; }).catch(() => {}); } catch (e) {} }
// 12-10 14:1x she: only the butter had sound, the water bag only after a long while, the rest none. Every touch now (start and end, any kind) creates or wakes
// the sound engine and pushes one silent sample through it, the standard way to switch sound on in iPhone Safari inside each newly opened page
const kickAudio = () => { unlockIOS(); try { if (!actx) initAudio(); if (actx.state !== 'running') actx.resume(); const b = actx.createBuffer(1, 1, 22050), s = actx.createBufferSource(); s.buffer = b; s.connect(actx.destination); s.start(0); } catch (e) {} };
for (const t of ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(t, kickAudio, { passive: true, capture: true });
addEventListener('pageshow', () => { try { if (actx && actx.state !== 'running') actx.resume(); } catch (e) {} });
async function initAudio() {
  unlockIOS();
  if (actx) { if (actx.state !== 'running') actx.resume(); return; }
  actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state !== 'running') actx.resume();
  master = actx.createGain(); master.gain.value = 1.5;   // 12-10 16:5x she: on her iPhone only the butter had sound. Its sound goes out unfiltered; these pages cut everything above ~1.3 kHz, which a phone speaker barely plays. Opened up and turned up
  // safety limiter so stacked cracks never clip into a bang
  const lim = actx.createDynamicsCompressor(); lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.12;
  master.connect(lim).connect(actx.destination);
  // this toy is the crispest of the set, so its muffle sits higher than the Christmas ball's
  muffle = actx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 7000; muffle.Q.value = 0.5;
  // 12-10 sound2: still silent on her iPhone. Measured: 80 to 99% of the energy in these bag samples sits below 500 Hz
  // (mostly a rumble under 150 Hz from the source video), which a phone speaker cannot play. The butter's samples are 60 to 70% in 500 Hz to 2 kHz.
  // So every bag sound now goes through a steep highpass at 380 Hz and a small lift at 2.5 kHz before the muffle, and the gains went up to match.
  const hp1 = actx.createBiquadFilter(); hp1.type = 'highpass'; hp1.frequency.value = 380; hp1.Q.value = 0.7;
  const hp2 = actx.createBiquadFilter(); hp2.type = 'highpass'; hp2.frequency.value = 380; hp2.Q.value = 0.7;
  const lift = actx.createBiquadFilter(); lift.type = 'peaking'; lift.frequency.value = 2500; lift.Q.value = 0.8; lift.gain.value = 4;
  bright = hp1; hp1.connect(hp2).connect(lift).connect(muffle).connect(master);
  // 12-10 r4 she: "it still sounds like sand, not water, and there's a faint string in the background". The synthesized layer
  // (a looped white-noise bed that followed the finger + short noise bursts) was the sand, and it broke the rule that every sound is cut
  // from her own recordings, so it is gone. The squish clips also go through a gentle lowpass (Q 0.5, no ring) that takes off the grainy top
  // that is left once the 380 Hz highpass has removed their body.
  wet = actx.createBiquadFilter(); wet.type = 'lowpass'; wet.frequency.value = 4000; wet.Q.value = 0.5; wet.connect(hp1);
  try {
    const man = CLIPS;   // 12-10 r5: the clip list lives here now (water_sounds.json still lists the original 19, untouched)
    for (const k of Object.keys(pools)) for (const f of (man[k] || [])) fetch('./assets/' + f).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => actx.decodeAudioData(b, ok, no))).then(buf => pools[k].push(buf)).catch(e => { SND.errors.push(f + ': ' + (e && (e.message || e.name) || e)); });
  } catch (e) { console.warn('sounds missing', e); }
}
// 12-10 17:4x she: still silent for the first few seconds on her iPhone, even the synthesized layer.
// Suspect: the engine was created at page load, before any touch, so iPhone rebuilt it when the first touch switched sound on.
// Now it is created only inside the first touch, right after the silent clip (now 0.1 s long, the old one had zero samples) starts playing.
// 12-10 r4: clips left out. Measured (after the page's 380 Hz highpass): these carry the source video's background music, a plucked melody
// whose notes (about 264, 297, 333, 373, 397, 445, 500, 530, 595, 668, 700 Hz) stand 12 to 30 dB over the floor all through the clip.
// That is the faint string she heard. squish_02/_04/_08 and crack_02/_05 are left out too: 50 to 75% of what is heard is hiss above 4 kHz (sand).
const DROP = new Set(['w_crack_00.mp3', 'w_crack_01.mp3', 'w_crack_02.mp3', 'w_crack_05.mp3', 'w_crack_07.mp3',
  'w_squish_00.mp3', 'w_squish_01.mp3', 'w_squish_02.mp3', 'w_squish_03.mp3', 'w_squish_04.mp3', 'w_squish_05.mp3', 'w_squish_07.mp3', 'w_squish_08.mp3', 'w_squish_10.mp3']);
// 12-10 r5 she: "when dragging there's still a slight tone, a pitch behind it". Measured again at 0.67 Hz resolution (the r4 test only
// counted tones that stood out frame by frame, which a short clip hides): squish_06 still had the source video's melody at 332 / 445 / 665 Hz
// (15-17 dB over the floor), squish_09 at 264 / 332 Hz (22 / 17 dB), crack_06 at 532 Hz (26 dB). The '...c' files are the same clips with only
// those narrow lines taken down to the floor (whole-clip FFT, phase kept, no filter that could ring; loudness change 0 to -1 dB).
// The pop for a ball bursting (she: no crisp crack when a ball breaks) is cut from two music-free crisp-shell recordings:
// w_pop_00 = 04_脆皮捏捏乐 2.075-2.30 s, w_pop_02 = 04_脆皮捏捏乐 19.525-19.625 s, w_pop_03 = 02_黄油脆皮 4.02-4.25 s (log: r4_audio/pop_cuts.json).
const CLIPS = {
  squish: ['w_squish_06c.mp3', 'w_squish_09c.mp3'],
  crack: ['w_crack_03c.mp3', 'w_crack_04c.mp3'],   // 12-10 22:5x crack_06 dropped: still 13 dB of the source's melody; she said the tone must go
  pop: ['w_pop_00.mp3', 'w_pop_02.mp3', 'w_pop_03.mp3'],
};
function play(kind, gain = 1, rate = 1, owner = null, soft = false) {
  if (!actx || !pools[kind].length) return null;
  const src = actx.createBufferSource(); src.buffer = pools[kind][Math.floor(Math.random() * pools[kind].length)];
  src.playbackRate.value = rate * (0.93 + Math.random() * 0.14);
  const g = actx.createGain(); g.gain.value = gain; src.connect(g).connect(soft && wet ? wet : bright);
  const h = { src, g, owner, kind }; live.add(h); src.onended = () => live.delete(h); src.start(); SND.plays++; return h;
}
function stopOwned(owner) { if (!actx) return; const t = actx.currentTime; for (const h of [...live]) if (h.owner === owner) { h.g.gain.setTargetAtTime(0, t, 0.01); try { h.src.stop(t + 0.06); } catch (e) {} live.delete(h); } }
// wax cracking: short crisp clicks (through the same highpass: these samples are bassy too)
function crackSound(vol, owner = null) { play('crack', Math.min(0.8, vol * 0.85), 1, owner); }
// the bag itself, only while the finger is touching down, moving or pushing in.
// 12-10 sound2: was gain 0.1 to 0.42 at rate 0.88, which measured -21 dBFS on a tap with 93% of it below 500 Hz. Now as loud as the butter.
let squishHushUntil = 0;   // 12-11 r6: a burst clears the bag's squish for a moment so the break is heard on its own
function squishSound(pr, now, amt, k = 1) {
  if (now < pr.nextGrain || now < squishHushUntil) return;
  const h = play('squish', Math.min(0.65, 0.35 + amt * 0.52) * k * 0.6, 1, pr.id, true);   // 12-11 16:4x she: a little quieter again (x0.75, now x0.6)   // 12-10 r4: x1.3 to make up for the lowpass (was min(0.5, 0.27 + amt*0.4))
  pr.nextGrain = now + (h ? h.src.buffer.duration * 1000 * 0.9 : 200) + Math.random() * 70;
}
// ---------- pointers ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let rotating = null;
// touch target: the undented top of the pouch, never moves, so the dent can't chase its own hit point
const aim = new THREE.Mesh(gridGeo(false), new THREE.MeshBasicMaterial());
aim.visible = false; pivot.add(aim);
function hitAt(x, y) {
  ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObject(aim, false)[0]; if (!hit) return null;
  const p = pivot.worldToLocal(hit.point.clone());   // into the pouch's own (standing) frame
  const n = hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 1, 0);
  n.lerp(new THREE.Vector3(0, 1, 0), 0.5).normalize();   // fingers push mostly straight into the front face
  return { p, n };
}
canvas.addEventListener('pointerdown', e => {
  initAudio(); try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  const h = hitAt(e.clientX, e.clientY);
  if (!h) return;   // 12-10: empty-space drags no longer turn the scene (the view ball in stage.js does that)
  presses.set(e.pointerId, { id: e.pointerId, p: h.p, n: h.n, depth: 0, target: 0, t0: clock(), x: e.clientX, y: e.clientY, held: true, nextGrain: 0, moved: 0, rubbed: 0 });
  flow.tiltV += h.p.x * 0.35; flow.rip = Math.min(0.03, flow.rip + 0.008);   // the water jolts away from the finger
  // 12-10 sound2: the touch itself squishes right away, so a single tap is heard (before, nothing played until 120 ms into a hold)
  squishSound(presses.get(e.pointerId), clock(), 0.1);
  // 12-10: a tap right on a ball knocks a chunk off it, so 3 to 4 quick taps break it (one light touch never does)
  const tb = nearestBall(presses.get(e.pointerId));
  // 12-10 sound2b she: hard to break and no sound on the balls. The target is wider now (a fingertip is bigger than the ball on screen),
  // every tap makes the ball jolt and dent a little more, and a finger left on it keeps wearing it down (see updateBalls): ~0.7 s holding, or 3 to 4 taps
  if (tb && Math.hypot(tb.p.x - h.p.x, tb.p.z - h.p.z) < tb.r * 1.7) { tb.hp -= 0.32; tb.lastHp = tb.hp; tb.wob = 1; presses.get(e.pointerId).ball = tb; crackSound(0.6 + (1 - tb.hp) * 0.3); tb.nextCrack = clock() + 120; flick(tb); hint.used(); }
  coach.touched();
});
canvas.addEventListener('pointermove', e => {
  if (rotating && rotating.id === e.pointerId) { orbit(rotating.r + (e.clientX - rotating.x) * 0.008); if (Math.abs(e.clientX - rotating.x) > 30) coach.done('turn'); return; }
  const pr = presses.get(e.pointerId); if (!pr || !pr.held) return;
  pr.moved += Math.hypot(e.clientX - pr.x, e.clientY - pr.y); pr.x = e.clientX; pr.y = e.clientY;
  const h = hitAt(e.clientX, e.clientY); if (!h) return;
  const old = pr.p.clone(); pr.p.lerp(h.p, 0.4); pr.n.lerp(h.n, 0.4).normalize();
  const delta = pr.p.clone().sub(old), d = Math.hypot(delta.x, delta.z);
  if (d < 0.004) return;
  dragBits(pr.p, delta);
  stir(pr.p, delta, d);
  smear(pr.p.x, pr.p.z, delta.x, delta.z);
  pr.rubbed += d; if (pr.rubbed > 0.6) coach.done('rub');
  if (Math.random() < d * 6) crumble(pr.p, 0.3);
  dissolveSmall(pr.p, 0.3);
  mix = Math.min(1, mix + d * 0.004 * (cracked ? 1 : 0.2));
  squishSound(pr, clock(), d * 4 + pr.depth);
});
function endPointer(e) {
  if (rotating && rotating.id === e.pointerId) { rotating = null; return; }
  const pr = presses.get(e.pointerId); if (!pr) return;
  stopOwned(pr.id);   // lifting the finger cuts its sound; nothing plays on release
  if (pr.ball && pr.moved < 14 && !pr.multi) coach.done('press');   // Press = one finger on a ball, lifted without sliding
  pr.held = false; pr.target = 0;
  // letting go: the pushed-away liquid rushes back in a ripple and the waterline sloshes
  if (pr.depth > 0.03) { flow.waves.push({ x: pr.p.x, z: pr.p.z, age: 0, amp: Math.min(1, pr.depth * 2.4) }); if (flow.waves.length > 4) flow.waves.shift(); }
  flow.tiltV -= pr.p.x * 0.6 * pr.depth; flow.rip = Math.min(0.03, flow.rip + pr.depth * 0.04);
}
canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);

// ---------- camera ----------
// 12-10b: close and in the middle, a hero shot of the standing pouch
function resize() { renderer.setSize(innerWidth, innerHeight, false); fitToy(camera, innerWidth, innerHeight, group, { scale: 0.78 }); }
addEventListener('resize', resize); resize();
group.rotation.y = -0.16;

// drag on empty space = walk around the table: toy, table, props and the light all turn together
const turnBase = group.rotation.y, key0 = key.position.clone(), UP = new THREE.Vector3(0, 1, 0);
function orbit(a) {
  setTurn(a); group.rotation.y = turnBase + a;
  key.position.copy(key0).applyAxisAngle(UP, a);
  if (scene.environmentRotation) scene.environmentRotation.y = a;
}

// ---------- how-to bar, goal line and ghost hand: the shared kit in chrome.js (12-10 19:xx) ----------
// The goal line ("Squeeze the balls until they pop") and the first-visit finger used to live here; they are the kit's now,
// the same on every toy. The finger still aims at the ball nearest the middle.
const toast = document.getElementById('toast');
function ballTarget() {
  const v = new THREE.Vector3(); let best = null;
  for (const b of balls) { b.mesh.getWorldPosition(v).project(camera); const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight; if (!best || Math.abs(x - innerWidth / 2) + Math.abs(y - innerHeight / 2) < Math.abs(best[0] - innerWidth / 2) + Math.abs(best[1] - innerHeight / 2)) best = [x, y]; }
  return best || [innerWidth / 2, innerHeight / 2];
}
const coach = playCoach({ target: ballTarget });
const hint = { used() {}, popped() {} };

// ---------- loop ----------
let last = clock(), mix = 0, milkT = 0;
const pair = { prev: null };
function step(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
  const held = [...presses.values()].filter(p => p.held);
  // two fingers: the whole pouch squishes flatter and wider
  if (held.length >= 2) {
    const [a, b] = held, dist = Math.hypot(a.x - b.x, a.y - b.y);
    a.multi = b.multi = true; if (a.depth > 0.12 && b.depth > 0.12) coach.done('squish');   // multi: their lift is not a Press
    if (pair.prev != null && Math.abs(dist - pair.prev) > 1.5) squishSound(a, now, Math.abs(dist - pair.prev) * 0.03, 0.75);
    pair.prev = dist;
  } else pair.prev = null;
  // presses: sink in while held (a bag of water gives quickly, then firms up), spring back when let go
  let total = 0;
  for (const [id, pr] of presses) {
    if (pr.held) pr.target = Math.min(0.42, 0.08 + (now - pr.t0) / 1000 * 0.45);
    const before = pr.depth; pr.depth += (pr.target - pr.depth) * Math.min(1, (pr.held ? 7 : 5) * dt);
    total += pr.depth;
    if (pr.held && pr.depth > before + 2e-4 && now - pr.t0 > 120) squishSound(pr, now, pr.depth, 0.6);   // pushing deeper still counts as moving (a bit under the touch itself)
    if (!pr.held && pr.depth < 0.002) presses.delete(id);
  }
  puff += (Math.min(0.12, total * 0.18) - puff) * Math.min(1, 8 * dt);
  squash += (Math.min(0.25, Math.max(0, held.length - 1) * 0.12 + total * 0.12) - squash) * Math.min(1, 8 * dt);
  bag.scale.set(1 + squash * 0.18, 1 - squash * 0.35, 1 + squash * 0.1);
  bag.position.z = HZ * (1 - bag.scale.z);   // keep the bottom on the table (it grows upward)
  updateSkin();
  updateBalls(dt, now);
  tuckProps();
  updateDebris(dt, now);
  gClock += dt * (presses.size ? 2.6 : 1);
  updateFlow(dt, presses);
  driftSparkles(snowflakes, dt); driftSparkles(glitter, dt);
  placeSparkles(snowflakes); placeSparkles(glitter); twinkle(snowflakes); twinkle(glitter);
  // the liquid turns milkier as the flakes get rubbed in
  liquidMat.color.copy(BLUE).lerp(MILKY, mix * 0.15); liquidMat.transmission = 0.84 - mix * 0.06;   // only a hint: the milk lives in the wisps, the water stays blue
  fadeMilk(dt); milkT += dt * (presses.size ? 3 : 1); for (const L of milkLayers) L.mat.uniforms.time.value = milkT;   // the wisps drift, faster while fingers stir
  if (marbleDirty) { marbleTex.needsUpdate = true; marbleDirty = false; }
  drop.render(renderer, scene, camera);
}
// 12-11 the entrance: the pouch drops onto the table and lands soft, then the bag and the water inside jiggle and wobble a few times (entrance.js)
const drop = entrance({ node: group, floor: FLOOR, fall: 0.4, hops: [[0.025, 0.09]], squash: [0.13, 0.03], freq: 4.6, decay: 0.2, stretch: 0.03,
  onImpact: (i, k) => {
    if (i) return;
    flow.levelV += 0.9; flow.tiltV += (Math.random() < 0.5 ? -1 : 1) * 0.7; flow.rip = 0.03;   // the waterline sloshes
    flow.waves.push({ x: 0, z: HZ * 0.7, age: 0, amp: 0.8 }); if (flow.waves.length > 4) flow.waves.shift();   // a ripple up from the bottom
    for (const b of balls) b.wob = Math.max(b.wob || 0, 0.7);   // the wax balls jolt
  } });
window.__entrance = drop;
function frame() { step(clock()); requestAnimationFrame(frame); }
window.__dbg = { scene, camera, bag, presses, get squash() { return squash; }, get puff() { return puff; } };
window.__tick = (n = 1) => { for (let i = 0; i < n; i++) { skew += 33; step(clock()); } };

// ---------- UI ----------
function freshMarble() { mx.clearRect(0, 0, MW, MH); marbleDirty = true; }
document.getElementById('reset').onclick = () => {
  presses.clear(); mix = 0; cracked = 0; debris.fluff.length = 0; debris.chip.length = 0; IM.fluff.count = 0; IM.chip.count = 0;
  for (const S of [snowflakes, glitter]) for (const h of S.home) h.set(rnd(-0.9, 0.9), rnd(0.12, 0.88), rnd(-0.72, 0.9));
  flow.swirls.length = 0; flow.waves.length = 0;
  freshMarble(); buildBalls(); coach.reset();
};
freshMarble(); buildBalls(); requestAnimationFrame(frame);
// 12-11 the bag's sound engine still starts at the first touch (see kickAudio); its clips are now fetched right after the first frame,
// so by that touch they come from the cache and decode at once
afterFirstFrame(() => { for (const k of Object.keys(CLIPS)) for (const f of CLIPS[k]) fetch('./assets/' + f).catch(() => {}); });
// test hooks for the stepper: press / rub at screen points, where the balls are on screen, how much milk there is
window.__test = {
  press(x, y, ticks = 60, id = 91) { canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y, pointerId: id, bubbles: true })); __tick(ticks); canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: x, clientY: y, pointerId: id, bubbles: true })); __tick(10); },
  rub(pts, perStep = 2, id = 92) { const [x0, y0] = pts[0]; canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: x0, clientY: y0, pointerId: id, bubbles: true })); __tick(3); for (const [x, y] of pts.slice(1)) { canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerId: id, bubbles: true })); __tick(perStep); } canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: x0, clientY: y0, pointerId: id, bubbles: true })); __tick(10); },
  ballsOnScreen() { const v = new THREE.Vector3(); return balls.map(b => { b.mesh.getWorldPosition(v).project(camera); return [Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight)]; }); },
  bagOnScreen() { const bb = new THREE.Box3().setFromObject(shell), out = [1e9, 1e9, -1e9, -1e9], v = new THREE.Vector3(); for (const xx of [bb.min.x, bb.max.x]) for (const yy of [bb.min.y, bb.max.y]) for (const zz of [bb.min.z, bb.max.z]) { v.set(xx, yy, zz).project(camera); const px = (v.x + 1) / 2 * innerWidth, py = (1 - v.y) / 2 * innerHeight; out[0] = Math.min(out[0], px); out[1] = Math.min(out[1], py); out[2] = Math.max(out[2], px); out[3] = Math.max(out[3], py); } return out.map(Math.round); },
  hit(x, y) { const h = hitAt(x, y); return h && h.p.toArray().map(n => +n.toFixed(3)); },
  get milk() { return milkAmount(); },
  milkPng() { return mCan.toDataURL(); },
  shot() { step(clock()); return canvas.toDataURL('image/jpeg', 0.9); },
  down(x, y, id = 93) { canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y, pointerId: id, bubbles: true })); },
  move(x, y, id = 93) { canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerId: id, bubbles: true })); },
  up(x = 0, y = 0, id = 93) { canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: x, clientY: y, pointerId: id, bubbles: true })); },
  get flow() { return { t: +flow.t.toFixed(2), act: +flow.act.toFixed(2), level: +flow.level.toFixed(3), tilt: +flow.tilt.toFixed(3), swirls: flow.swirls.length, waves: flow.waves.length }; },
};
// sound check on a phone: open water.html?snd to see whether the sound engine runs and plays (numbers update twice a second)
window.__snd = SND;
// sound readout, hidden unless the page is opened with #snd (12-10 19:00: a test user read it as a broken prototype)
const T0 = performance.now();
if (/[?&]snd\b/.test(location.search) || location.hash === '#snd') { const d = document.createElement('pre'); d.style.cssText = 'position:fixed;left:8px;top:120px;z-index:9;font:11px/1.3 ui-monospace,monospace;background:rgba(255,255,255,.8);padding:6px;border-radius:8px;pointer-events:none;max-width:90vw;white-space:pre-wrap'; document.body.appendChild(d); setInterval(() => { d.textContent = 's ' + ((performance.now() - T0) / 1000).toFixed(1) + '  audio ' + (actx ? actx.state + ' t=' + actx.currentTime.toFixed(1) : 'none') + '\nsamples ' + JSON.stringify(Object.fromEntries(Object.entries(pools).map(([k, v]) => [k, v.length]))) + '\nplays ' + SND.plays + '  synth ' + SND.synth + '\n' + SND.errors.slice(0, 3).join('\n'); }, 500); }
window.__sq = { get balls() { return balls.length; }, get hp() { return balls.map(b => +b.hp.toFixed(2)); }, get cracked() { return cracked; }, get flakes() { return debris.fluff.length; }, get chips() { return debris.chip.length; }, get mix() { return mix; }, get sounds() { return Object.fromEntries(Object.entries(pools).map(([k, v]) => [k, v.length])); }, get audio() { return actx && actx.state; } };
