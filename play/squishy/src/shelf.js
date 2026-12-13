// 12-11 she: "can there be a shelf? when I finish one, I put it on the shelf". The shelf page (workshop.html?shelf) is the making room in
// another mode: same renderer, same toy builder (workshop.js rebuilds each saved recipe and hands back a copy of the finished toy).
// This file keeps the list in localStorage and draws the wall, the planks and the toys on them.
import * as THREE from 'three';

const KEY = 'nie-shelf', MAX = 24;
export function readShelf() {
  try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter(r => r && r.v === 1 && typeof r.shape === 'string' && r.id).slice(0, MAX) : []; }
  catch (e) { return []; }
}
function writeShelf(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); return true; }
  catch (e) { return false; }
}
// newest first, at most 24 (the oldest falls off the end)
export function addToShelf(rec) {
  const r = { ...rec, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now() };
  const list = readShelf(); list.unshift(r);
  return writeShelf(list) ? r : null;
}
export function removeFromShelf(id) { return writeShelf(readShelf().filter(r => r.id !== id)); }

// ---------- the wall and the planks ----------
const canvasTex = (w, h, draw, repeat) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
};
function plasterTex(top, bottom) {   // the room's wall colours, a soft fall from top to bottom and a fine plaster grain
  return canvasTex(256, 1024, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, top); g.addColorStop(1, bottom); x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(60,47,34,.045)'; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 1.6, 1 + Math.random() * 1.6); }
  });
}
const woodTex = canvasTex(512, 64, (x, w, h) => {   // light oak, long grain
  x.fillStyle = '#C49A6C'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 46; i++) {
    const y = Math.random() * h, a = 0.05 + Math.random() * 0.09, dark = Math.random() < 0.65;
    x.strokeStyle = dark ? `rgba(110,70,36,${a})` : `rgba(255,236,206,${a})`; x.lineWidth = 0.6 + Math.random() * 1.6;
    x.beginPath(); x.moveTo(0, y); for (let px = 0; px <= w; px += 32) x.lineTo(px, y + Math.sin(px * 0.012 + i) * 1.6 + (Math.random() - 0.5) * 0.8); x.stroke();
  }
}, true);
const plankMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.62, envMapIntensity: 0.5 });
const bracketMat = new THREE.MeshStandardMaterial({ color: 0xA77E55, roughness: 0.6, envMapIntensity: 0.5 });
const bracketGeo = (() => {   // a plain wooden bracket under the plank, against the wall
  const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0.95, 0); s.lineTo(0.95, -0.12); s.quadraticCurveTo(0.3, -0.2, 0.12, -0.85); s.lineTo(0, -0.85); s.lineTo(0, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2 });
  g.translate(0, 0, -0.045); g.rotateY(-Math.PI / 2); return g;   // the long edge runs out from the wall along +z
})();

const shadeTex = stops => canvasTex(256, 128, (x, W, H) => {   // a soft band, feathered at both ends too
  const g = x.createLinearGradient(0, 0, 0, H); for (const [o, a] of stops) g.addColorStop(o, `rgba(48,38,30,${a})`); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = 'destination-in'; const m = x.createLinearGradient(0, 0, W, 0); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.08, '#000'); m.addColorStop(0.92, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = m; x.fillRect(0, 0, W, H);
});
const underTex = shadeTex([[0, 0.26], [0.2, 0.14], [0.6, 0.04], [1, 0]]), overTex = shadeTex([[0, 0], [1, 0.1]]);
const blobTex = canvasTex(128, 128, (x, W, H) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(40,30,22,.42)'); g.addColorStop(0.55, 'rgba(40,30,22,.18)'); g.addColorStop(1, 'rgba(40,30,22,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); });
const shadeMat = t => new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false });
const underMat = shadeMat(underTex), overMat = shadeMat(overTex), blobMat = shadeMat(blobTex);
const GAP = 2.4, SLOT = 2.05, PLANK_T = 0.14, PLANK_D = 1.35, WALL_Z = -1.0, TOY_Z = WALL_Z + 0.72;

// o: { scene, camera, renderer, key, canvas, wall: [top, bottom], snapshot(rec) -> Object3D|null, onShow(on), onOpen(rec), confirm(text, yes, no, cb) }
export function createShelf(o) {
  const { scene, camera, renderer, key } = o;
  const S = new THREE.Group(); S.visible = false; scene.add(S);
  const wallMat = new THREE.MeshStandardMaterial({ map: plasterTex(o.wall[0], o.wall[1]), roughness: 0.95, envMapIntensity: 0.35, color: 0xe8e8e8 });   // less room light on the wall, so the planks and toys throw a soft shadow on it
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), wallMat); wall.receiveShadow = true; wall.position.z = WALL_Z; S.add(wall);
  const planksG = new THREE.Group(), toysG = new THREE.Group(); S.add(planksG, toysG);
  const keyTarget = new THREE.Object3D(); S.add(keyTarget);
  const cache = new Map();   // id -> finished toy (a copy, built once per visit)
  let list = [], holders = [], pending = [], per = 3, camY = 0, camTop = 0, camBot = 0, vel = 0, drag = null, dirtyX = true, saved = null, ppu = 100;

  // the page parts: an empty card, and a × on each toy
  const ui = document.createElement('div'); ui.className = 'shelfui'; ui.hidden = true;
  ui.innerHTML = '<div class="shelfx"></div><div class="shelfempty glass" hidden><b>Your shelf is empty</b><a class="shelfmake" href="./workshop.html">Make one</a></div>';
  document.body.appendChild(ui);
  const xLayer = ui.querySelector('.shelfx'), emptyEl = ui.querySelector('.shelfempty');
  xLayer.addEventListener('click', e => {
    const b = e.target.closest('button[data-id]'); if (!b) return; e.stopPropagation();
    askRemove(b.dataset.id);
  });
  function askRemove(id) {
    const h = holders.find(h => h.rec.id === id); if (!h) return;
    o.confirm('Take this squishy off the shelf?', 'Take it off', 'Keep it', ok => { if (!ok) return; removeFromShelf(id); cache.delete(id); refresh(); });
  }

  function refresh() {   // read the list again and lay it out (toys already built are kept)
    list = readShelf();
    for (const id of [...cache.keys()]) if (!list.some(r => r.id === id)) cache.delete(id);
    for (const h of holders) h.g.removeFromParent();
    const born = performance.now();
    holders = list.map(rec => { const g = new THREE.Group(); toysG.add(g); return { rec, g, toy: null, box: null, t: 0, born }; });
    pending = holders.filter(h => { const c = cache.get(h.rec.id); if (c) { mount(h, c); h.t = 1; } return !c; });
    xLayer.innerHTML = holders.map(h => `<button class="glass" data-id="${h.rec.id}" aria-label="Take it off the shelf" hidden><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6"/></svg></button>`).join('');
    emptyEl.hidden = list.length > 0;
    layout();
  }
  function mount(h, c) {
    h.toy = c.obj; h.box = c.box; h.g.add(c.obj);
    if (!h.blob) { h.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blobMat); h.blob.renderOrder = 1; h.g.add(h.blob); }
    const ext = c.box.getSize(new THREE.Vector3()), s = Math.min(0.82, SLOT * 0.9 / Math.max(ext.x, ext.z), (GAP - PLANK_T - 0.45) / ext.y);
    const mid = c.box.getCenter(new THREE.Vector3());
    h.s = s; c.obj.scale.setScalar(s); c.obj.position.set(-mid.x * s, -c.box.min.y * s + 0.004, -mid.z * s);   // centred in its slot, standing on the plank
    const ext2 = c.box.getSize(new THREE.Vector3()); h.blob.scale.set(ext2.x * s * 1.05, 1, Math.min(1.1, ext2.z * s * 1.1)); h.blob.position.set(0.05, 0.003, -0.04);   // a soft contact shade where it stands
    dirtyX = true;
  }

  function placeHolders() {
    holders.forEach((h, i) => {
      const row = Math.floor(i / per), col = i % per;
      h.g.position.set((col - (per - 1) / 2) * SLOT, -row * GAP, TOY_Z);
    });
  }
  let rowsShown = 0;
  function buildPlanks(rows) {
    if (rows === rowsShown && planksG.userData.per === per) return;
    rowsShown = rows; planksG.userData.per = per;
    for (const c of [...planksG.children]) { c.removeFromParent(); if (c.geometry !== bracketGeo) c.geometry.dispose(); }
    const W = per * SLOT + 0.5;
    for (let r = 0; r < rows; r++) {
      const y = -r * GAP;
      const g = new THREE.BoxGeometry(W, PLANK_T, PLANK_D);
      { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W / 4 + r * 0.37, uv.getY(i)); }   // each plank its own bit of grain
      const p = new THREE.Mesh(g, plankMat); p.position.set(0, y - PLANK_T / 2, WALL_Z + PLANK_D / 2); p.castShadow = true; p.receiveShadow = true; planksG.add(p);
      for (const sx of [-1, 1]) { const b = new THREE.Mesh(bracketGeo, bracketMat); b.position.set(sx * (W / 2 - 0.55), y - PLANK_T, WALL_Z); b.castShadow = true; b.receiveShadow = true; planksG.add(b); }
      const under = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.6, 1.0), underMat); under.position.set(0.1, y - PLANK_T - 0.5, WALL_Z + 0.004); under.renderOrder = -1; planksG.add(under);   // the plank's shade on the wall below it
      const over = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.4, 0.3), overMat); over.position.set(0, y + 0.15, WALL_Z + 0.004); over.renderOrder = -1; planksG.add(over);   // and the darker corner where it meets the wall
    }
  }
  const pv = new THREE.Vector3();
  function screenY(y, z, cy) { setCam(cy); camera.updateMatrixWorld(); pv.set(0, y, z).project(camera); return (1 - pv.y) / 2 * innerHeight; }
  function solveCam(y, z, sy) {   // the camera height that puts world height y at screen row sy
    let cy = y; for (let k = 0; k < 5; k++) { const d = screenY(y, z, cy) - sy; cy -= d / ppu; }   // too low on screen: lower the camera
    return cy;
  }
  const PITCH = 0.17;
  let dist = 20;
  function setCam(cy) {
    camera.position.set(0, cy + dist * Math.sin(PITCH), TOY_Z + dist * Math.cos(PITCH));
    camera.lookAt(0, cy, TOY_Z);
  }
  function layout() {
    if (!S.visible) return;
    const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false);
    camera.clearViewOffset(); camera.aspect = w / h; camera.fov = 30;
    per = camera.aspect < 0.62 ? 3 : 4;
    const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), W = per * SLOT + 0.5;
    dist = Math.max((W / 2 + 0.3) / (tv * camera.aspect), (GAP * 2.6) / (2 * tv));
    camera.updateProjectionMatrix();
    ppu = h / (2 * dist * tv);
    const top = 72 + 8;                                     // under the top bar
    camTop = solveCam(GAP - 0.62, TOY_Z, top);               // the first plank's toys just under the bar
    setCam(camTop); camera.updateMatrixWorld();
    // planks all the way down the screen, even when there are only a few toys
    const visRows = Math.ceil((h - top) / (GAP * ppu)) + 1, rows = Math.max(visRows, Math.ceil(holders.length / per));
    buildPlanks(rows + 1);
    const contentRows = Math.max(1, Math.ceil(holders.length / per));
    camBot = Math.min(camTop, solveCam(-(contentRows - 1) * GAP - 0.9, TOY_Z, h - 28));   // the last toy row fully in view
    camY = clamp(camY, camBot, camTop);
    const span = (rows + 2) * GAP + 40;
    wall.scale.set(80, span, 1); wall.position.y = GAP - span / 2 + 10;
    wallMat.map.repeat.set(1, 1);
    placeHolders(); setCam(camY); dirtyX = true;
    // the key light follows the view, and its shadow box is big enough for the screen
    const sh = key.shadow.camera, R = Math.max(W, h / ppu) * 0.62;
    Object.assign(sh, { left: -R, right: R, top: R, bottom: -R, near: 0.5, far: 40 }); sh.updateProjectionMatrix();
    aimKey();
  }
  function aimKey() { keyTarget.position.set(0, camY - 0.5, TOY_Z); key.target = keyTarget; key.position.set(4.5, camY + 9, 10); }
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function enter() {
    if (S.visible) return;
    saved = { fog: scene.fog, kp: key.position.clone(), kt: key.target, ki: key.intensity, sh: { ...pick(key.shadow.camera, ['left', 'right', 'top', 'bottom', 'near', 'far']) }, bias: key.shadow.bias };
    scene.fog = null; key.shadow.bias = -0.0006;
    saved.clip = renderer.localClippingEnabled; renderer.localClippingEnabled = false;   // the making room clips the fruit materials at its top bar (a plane for its own camera); nothing is cut on the shelf
    S.visible = true; ui.hidden = false; o.onShow(true);
    refresh();
  }
  function leave() {
    if (!S.visible) return;
    S.visible = false; ui.hidden = true; drag = null; vel = 0;
    scene.fog = saved.fog; key.position.copy(saved.kp); key.target = saved.kt; Object.assign(key.shadow.camera, saved.sh); key.shadow.camera.updateProjectionMatrix(); key.shadow.bias = saved.bias; key.intensity = saved.ki; renderer.localClippingEnabled = saved.clip;
    o.onShow(false);
  }
  const pick = (obj, ks) => Object.fromEntries(ks.map(k => [k, obj[k]]));

  // ---------- each frame: build one waiting toy, glide the scroll, place the × buttons ----------
  const bx = new THREE.Box3(), corner = new THREE.Vector3();
  function frame(dt) {
    if (!S.visible) return;
    if (pending.length) {
      const h = pending.shift(), c = o.snapshot(h.rec);
      if (c && h.g.parent) { cache.set(h.rec.id, c); mount(h, c); }
      else if (!c) h.bad = true;
    }
    // 12-11 each toy pops up onto its plank, in shelf order, a beat after the one before (it grows from the plank with a small overshoot)
    const nowMs = performance.now();
    holders.forEach((h, i) => {
      if (!h.toy || h.t >= 1) return;
      if (nowMs < (h.born || 0) + Math.min(540, i * 70)) { h.g.visible = false; return; }
      h.g.visible = true;
      h.t = Math.min(1, h.t + dt / 0.42); const u = h.t - 1, e = 1 + 2.4 * u * u * u + 1.4 * u * u;   // ease out with a small overshoot (about 4%)
      h.g.scale.setScalar(0.45 + 0.55 * e); dirtyX = true;
    });
    if (!drag) {
      if (Math.abs(vel) > 0.01) { camY = clamp(camY + vel * dt, camBot, camTop); vel *= Math.exp(-4.5 * dt); if (camY === camBot || camY === camTop) vel = 0; setCam(camY); aimKey(); dirtyX = true; }
    }
    if (dirtyX) placeX();
  }
  function rectOf(h) {   // the toy's box on screen
    if (!h.toy || !h.box) return null;
    h.toy.updateMatrixWorld(true); bx.copy(h.box).applyMatrix4(h.toy.matrixWorld);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? bx.max.x : bx.min.x, i & 2 ? bx.max.y : bx.min.y, i & 4 ? bx.max.z : bx.min.z).project(camera);
      const x = (corner.x + 1) / 2 * innerWidth, y = (1 - corner.y) / 2 * innerHeight; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    return { x0, y0, x1, y1 };
  }
  function placeX() {
    dirtyX = false; camera.updateMatrixWorld();
    const bs = xLayer.children;
    holders.forEach((h, i) => {
      const b = bs[i]; if (!b) return; const r = rectOf(h);
      if (!r || h.t < 1 || r.y0 < 58 || r.y0 > innerHeight - 30) { b.hidden = true; return; }   // not under the top bar
      b.hidden = false; b.style.transform = `translate(${Math.round(r.x1 - 20)}px,${Math.round(r.y0 + 2)}px)`;
    });
  }

  // ---------- touch: drag to scroll, tap a toy to play with it, hold a toy to take it off ----------
  function hitToy(x, y) {
    for (const h of holders) { const r = rectOf(h); if (r && x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return h; }
    return null;
  }
  let hold = null;
  function down(e) {
    drag = { id: e.pointerId, y: e.clientY, x: e.clientX, cy: camY, t: performance.now(), moved: 0, lastY: e.clientY, lastT: performance.now() }; vel = 0;
    clearTimeout(hold); const h = hitToy(e.clientX, e.clientY);
    if (h) hold = setTimeout(() => { if (drag && drag.moved < 10) { drag.held = true; askRemove(h.rec.id); } }, 600);
  }
  function move(e) {
    if (!drag || drag.id !== e.pointerId) return;
    const now = performance.now(), dy = e.clientY - drag.y;
    drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.x, dy));
    if (drag.moved < 6) return;
    clearTimeout(hold);
    camY = clamp(drag.cy + dy / ppu, camBot - 0.4, camTop + 0.4);   // a little give at the ends
    const dtm = Math.max(1, now - drag.lastT); vel = (e.clientY - drag.lastY) / ppu / (dtm / 1000) * 0.9; drag.lastY = e.clientY; drag.lastT = now;
    setCam(camY); aimKey(); dirtyX = true;
  }
  function up(e) {
    if (!drag || drag.id !== e.pointerId) return;
    clearTimeout(hold);
    const d = drag; drag = null;
    if (camY > camTop || camY < camBot) { camY = clamp(camY, camBot, camTop); vel = 0; setCam(camY); aimKey(); dirtyX = true; }
    if (d.held || d.moved >= 10 || performance.now() - d.t > 600) return;
    vel = 0;
    const h = hitToy(e.clientX, e.clientY);
    if (h && h.toy) o.onOpen(h.rec);
  }
  function wheel(e) {
    e.preventDefault(); e.stopPropagation();
    camY = clamp(camY - e.deltaY / ppu, camBot, camTop); vel = 0; setCam(camY); aimKey(); dirtyX = true;
  }
  o.canvas.addEventListener('wheel', e => { if (S.visible) wheel(e); }, { passive: false });

  return {
    get browsing() { return S.visible; },
    enter, leave, frame, layout, down, move, up,
    forget(id) { cache.delete(id); },
    // console checks
    get state() { return { toys: holders.length, built: holders.filter(h => h.toy).length, per, rows: rowsShown, camY: +camY.toFixed(2), camTop: +camTop.toFixed(2), camBot: +camBot.toFixed(2), empty: !emptyEl.hidden }; },
    scrollTo(f) { camY = camTop + (camBot - camTop) * clamp(f, 0, 1); setCam(camY); aimKey(); dirtyX = true; },
    rects() { camera.updateMatrixWorld(); return holders.map(h => { const r = rectOf(h); return r && { id: h.rec.id, x: Math.round((r.x0 + r.x1) / 2), y: Math.round((r.y0 + r.y1) / 2) }; }); },
  };
}
