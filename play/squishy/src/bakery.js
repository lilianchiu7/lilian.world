// ---------- Squishy Bakery: the bakery case that is the menu (12-11 02:xx, she picked the bakery world) ----------
// Her words: the menu is a scene, a real pastry case with a curved glass front and a few tiers, not a 2D board.
// Each squishy sits on a plate with its own price tag; tap it and you go into that toy. Look: very clean, not cute
// (she turned down the taped photos and the chalk font); the round seal from "The Dip Room" is the one mark she kept.
// 12-11 02:2x she: "not real enough, no sense of place". The toys are now the real playable models, exported once from each page
// (assets/toys/*.glb), and the case stands in the game's own painted bakery room (rooms.js), the same way every toy page has its room.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';   // lilian.world 版:3D 模型压缩过,要这个才读得出
import { go, frameDrawn } from './nav.js';
import { room, FLOOR_Y } from './rooms.js';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;   // 12-11: the same light as every toy page, so the toys look as they do there
renderer.toneMappingExposure = 0.95;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#DCD4C9');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 1;

const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 50);

// ---------- palette (clean: warm white, pale oak, brushed steel, one dark ink) ----------
const INK = '#26211C', WALL = '#E2DAD0';
const mat = {
  wall: new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.95 }),
  floor: new THREE.MeshStandardMaterial({ color: '#B9AE9F', roughness: 0.85 }),
  stone: new THREE.MeshPhysicalMaterial({ color: '#F4F2EE', roughness: 0.35, clearcoat: 0.4, clearcoatRoughness: 0.3 }),
  steel: new THREE.MeshStandardMaterial({ color: '#CFCBC4', metalness: 1, roughness: 0.32 }),
  brass: new THREE.MeshStandardMaterial({ color: '#C9A96E', metalness: 1, roughness: 0.3 }),
  back: new THREE.MeshStandardMaterial({ color: '#EDE7DF', roughness: 0.8 }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#000000', roughness: 0.02, metalness: 0, transparent: true, blending: THREE.AdditiveBlending, envMapIntensity: 0.32, side: THREE.DoubleSide, depthWrite: false }),
  tint: new THREE.MeshBasicMaterial({ color: '#E8F2EF', transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false }),
  shelf: new THREE.MeshPhysicalMaterial({ color: '#E6EEEA', roughness: 0.12, transparent: true, opacity: 0.2, envMapIntensity: 1.2, depthWrite: false }),
  led: new THREE.MeshBasicMaterial({ color: '#FFF3DF' }),
  plate: new THREE.MeshPhysicalMaterial({ color: '#FBFAF7', roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.15 }),
};

// ---------- canvas textures ----------
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const shadowTex = canvasTex(128, 128, (g, w, h) => {
  const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  r.addColorStop(0, 'rgba(40,30,20,.55)'); r.addColorStop(0.45, 'rgba(40,30,20,.22)'); r.addColorStop(1, 'rgba(40,30,20,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, h);
});
function contactShadow(rx, rz, opacity = 0.6) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.scale.set(rx * 2, rz * 2, 1); m.position.y = 0.002; m.renderOrder = 1; return m;
}
// pale oak with fine vertical slats (the base of the counter)
const oakTex = canvasTex(512, 256, (g, w, h) => {
  g.fillStyle = '#DCC7A8'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(120,90,55,.16)'; g.fillRect(x, 0, 1.5, h); g.fillStyle = 'rgba(255,250,240,.18)'; g.fillRect(x + 2, 0, 3, h); }
  for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(140,105,65,${0.03 + Math.random() * 0.05})`; g.lineWidth = 0.6; const x = Math.random() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 3, h * 0.3, x - 3, h * 0.7, x + 1, h); g.stroke(); }
});
oakTex.wrapS = oakTex.wrapT = THREE.RepeatWrapping;
mat.oak = new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.7 });

// the glass reflects its own soft surroundings, not the studio lights (those blew the middle tier out to white)
const glassEnv = (() => {
  const t = canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const sky = g.createLinearGradient(0, 0, 0, h * 0.5); sky.addColorStop(0, 'rgba(255,250,240,.35)'); sky.addColorStop(1, 'rgba(255,250,240,0)');
    g.fillStyle = sky; g.fillRect(0, 0, w, h * 0.5);
    // two tall windows behind the viewer and one softer to the side: these become the soft streaks on the curved glass
    for (const [x, ww, a] of [[0.72, 0.07, 0.75], [0.8, 0.04, 0.55], [0.25, 0.05, 0.3]]) {
      const gx = g.createLinearGradient(x * w - ww * w, 0, x * w + ww * w, 0);
      gx.addColorStop(0, 'rgba(255,252,246,0)'); gx.addColorStop(0.5, `rgba(255,252,246,${a})`); gx.addColorStop(1, 'rgba(255,252,246,0)');
      g.fillStyle = gx; g.fillRect(x * w - ww * w, h * 0.18, ww * 2 * w, h * 0.42);
    }
  });
  t.mapping = THREE.EquirectangularReflectionMapping;
  return pmrem.fromEquirectangular(t).texture;
})();
mat.glass.envMap = glassEnv; mat.glass.envMapIntensity = 1.0;

// ---------- the room ----------
const W = 2.1, ZB = -0.62, ZF = 0.55, TOP = 1.57;
// the game's painted pastry kitchen (rooms.js), scaled so its counter stands as tall as ours and its floor meets our floor
const RS = 0.12, FLOOR = -1.02;
{
  const r = room('bakery'); r.scale.setScalar(RS); r.position.set(0, FLOOR - FLOOR_Y * RS, 0.4); scene.add(r);
  if (r.userData.haze) scene.background = new THREE.Color(r.userData.haze);
  // a floor that only takes shadows, so the counter stands on the painted tiles
  const f = new THREE.Mesh(new THREE.PlaneGeometry(10, 8), new THREE.ShadowMaterial({ opacity: 0.22 })); f.rotation.x = -Math.PI / 2; f.position.set(0, FLOOR + 0.002, 0.5); f.receiveShadow = true; scene.add(f);
  // the counter's own soft dark footprint
  const fp = contactShadow(1.3, 0.75, 0.55); fp.position.set(0, FLOOR + 0.004, -0.02); scene.add(fp);
}

// the sign on the wall: the round seal she liked from the Dip Room, then the name. Nothing else.
function drawSign() {
  return canvasTex(1400, 300, (g, w, h) => {
    g.fillStyle = '#6B5F53'; g.textAlign = 'center'; g.textBaseline = 'middle';   // 12-11 she: less black
    g.font = '700 118px "DM Sans", -apple-system, sans-serif'; g.letterSpacing = '4px';   // 12-11 17:20 she picked DM Sans for the whole app
    g.fillText('Squishy Bakery', w / 2 + 5, h / 2 + 6); g.letterSpacing = '0px';   // 12-11 she picked Cinzel
  });
}
const signTex = drawSign();
const SIGN_Y = 2.0, SIGN_Z = -0.35;
const plaque = new THREE.Mesh(new RoundedBoxGeometry(1.86, 0.42, 0.035, 4, 0.012), new THREE.MeshStandardMaterial({ color: '#F3EEE6', roughness: 0.7 }));
plaque.position.set(0, SIGN_Y, SIGN_Z); plaque.castShadow = true; scene.add(plaque);
const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.74, 1.74 * 300 / 1400), new THREE.MeshBasicMaterial({ map: signTex, transparent: true, toneMapped: false }));
sign.position.set(0, SIGN_Y, SIGN_Z + 0.019); scene.add(sign);
for (const x of [-0.7, 0.7]) { const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 3, 8), mat.brass); rod.position.set(x, SIGN_Y + 0.21 + 1.5, SIGN_Z); scene.add(rod); }

// ---------- the counter base ----------
{
  const base = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 1.0, ZF - ZB + 0.04), [mat.oak, mat.oak, mat.stone, mat.oak, mat.oak, mat.oak]);
  oakTex.repeat.set(2.5, 1);
  base.position.set(0, -0.5, (ZF + ZB) / 2); scene.add(base);
  const kick = new THREE.Mesh(new THREE.BoxGeometry(W - 0.06, 0.07, 0.02), new THREE.MeshStandardMaterial({ color: '#3A332C', roughness: 0.8 }));
  kick.position.set(0, -0.985, ZF + 0.025); scene.add(kick);
  const slab = new THREE.Mesh(new RoundedBoxGeometry(W + 0.12, 0.05, ZF - ZB + 0.1, 3, 0.012), mat.stone);
  slab.position.set(0, -0.005, (ZF + ZB) / 2 + 0.02); scene.add(slab);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, TOP), mat.glass); back.position.set(0, TOP / 2, ZB + 0.01); back.renderOrder = 10; scene.add(back);   // 12-11: open to the bakery behind, like a real case (sliding glass for the baker)
}

// ---------- the case: curved front glass, flat top glass, glass ends, steel edges ----------
const ZC = -0.2, A = ZF - ZC, Y0 = 0.02, B = TOP - Y0;
const curve = t => [ZC + A * Math.cos(t), Y0 + B * Math.sin(t)];   // t: 0 at the bottom front, pi/2 at the top
{
  const nx = 2, nt = 48, pos = [], idx = [];
  for (let i = 0; i <= nt; i++) {
    const [z, y] = curve((i / nt) * Math.PI / 2);
    pos.push(-W / 2, y, z, W / 2, y, z);
  }
  for (let i = 0; i < nt; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const front = new THREE.Mesh(g, mat.glass); front.renderOrder = 10; scene.add(front);
  const ft = new THREE.Mesh(g, mat.tint); ft.renderOrder = 9; scene.add(ft);
  const topG = new THREE.Mesh(new THREE.PlaneGeometry(W, ZC - ZB), mat.glass); topG.rotation.x = -Math.PI / 2; topG.position.set(0, TOP, (ZC + ZB) / 2); topG.renderOrder = 10; scene.add(topG);
  // ends: the profile as a glass pane on each side
  const sh = new THREE.Shape(); sh.moveTo(ZB, Y0);
  for (let i = 0; i <= 32; i++) { const [z, y] = curve((i / 32) * Math.PI / 2); sh.lineTo(z, y); }
  sh.lineTo(ZB, TOP); sh.lineTo(ZB, Y0);
  for (const sx of [-1, 1]) {
    const eg = new THREE.ShapeGeometry(sh, 24); eg.rotateY(-Math.PI / 2);
    const e = new THREE.Mesh(eg, mat.glass); e.position.x = sx * W / 2; e.renderOrder = 10; scene.add(e);
    // steel edge along the curve and the top
    const pts = []; for (let i = 0; i <= 40; i++) { const [z, y] = curve((i / 40) * Math.PI / 2); pts.push(new THREE.Vector3(sx * W / 2, y, z)); }
    pts.push(new THREE.Vector3(sx * W / 2, TOP, ZB));
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.02), 80, 0.011, 8), mat.steel));
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, TOP, 8), mat.steel); post.position.set(sx * W / 2, TOP / 2, ZB); scene.add(post);
  }
  const rail = (y, z, r = 0.01) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, W, 8), mat.steel); m.rotation.z = Math.PI / 2; m.position.set(0, y, z); scene.add(m); };
  rail(TOP, ZC); rail(TOP, ZB); rail(Y0 + 0.005, ZF, 0.012);
}

// ---------- shelves and their lights ----------
const TIERS = [{ y: 0.03, z: 0.08 }, { y: 0.56, z: -0.08 }, { y: 1.09, z: -0.3 }];
function shelf(y, zFront) {
  const d = zFront - ZB;
  const s = new THREE.Mesh(new THREE.BoxGeometry(W - 0.03, 0.012, d), mat.shelf); s.position.set(0, y - 0.006, ZB + d / 2); s.renderOrder = 5; scene.add(s);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(W - 0.03, 0.022, 0.012), mat.steel); lip.position.set(0, y - 0.004, zFront); scene.add(lip);
}
shelf(0.55, 0.30); shelf(1.08, 0.12);
// a warm LED strip under the front of everything above a tier, and a light that pours down from it
for (const [y, z] of [[0.535, 0.27], [1.065, 0.09], [TOP - 0.012, -0.24]]) {
  const strip = new THREE.Mesh(new THREE.BoxGeometry(W - 0.12, 0.006, 0.018), mat.led); strip.position.set(0, y, z); scene.add(strip);
  for (const x of [-0.55, 0.55]) { const l = new THREE.PointLight('#FFF6EC', 0.3, 1.3, 1.6); l.position.set(x, y - 0.03, z - 0.08); scene.add(l); }
}
scene.add(new THREE.HemisphereLight(0xfffaf0, 0xd8c4aa, 0.7));
const key = new THREE.DirectionalLight(0xfff3e0, 2.0); key.position.set(-1.5, 4, 5); scene.add(key);
// daylight from the room's window (left), casting the case and the toys' shadows
key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.01; key.shadow.radius = 5;
Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2.6, bottom: -1.6, near: 0.5, far: 12 }); key.shadow.camera.updateProjectionMatrix();

// ---------- the stand-in squishies ----------
function plate() {
  const pts = [[0, 0], [0.15, 0], [0.175, 0.006], [0.2, 0.02], [0.205, 0.024], [0.2, 0.026], [0.172, 0.014], [0.14, 0.01], [0, 0.01]].map(p => new THREE.Vector2(p[0], p[1]));
  const g = new THREE.Group();
  g.add(contactShadow(0.26, 0.22, 0.55));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 48), mat.plate));
  return g;
}
const TOYS = {
  butter() {   // pale wax-coated block, BUTTER stamped on top, fine crackle in the wax
    const g = new THREE.Group();
    const crackle = canvasTex(512, 512, (c, w, h) => {
      c.fillStyle = '#F2E7C3'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) { c.strokeStyle = `rgba(255,253,240,${0.35 + Math.random() * 0.35})`; c.lineWidth = 1 + Math.random(); c.beginPath(); let x = Math.random() * w, y = Math.random() * h; c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 120; y += (Math.random() - 0.5) * 120; c.lineTo(x, y); } c.stroke(); }
      for (let i = 0; i < 20; i++) { c.strokeStyle = 'rgba(170,140,80,.12)'; c.lineWidth = 0.8; c.beginPath(); let x = Math.random() * w, y = Math.random() * h; c.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (Math.random() - 0.5) * 90; y += (Math.random() - 0.5) * 90; c.lineTo(x, y); } c.stroke(); }
    });
    const m = new THREE.MeshPhysicalMaterial({ map: crackle, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.35, sheen: 0.5, sheenColor: '#fff8dc' });
    const b = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.12, 0.16, 5, 0.032), m); b.position.y = 0.07; g.add(b);
    const lab = canvasTex(1024, 480, (c, w, h) => {
      c.fillStyle = 'rgba(140,112,58,.5)'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '700 190px "Instrument Serif", Georgia, serif'; c.letterSpacing = '10px'; c.fillText('BUTTER', w / 2, h / 2 + 18);
      c.font = '500 46px Inter, sans-serif'; c.letterSpacing = '4px'; c.fillText('4 OZ', w * 0.15, h * 0.17); c.fillText('SALTED', w * 0.83, h * 0.17);
      c.strokeStyle = 'rgba(140,112,58,.35)'; c.lineWidth = 3; c.strokeRect(36, 36, w - 72, h - 72);
    });
    const d = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.135), new THREE.MeshBasicMaterial({ map: lab, transparent: true, depthWrite: false }));
    d.rotation.x = -Math.PI / 2; d.position.set(0, 0.1305, 0); g.add(d);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.09), d.material); f.position.set(0, 0.07, 0.0805); g.add(f);
    g.rotation.y = -0.18; return g;
  },
  peanut() {   // two lobes with a clear waist, rows of dimples
    const L = 0.2, R = 0.074, pts = [];
    for (let i = 0; i <= 60; i++) {
      const y = -L + (2 * L * i) / 60, e = Math.sqrt(Math.max(0, 1 - (y / L) ** 2));
      const lobe = 1 + 0.05 * Math.sign(y);
      pts.push(new THREE.Vector2(Math.max(0.0005, R * lobe * Math.pow(e, 0.5) * (1 - 0.27 * Math.exp(-((y / 0.05) ** 2)))), y));
    }
    const dots = (c, w, h, dark) => { c.fillStyle = dark ? '#E6C276' : '#fff'; c.fillRect(0, 0, w, h); for (let j = 0; j < 16; j++) for (let i = 0; i < 26; i++) { const x = (i + (j % 2) * 0.5) / 26 * w, y = (j + 0.5) / 16 * h, r = c.createRadialGradient(x, y, 0, x, y, 12); r.addColorStop(0, dark ? 'rgba(170,125,50,.55)' : '#444'); r.addColorStop(1, dark ? 'rgba(170,125,50,0)' : '#fff'); c.fillStyle = r; c.beginPath(); c.arc(x, y, 12, 0, 7); c.fill(); } };
    const m = new THREE.MeshStandardMaterial({ map: canvasTex(1024, 640, (c, w, h) => dots(c, w, h, true)), bumpMap: canvasTex(1024, 640, (c, w, h) => dots(c, w, h, false), false), bumpScale: 3.5, roughness: 0.7 });
    const p = new THREE.Mesh(new THREE.LatheGeometry(pts, 64), m);
    p.rotation.z = Math.PI / 2; p.position.y = 0.088; p.scale.set(1, 1, 0.9);
    const g = new THREE.Group(); g.add(p); g.rotation.y = 0.25; return g;
  },
  souffle() {   // three soft pancakes, browned tops, sugar dust, a strawberry and two mint leaves
    const g = new THREE.Group();
    const grad = canvasTex(4, 256, (c, w, h) => { const l = c.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#D2A062'); l.addColorStop(0.22, '#EBCF98'); l.addColorStop(0.6, '#F3DDAF'); l.addColorStop(0.78, '#D9A25C'); l.addColorStop(0.9, '#C78A46'); l.addColorStop(1, '#B97B3D'); c.fillStyle = l; c.fillRect(0, 0, w, h); });
    grad.flipY = false;
    const m = new THREE.MeshStandardMaterial({ map: grad, roughness: 0.82 });
    const R = 0.15, H = 0.066, pr = [[0, 0], [R - 0.03, 0], [R - 0.008, 0.008], [R, H * 0.35], [R - 0.002, H * 0.65], [R - 0.018, H * 0.93], [R - 0.05, H], [0, H * 1.03]].map(p => new THREE.Vector2(p[0], p[1]));
    let y = 0.01;
    for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.LatheGeometry(pr, 64), m); s.position.y = y; const k = 1 - i * 0.03; s.scale.set(k, 1, k); s.rotation.set((Math.random() - 0.5) * 0.03, i, 0); g.add(s); y += H - 0.004; }
    const topY = y + 0.004;
    const dust = new THREE.Points(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 900 }, () => { const a = Math.random() * 7, r = Math.pow(Math.random(), 0.7) * 0.125; return new THREE.Vector3(Math.cos(a) * r, topY - 0.004 * (r / 0.125) ** 2, Math.sin(a) * r); })), new THREE.PointsMaterial({ color: '#ffffff', size: 0.0055 }));
    g.add(dust);
    // strawberry: a rounded cone, seeds, green crown
    const bp = []; for (let i = 0; i <= 20; i++) { const t = i / 20; bp.push(new THREE.Vector2(0.03 * Math.sin(Math.PI * Math.pow(t, 0.8)) * (1 - 0.25 * t), -0.035 + 0.07 * t)); }
    const berry = new THREE.Mesh(new THREE.LatheGeometry(bp, 32), new THREE.MeshPhysicalMaterial({ color: '#CC1F30', roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.15 }));
    berry.rotation.z = Math.PI / 2 + 0.15; berry.position.set(0.02, topY + 0.026, -0.01); g.add(berry);
    const seeds = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0022, 6, 4), new THREE.MeshStandardMaterial({ color: '#F2D36B' }), 40), o = new THREE.Object3D();
    for (let i = 0; i < 40; i++) { const t = 0.15 + Math.random() * 0.75, a = Math.random() * 7, rr = 0.03 * Math.sin(Math.PI * Math.pow(t, 0.8)) * (1 - 0.25 * t) + 0.001; o.position.set(berry.position.x + Math.cos(a) * rr, berry.position.y + 0.035 - 0.07 * t, berry.position.z + Math.sin(a) * rr); o.updateMatrix(); seeds.setMatrixAt(i, o.matrix); }
    g.add(seeds);
    const green = new THREE.MeshStandardMaterial({ color: '#4E8E45', roughness: 0.55, side: THREE.DoubleSide });
    for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.012, 10), green); l.scale.set(0.45, 1, 1); l.position.set(berry.position.x, berry.position.y + 0.036, berry.position.z); l.rotation.set(-1.2, 0, i); l.translateY(0.009); g.add(l); }
    const mint = new THREE.MeshStandardMaterial({ color: '#6FAE5C', roughness: 0.5, side: THREE.DoubleSide });
    for (const [a, dx] of [[-0.6, -0.03], [0.5, -0.008]]) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.026, 20), mint); l.scale.set(0.42, 1, 1); l.rotation.set(-Math.PI / 2 + 0.3, 0, a); l.position.set(dx, topY + 0.008, 0.02); g.add(l); }
    return g;
  },
  globe() {   // clear teal ball: snow mound, five penguins in striped scarves, a snowball, snowflakes and confetti
    const g = new THREE.Group(), r = 0.15;
    const shell = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 40), new THREE.MeshPhysicalMaterial({ color: '#E6F7F4', transmission: 1, thickness: 0.02, roughness: 0.02, ior: 1.04, attenuationColor: '#3E8FC4', attenuationDistance: 0.45, clearcoat: 1 }));
    shell.position.y = r; g.add(shell);
    const snow = new THREE.MeshStandardMaterial({ color: '#FBFBF9', roughness: 0.95 });
    const mound = new THREE.Mesh(new THREE.SphereGeometry(r * 0.9, 40, 14, 0, 7, Math.PI * 0.64, Math.PI * 0.36), snow); mound.position.y = r; g.add(mound);
    const cap = new THREE.Mesh(new THREE.CircleGeometry(r * 0.9 * Math.sin(Math.PI * 0.64), 40), snow); cap.rotation.x = -Math.PI / 2; cap.position.y = r + r * 0.9 * Math.cos(Math.PI * 0.64); g.add(cap);
    const floorY = cap.position.y;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.05, 28, 20), snow); ball.position.set(0, floorY + 0.06, -0.025); g.add(ball);
    const black = new THREE.MeshStandardMaterial({ color: '#17171C', roughness: 0.35 }), white = new THREE.MeshStandardMaterial({ color: '#F6F4EF', roughness: 0.5 }), beak = new THREE.MeshStandardMaterial({ color: '#E8A23A', roughness: 0.5 });
    const stripes = canvasTex(64, 16, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#F4F1EA' : '#D33A3A'; c.fillRect(i * 8, 0, 8, h); } });
    stripes.wrapS = THREE.RepeatWrapping; stripes.repeat.set(3, 1);
    const scarf = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.8 });
    for (let k = 0; k < 5; k++) {
      const a = -1.4 + k * 0.7, rr = 0.088 + (k % 2) * 0.012, p = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.016, 6, 16), black); body.position.y = 0.025; p.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.014, 16, 12), black); head.position.y = 0.056; p.add(head);
      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.013, 16, 12), white); belly.position.set(0, 0.022, 0.009); belly.scale.set(0.9, 1.25, 0.55); p.add(belly);
      for (const sx of [-1, 1]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 8, 6), white); eye.position.set(sx * 0.006, 0.059, 0.012); p.add(eye); const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0018, 6, 4), black); pupil.position.set(sx * 0.006, 0.059, 0.0148); p.add(pupil); }
      const bk = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.009, 8), beak); bk.rotation.x = Math.PI / 2; bk.position.set(0, 0.053, 0.016); p.add(bk);
      const sc = new THREE.Mesh(new THREE.TorusGeometry(0.0145, 0.0045, 8, 24), scarf); sc.rotation.x = Math.PI / 2; sc.position.y = 0.044; p.add(sc);
      for (const sx of [-1, 1]) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), beak); f.scale.set(1, 0.4, 1.4); f.position.set(sx * 0.008, 0.003, 0.008); p.add(f); }
      p.position.set(Math.sin(a) * rr, floorY, Math.cos(a) * rr); p.rotation.y = a * 0.6; g.add(p);
    }
    // snowflakes (six arms) and confetti floating in the slime
    const flakeTex = canvasTex(64, 64, (c, w, h) => { c.strokeStyle = '#fff'; c.lineWidth = 4; c.lineCap = 'round'; c.translate(w / 2, h / 2); for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 26); c.moveTo(0, 16); c.lineTo(7, 22); c.moveTo(0, 16); c.lineTo(-7, 22); c.stroke(); } });
    const fl = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.026, 0.026), new THREE.MeshBasicMaterial({ map: flakeTex, transparent: true, side: THREE.DoubleSide, depthWrite: false }), 14), o = new THREE.Object3D();
    for (let i = 0; i < 14; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(r * (0.6 + Math.random() * 0.3)); v.y = Math.abs(v.y) * 0.9 + 0.01; o.position.set(v.x, r + v.y - 0.02, v.z); o.lookAt(0, r, 3); o.rotateZ(Math.random() * 3); o.updateMatrix(); fl.setMatrixAt(i, o.matrix); }
    g.add(fl);
    const cols = ['#ffffff', '#F4A8C8', '#9EC6F4', '#F6D35E', '#B9A2F0', '#7FD8B9', '#F79A7B'], n = 150;
    const conf = new THREE.InstancedMesh(new THREE.CircleGeometry(0.0055, 6), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), n);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(Math.cbrt(Math.random()) * r * 0.88); if (v.y < -0.04) v.y *= -0.6;
      o.position.set(v.x, r + v.y, v.z); o.rotation.set(Math.random() * 6, Math.random() * 6, 0); o.scale.setScalar(1); o.updateMatrix(); conf.setMatrixAt(i, o.matrix); conf.setColorAt(i, new THREE.Color(cols[i % cols.length]));
    }
    g.add(conf); return g;
  },
  bag() {   // clear pouch, blue water, white wax balls, confetti, a crimped top seal
    const g = new THREE.Group();
    const w = 0.25, h = 0.3, d = 0.1;
    const bag = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 6, 0.045), new THREE.MeshPhysicalMaterial({ color: '#D9E7FC', transmission: 1, thickness: 0.1, roughness: 0.03, ior: 1.34, attenuationColor: '#3568D6', attenuationDistance: 0.42, clearcoat: 1, clearcoatRoughness: 0.03 }));
    bag.scale.z = 0.85; bag.position.y = h / 2; g.add(bag);
    const seal = canvasTex(256, 64, (c, W, H) => { c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(255,255,255,.95)'; for (let x = 0; x < W; x += 6) c.fillRect(x, 0, 2, H); });
    const crimpShape = new THREE.Shape(); crimpShape.moveTo(-w / 2, 0); crimpShape.lineTo(w / 2, 0); crimpShape.lineTo(w / 2, 0.036); for (let i = 24; i >= 0; i--) crimpShape.lineTo(-w / 2 + (i / 24) * w, 0.036 + (i % 2 ? 0.008 : 0));
    const crimp = new THREE.Mesh(new THREE.ShapeGeometry(crimpShape), new THREE.MeshBasicMaterial({ map: seal, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    crimp.geometry.computeBoundingBox(); { const uv = crimp.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + w / 2) / w, uv.getY(i) / 0.044); }
    crimp.position.y = h - 0.004; g.add(crimp);
    const wax = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.5, emissive: '#3a4660', emissiveIntensity: 0.12 });
    for (const [x, y] of [[-0.06, 0.06], [0.05, 0.055], [-0.005, 0.125], [-0.068, 0.19], [0.062, 0.18], [0.0, 0.245], [0.072, 0.105], [-0.065, 0.12]]) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.031 + Math.random() * 0.006, 24, 16), wax); s.position.set(x, y, (Math.random() - 0.5) * 0.02); s.scale.set(1, 0.92, 0.72); g.add(s);
    }
    const cols = ['#ffffff', '#F4A8C8', '#F6D35E', '#B9A2F0', '#7FD8B9', '#F79A7B'], n = 90, o = new THREE.Object3D();
    const conf = new THREE.InstancedMesh(new THREE.CircleGeometry(0.005, 6), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), n);
    for (let i = 0; i < n; i++) { o.position.set((Math.random() - 0.5) * (w - 0.04), 0.02 + Math.random() * (h - 0.05), (Math.random() - 0.5) * 0.05); o.rotation.set(Math.random() * 6, Math.random() * 6, 0); o.updateMatrix(); conf.setMatrixAt(i, o.matrix); conf.setColorAt(i, new THREE.Color(cols[i % cols.length])); }
    g.add(conf);
    g.rotation.y = 0.1; return g;
  },
};

// ---------- price tags: the name, the price, and for the limited one a star ----------
function tagTex(name, price, limited) {
  return canvasTex(720, 360, (g, w, h) => {
    g.fillStyle = '#FBFAF7'; g.fillRect(0, 0, w, h);
    g.textBaseline = 'alphabetic';
    if (limited) {   // 12-11 she couldn't find it: a gold band across the top of the card, readable from the case
      g.fillStyle = '#B8924E'; g.fillRect(0, 0, w, 112);
      g.fillStyle = '#FFFDF7'; g.font = '700 48px "DM Sans", -apple-system, sans-serif'; g.letterSpacing = '6px'; g.fillText('★ LIMITED EDITION', 40, 76); g.letterSpacing = '0px';
    }
    g.fillStyle = INK; g.font = '700 84px "DM Sans", -apple-system, sans-serif'; g.fillText(name, 40, limited ? 214 : 170);
    g.fillStyle = 'rgba(38,33,28,.14)'; g.fillRect(44, 236, w - 88, 2);
    g.fillStyle = INK; g.font = '500 40px "DM Sans", -apple-system, sans-serif'; g.fillText(price, 44, 306);
  });
}
function tag(name, price, limited) {
  const g = new THREE.Group(), cw = 0.27, ch = cw * 360 / 720;
  const card = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, 0.004), [mat.plate, mat.plate, mat.plate, mat.plate, new THREE.MeshBasicMaterial({ map: tagTex(name, price, limited), toneMapped: false }), mat.plate]);
  card.rotation.x = -1.0; card.position.y = 0.02 + Math.cos(1.0) * ch / 2; card.position.z = -Math.sin(1.0) * ch / 2; g.add(card);
  const pick = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.03, 8), mat.brass); pick.position.y = 0.015; g.add(pick);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.006, 20), mat.brass); foot.position.y = 0.003; g.add(foot);
  g.add(contactShadow(0.05, 0.03, 0.4));
  return g;
}

// ---------- what sits where (top tier: the clear ones catch the light; bottom right: make your own) ----------
const MENU = [
  { tier: 2, x: -0.5, toy: 'butter', page: 'butter', name: 'Salted Butter', price: '$3.20', k: 1 },
  { tier: 2, x: 0.5, toy: 'peanut', page: 'peanut', name: 'Peanut Roll', price: '$2.90', k: 1 },
  { tier: 1, x: -0.5, toy: 'souffle', page: 'bread', name: 'Cloud Soufflé', price: '$5.40', k: 1 },
  { tier: 1, x: 0.5, toy: 'bag', page: 'water', name: 'Blue Jelly Bag', price: '$3.80', k: 0.8 },
  { tier: 0, x: -0.5, toy: 'globe', page: 'xmas', name: 'Snow Globe', price: '$6.80', k: 0.86, limited: true },
  // 12-11 she: an empty plate for Make Your Own, bottom right
  { tier: 0, x: 0.5, toy: null, page: 'workshop', name: 'Make Your Own', price: 'your pick' },
];
const items = [];
function shadeCase() {
  const see = new Set([mat.glass, mat.tint, mat.shelf, mat.led]);
  scene.traverse(o => { if (!o.isMesh || see.has(o.material) || o.material.isShadowMaterial || (o.material.map && o.material.transparent && !o.material.isMeshStandardMaterial)) return; o.castShadow = true; o.receiveShadow = true; });
}
// the real toys: the same models as in each page, all at one scale, so their sizes stay true to each other
const TOY_SCALE = 0.18, gltf = new GLTFLoader();
gltf.setMeshoptDecoder(MeshoptDecoder);
const SHELL = {
  bag: { color: 0x6a96de, attenuationDistance: 3, ior: 1.12 },                  // pale blue water, white wax balls showing (12-11 picked by eye against water.html)
  globe: { color: 0x6fd9d3, attenuationDistance: 2.6, thickness: 0.15, ior: 1.05 }, // clear teal; weak bend, or the penguins round the rim smear
};
function realToy(key) {
  return gltf.loadAsync('assets/toys/' + key + '.glb')   /* 12-11 17:1x the web version serves no .glb; the same model as glTF text */.then(({ scene: m }) => {
    const box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3());
    m.position.set(-c.x, -box.min.y, -c.z);
    m.traverse(o => {
      if (!o.isMesh) return; const mt = o.material;
      if (mt.vertexColors) mt.toneMapped = false;   // glitter: bright as on its own page
      // the clear shells: on their own pages they sit over a bright table; here the case behind them is darker, so lift them to read the same
      if (!mt.transmission && mt.transparent && mt.opacity > 0.9) { mt.transparent = false; mt.opacity = 1; }
      if (mt.vertexColors && mt.map) { mt.alphaTest = 0.35; mt.transparent = false; }   // snowflakes: cut out, or they show as squares
      if (mt.vertexColors && mt.isMeshBasicMaterial) mt.color.setScalar(1.6);          // glitter and flakes: as bright as they twinkle on their page
      if (key === 'bag' && mt.vertexColors && mt.isMeshPhysicalMaterial) mt.color.setScalar(2.2);   // the wax balls: white, as on the water page
      // the shell's blur is set per screen, not per toy: full-screen on its page it's a soft sheen, palm-sized here it smears the penguins. So: no blur.
      if (mt.transmission > 0.5) mt.roughness = 0;
      // powdered sugar: tiny cut-out dots vanish when the texture shrinks (the shrunk copies average below the cut). Blend them instead, so they stay a dusting.
      if (key === 'souffle' && mt.alphaTest > 0 && mt.map && !mt.isMeshPhysicalMaterial) {   // (the sauce layer is Physical and stays cut out)
        mt.alphaTest = 0; mt.transparent = true; mt.depthWrite = false; o.renderOrder = 2; mt.map.generateMipmaps = false; mt.map.minFilter = THREE.LinearFilter; mt.map.needsUpdate = true; }
      if (mt.transmission > 0.5 && SHELL[key]) { const { color, ...rest } = SHELL[key]; Object.assign(mt, rest); mt.color.set(color); }
      o.castShadow = !mt.transmission && (!mt.transparent || mt.opacity > 0.6); o.receiveShadow = true;
    });
    const g = new THREE.Group(); g.add(m); g.scale.setScalar(TOY_SCALE); return g;
  });
}
async function stock() {
  try { await Promise.all(['700 118px "DM Sans"', '500 40px "DM Sans"', '700 200px "Instrument Serif"', '500 46px Inter'].map(f => document.fonts.load(f))); } catch (e) {}
  // the sign drew before the fonts arrived: draw it again now
  sign.material.map = drawSign();
  for (const it of MENU) {
    const t = TIERS[it.tier], root = new THREE.Group();
    root.position.set(it.x, t.y, t.z);
    const p = plate(); p.scale.setScalar(1.7); root.add(p);   // 12-11 17:1x she: "the things are not on the plates". The toys were wider than the plates (butter 0.72 on a 0.62 plate)
    const toy = new THREE.Group(); toy.position.y = 0.016; root.add(toy);
    if (it.toy) realToy(it.toy).then(m => { m.scale.multiplyScalar(it.k || 1); toy.add(m); });
    const tg = tag(it.name, it.price, it.limited); tg.position.set(0.02, 0, 0.36); root.add(tg);
    p.traverse(o => { if (o.isMesh && o.material === mat.plate) { o.receiveShadow = true; o.castShadow = true; } });
    root.userData = it; scene.add(root);
    items.push({ root, toy, it, lift: 0 });
  }
}

// ---------- camera: fit the sign and the case into a phone held upright; drag to lean a little ----------
const target = new THREE.Vector3(0, 0.98, 0);   // the counter's front runs off the bottom; the case and the sign fill the phone
let yaw = 0, yawGoal = 0, w = 0, h = 0;
function fit() {
  w = innerWidth; h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  const vh = THREE.MathUtils.degToRad(camera.fov) / 2, hh = Math.atan(Math.tan(vh) * camera.aspect);
  const needW = 0.98, needH = 1.02;   // half the case width, half from the counter front to the top of the sign
  camera.userData.dist = Math.max(needW / Math.tan(hh), needH / Math.tan(vh)) + ZF * 0.9;
  camera.updateProjectionMatrix();
}
function place() {
  const d = camera.userData.dist;
  const pitch = 0.36;   // 12-11: stand at the counter and look down into the case, like each toy's own page (tops, sugar, penguins on the snow)
  camera.position.set(target.x + Math.sin(yaw) * d * Math.cos(pitch), target.y + Math.sin(pitch) * d, target.z + Math.cos(yaw) * d * Math.cos(pitch));
  camera.lookAt(target);
}
addEventListener('resize', fit); fit();

// ---------- touch ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let down = null, leaving = false;
const hint = document.getElementById('hint');
canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, yaw: yawGoal, moved: false }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  if (!down) return;
  const dx = e.clientX - down.x;
  if (Math.abs(dx) > 6) down.moved = true;
  if (down.moved) yawGoal = THREE.MathUtils.clamp(down.yaw - dx / w * 0.6, -0.22, 0.22);
});
canvas.addEventListener('pointerup', e => {
  const d = down; down = null; if (!d || d.moved || leaving) return;
  ndc.set((e.clientX / w) * 2 - 1, -(e.clientY / h) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(items.map(i => i.root), true)[0];
  if (!hit) return;
  let o = hit.object; while (o && !o.userData.page) o = o.parent;
  const item = items.find(i => i.root === o); if (!item) return;
  pick(item);
});
function pick(item) {
  leaving = true; hint.style.opacity = 0; item.lift = 1;
  setTimeout(() => go(item.it.page + '.html'), 260);
}
setTimeout(() => { hint.style.opacity = 0; }, 7000);

// ---------- loop ----------
let t = 0, first = true;
function frame(dt) {
  t += dt;
  if (!down) yawGoal *= Math.pow(0.5, dt / 2.5);   // drifts back to the front
  yaw += (yawGoal + Math.sin(t * 0.25) * 0.015 - yaw) * Math.min(1, dt * 6);
  place();
  for (const i of items) {
    const k = i.lift; i.root.position.y = TIERS[i.it.tier].y + k * 0.04;
    if (i.it.toy === 'globe') i.toy.rotation.y = t * 0.15;
  }
  renderer.render(scene, camera);
  if (first) { first = false; frameDrawn(); }
}
let last = performance.now();
function loop(now) { frame(Math.min(0.05, (now - last) / 1000)); last = now; requestAnimationFrame(loop); }
window.__tick = (n = 1) => { for (let i = 0; i < n; i++) frame(1 / 60); return items.length; };
window.__bk = { items, camera, pick: i => pick(items[i]) };
shadeCase();
stock().then(() => requestAnimationFrame(loop));
