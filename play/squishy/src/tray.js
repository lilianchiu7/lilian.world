// ---------- The shape tray (12-11 02:1x, she: the Shape step's bottom card becomes a real tray) ----------
// Her reference: a tasting flight. A pale wooden tray, a grey paper mat, the little things in a row with their names printed
// on the paper under each one, a fork and knife on the right (just there, not tappable). Not frosted glass: real, solid, 3D.
// Its own small renderer in a canvas inside the bottom card; workshop.js feeds it the shape geometry and calls frame() each tick.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const LABELS = { ball: ['the classic', 'BALL'], bar: ['butter stick', 'BAR'], heart: ['sweetheart', 'HEART'], bean: ['jelly bean', 'BEAN'] };
const INK = '#23201D';

function tex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function createTray({ canvas, keys, geoOf, colorOf, onPick }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.75;
  scene.add(new THREE.HemisphereLight('#FFF8EE', '#9C9084', 0.7));
  const key = new THREE.DirectionalLight('#FFF4E6', 1.4); key.position.set(-2, 5, 4); scene.add(key);
  const camera = new THREE.PerspectiveCamera(13, 2.4, 0.1, 80);   // a long lens: the printed names stay upright at the ends

  // ---- the tray: pale wood, a raised rim ----
  const TW = 6.4, TD = 2.15;
  const grain = tex(1024, 256, (g, w, h) => {
    const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#E0C29A'); l.addColorStop(1, '#D6B588'); g.fillStyle = l; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 140; i++) { g.strokeStyle = `rgba(${150 + Math.random() * 30},${105 + Math.random() * 20},${60},${0.05 + Math.random() * 0.08})`; g.lineWidth = 0.6 + Math.random() * 1.4; const y = Math.random() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + (Math.random() - 0.5) * 18, w * 0.7, y + (Math.random() - 0.5) * 18, w, y + (Math.random() - 0.5) * 10); g.stroke(); }
  });
  const wood = new THREE.MeshStandardMaterial({ map: grain, roughness: 0.6 });
  const base = new THREE.Mesh(new RoundedBoxGeometry(TW, 0.1, TD, 4, 0.05), wood); base.position.y = -0.05; scene.add(base);
  const rimH = 0.13, rimT = 0.11;
  for (const [w, d, x, z] of [[TW, rimT, 0, -TD / 2 + rimT / 2], [TW, rimT, 0, TD / 2 - rimT / 2], [rimT, TD, -TW / 2 + rimT / 2, 0], [rimT, TD, TW / 2 - rimT / 2, 0]]) {
    const r = new THREE.Mesh(new RoundedBoxGeometry(w, rimH, d, 3, 0.045), wood); r.position.set(x, rimH / 2 - 0.02, z); scene.add(r);
  }

  // ---- the paper mat with the names printed on it ----
  const MW = TW - 0.5, MD = TD - 0.42, PX = 1024 * 2, PY = Math.round(PX * MD / MW);
  const slotX = i => (i - 1.5) * 1.05;   // 12-11 she: the four shapes sit in the middle (Bar and Heart either side of centre), cutlery on the right
  let selKey = null;
  const matTex = tex(PX, PY, () => {});
  function drawMat() {
    const c = matTex.image, g = c.getContext('2d'), w = c.width, h = c.height;
    g.fillStyle = '#A9A7A2'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '40,36,30'},${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
    keys.forEach((k, i) => {
      const [a, b] = LABELS[k] || [k, k.toUpperCase()], cx = (slotX(i) + MW / 2) / MW * w, on = selKey === k;
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.fillStyle = on ? INK : 'rgba(35,32,29,.66)';
      g.font = '700 64px "DM Sans", -apple-system, sans-serif'; g.letterSpacing = '11px'; g.fillText(b, cx + 6, h * 0.86); g.letterSpacing = '0px';   // 12-11 she: just BALL BAR HEART BEAN
    });
    matTex.needsUpdate = true;
  }
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(MW, MD), new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.95 }));
  mat.rotation.x = -Math.PI / 2; mat.position.y = 0.002; scene.add(mat);

  // ---- soft contact shadows ----
  const shTex = tex(128, 128, (g, w, h) => { const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); r.addColorStop(0, 'rgba(30,25,20,.5)'); r.addColorStop(0.5, 'rgba(30,25,20,.18)'); r.addColorStop(1, 'rgba(30,25,20,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
  const shadow = (rx, rz, o = 0.7) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(rx * 2, rz * 2), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, opacity: o, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.004; return m; };

  // ---- the shapes ----
  const slots = keys.map((k, i) => {
    const geo = geoOf(k).clone(); geo.computeBoundingBox();
    const bb = geo.boundingBox, size = new THREE.Vector3(); bb.getSize(size);
    const s = 0.84 / Math.max(size.x * 0.95, size.z * 1.15, size.y);
    const m = new THREE.MeshPhysicalMaterial({ color: '#8ADBD3', transmission: 0.9, thickness: 0.5, roughness: 0.16, ior: 1.36, attenuationColor: '#2fb3aa', attenuationDistance: 0.9, sheen: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.14 });
    const mesh = new THREE.Mesh(geo, m); mesh.scale.setScalar(s); mesh.position.y = -bb.min.y * s;
    const holder = new THREE.Group(); holder.add(mesh);
    const g = new THREE.Group(); g.add(holder); g.position.set(slotX(i), 0, -0.22);
    g.add(shadow(size.x * s * 0.62, size.z * s * 0.62));
    // a generous invisible hit box: the shape and its name
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.08, 1.0, MD), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(0, 0.5, 0.22); hit.userData.key = k; g.add(hit);
    scene.add(g);
    return { k, g, holder, mesh, m, lift: 0, spin: 0 };
  });

  // ---- fork and knife on the right (not tappable) ----
  {
    const steel = new THREE.MeshStandardMaterial({ color: '#D9D6D0', metalness: 1, roughness: 0.22 });
    const fork = new THREE.Group();
    const handle = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.03, 1.0, 3, 0.014), steel); handle.position.z = 0.28; fork.add(handle);
    const neck = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.025, 0.2, 2, 0.01), steel); neck.position.z = -0.3; fork.add(neck);
    const head = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.025, 0.16, 2, 0.01), steel); head.position.z = -0.44; fork.add(head);
    for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new RoundedBoxGeometry(0.026, 0.022, 0.3, 2, 0.008), steel); t.position.set(-0.06 + i * 0.04, 0, -0.64); fork.add(t); }
    fork.position.set(2.3, 0.016, -0.03); fork.rotation.y = 0.04; scene.add(fork);
    const knife = new THREE.Group();
    const kh = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.03, 0.82, 3, 0.014), steel); kh.position.z = 0.37; knife.add(kh);
    const bs = new THREE.Shape(); bs.moveTo(-0.045, 0); bs.lineTo(0.05, 0); bs.lineTo(0.06, 0.62); bs.quadraticCurveTo(0.055, 0.86, -0.045, 0.9); bs.lineTo(-0.045, 0);
    const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(bs, { depth: 0.012, bevelEnabled: false }), steel);
    blade.rotation.x = -Math.PI / 2; blade.position.set(0, -0.006, -0.04); knife.add(blade);
    knife.position.set(2.62, 0.016, -0.03); knife.rotation.y = -0.03; scene.add(knife);
    for (const x of [2.3, 2.62]) { const sh = shadow(0.12, 0.62, 0.45); sh.position.x = x; scene.add(sh); }
  }

  // ---- camera: the whole tray, seen from a little above the front, like the photo ----
  function fit() {
    const w = canvas.clientWidth || 360, h = canvas.clientHeight || 150;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    const vh = THREE.MathUtils.degToRad(camera.fov) / 2, hh = Math.atan(Math.tan(vh) * camera.aspect);
    const d = Math.max(3.42 / Math.tan(hh), (TD * 0.6) / Math.tan(vh)) + TD * 0.5;   // 12-11 16:4x she: the tray cut off left and right is a big mistake. The whole tray is in frame now; the card got bigger instead   // centred on the shapes; the tray's ends run off both sides   // 12-11 she: bigger; the tray's ends may be cut off
    const pitch = 0.66;
    camera.position.set(0, Math.sin(pitch) * d + 0.1, Math.cos(pitch) * d); camera.lookAt(0, 0.1, 0.06);
    camera.updateProjectionMatrix();
  }

  // ---- tap ----
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let down = null;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) { down = null; return; } down = null;
    const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(slots.map(s => s.g), true).find(h => h.object.userData.key);
    if (hit) onPick(hit.object.userData.key);
  });

  let shown = false, t = 0;
  const api = {
    show(k, picked) {
      if (!shown) { shown = true; canvas.hidden = false; requestAnimationFrame(fit); fit(); }
      const nk = picked ? k : null; if (nk !== selKey) { selKey = nk; drawMat(); }
      const col = colorOf && colorOf(); if (col) for (const s of slots) { s.m.color.set(col.color); s.m.attenuationColor.set(col.atten); }
    },
    hide() { shown = false; canvas.hidden = true; },
    frame(dt) {
      if (!shown) return; t += dt;
      for (const s of slots) {
        const on = s.k === selKey; s.lift += ((on ? 1 : 0) - s.lift) * Math.min(1, dt * 9);
        s.holder.position.y = s.lift * 0.09;
        s.g.children[1].material.opacity = 0.7 * (1 - s.lift * 0.45);
        s.mesh.rotation.y = Math.sin(t * 0.6 + s.g.position.x) * 0.05 + s.lift * Math.sin(t * 2.2) * 0.12;   // the picked one lifts and sways, it doesn't spin (a spinning bean reads as two balls)
      }
      renderer.render(scene, camera);
    },
    fit,
  };
  addEventListener('resize', () => shown && fit());
  (document.fonts ? Promise.all(['700 64px "DM Sans"'].map(f => document.fonts.load(f))).catch(() => {}) : Promise.resolve()).then(drawMat);
  drawMat();
  return api;
}
