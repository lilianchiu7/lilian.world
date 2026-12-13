import * as THREE from 'three';

// 12-10 18:xx Rooms behind the table. She: "all the backgrounds feel like a flat wall with no depth, it's not a scene".
// Each room is a few painted layers at different distances behind the toy (far wall, tree, presents, floor),
// pre-blurred like a phone portrait shot, plus soft bokeh discs for lights. All unlit (MeshBasic / Sprite),
// so the toy's own lights and shadows are untouched. Everything is painted in code, nothing is downloaded.
//
// Space: toy at the origin, table top near y = -1, table far edge at z = -4.8.
// The room floor sits at FLOOR_Y, like a low coffee table in a living room.

export const FLOOR_Y = -9;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
let seed = 7; const srnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };   // repeatable, so the room looks the same each visit

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const CAN_FILTER = (() => { try { const x = canvas(4, 4).getContext('2d'); x.filter = 'blur(2px)'; return x.filter === 'blur(2px)'; } catch (e) { return false; } })();

// Gaussian-ish blur of a whole canvas. wrapX: the picture runs round a cylinder, so the left and right edges blur into each other.
// opaque: pad the edges with the picture itself so the border does not fade to see-through.
function soften(src, px, { wrapX = false, opaque = false } = {}) {
  const w = src.width, h = src.height, m = Math.ceil(px * 3);
  const pad = canvas(w + m * 2, h + m * 2), p = pad.getContext('2d');
  p.drawImage(src, m, m);
  if (wrapX) { p.drawImage(src, m - w, m); p.drawImage(src, m + w, m); }
  else if (opaque) { p.drawImage(src, 0, 0, 1, h, 0, m, m, h); p.drawImage(src, w - 1, 0, 1, h, m + w, m, m, h); }
  if (opaque) { p.drawImage(pad, 0, m, w + m * 2, 1, 0, 0, w + m * 2, m); p.drawImage(pad, 0, m + h - 1, w + m * 2, 1, 0, m + h, w + m * 2, m); }
  const out = canvas(w, h), o = out.getContext('2d');
  if (CAN_FILTER) { o.filter = `blur(${px}px)`; o.drawImage(pad, -m, -m); o.filter = 'none'; return out; }
  // fallback for browsers without canvas filters: shrink in halves, then grow back with smoothing
  let c = pad, cw = pad.width, ch = pad.height; const target = Math.max(1, px / 2);
  for (let s = 1; s < target; s *= 2) { const n = canvas(Math.max(1, cw >> 1), Math.max(1, ch >> 1)); n.getContext('2d').drawImage(c, 0, 0, n.width, n.height); c = n; cw = n.width; ch = n.height; }
  o.imageSmoothingQuality = 'high'; o.drawImage(c, 0, 0, cw, ch, -m, -m, w + m * 2, h + m * 2); return out;
}
const tex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const flatMat = (c, o = {}) => new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false, toneMapped: false, fog: false, ...o });
// a painted layer standing upright: w x h units, bottom edge at yb, facing the toy
function flat(c, w, h, x, yb, z, order) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), flatMat(c)); m.position.set(x, yb + h / 2, z); m.renderOrder = order; m.userData.noFit = true; return m;
}

// ---------- bokeh: a soft round disc, a touch brighter at the rim like a real out-of-focus light ----------
let discTex = null;
function disc() {
  if (discTex) return discTex;
  const c = canvas(256, 256), x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 118);
  g.addColorStop(0, 'rgba(255,255,255,.80)'); g.addColorStop(0.72, 'rgba(255,255,255,.84)'); g.addColorStop(0.88, 'rgba(255,255,255,.96)');
  g.addColorStop(0.95, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.beginPath(); x.arc(128, 128, 120, 0, 7); x.fill();
  return (discTex = tex(soften(c, 2.5)));
}
const bokehMats = new Map();
function bokehMat(hex, op) {
  const k = hex + '/' + op.toFixed(2); if (bokehMats.has(k)) return bokehMats.get(k);
  const m = new THREE.SpriteMaterial({ map: disc(), color: hex, opacity: op, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false });
  bokehMats.set(k, m); return m;
}
function bokeh(g, x, y, z, size, hex, op, order) {
  const s = new THREE.Sprite(bokehMat(hex, op)); s.position.set(x, y, z); s.scale.set(size, size, 1); s.renderOrder = order; g.add(s); return s;
}

// ---------- the room box: four painted walls and a floor. Straight walls with real corners (a round wall bent the skirting line) ----------
const ROOM_L = 48, WALL_TOP = 40, PXU = 20;   // walls stand ROOM_L from the toy; PXU pixels per unit on the wall pictures
// Where floor meets wall the two planes make a sharp line, which no out-of-focus photo has. Both pictures fade to the same colour
// at the seam (SEAM_W units each side), so after the blur the corner is soft.
const SEAM_W = 2.6;
let seamCol = '#A69077';
function wall(paint, blur, rotY, px, pz) {
  const W = ROOM_L * 2, H = WALL_TOP - FLOOR_Y, cw = W * PXU, ch = H * PXU, c = canvas(cw, ch), x = c.getContext('2d');
  // drawing helpers in room units: X = along the wall from its middle (+ is to the right, standing in the room facing it), Y = height
  const X = v => cw / 2 + v * PXU, Y = v => (WALL_TOP - v) * PXU;
  paint(x, { X, Y, U: PXU, cw, ch });
  { const g = x.createLinearGradient(0, Y(FLOOR_Y + SEAM_W), 0, ch); g.addColorStop(0, seamCol + '00'); g.addColorStop(1, seamCol); x.fillStyle = g; x.fillRect(0, Y(FLOOR_Y + SEAM_W), cw, SEAM_W * PXU); }
  // a little darker into the corners and up at the ceiling, like a real room
  for (const [x0, x1] of [[0, 10 * PXU], [cw, cw - 10 * PXU]]) { const g = x.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, 'rgba(70,55,40,.22)'); g.addColorStop(1, 'rgba(70,55,40,0)'); x.fillStyle = g; x.fillRect(Math.min(x0, x1), 0, 10 * PXU, ch); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex(soften(c, blur, { opaque: true })), toneMapped: false, fog: false }));
  m.rotation.y = rotY; m.position.set(px, FLOOR_Y + H / 2, pz); m.renderOrder = -40; m.userData.noFit = true; return m;
}
function box(g, walls, blur, seam) {   // walls: { back, left, right, front } painters; seam: the colour floor and wall meet in
  const L = ROOM_L; seamCol = seam;
  g.add(wall(walls.back, blur, 0, 0, -L), wall(walls.left, blur, Math.PI / 2, -L, 0), wall(walls.right, blur, -Math.PI / 2, L, 0), wall(walls.front || walls.left, blur, Math.PI, 0, L));
  g.userData.seam = seam;
}
function floorPlane(paint, blur, n = 2048) {   // r2: the daylight rooms pass 1024 (blurred anyway, a quarter of the memory)
  const R = ROOM_L, c = canvas(n, n), x = c.getContext('2d');
  const P = v => n / 2 + v * n / (2 * R), U = n / (2 * R);   // room x / z to pixels (z: - is away from the camera, drawn up the picture)
  paint(x, { P, U, n });
  const sw = SEAM_W * U;
  for (const [x0, y0, x1, y1] of [[0, 0, 0, sw], [0, n, 0, n - sw], [0, 0, sw, 0], [n, 0, n - sw, 0]]) { const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, seamCol); g.addColorStop(1, seamCol + '00'); x.fillStyle = g; x.fillRect(Math.min(x0, x1) || 0, Math.min(y0, y1) || 0, x0 === x1 ? n : sw, y0 === y1 ? n : sw); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 2 * R), new THREE.MeshBasicMaterial({ map: tex(soften(c, blur, { opaque: true })), toneMapped: false, fog: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = FLOOR_Y; m.renderOrder = -41; m.userData.noFit = true; return m;
}
const plaster = (top, bottom) => (x, { cw, ch }) => {
  const g = x.createLinearGradient(0, 0, 0, ch); g.addColorStop(0, top); g.addColorStop(1, bottom); x.fillStyle = g; x.fillRect(0, 0, cw, ch);
  for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(${srnd(0, 1) < 0.5 ? '255,250,240' : '120,105,90'},.05)`; x.beginPath(); x.ellipse(srnd(0, cw), srnd(0, ch), srnd(20, 120), srnd(20, 80), 0, 0, 7); x.fill(); }
};
const skirting = (col = '#E9E3D9') => (x, { Y, U, cw }) => { x.fillStyle = col; x.fillRect(0, Y(FLOOR_Y + 1.6), cw, 1.6 * U); x.fillStyle = 'rgba(70,55,40,.25)'; x.fillRect(0, Y(FLOOR_Y + 1.6), cw, 0.25 * U); };
const both = (...fs) => (x, k) => fs.forEach(f => f(x, k));
function woodFloor(base, x, { P, U, n }) {   // planks running away from the camera
  x.fillStyle = base; x.fillRect(0, 0, n, n);
  const pw = 2.6 * U;
  for (let px = 0; px < n; px += pw) {
    for (let py = -srnd(0, 30 * U); py < n; ) { const l = srnd(16, 34) * U; x.fillStyle = `rgba(${srnd(0, 1) < 0.5 ? '60,40,20' : '255,240,220'},${srnd(0.03, 0.1)})`; x.fillRect(px, py, pw, l); x.fillStyle = 'rgba(50,32,18,.25)'; x.fillRect(px, py, pw, 2); py += l; }
    x.fillStyle = 'rgba(50,32,18,.28)'; x.fillRect(px, 0, 2, n);
    for (let k = 0; k < 10; k++) { x.strokeStyle = `rgba(70,45,25,${srnd(0.05, 0.12)})`; x.lineWidth = srnd(1, 3); const gx = px + srnd(4, pw - 4); x.beginPath(); x.moveTo(gx, 0); x.bezierCurveTo(gx + 6, n * 0.3, gx - 6, n * 0.6, gx + 3, n); x.stroke(); }
  }
}

// =====================================================================
// Christmas living room: a fir tree with warm fairy lights behind-left, presents at its foot, a snowy window behind-right,
// a warm lamp on the far left. Soft daylight, mid-tone, matte; the lights are the only bright things.
// =====================================================================
const TREE = { x: -3.5, z: -38, w: 12, h: 17.5 };   // tree layer: centre x, depth, width, height (stands on the floor)
const treeHalf = t => 7.9 * Math.pow(1 - t, 1.02) + 0.25;   // in the tree picture's own units (17 wide)   // half width of the tree at height fraction t (0 = lowest branches)
const TREE_BODY0 = 0.1;   // the branches start this far up the layer (the basket is below)

function paintTree() {
  const W = 1024, H = Math.round(W * TREE.h / TREE.w), u = W / 17, c = canvas(W, H), x = c.getContext('2d');
  const cx = W / 2, yAt = t => H - (TREE_BODY0 + t * (1 - TREE_BODY0 - 0.02)) * H;
  // soft shadow on the floor
  let gr = x.createRadialGradient(cx, H - 0.25 * u, 0, cx, H - 0.25 * u, 7 * u); gr.addColorStop(0, 'rgba(40,28,18,.45)'); gr.addColorStop(1, 'rgba(40,28,18,0)');
  x.save(); x.scale(1, 0.22); x.fillStyle = gr; x.beginPath(); x.arc(cx, (H - 0.25 * u) / 0.22, 7 * u, 0, 7); x.fill(); x.restore();
  // the branches: many short drooping sprays, darker inside, a little lighter at the tips
  const greens = ['#1E3326', '#243B2B', '#2A4431', '#30492F', '#263F33'];
  for (let i = 0; i < 5200; i++) {
    const t = Math.pow(srnd(0, 1), 0.85), hw = treeHalf(t) * u, e = srnd(-1, 1), xx = cx + Math.sign(e) * Math.pow(Math.abs(e), 0.75) * hw, yy = yAt(t) + srnd(-0.4, 0.4) * u;
    const edge = Math.abs(xx - cx) / Math.max(hw, 1);
    x.strokeStyle = edge > 0.75 && srnd(0, 1) < 0.5 ? pick(['#3E5A3C', '#46623F', '#3A5537']) : greens[(srnd(0, 1) * greens.length) | 0];
    x.lineWidth = srnd(3, 9); x.lineCap = 'round';
    const len = srnd(0.5, 1.4) * u, dir = Math.sign(xx - cx) || 1;
    x.beginPath(); x.moveTo(xx - dir * len * 0.5, yy - len * 0.12); x.quadraticCurveTo(xx, yy - len * 0.1, xx + dir * len * 0.5, yy + len * 0.22); x.stroke();
  }
  // tiers: a darker gap under each layer of branches, so it reads as a real fir and not a cone
  x.globalCompositeOperation = 'source-atop';
  for (let k = 1; k < 8; k++) { const t = k / 8.3, y0 = yAt(t), hw = treeHalf(t) * u; const g = x.createLinearGradient(0, y0 - 0.6 * u, 0, y0 + 0.5 * u); g.addColorStop(0, 'rgba(10,20,14,0)'); g.addColorStop(0.6, 'rgba(10,20,14,.35)'); g.addColorStop(1, 'rgba(10,20,14,0)'); x.fillStyle = g; x.fillRect(cx - hw, y0 - 0.6 * u, hw * 2, 1.1 * u); }
  // warm glow from the lights inside the branches
  for (let i = 0; i < 70; i++) {
    const t = srnd(0, 0.95), hw = treeHalf(t) * u * 0.85, xx = cx + srnd(-hw, hw), yy = yAt(t), r = srnd(0.6, 1.6) * u;
    const g = x.createRadialGradient(xx, yy, 0, xx, yy, r); g.addColorStop(0, 'rgba(255,186,98,.30)'); g.addColorStop(1, 'rgba(255,186,98,0)'); x.fillStyle = g; x.fillRect(xx - r, yy - r, r * 2, r * 2);
  }
  // ornaments: matte glass in muted red, old gold, cream and a dusty blue, each with a soft window highlight
  const orn = ['#8A2B2B', '#93302C', '#B48F52', '#C3A266', '#E4DACA', '#8C9EA2'];
  for (let i = 0; i < 34; i++) {
    const t = srnd(0.02, 0.85), hw = treeHalf(t) * u * 0.8, xx = cx + srnd(-hw, hw), yy = yAt(t) + srnd(0, 0.5) * u, r = srnd(0.26, 0.42) * u;
    x.fillStyle = 'rgba(15,25,18,.35)'; x.beginPath(); x.arc(xx + r * 0.15, yy + r * 0.2, r * 1.05, 0, 7); x.fill();
    x.fillStyle = orn[(srnd(0, 1) * orn.length) | 0]; x.beginPath(); x.arc(xx, yy, r, 0, 7); x.fill();
    x.fillStyle = 'rgba(255,248,235,.55)'; x.beginPath(); x.arc(xx - r * 0.35, yy - r * 0.35, r * 0.28, 0, 7); x.fill();
  }
  x.globalCompositeOperation = 'source-over';
  // trunk and a woven basket the tree stands in
  x.fillStyle = '#3B2A1E'; x.fillRect(cx - 0.35 * u, yAt(0) - 0.3 * u, 0.7 * u, 1.2 * u);
  const bw = 3.6 * u, bh = 2.3 * u, bt = H - bh - 0.15 * u;
  x.fillStyle = '#9C7E57'; x.beginPath(); x.moveTo(cx - bw / 2, bt); x.lineTo(cx + bw / 2, bt); x.lineTo(cx + bw * 0.42, H - 0.15 * u); x.lineTo(cx - bw * 0.42, H - 0.15 * u); x.closePath(); x.fill();
  x.save(); x.clip();
  for (let r = 0; r < 9; r++) { x.fillStyle = r % 2 ? 'rgba(70,50,30,.30)' : 'rgba(230,205,160,.22)'; x.fillRect(cx - bw, bt + r * bh / 9, bw * 2, bh / 18); }
  const sh = x.createLinearGradient(cx - bw / 2, 0, cx + bw / 2, 0); sh.addColorStop(0, 'rgba(40,28,18,.35)'); sh.addColorStop(0.45, 'rgba(255,240,215,.1)'); sh.addColorStop(1, 'rgba(40,28,18,.4)'); x.fillStyle = sh; x.fillRect(cx - bw, bt, bw * 2, bh);
  x.restore();
  x.fillStyle = '#B79A70'; x.fillRect(cx - bw * 0.52, bt - 0.12 * u, bw * 1.04, 0.3 * u);   // basket rim
  return soften(c, 13);
}

function paintPresents(W, H, u) {
  const c = canvas(W, H), x = c.getContext('2d'), base = H - 0.2 * u;
  // [centre x (units from the middle), width, height, top depth, colour, ribbon]
  const boxes = [
    [-3.2, 3.2, 2.3, 0.7, '#7C2C2A', '#E7DCC8'],
    [-0.4, 2.6, 3.1, 0.6, '#B08D63', '#A2312E'],   // kraft paper, red string
    [2.3, 3.0, 2.0, 0.6, '#5C6F55', '#C9A866'],
    [4.6, 1.7, 1.3, 0.45, '#E3D9C8', '#8A2B2B'],
  ];
  for (const [bx, w, h] of boxes) {   // contact shadows
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(35,25,15,.5)'); g.addColorStop(1, 'rgba(35,25,15,0)');
    x.save(); x.translate(W / 2 + bx * u, base); x.scale(w * 0.75 * u, 0.5 * u); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore();
  }
  const shadeHex = (hex, k) => { const n = parseInt(hex.slice(1), 16); const f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
  for (const [bx, w, h, d, col, rib] of boxes) {
    const l = W / 2 + (bx - w / 2) * u, r = l + w * u, b = base, t = b - h * u, tt = t - d * u, sk = 0.0 * u;
    x.fillStyle = col; x.fillRect(l, t, w * u, h * u);                                                       // front
    x.fillStyle = shadeHex(col, 1.18); x.fillRect(l + sk, tt, w * u, d * u);                                 // top, a little lighter in the soft daylight
    const g = x.createLinearGradient(l, 0, r, 0); g.addColorStop(0, 'rgba(30,20,12,.22)'); g.addColorStop(0.5, 'rgba(255,245,230,.05)'); g.addColorStop(1, 'rgba(30,20,12,.28)'); x.fillStyle = g; x.fillRect(l, t, w * u, h * u);
    x.fillStyle = rib; const rw = 0.22 * u, mx = (l + r) / 2;
    x.fillRect(mx - rw / 2, tt, rw, (h + d) * u); x.fillRect(l, t - 0.0 * u + h * u * 0.0, 0, 0);
    x.fillRect(l, tt + d * u * 0.45, w * u, rw * 0.6);
    x.beginPath(); x.ellipse(mx - 0.32 * u, tt + d * u * 0.4, 0.38 * u, 0.2 * u, -0.4, 0, 7); x.ellipse(mx + 0.32 * u, tt + d * u * 0.4, 0.38 * u, 0.2 * u, 0.4, 0, 7); x.fill();   // the bow
    x.fillStyle = 'rgba(20,12,8,.25)'; x.fillRect(l, t, w * u, 3);
  }
  return soften(c, 12);
}

// back wall: a tall window with snowy daylight on the right, a linen curtain, a floor lamp on the left
function paintChristmasBack(x, { X, Y, U, cw, ch }) {
  plaster('#D8CEC1', '#C2B4A2')(x, { cw, ch });
  const win = { x0: 3, x1: 14, y0: -6.5, y1: 16 };
  let g = x.createRadialGradient(X(8.5), Y(2), 0, X(8.5), Y(2), 26 * U); g.addColorStop(0, 'rgba(255,252,245,.5)'); g.addColorStop(1, 'rgba(255,252,245,0)'); x.fillStyle = g; x.fillRect(0, 0, cw, ch);   // daylight on the wall
  g = x.createRadialGradient(X(-13), Y(1.5), 0, X(-13), Y(1.5), 12 * U); g.addColorStop(0, 'rgba(255,196,120,.6)'); g.addColorStop(1, 'rgba(255,196,120,0)'); x.fillStyle = g; x.fillRect(0, 0, cw, ch);   // lamp glow
  // reveal, glass, snowy outside
  x.fillStyle = '#B5A897'; x.fillRect(X(win.x0 - 0.9), Y(win.y1 + 0.9), (win.x1 - win.x0 + 1.8) * U, (win.y1 - win.y0 + 1.8) * U);
  g = x.createLinearGradient(0, Y(win.y1), 0, Y(win.y0)); g.addColorStop(0, '#DFE4E6'); g.addColorStop(0.6, '#ECEFEE'); g.addColorStop(1, '#F3F2EE'); x.fillStyle = g; x.fillRect(X(win.x0), Y(win.y1), (win.x1 - win.x0) * U, (win.y1 - win.y0) * U);
  x.save(); x.beginPath(); x.rect(X(win.x0), Y(win.y1), (win.x1 - win.x0) * U, (win.y1 - win.y0) * U); x.clip();
  for (let i = 0; i < 16; i++) { const sx = srnd(win.x0 - 2, win.x1 + 2), hh = srnd(4, 10), by = win.y0 + 4; x.fillStyle = `rgba(${srnd(0, 1) < 0.5 ? '118,130,124' : '146,154,147'},${srnd(0.3, 0.5)})`; x.beginPath(); x.moveTo(X(sx - hh * 0.3), Y(by)); x.lineTo(X(sx), Y(by + hh)); x.lineTo(X(sx + hh * 0.3), Y(by)); x.fill(); }   // snowy firs outside
  x.fillStyle = 'rgba(250,250,247,.85)'; x.fillRect(X(win.x0), Y(win.y0 + 4.2), (win.x1 - win.x0) * U, 4.2 * U);   // snow on the ground outside
  x.restore();
  x.fillStyle = '#ECE6DC'; const bar = 0.55;
  for (const v of [win.x0, (win.x0 + win.x1) / 2, win.x1]) x.fillRect(X(v - bar / 2), Y(win.y1), bar * U, (win.y1 - win.y0) * U);
  for (let k = 0; k <= 4; k++) { const v = win.y0 + (win.y1 - win.y0) * k / 4; x.fillRect(X(win.x0), Y(v + bar / 2), (win.x1 - win.x0) * U, bar * U); }
  // linen curtain to the right of the window, in soft folds
  for (let k = 0; k < 12; k++) { const v = win.x1 + 0.6 + k * 0.5; x.fillStyle = k % 2 ? '#D9CFBE' : '#E6DED0'; x.fillRect(X(v), 0, 0.52 * U, ch); }
  g = x.createLinearGradient(X(win.x1 + 0.6), 0, X(win.x1 + 6.6), 0); g.addColorStop(0, 'rgba(255,255,255,.15)'); g.addColorStop(1, 'rgba(90,75,60,.2)'); x.fillStyle = g; x.fillRect(X(win.x1 + 0.6), 0, 6 * U, ch);
  // floor lamp: thin stem and a cream drum shade, lit from inside
  x.fillStyle = '#4A3B2E'; x.fillRect(X(-13.1), Y(0.5), 0.2 * U, (0.5 - FLOOR_Y) * U);
  x.fillStyle = '#F3E6CD'; x.beginPath(); x.moveTo(X(-15), Y(0.4)); x.lineTo(X(-11), Y(0.4)); x.lineTo(X(-11.7), Y(3.6)); x.lineTo(X(-14.3), Y(3.6)); x.closePath(); x.fill();
  // a framed print above a low wooden bench on the far left
  x.fillStyle = '#6E5A45'; x.fillRect(X(-28), Y(12), 8 * U, 9 * U); x.fillStyle = '#EAE3D6'; x.fillRect(X(-27.3), Y(11.3), 6.6 * U, 7.6 * U); x.fillStyle = '#A9A593'; x.fillRect(X(-25.8), Y(9.8), 3.6 * U, 4.6 * U);
  x.fillStyle = '#7A5E45'; x.fillRect(X(-31), Y(FLOOR_Y + 5), 14 * U, 5 * U); x.fillStyle = 'rgba(30,20,12,.3)'; x.fillRect(X(-31), Y(FLOOR_Y + 5), 14 * U, 0.4 * U);
  skirting()(x, { Y, U, cw });
}
const christmasSide = both(plaster('#D6CCBF', '#C0B2A0'), (x, { X, Y, U }) => {   // a doorway and a bookshelf, so turning the view still finds a room
  x.fillStyle = '#E8E1D6'; x.fillRect(X(-6), Y(12), 10 * U, (12 - FLOOR_Y) * U); x.fillStyle = '#A99B88'; x.fillRect(X(-5.2), Y(11.2), 8.4 * U, (11.2 - FLOOR_Y) * U);
  x.fillStyle = '#7B604A'; x.fillRect(X(12), Y(14), 10 * U, (14 - FLOOR_Y) * U);
  for (let r = 0; r < 4; r++) for (let k = 0; k < 9; k++) { x.fillStyle = pick(['#8C3A33', '#C9B79A', '#5D6B57', '#D9CDB8', '#6B5240']); x.fillRect(X(12.6 + k * 1.0), Y(13 - r * 5.6), 0.8 * U, srnd(2.6, 3.6) * U); }
}, skirting());

function christmas() {
  const g = new THREE.Group(); seed = 11;
  box(g, { back: paintChristmasBack, left: christmasSide, right: christmasSide }, 12, '#A08A72');
  g.add(floorPlane((x, k) => {
    woodFloor('#9A7B5C', x, k);
  }, 6));
  // the tree
  g.add(flat(paintTree(), TREE.w, TREE.h, TREE.x, FLOOR_Y, TREE.z, -30));
  // fairy lights on the tree: bokeh discs, warm, a few deeper in the branches and dimmer. Same size on screen as a real lens would make them.
  const warm = [0xFFC98A, 0xFFB868, 0xFFD7A6, 0xFFBF7A, 0xFFE2B8], k = TREE.w / 17;
  for (let i = 0; i < 64; i++) {
    const t = Math.pow(srnd(0, 0.97), 1.1), hw = treeHalf(t) * k * 0.92, y = FLOOR_Y + (TREE_BODY0 + t * (1 - TREE_BODY0 - 0.02)) * TREE.h;
    const deep = srnd(0, 1) < 0.35;
    bokeh(g, TREE.x + srnd(-hw, hw), y + srnd(-0.3, 0.3), TREE.z + 0.4 + srnd(0, 0.5), srnd(0.95, 1.45) * (deep ? 0.85 : 1), pick(warm), deep ? srnd(0.16, 0.26) : srnd(0.3, 0.5), -29);
  }
  bokeh(g, TREE.x, FLOOR_Y + TREE.h * 0.985, TREE.z + 0.5, 1.7, 0xFFD9A0, 0.45, -29);   // a brass star on top
  // presents at the foot of the tree, a little nearer
  const PW = 12, PH = 4.4, pu = 1024 / PW;
  g.add(flat(paintPresents(1024, Math.round(PH * pu), pu), PW, PH, TREE.x + 2.5, FLOOR_Y - 0.05, TREE.z + 4, -20));
  // the lamp: a soft bright disc
  bokeh(g, -13, 2, -ROOM_L + 0.8, 3.8, 0xFFD2A0, 0.2, -35);
  return Object.assign(g, { userData: { wall: ['#D3C8BA', '#BFB19F'], aimDepth: 36, lift: -3.5, haze: '#A58F7B', hazeLen: 7, contact: 0.55 } });
}

// =====================================================================
// r2 (12-10 20:xx) daylight rooms for the other scenes. She: "the snow globe scene as a whole is really good. But butter has no scene",
// and the cutting board "background has no depth". Same recipe as the Christmas room: a painted box room, then upright layers
// at several distances (a counter against the back wall, furniture in the middle of the room), pre-blurred like a portrait photo,
// plus soft discs for window glints and lamps. Each room only shows a narrow band above the table on a phone, so the busy things
// sit low and near the middle; the upper wall stays calm (the workshop hangs its tool rail up there).
// =====================================================================
const spick = a => a[(srnd(0, 1) * a.length) | 0];
const rgbOf = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const rgba = (hex, a) => `rgba(${rgbOf(hex).join(',')},${a})`;
const tone = (hex, k, a = 1) => `rgba(${rgbOf(hex).map(v => Math.max(0, Math.min(255, Math.round(v * k)))).join(',')},${a})`;
// drawing in room units. k.X(v): across (0 = middle of the picture), k.Y(v): room height (FLOOR_Y is the floor), k.U: pixels per unit
function R(x, k, x0, y0, x1, y1, fill) { x.fillStyle = fill; x.fillRect(k.X(x0), k.Y(y1), (x1 - x0) * k.U, (y1 - y0) * k.U); }
function RR(x, k, x0, y0, x1, y1, r, fill) {
  x.fillStyle = fill; x.beginPath(); const l = k.X(x0), t = k.Y(y1), w = (x1 - x0) * k.U, h = (y1 - y0) * k.U;
  if (x.roundRect) x.roundRect(l, t, w, h, Math.min(r * k.U, w / 2, h / 2)); else x.rect(l, t, w, h); x.fill();
}
function E(x, k, cx, cy, rx, ry, fill, rot = 0, a0 = 0, a1 = 7) { x.fillStyle = fill; x.beginPath(); x.ellipse(k.X(cx), k.Y(cy), rx * k.U, ry * k.U, rot, a0, a1); x.fill(); }
function poly(x, k, pts, fill) { x.fillStyle = fill; x.beginPath(); pts.forEach(([a, b], i) => i ? x.lineTo(k.X(a), k.Y(b)) : x.moveTo(k.X(a), k.Y(b))); x.closePath(); x.fill(); }
function line(x, k, pts, col, w) { x.strokeStyle = col; x.lineWidth = w * k.U; x.lineCap = 'round'; x.beginPath(); pts.forEach(([a, b], i) => i ? x.lineTo(k.X(a), k.Y(b)) : x.moveTo(k.X(a), k.Y(b))); x.stroke(); }
function glow(x, k, cx, cy, r, col, a) { const g = x.createRadialGradient(k.X(cx), k.Y(cy), 0, k.X(cx), k.Y(cy), r * k.U); g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0)); x.fillStyle = g; x.fillRect(k.X(cx - r), k.Y(cy + r), 2 * r * k.U, 2 * r * k.U); }
function vgrad(x, k, x0, y0, x1, y1, stops) { const g = x.createLinearGradient(0, k.Y(y1), 0, k.Y(y0)); stops.forEach(([t, c]) => g.addColorStop(t, c)); R(x, k, x0, y0, x1, y1, g); }
function round3d(x, k, x0, y0, x1, y1, a = 0.24) {   // darker at both sides, a little lighter left of middle: turns a flat shape into a rounded body
  const g = x.createLinearGradient(k.X(x0), 0, k.X(x1), 0); g.addColorStop(0, `rgba(40,28,18,${a})`); g.addColorStop(0.38, 'rgba(255,248,236,.10)'); g.addColorStop(1, `rgba(40,28,18,${a * 1.2})`);
  x.save(); x.globalCompositeOperation = 'source-atop'; R(x, k, x0, y0, x1, y1, g); x.restore();
}
function contact(x, k, cx, y, w, a = 0.35) {   // soft shadow where a thing stands
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(45,32,20,${a})`); g.addColorStop(1, 'rgba(45,32,20,0)');
  x.save(); x.translate(k.X(cx), k.Y(y)); x.scale(w * 0.62 * k.U, 0.28 * k.U); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore();
}
// each thing is drawn on its own small canvas first, then stamped: the side shading only lands on the thing itself
function thing(x, k, x0, y0, x1, y1, draw) {
  const pad = 0.5, c = canvas(Math.ceil((x1 - x0 + pad * 2) * k.U), Math.ceil((y1 - y0 + pad * 2) * k.U)), t = c.getContext('2d');
  const kk = { U: k.U, X: v => (v - x0 + pad) * k.U, Y: v => (y1 + pad - v) * k.U };
  draw(t, kk); x.drawImage(c, k.X(x0 - pad), k.Y(y1 + pad));
}

// ---------- the parts ----------
function windowView(x, k, { x0, x1, y0, y1, frame = '#F2EEE6', cols = 2, rows = 3, bar = 0.42, reveal = '#C9BDAC', outside = 'garden', glowA = 0.55, sill = true }) {
  glow(x, k, (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) * 1.5, '#FFFBF2', glowA);   // daylight on the wall round it
  R(x, k, x0 - 0.8, y0 - 0.5, x1 + 0.8, y1 + 0.8, reveal);
  x.save(); x.beginPath(); x.rect(k.X(x0), k.Y(y1), (x1 - x0) * k.U, (y1 - y0) * k.U); x.clip();
  vgrad(x, k, x0, y0, x1, y1, [[0, '#F7F8F4'], [0.55, '#EEF1EC'], [1, '#E3EAE6']]);
  const H = y1 - y0;
  if (outside === 'garden' || outside === 'street') {
    if (outside === 'street') for (let i = 0; i < 7; i++) { const bx = x0 + srnd(-2, x1 - x0), bw = srnd(3, 7), bh = srnd(0.45, 0.85) * H; R(x, k, bx, y0, bx + bw, y0 + bh, spick(['#E7DCCB', '#E2C9B1', '#D9CFC2', '#EADFCF'])); for (let w = 0; w < 6; w++) R(x, k, bx + srnd(0.4, bw - 1), y0 + srnd(0.2, bh - 1.4), bx + srnd(0.4, bw - 1) + 0.7, y0 + srnd(0.2, bh - 1.4) + 1.1, 'rgba(150,140,130,.25)'); }
    for (let i = 0; i < 70; i++) {   // trees and shrubs outside, light and airy
      const cx = srnd(x0 - 2, x1 + 2), cy = y0 + Math.pow(srnd(0, 1), 1.4) * H * (outside === 'street' ? 0.75 : 0.85), r = srnd(0.8, 2.6);
      E(x, k, cx, cy, r, r * srnd(0.7, 1), `rgba(${spick(['126,150,104', '150,170,118', '104,128,90', '172,186,138', '138,160,110'])},${srnd(0.35, 0.7)})`);
    }
    if (outside === 'street') R(x, k, x0, y0, x1, y0 + 1.4, 'rgba(190,180,168,.7)');
  }
  vgrad(x, k, x0, y0, x1, y1, [[0, 'rgba(255,255,250,.4)'], [0.5, 'rgba(255,255,250,.12)'], [1, 'rgba(255,255,250,.25)']]);   // the outside is brighter than the room: washed out
  x.restore();
  for (let c = 0; c <= cols; c++) { const v = x0 + (x1 - x0) * c / cols; R(x, k, v - bar / 2, y0, v + bar / 2, y1, frame); }
  for (let r = 0; r <= rows; r++) { const v = y0 + (y1 - y0) * r / rows; R(x, k, x0, v - bar / 2, x1, v + bar / 2, frame); }
  if (sill) { R(x, k, x0 - 1.1, y0 - 0.55, x1 + 1.1, y0 - 0.05, tone(frame.length === 7 ? frame : '#F2EEE6', 0.98)); R(x, k, x0 - 1.1, y0 - 0.75, x1 + 1.1, y0 - 0.55, 'rgba(60,45,30,.25)'); }
}
function tiles(x, k, x0, y0, x1, y1, tw, th, { base, vary = 0.06, grout, stagger = true, gloss = 0.12 }) {
  R(x, k, x0, y0, x1, y1, grout);
  const gp = 0.13;
  for (let r = 0, yy = y0; yy < y1; r++, yy += th) {
    for (let xx = x0 - (stagger && r % 2 ? tw / 2 : 0); xx < x1; xx += tw) {
      const l = Math.max(x0, xx + gp / 2), rr = Math.min(x1, xx + tw - gp / 2), t = Math.min(y1, yy + th - gp / 2);
      if (rr <= l) continue;
      R(x, k, l, yy + gp / 2, rr, t, tone(base, 1 + srnd(-vary, vary)));
      R(x, k, l, t - (th - gp) * 0.35, rr, t, `rgba(255,255,255,${gloss * srnd(0.5, 1.2)})`);   // a glaze highlight on the top of each tile
    }
  }
}
function cabinets(x, k, x0, x1, y0, y1, col, doorW, knob = '#B8935A') {
  R(x, k, x0, y0, x1, y1, col);
  R(x, k, x0, y0, x1, y0 + 0.9, tone(col, 0.72));   // toe kick
  const n = Math.max(1, Math.round((x1 - x0) / doorW)), w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const a = x0 + i * w, b = a + w;
    R(x, k, a + 0.08, y0 + 1.0, b - 0.08, y1 - 0.15, tone(col, 1.04));
    R(x, k, a + 0.6, y0 + 1.6, b - 0.6, y1 - 0.75, tone(col, 0.95));          // shaker panel
    R(x, k, a + 0.6, y1 - 0.85, b - 0.6, y1 - 0.75, 'rgba(50,38,26,.18)');
    R(x, k, a, y0 + 0.9, a + 0.09, y1, 'rgba(50,38,26,.28)');                  // gap between doors
    E(x, k, i % 2 ? a + 0.9 : b - 0.9, y1 - 1.4, 0.16, 0.16, knob);
  }
}
function slab(x, k, x0, x1, y, th, col, veins = 0) {   // a counter top: its front edge, with a lighter top face seen from above
  R(x, k, x0, y - th, x1, y, col); R(x, k, x0, y - th, x1, y - th + 0.12, 'rgba(40,30,20,.25)'); R(x, k, x0, y - 0.1, x1, y, 'rgba(255,255,255,.35)');
  for (let i = 0; i < veins; i++) { const sx = srnd(x0, x1); line(x, k, [[sx, y - th], [sx + srnd(-1.5, 1.5), y - th * 0.5], [sx + srnd(-2, 2), y]], 'rgba(130,130,135,.25)', 0.05); }
}
function shelf(x, k, x0, x1, y, col = '#B98B5E') { R(x, k, x0, y - 0.45, x1, y, col); R(x, k, x0, y - 0.45, x1, y - 0.3, tone(col, 0.75)); vgrad(x, k, x0, y - 1.6, x1, y - 0.45, [[0, 'rgba(60,45,30,0)'], [1, 'rgba(60,45,30,.22)']]); }
function jar(x, k, cx, by, w, h, fill, lid = '#C9A47A', level = 0.72) {
  contact(x, k, cx, by, w * 0.9, 0.3);
  thing(x, k, cx - w / 2 - 0.1, by, cx + w / 2 + 0.1, by + h, (t, kk) => {
    RR(t, kk, cx - w / 2, by, cx + w / 2, by + h * 0.92, w * 0.2, 'rgba(226,232,230,.62)');
    RR(t, kk, cx - w / 2 + 0.07, by + 0.07, cx + w / 2 - 0.07, by + h * level, w * 0.16, fill);
    round3d(t, kk, cx - w / 2, by, cx + w / 2, by + h, 0.2);
    RR(t, kk, cx - w / 2 - 0.05, by + h * 0.88, cx + w / 2 + 0.05, by + h, 0.08, lid);
    R(t, kk, cx - w * 0.3, by + 0.25, cx - w * 0.3 + 0.13, by + h * 0.8, 'rgba(255,255,255,.55)');
  });
}
function bowls(x, k, cx, by, w, cols) {
  contact(x, k, cx, by, w, 0.32); let y = by;
  cols.forEach((c, i) => { const ww = w * (1 - i * 0.1), hh = ww * 0.34; E(x, k, cx, y + hh, ww / 2, hh, c, 0, 0, Math.PI); E(x, k, cx, y + hh, ww / 2, 0.09, tone(c, 1.12)); y += hh * 0.5; });
}
function plant(x, k, cx, by, { potW = 1.6, potH = 1.5, pot = '#C8A27F', h = 3, spread = 1.1, leaf = 0.55, n = 40, greens = ['#4F6B3E', '#5E7D48', '#6F8D55', '#43603A'], trail = 0 }) {
  contact(x, k, cx, by, potW * 1.2, 0.32);
  for (let i = 0; i < n; i++) {
    const a = srnd(-spread, spread), r = srnd(0.25, 1) * h, px = cx + Math.sin(a) * r * 0.7, py = by + potH + Math.cos(a) * r * 0.85;
    line(x, k, [[cx + Math.sin(a) * 0.2, by + potH], [px, py]], 'rgba(70,90,50,.5)', 0.05);
    E(x, k, px, py, leaf * srnd(0.6, 1.1), leaf * srnd(0.3, 0.5), spick(greens), a + srnd(-0.5, 0.5));
  }
  for (let i = 0; i < trail; i++) {   // trailing stems hanging over the pot
    const side = i % 2 ? 1 : -1, len = srnd(1.5, 4.5); let px = cx + side * potW * 0.4, py = by + potH;
    for (let s = 0; s < len / 0.45; s++) { px += side * srnd(0.02, 0.14); py -= 0.45; E(x, k, px + srnd(-0.15, 0.15), py, leaf * 0.55, leaf * 0.38, spick(greens), srnd(-1, 1)); }
  }
  thing(x, k, cx - potW / 2, by, cx + potW / 2, by + potH, (t, kk) => { poly(t, kk, [[cx - potW / 2, by + potH], [cx + potW / 2, by + potH], [cx + potW * 0.4, by], [cx - potW * 0.4, by]], pot); round3d(t, kk, cx - potW / 2, by, cx + potW / 2, by + potH, 0.26); R(t, kk, cx - potW / 2, by + potH - 0.25, cx + potW / 2, by + potH, tone(pot, 1.08)); });
}
function crock(x, k, cx, by, col = '#E9E2D4', tools = ['#B88B5C', '#A37A4E', '#3B3631', '#C9A070']) {
  tools.forEach((c, i) => { const a = (i - (tools.length - 1) / 2) * 0.22; line(x, k, [[cx, by + 0.8], [cx + Math.sin(a) * 3.0, by + 1.2 + Math.cos(a) * 2.6]], c, 0.16); E(x, k, cx + Math.sin(a) * 3.1, by + 1.3 + Math.cos(a) * 2.7, 0.28, 0.4, c, -a); });
  contact(x, k, cx, by, 1.6, 0.32);
  thing(x, k, cx - 0.75, by, cx + 0.75, by + 1.9, (t, kk) => { RR(t, kk, cx - 0.7, by, cx + 0.7, by + 1.8, 0.2, col); round3d(t, kk, cx - 0.75, by, cx + 0.75, by + 1.9, 0.25); });
}
function pendant(x, k, cx, top, y, col = '#E9DCC4', w = 2.4, lit = true) {   // a cord from the ceiling and a dome shade
  line(x, k, [[cx, top], [cx, y + 0.9]], 'rgba(50,40,32,.7)', 0.07);
  if (lit) glow(x, k, cx, y - 0.6, w * 1.8, '#FFD9A6', 0.45);
  thing(x, k, cx - w / 2, y - 0.2, cx + w / 2, y + 1.1, (t, kk) => { E(t, kk, cx, y, w / 2, 1.0, col, 0, Math.PI, Math.PI * 2); round3d(t, kk, cx - w / 2, y - 0.2, cx + w / 2, y + 1.1, 0.22); E(t, kk, cx, y, w / 2, 0.16, lit ? '#FFF1D8' : tone(col, 0.8)); });
}
function vase(x, k, cx, by, { glass = true, col = '#D9E2DC', h = 1.4, w = 0.7, blooms = ['#E7A9A4', '#F1C9B8', '#E28F86'], stems = 5, bh = 2.4 }) {
  for (let i = 0; i < stems; i++) { const a = (i - (stems - 1) / 2) * 0.28 + srnd(-0.1, 0.1), tx = cx + Math.sin(a) * bh * 0.6, ty = by + h + Math.cos(a) * bh * srnd(0.75, 1); line(x, k, [[cx, by + h * 0.6], [tx, ty]], 'rgba(92,120,70,.8)', 0.06); E(x, k, tx + 0.25, ty - 0.4, 0.3, 0.14, '#6C8C50', 0.6); E(x, k, tx, ty, srnd(0.38, 0.55), srnd(0.33, 0.45), spick(blooms)); E(x, k, tx - 0.1, ty + 0.08, 0.16, 0.12, 'rgba(255,245,235,.4)'); }
  contact(x, k, cx, by, w * 1.3, 0.28);
  thing(x, k, cx - w / 2, by, cx + w / 2, by + h, (t, kk) => { RR(t, kk, cx - w / 2, by, cx + w / 2, by + h, w * 0.3, glass ? rgba(col, 0.6) : col); round3d(t, kk, cx - w / 2, by, cx + w / 2, by + h, 0.2); R(t, kk, cx - w * 0.25, by + 0.15, cx - w * 0.25 + 0.08, by + h - 0.2, 'rgba(255,255,255,.5)'); });
}
function cup(x, k, cx, by, col = '#F1ECE3', s = 1) {
  E(x, k, cx, by + 0.05 * s, 0.75 * s, 0.14 * s, tone(col, 0.93));                              // saucer
  thing(x, k, cx - 0.9 * s, by, cx + 0.9 * s, by + 0.85 * s, (t, kk) => {
    t.strokeStyle = col; t.lineWidth = 0.1 * s * kk.U; t.beginPath(); t.ellipse(kk.X(cx + 0.5 * s), kk.Y(by + 0.45 * s), 0.22 * s * kk.U, 0.2 * s * kk.U, 0, 0, 7); t.stroke();
    poly(t, kk, [[cx - 0.5 * s, by + 0.75 * s], [cx + 0.5 * s, by + 0.75 * s], [cx + 0.38 * s, by + 0.1 * s], [cx - 0.38 * s, by + 0.1 * s]], col); round3d(t, kk, cx - 0.5 * s, by, cx + 0.5 * s, by + 0.8 * s, 0.22);
  });
}
function chair(x, k, cx, by, col = '#5A4130', seatY = 4.6, back = 9.2, w = 4, slats = 0) {   // a wooden chair seen from the front, back on
  const L = cx - w / 2, Rr = cx + w / 2;
  contact(x, k, cx, by, w * 1.1, 0.3);
  for (const lx of [L + 0.25, Rr - 0.25]) line(x, k, [[lx, by], [lx, by + back]], col, 0.32);
  for (const lx of [L + 0.7, Rr - 0.7]) line(x, k, [[lx, by], [lx, by + seatY]], tone(col, 0.8), 0.26);
  R(x, k, L, by + seatY - 0.3, Rr, by + seatY + 0.15, tone(col, 1.1));
  if (slats) for (let i = 1; i <= slats; i++) line(x, k, [[L + 0.3, by + seatY + (back - seatY) * i / (slats + 1)], [Rr - 0.3, by + seatY + (back - seatY) * i / (slats + 1)]], col, 0.22);
  else { x.strokeStyle = col; x.lineWidth = 0.28 * k.U; x.beginPath(); x.ellipse(k.X(cx), k.Y(by + back - 1.6), (w / 2 - 0.25) * k.U, 1.6 * k.U, 0, Math.PI, Math.PI * 2); x.stroke(); }   // a bentwood hoop
}
function roundTable(x, k, cx, by, top = 7.6, w = 5.5, col = '#EEE9E1', leg = '#3B3530') {
  contact(x, k, cx, by, w * 0.6, 0.35);
  line(x, k, [[cx, by + 0.3], [cx, top]], leg, 0.3); E(x, k, cx, by + 0.15, 1.3, 0.22, leg);
  E(x, k, cx, top, w / 2, 0.55, col); R(x, k, cx - w / 2, top - 0.3, cx + w / 2, top, tone(col, 0.86)); E(x, k, cx, top - 0.3, w / 2, 0.25, tone(col, 0.86), 0, 0, Math.PI);
}
function books(x, k, x0, by, n, cols, hmin = 2.2, hmax = 3.2) {
  let px = x0;
  for (let i = 0; i < n; i++) { const w = srnd(0.32, 0.6), h = srnd(hmin, hmax), c = spick(cols); R(x, k, px, by, px + w, by + h, c); R(x, k, px, by + h * 0.75, px + w, by + h * 0.8, tone(c, 1.2)); R(x, k, px + w - 0.05, by, px + w, by + h, 'rgba(30,20,12,.25)'); px += w + 0.03; }
  return px;
}
function loaf(x, k, cx, by, w, h, col = '#B97A3E') {
  contact(x, k, cx, by, w, 0.3);
  thing(x, k, cx - w / 2, by, cx + w / 2, by + h, (t, kk) => { E(t, kk, cx, by + h * 0.45, w / 2, h * 0.55, col); for (let i = 0; i < 3; i++) E(t, kk, cx - w * 0.25 + i * w * 0.25, by + h * 0.7, w * 0.08, h * 0.12, 'rgba(250,225,180,.6)', 0.6); round3d(t, kk, cx - w / 2, by, cx + w / 2, by + h, 0.25); R(t, kk, cx - w / 2, by + h * 0.6, cx + w / 2, by + h, 'rgba(255,230,190,.12)'); });
}
function croissant(x, k, cx, by, s = 1) {
  for (let i = -2; i <= 2; i++) E(x, k, cx + i * 0.32 * s, by + 0.3 * s - Math.abs(i) * 0.05 * s, (0.34 - Math.abs(i) * 0.06) * s, (0.3 - Math.abs(i) * 0.05) * s, i % 2 ? '#C98A43' : '#B4712F');
  E(x, k, cx, by + 0.42 * s, 0.4 * s, 0.1 * s, 'rgba(255,225,170,.35)');
}
function bunting(x, k, x0, x1, y, sag, cols) {
  const at = t => [x0 + (x1 - x0) * t, y - Math.sin(t * Math.PI) * sag];
  const pts = []; for (let i = 0; i <= 24; i++) pts.push(at(i / 24)); line(x, k, pts, 'rgba(120,100,80,.6)', 0.05);
  const n = Math.round((x1 - x0) / 1.6);
  for (let i = 0; i < n; i++) { const [ax, ay] = at((i + 0.15) / n), [bx, by] = at((i + 0.85) / n); poly(x, k, [[ax, ay], [bx, by], [(ax + bx) / 2, (ay + by) / 2 - 1.5]], cols[i % cols.length]); }
}
function pencilCup(x, k, cx, by, cup = '#E7D7C1') {
  const cols = ['#E58F7B', '#F0C36A', '#8FBF9A', '#D98FB0', '#F2A65A', '#B6A3D6', '#9CC7A4'];
  for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.07 + srnd(-0.03, 0.03), h = srnd(1.7, 2.4); line(x, k, [[cx + a * 3, by + 0.5], [cx + a * 3 + Math.sin(a) * h, by + 0.5 + h]], spick(cols), 0.13); }
  contact(x, k, cx, by, 1.2, 0.28);
  thing(x, k, cx - 0.55, by, cx + 0.55, by + 1.25, (t, kk) => { RR(t, kk, cx - 0.5, by, cx + 0.5, by + 1.2, 0.12, cup); round3d(t, kk, cx - 0.55, by, cx + 0.55, by + 1.25, 0.25); });
}
const plasterK = (top, bottom) => (x, { cw, ch }) => {   // plaster with a slow wash of light and dark, same as the Christmas walls
  const g = x.createLinearGradient(0, 0, 0, ch); g.addColorStop(0, top); g.addColorStop(1, bottom); x.fillStyle = g; x.fillRect(0, 0, cw, ch);
  for (let i = 0; i < 220; i++) { x.fillStyle = `rgba(${srnd(0, 1) < 0.5 ? '255,250,240' : '120,105,90'},.05)`; x.beginPath(); x.ellipse(srnd(0, cw), srnd(0, ch), srnd(20, 120), srnd(20, 80), 0, 0, 7); x.fill(); }
};
function tileFloor(x, { U, n }, size, a, b, grout, vary = 0.05) {
  x.fillStyle = grout; x.fillRect(0, 0, n, n); const s = size * U;
  for (let i = 0; i * s < n; i++) for (let j = 0; j * s < n; j++) { x.fillStyle = tone((i + j) % 2 ? b : a, 1 + srnd(-vary, vary)); x.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3); }
}
function lightPatch(x, { P, U }, x0, x1, z0, z1, a = 0.22) {   // a soft square of sun on the floor in front of a window
  x.save(); x.filter = CAN_FILTER ? `blur(${2.5 * U}px)` : 'none'; x.fillStyle = `rgba(255,248,230,${a})`;
  x.beginPath(); x.moveTo(P(x0), P(z0)); x.lineTo(P(x1), P(z0)); x.lineTo(P(x1 + 4), P(z1)); x.lineTo(P(x0 + 4), P(z1)); x.closePath(); x.fill(); x.restore();
}

// ---------- the room shell for these rooms: one back wall, the three others share a plainer picture ----------
function wallTex(paint, blur, ppu) {
  const W = ROOM_L * 2, H = WALL_TOP - FLOOR_Y, cw = W * ppu, ch = H * ppu, c = canvas(cw, ch), x = c.getContext('2d');
  const X = v => cw / 2 + v * ppu, Y = v => (WALL_TOP - v) * ppu;
  paint(x, { X, Y, U: ppu, cw, ch });
  { const g = x.createLinearGradient(0, Y(FLOOR_Y + SEAM_W), 0, ch); g.addColorStop(0, seamCol + '00'); g.addColorStop(1, seamCol); x.fillStyle = g; x.fillRect(0, Y(FLOOR_Y + SEAM_W), cw, SEAM_W * ppu); }
  for (const [x0, x1] of [[0, 10 * ppu], [cw, cw - 10 * ppu]]) { const g = x.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, 'rgba(70,55,40,.22)'); g.addColorStop(1, 'rgba(70,55,40,0)'); x.fillStyle = g; x.fillRect(Math.min(x0, x1), 0, 10 * ppu, ch); }
  return tex(soften(c, blur * ppu / PXU, { opaque: true }));
}
function box2(g, back, side, blur, seam) {
  seamCol = seam; const L = ROOM_L, W = L * 2, H = WALL_TOP - FLOOR_Y;
  const tb = wallTex(back, blur, PXU), ts = wallTex(side, blur, 10);
  const mk = (t, rotY, px, pz) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: t, toneMapped: false, fog: false })); m.rotation.y = rotY; m.position.set(px, FLOOR_Y + H / 2, pz); m.renderOrder = -40; m.userData.noFit = true; return m; };
  g.add(mk(tb, 0, 0, -L), mk(ts, Math.PI / 2, -L, 0), mk(ts, -Math.PI / 2, L, 0), mk(ts, Math.PI, 0, L));
}
// an upright painted layer standing on the floor: Wu x Hu units, ppu pixels per unit, centred on x = 0
function layer(Wu, Hu, ppu, paint, blur, z, order) {
  const cw = Math.round(Wu * ppu), ch = Math.round(Hu * ppu), c = canvas(cw, ch), x = c.getContext('2d');
  paint(x, { X: v => cw / 2 + v * ppu, Y: v => ch - (v - FLOOR_Y) * ppu, U: ppu, cw, ch });
  return flat(soften(c, blur), Wu, Hu, 0, FLOOR_Y, z, order);
}
const F = h => FLOOR_Y + h;   // height above the floor, in room y

// =====================================================================
// Pastry kitchen (butter on concrete): a marble counter along the back wall under white tiles and oak shelves of flour jars,
// a tall steel window with daylight on the left, a baker's rack of croissants and a marble work table in the middle of the room.
// =====================================================================
const BK_TOP = F(9.6);   // the counter top
function bakeryBack(x, k) {
  plasterK('#E8E2D8', '#D6CDBF')(x, k);
  const { X, Y, U } = k;
  tiles(x, k, -40, BK_TOP - 0.2, 40, F(14.6), 1.9, 0.95, { base: '#F2EFE9', grout: '#D5CEC3', vary: 0.035 });
  windowView(x, k, { x0: -15, x1: -3, y0: BK_TOP + 1.6, y1: F(30), frame: '#3E3D3B', cols: 3, rows: 4, bar: 0.32, reveal: '#CFC6B8', glowA: 0.6 });
  // two oak shelves to the right of the window: flour, sugar, oats, pasta, cocoa, stacked bowls and a jug
  for (const sy of [F(15.2), F(19.6)]) shelf(x, k, 0.5, 17, sy, '#B98A5D');
  let px = 1.3; for (const [w, h, f] of [[1.5, 2.6, '#F4F1EA'], [1.3, 2.2, '#E9DFC9'], [1.6, 2.8, '#F6F3EE'], [1.2, 2.0, '#D8B77A'], [1.4, 2.4, '#7A5440']]) { jar(x, k, px + w / 2, F(15.2), w, h, f, spick(['#B8946A', '#C8CACB', '#A27B55'])); px += w + 0.55; }
  bowls(x, k, px + 1.4, F(15.2), 2.6, ['#E9E4DA', '#B9C2B0', '#EFE8DC']);
  vase(x, k, 14.6, F(15.2), { glass: false, col: '#EDE7DC', h: 1.9, w: 1.1, blooms: [], stems: 0 });
  px = 1.2; for (const [w, h] of [[1.7, 2.2], [1.7, 2.2], [1.7, 2.2]]) { jar(x, k, px + w / 2, F(19.6), w, h, '#F4F1EA', '#C8CACB', 0.6); px += w + 0.45; }
  books(x, k, px + 0.8, F(19.6), 7, ['#C9B79A', '#8C6A52', '#D9CDB8', '#9AA48E', '#E2D6C2'], 2.0, 2.8);
  // copper pans hanging on a rail left of the window
  line(x, k, [[-31, F(19.5)], [-17.5, F(19.5)]], '#8C6E4E', 0.18);
  for (const [cx, r] of [[-29, 1.5], [-25.4, 1.9], [-21.2, 1.4]]) { line(x, k, [[cx, F(19.5)], [cx, F(19.5) - 1.2]], '#7C5C3E', 0.12); E(x, k, cx, F(19.5) - 1.2 - r, r, r, '#B06A3E'); E(x, k, cx - r * 0.3, F(19.5) - 1.2 - r * 0.7, r * 0.45, r * 0.3, 'rgba(255,214,170,.35)', -0.5); }
  // a tall sage pantry cupboard far right
  R(x, k, 19, F(0), 30, F(34), '#AEB6A2'); for (const [a, b] of [[19.4, 24.4], [24.6, 29.6]]) { R(x, k, a, F(1.2), b, F(33.5), '#B6BEAB'); R(x, k, a + 0.6, F(2), b - 0.6, F(32.6), '#A9B19D'); }
  // a framed print above the counter, far left
  R(x, k, -38, F(19), -33, F(26), '#6E5A45'); R(x, k, -37.4, F(19.6), -33.6, F(25.4), '#EFE9DE'); E(x, k, -35.5, F(22.4), 1.2, 1.6, '#D6B98E');
}
function bakerySide(x, k) { plasterK('#E3DCD1', '#D0C6B8')(x, k); tiles(x, k, -48, BK_TOP - 0.2, 48, F(14.6), 1.9, 0.95, { base: '#EFEBE4', grout: '#D3CCC0', vary: 0.03 }); R(x, k, -48, F(0), 48, BK_TOP - 0.2, '#8FA19E'); }
function bakeryCounter(x, k) {   // the run of cabinets and the marble top along the back wall, with things on it
  cabinets(x, k, -34, 17.5, F(0), BK_TOP - 0.55, '#8FA19E', 4.2, '#C9A066');   // duck-egg cabinets, brass knobs
  slab(x, k, -34, 17.5, BK_TOP, 0.55, '#ECEAE6', 16);
  const t = BK_TOP;
  // stand mixer
  contact(x, k, -6.5, t, 3.4, 0.35);
  thing(x, k, -8.6, t, -4.2, t + 4.4, (c, kk) => {
    RR(c, kk, -8.4, t, -4.6, t + 0.6, 0.25, '#EADFCB'); RR(c, kk, -8.2, t, -7.0, t + 3.6, 0.5, '#EADFCB');
    E(c, kk, -6.3, t + 3.55, 2.1, 0.95, '#EADFCB'); E(c, kk, -5.4, t + 1.55, 1.25, 0.95, '#C9CDD0'); R(c, kk, -6.65, t + 1.6, -4.15, t + 2.55, '#C9CDD0');
    round3d(c, kk, -8.6, t, -4.2, t + 4.4, 0.22);
  });
  // glass cake dome with a cake
  contact(x, k, 0.4, t, 3.4, 0.3);
  thing(x, k, -1.6, t, 2.4, t + 4.4, (c, kk) => {
    R(c, kk, 0.15, t, 0.65, t + 0.8, '#E8E3DA'); E(c, kk, 0.4, t + 0.85, 1.9, 0.22, '#EEE9E0');
    RR(c, kk, -0.9, t + 0.9, 1.7, t + 2.4, 0.15, '#F4E7D1'); R(c, kk, -0.9, t + 1.5, 1.7, t + 1.62, '#D9A58C');
    E(c, kk, 0.4, t + 1.0, 1.85, 3.0, 'rgba(225,235,235,.28)', 0, Math.PI, Math.PI * 2); E(c, kk, -0.6, t + 2.6, 0.18, 1.1, 'rgba(255,255,255,.55)', -0.2);
    round3d(c, kk, -1.6, t, 2.4, t + 4.4, 0.12);
  });
  bowls(x, k, 5.2, t, 3.2, ['#E4DED3', '#C9D0C2', '#F0EBE2']);
  // bread board with loaves on the left
  R(x, k, -14.6, t, -9.6, t + 0.25, '#A7774C'); loaf(x, k, -13.3, t + 0.25, 2.6, 1.4); loaf(x, k, -10.9, t + 0.25, 2.1, 1.2, '#C48A4C');
  crock(x, k, 9.2, t);
  // a flour sack, rolled down at the top
  contact(x, k, 13.2, t, 2.6, 0.3);
  thing(x, k, 11.9, t, 14.5, t + 3.1, (c, kk) => { RR(c, kk, 12, t, 14.4, t + 2.7, 0.5, '#EDE4D2'); R(c, kk, 12, t + 2.2, 14.4, t + 2.7, '#E2D6BE'); E(c, kk, 13.2, t + 2.75, 1.05, 0.3, '#F7F4EE'); R(c, kk, 12.6, t + 0.9, 13.8, t + 1.4, 'rgba(160,120,80,.35)'); round3d(c, kk, 11.9, t, 14.5, t + 3.1, 0.24); });
  jar(x, k, 15.9, t, 1.1, 1.9, '#F2EEE6', '#C8CACB');
  // eggs in a wire basket and a scale, far left of the run
  E(x, k, -19.2, t + 0.65, 1.6, 0.75, 'rgba(70,70,72,.35)'); for (let i = 0; i < 6; i++) E(x, k, -20.3 + (i % 3) * 1.0, t + 0.9 + ((i / 3) | 0) * 0.5, 0.42, 0.55, spick(['#F1E6D5', '#E8D3B6', '#F5EEE3']));
  RR(x, k, -26, t, -22.6, t + 0.9, 0.2, '#D7D3CC'); E(x, k, -24.3, t + 1.3, 1.8, 0.45, '#C6C9CB');
}
function bakeryMid(x, k) {   // a baker's rack of croissant trays on the left and a marble work table on the right
  const L = -11.5, Rr = -5.5;
  contact(x, k, (L + Rr) / 2, F(0), 7, 0.35);
  for (const px of [L, Rr]) line(x, k, [[px, F(0)], [px, F(21.5)]], '#9DA1A4', 0.2);
  for (let i = 0; i < 8; i++) {
    const y = F(1.6 + i * 2.75); R(x, k, L, y - 0.18, Rr, y, '#8D9195'); R(x, k, L + 0.1, y, Rr - 0.1, y + 0.14, '#B9BDBF');
    if (i === 0) continue;
    for (let j = 0; j < 4; j++) i % 2 ? croissant(x, k, L + 0.95 + j * 1.35, y + 0.1, 0.95) : loaf(x, k, L + 0.9 + j * 1.38, y + 0.1, 1.15, 0.75, spick(['#B97A3E', '#C48A4C', '#A86A34']));
  }
  // work table: steel legs, a thick marble top, a bowl of dough and a bag of flour on it
  const t = F(8.6);
  contact(x, k, 9.5, F(0), 9, 0.35);
  for (const lx of [5.6, 13.4]) line(x, k, [[lx, F(0)], [lx, t - 0.6]], '#8E9295', 0.32);
  R(x, k, 5.4, F(1.4), 13.6, F(1.7), '#A9ADB0');
  slab(x, k, 4.8, 14.2, t, 0.7, '#EFEDEA', 6);
  bowls(x, k, 8, t, 3.4, ['#DCD6CB']); E(x, k, 8, t + 1.15, 1.3, 0.45, '#F1E3C8');
  thing(x, k, 10.8, t, 13.4, t + 2.6, (c, kk) => { RR(c, kk, 10.9, t, 13.3, t + 2.4, 0.3, '#E6D8BC'); R(c, kk, 11.3, t + 0.9, 12.9, t + 1.5, 'rgba(150,110,70,.35)'); round3d(c, kk, 10.8, t, 13.4, t + 2.6, 0.24); });
}
function bakery() {
  const g = new THREE.Group(); seed = 31;
  box2(g, bakeryBack, bakerySide, 10, '#B9A890');
  g.add(floorPlane((x, k) => { tileFloor(x, k, 2.6, '#C9B7A0', '#6F6A66', '#A99880', 0.04); lightPatch(x, k, -15, -3, -44, -26, 0.25); }, 3, 1024));
  g.add(layer(70, 16, 26, bakeryCounter, 7, -42, -32));
  g.add(layer(40, 20, 26, bakeryMid, 10, -29, -22));
  // glints: daylight through the window panes, on the copper and the glass dome
  for (let i = 0; i < 9; i++) bokeh(g, srnd(-14.5, -3.5), srnd(BK_TOP + 2.5, F(17)), -ROOM_L + 0.6, srnd(1.4, 2.4), 0xFFFBF0, srnd(0.12, 0.22), -35);
  for (const [bx, by] of [[-29.4, F(16.6)], [-25.9, F(15.6)], [-21.6, F(16.8)]]) bokeh(g, bx, by, -ROOM_L + 0.8, 1.5, 0xFFD2A0, 0.18, -35);
  bokeh(g, -8.9, F(18.2), -28.6, 1.5, 0xFFE2B8, 0.14, -21);
  return Object.assign(g, { userData: { wall: ['#E6E0D6', '#D3CABD'], aimDepth: 36, rise: 11, lift: -13.5, haze: '#B2A693', hazeLen: 7, contact: 0.5 } });
}

// =====================================================================
// Home kitchen (cutting board, gingham): wooden counter on sage cabinets, warm zellige tiles, a window over the sink with herbs on the sill,
// an open shelf with plates and a trailing pothos, a fiddle-leaf fig in a basket and a dining chair in the room.
// =====================================================================
const KT_TOP = F(9.4);
function kitchenBack(x, k) {
  plasterK('#E6DCCD', '#D2C3AF')(x, k);
  tiles(x, k, -40, KT_TOP - 0.2, 40, F(17), 1.25, 1.25, { base: '#EDE6D8', grout: '#D9CFBF', vary: 0.07, stagger: false, gloss: 0.16 });
  windowView(x, k, { x0: 1, x1: 13, y0: F(12.4), y1: F(27), frame: '#F1ECE2', cols: 2, rows: 2, bar: 0.5, reveal: '#D3C7B5', glowA: 0.55 });
  for (let i = 0; i < 9; i++) { const v = 0.4 + i * 0.5; R(x, k, 13.8 + v, F(19.8), 14.3 + v, F(28.5), i % 2 ? '#E9DFCF' : '#F0E8DA'); }   // a linen curtain pulled to the right
  // herbs on the sill
  for (const [cx, pot, g] of [[3.6, '#C98E6B', 1.6], [7, '#E8E1D5', 2.1], [10.4, '#C98E6B', 1.5]]) plant(x, k, cx, F(12.4), { potW: 1.5, potH: 1.3, pot, h: g, spread: 0.9, leaf: 0.42, n: 34 });
  // open shelf on the left: plates standing up, jars, a pothos trailing down
  shelf(x, k, -17, -3, F(20.5), '#B7875A'); shelf(x, k, -17, -3, F(25), '#B7875A');
  for (let i = 0; i < 4; i++) { E(x, k, -15.6 + i * 0.35, F(20.5) + 1.4, 1.3, 1.3, tone('#EDE7DC', 1 - i * 0.03)); E(x, k, -15.6 + i * 0.35, F(20.5) + 1.4, 0.85, 0.85, 'rgba(180,170,155,.25)'); }
  jar(x, k, -11.5, F(20.5), 1.2, 2.0, '#D8B77A', '#A27B55'); jar(x, k, -9.9, F(20.5), 1.2, 1.6, '#8E5E3A', '#A27B55');
  bowls(x, k, -6.4, F(20.5), 2.6, ['#B8C4B0', '#E9E2D5']);
  plant(x, k, -14.5, F(25), { potW: 1.6, potH: 1.4, pot: '#EDE6DA', h: 1.4, spread: 1.3, leaf: 0.5, n: 26, trail: 9, greens: ['#5E7F45', '#6E9152', '#4D6E3B', '#83A060'] });
  books(x, k, -11, F(25), 6, ['#C35F43', '#D9C9AA', '#6D7E62', '#E7DCC8', '#A9846A'], 2.2, 2.9);
  // a round board leaning on the tiles and a little framed picture on the right
  R(x, k, 18, F(19), 23, F(25), '#6E5A45'); R(x, k, 18.5, F(19.5), 22.5, F(24.5), '#EFE7DA'); E(x, k, 20.5, F(21.6), 1.1, 1.4, '#B9C6A5');
  R(x, k, 26, F(0), 40, F(34), '#9AA68D'); R(x, k, 26.5, F(1), 32.8, F(33.5), '#A2AE95'); R(x, k, 33.2, F(1), 39.5, F(33.5), '#A2AE95');   // a tall sage larder at the right end
}
function kitchenSide(x, k) { plasterK('#E3D8C8', '#CFC0AB')(x, k); tiles(x, k, -48, KT_TOP - 0.2, 48, F(17), 1.25, 1.25, { base: '#EBE3D4', grout: '#D7CCBB', vary: 0.06, stagger: false }); R(x, k, -48, F(0), 48, KT_TOP - 0.2, '#A4AF97'); }
function kitchenCounter(x, k) {
  cabinets(x, k, -30, 26, F(0), KT_TOP - 0.7, '#A4AF97', 4.4, '#C29A5C');
  slab(x, k, -30, 26, KT_TOP, 0.7, '#B88857');
  for (let i = 0; i < 26; i++) line(x, k, [[-30 + i * 2.15, KT_TOP - 0.7], [-30 + i * 2.15, KT_TOP]], 'rgba(90,60,35,.18)', 0.05);   // butcher-block strips
  const t = KT_TOP;
  // sink tap and a dish rack under the window
  line(x, k, [[7, t], [7, t + 2.6], [7.3, t + 3.2], [8.1, t + 3.2], [8.4, t + 2.7]], '#C9CCCE', 0.22);
  contact(x, k, 11.6, t, 3.6, 0.3); R(x, k, 9.9, t, 13.4, t + 0.25, '#C9CCCE'); for (let i = 0; i < 5; i++) E(x, k, 10.4 + i * 0.6, t + 1.3, 0.16, 1.25, tone('#EEE8DE', 1 - i * 0.02));
  // a round board leaning on the backsplash, a bowl of lemons, a kettle, a utensil crock
  E(x, k, -2.3, t + 2.3, 2.3, 2.3, '#B98D5E'); E(x, k, -2.3, t + 2.3, 2.0, 2.0, '#C49A69'); E(x, k, -2.3, t + 4.45, 0.25, 0.25, '#8E6A45');
  bowls(x, k, 2.4, t, 3.0, ['#E9E2D5']); for (let i = 0; i < 5; i++) E(x, k, 1.4 + (i % 3) * 0.9 + (i > 2 ? 0.45 : 0), t + 1.15 + (i > 2 ? 0.55 : 0), 0.55, 0.45, spick(['#EFC84E', '#E8BC3E', '#F2D266']));
  contact(x, k, -7.4, t, 3, 0.35);
  thing(x, k, -9.4, t, -5.2, t + 3.4, (c, kk) => { E(c, kk, -7.4, t + 1.35, 1.45, 1.35, '#EDE6D9'); R(c, kk, -8.85, t, -5.95, t + 1.3, '#EDE6D9'); line(c, kk, [[-6.2, t + 1.6], [-5.3, t + 2.4]], '#EDE6D9', 0.32); c.strokeStyle = '#3E3630'; c.lineWidth = 0.18 * kk.U; c.beginPath(); c.ellipse(kk.X(-7.4), kk.Y(t + 2.6), 0.9 * kk.U, 0.7 * kk.U, 0, Math.PI, Math.PI * 2); c.stroke(); round3d(c, kk, -9.4, t, -5.2, t + 3.4, 0.24); });
  crock(x, k, -11.2, t, '#C98E6B');
  jar(x, k, -14.2, t, 1.4, 2.4, '#E9DFC9', '#A27B55'); jar(x, k, -16, t, 1.2, 1.9, '#C6A06A', '#A27B55');
  plant(x, k, 17.5, t, { potW: 1.7, potH: 1.5, pot: '#E8E1D5', h: 2.4, spread: 1.0, leaf: 0.5, n: 40 });
  bowls(x, k, 21.4, t, 2.8, ['#C35F43', '#E9E2D5']);
  E(x, k, -22, t + 0.9, 1.6, 0.6, 'rgba(160,120,80,.4)'); for (let i = 0; i < 4; i++) E(x, k, -23 + i * 0.7, t + 1.2 + (i % 2) * 0.3, 0.5, 0.42, spick(['#D77A3C', '#E28E46', '#C96A33']));   // a basket of clementines
}
function kitchenMid(x, k) {
  // a fiddle-leaf fig in a woven basket, left
  const fx = -7.5, b = F(0);
  contact(x, k, fx, b, 4.2, 0.35);
  line(x, k, [[fx, b + 2.6], [fx - 0.3, b + 9], [fx + 0.2, b + 14]], '#6A5440', 0.22);
  for (let i = 0; i < 26; i++) { const t = srnd(0.25, 1), lx = fx + srnd(-3.2, 3.2) * (1.1 - t * 0.4), ly = b + 4 + t * 12.5; E(x, k, lx, ly, srnd(0.9, 1.3), srnd(0.6, 0.85), spick(['#3E5B33', '#4A6A3B', '#557743', '#36502E', '#62824C']), srnd(-1, 1)); }
  thing(x, k, fx - 2, b, fx + 2, b + 3, (c, kk) => { poly(c, kk, [[fx - 2, b + 3], [fx + 2, b + 3], [fx + 1.6, b], [fx - 1.6, b]], '#B69466'); for (let r = 0; r < 6; r++) R(c, kk, fx - 2, b + r * 0.5, fx + 2, b + r * 0.5 + 0.18, 'rgba(90,65,40,.25)'); round3d(c, kk, fx - 2, b, fx + 2, b + 3, 0.3); });
  // the end of a kitchen island on the right: oak top, a bowl of tomatoes and a jug of flowers
  const t = F(9.8);
  contact(x, k, 8, F(0), 10, 0.35);
  cabinets(x, k, 3, 13, F(0), t - 0.6, '#E4DCCD', 5, '#B8935A');
  slab(x, k, 2.6, 13.4, t, 0.6, '#C29468');
  bowls(x, k, 5.2, t, 2.8, ['#E9E2D5']); for (let i = 0; i < 4; i++) E(x, k, 4.5 + (i % 2) * 1.2 + (i > 1 ? 0.6 : 0), t + 1.05 + (i > 1 ? 0.5 : 0), 0.5, 0.45, spick(['#C8321F', '#B92D1C', '#D24A2E']));
  vase(x, k, 9.6, t, { glass: false, col: '#E9E1D3', h: 1.9, w: 1.1, blooms: ['#F3EEE4', '#F6E9C8', '#EFE6D6'], stems: 6, bh: 2.6 });
}
function kitchen() {
  const g = new THREE.Group(); seed = 23;
  box2(g, kitchenBack, kitchenSide, 10, '#A38B6E');
  g.add(floorPlane((x, k) => { woodFloor('#A6845F', x, k); lightPatch(x, k, 1, 13, -44, -28, 0.2); }, 3, 1024));
  g.add(layer(64, 16, 26, kitchenCounter, 7, -42, -32));
  g.add(layer(36, 20, 26, kitchenMid, 10, -29, -22));
  for (let i = 0; i < 8; i++) bokeh(g, srnd(1.5, 12.5), srnd(F(14), F(24)), -ROOM_L + 0.6, srnd(1.3, 2.2), 0xFFFCF2, srnd(0.12, 0.2), -35);
  return Object.assign(g, { userData: { wall: ['#E4D9CA', '#D0C2AE'], aimDepth: 36, rise: 10, lift: -12, haze: '#AE9C84', hazeLen: 7, contact: 0.5 } });
}

// =====================================================================
// Brunch cafe (souffle on the plate): a wide shop window full of daylight and street trees, a banquette under it, globe lamps,
// two little marble tables with cups and flowers in the room, and a bud vase on the next table, nearest.
// =====================================================================
function cafeBack(x, k) {
  plasterK('#E9E1D4', '#D8CCBA')(x, k);
  windowView(x, k, { x0: -22, x1: 15, y0: F(4.6), y1: F(30), frame: '#2F2D2B', cols: 4, rows: 2, bar: 0.36, reveal: '#C9BEAD', outside: 'street', glowA: 0.6, sill: false });
  // a hanging plant in the window, and one more
  for (const [cx, y] of [[-15, F(19)], [6.5, F(20)]]) { line(x, k, [[cx, F(30)], [cx, y + 1.3]], 'rgba(70,55,40,.6)', 0.06); plant(x, k, cx, y - 1.2, { potW: 1.8, potH: 1.3, pot: '#E8DFD0', h: 1, spread: 1.5, leaf: 0.5, n: 20, trail: 10, greens: ['#5E7F45', '#6E9152', '#4D6E3B', '#83A060'] }); }
  // a low banquette under the window: oat linen cushions on an oak base
  R(x, k, -24, F(0), 17, F(2.4), '#9A7656'); R(x, k, -24, F(2.2), 17, F(3.0), '#D9CBB3');
  for (let i = 0; i < 6; i++) RR(x, k, -23.6 + i * 6.7, F(2.9), -17.4 + i * 6.7, F(4.9), 0.6, tone(i % 3 === 1 ? '#C9876A' : '#DCCDB5', 1 + srnd(-0.04, 0.04)));
  // menu board and a shelf of cups on the right wall
  R(x, k, 18, F(11), 26, F(19), '#3B3936'); for (let i = 0; i < 6; i++) R(x, k, 19, F(17.6) - i * 1.1, 19 + srnd(3, 6), F(17.3) - i * 1.1, 'rgba(240,235,225,.55)');
  shelf(x, k, 18, 28, F(9.5), '#A9845E'); for (let i = 0; i < 5; i++) cup(x, k, 19.2 + i * 1.9, F(9.5), spick(['#F1ECE3', '#D9C7AE', '#B9C2B0']), 0.95);
  R(x, k, -40, F(0), -24, F(10), '#B48E6A'); R(x, k, -40, F(10), -24, F(10.6), '#E5DCCD');   // the counter on the far left
}
function cafeSide(x, k) { plasterK('#E5DCCE', '#D3C6B3')(x, k); R(x, k, -48, F(0), 48, F(4.4), '#B49A80'); }
function cafeMid(x, k) {   // two marble cafe tables with bentwood chairs, cups and flowers
  for (const [cx, fl] of [[-12, ['#E7A9A4', '#F1C9B8', '#E28F86']], [4.5, ['#F2D27A', '#F6E3A4', '#EEC15C']]]) {
    chair(x, k, cx - 4.2, F(0), '#4A3427', 4.6, 9.0, 3.6); chair(x, k, cx + 4.2, F(0), '#4A3427', 4.6, 9.0, 3.6);
    roundTable(x, k, cx, F(0), F(7.6), 5.6, '#EFEBE5', '#34302C');
    cup(x, k, cx - 1.3, F(7.75), '#F3EEE6'); cup(x, k, cx + 1.6, F(7.75), '#D9C7AE', 0.9);
    vase(x, k, cx + 0.2, F(7.75), { h: 1.2, w: 0.6, blooms: fl, stems: 4, bh: 1.8 });
  }
}
function cafeNear(x, k) {   // nearest: an olive tree in a big pot on the left, its leaves just above the table edge, and a globe lamp on a cord
  const ox = -5, b = F(0);
  contact(x, k, ox, b, 4.5, 0.35);
  line(x, k, [[ox, b + 3], [ox + 0.4, b + 8], [ox - 0.3, b + 12]], '#6D5A47', 0.3); line(x, k, [[ox + 0.3, b + 9], [ox + 2.4, b + 13]], '#6D5A47', 0.18);
  for (let i = 0; i < 160; i++) { const a = srnd(0, 6.3), r = Math.sqrt(srnd(0, 1)), lx = ox + Math.cos(a) * r * 4.6, ly = b + 14 + Math.sin(a) * r * 3.3; E(x, k, lx, ly, srnd(0.35, 0.6), srnd(0.12, 0.2), spick(['#7D8B62', '#8E9A72', '#6C7A55', '#A3AC88']), srnd(-1.2, 1.2)); }
  thing(x, k, ox - 2.2, b, ox + 2.2, b + 3.2, (c, kk) => { poly(c, kk, [[ox - 2.2, b + 3.2], [ox + 2.2, b + 3.2], [ox + 1.7, b], [ox - 1.7, b]], '#C4906C'); round3d(c, kk, ox - 2.2, b, ox + 2.2, b + 3.2, 0.3); });
  line(x, k, [[5, F(24)], [5, F(16.4)]], 'rgba(60,50,40,.7)', 0.07); R(x, k, 4.7, F(15.9), 5.3, F(16.5), '#B08A5A');
  E(x, k, 5, F(14.8), 1.25, 1.25, 'rgba(255,244,222,.9)');
}
function cafe() {
  const g = new THREE.Group(); seed = 41;
  box2(g, cafeBack, cafeSide, 10, '#B49A80');
  g.add(floorPlane((x, k) => { tileFloor(x, k, 2.4, '#E6DCCB', '#B97A5B', '#CDBFAA', 0.04); lightPatch(x, k, -22, 15, -46, -24, 0.22); }, 3, 1024));
  g.add(layer(44, 20, 26, cafeMid, 9, -33, -32));
  g.add(layer(30, 26, 22, cafeNear, 12, -21, -22));
  // globe lamps: warm, soft, in daylight
  for (const [lx, ly] of [[-12, F(15)], [-1, F(16.5)], [10, F(15.5)]]) { bokeh(g, lx, ly, -36, 2.4, 0xFFD8A4, 0.26, -31); bokeh(g, lx, ly, -36, 1.2, 0xFFF0D8, 0.3, -31); }
  bokeh(g, 5, F(14.8), -20.6, 3.4, 0xFFD9A8, 0.22, -21);   // the near globe lamp
  for (let i = 0; i < 12; i++) bokeh(g, srnd(-21, 14), srnd(F(6), F(20)), -ROOM_L + 0.6, srnd(1.4, 2.6), 0xFFFDF4, srnd(0.1, 0.2), -35);   // light through the street trees
  return Object.assign(g, { userData: { wall: ['#EAE3D7', '#D7CBB9'], aimDepth: 36, rise: 8, lift: -9, haze: '#BCAD98', hazeLen: 7, contact: 0.45 } });
}

// =====================================================================
// Craft corner (water bag on the baking tray, used here as a play-dough tray): a bright window with a sheer curtain, a pegboard of
// pencils and tape, paper bunting, a low cubby shelf of picture books and baskets, a little kids' table in the room.
// Soft pastels and pale wood, nothing strongly blue, so the bag stays the bluest thing on screen.
// =====================================================================
function craftBack(x, k) {
  plasterK('#F0E9DD', '#E0D5C4')(x, k);
  windowView(x, k, { x0: -19, x1: -6, y0: F(7.5), y1: F(27), frame: '#F4F0E8', cols: 2, rows: 3, bar: 0.5, reveal: '#D8CDBC', glowA: 0.65 });
  for (let i = 0; i < 10; i++) { const v = -10 + i * 0.6; R(x, k, v, F(6), v + 0.62, F(28.5), `rgba(250,247,240,${i % 2 ? 0.55 : 0.7})`); }   // sheer curtain over the right half of the window
  bunting(x, k, -24, 24, F(19.5), 1.6, ['#F2B8A2', '#F3D98B', '#B9D9BF', '#EDB6C6', '#D9C8E8']);
  // pegboard with pencils, scissors, tape rolls and a little basket, just above the cubby shelf
  const pb = F(9.4);
  RR(x, k, -1.5, pb, 13.5, pb + 8.4, 0.3, '#DCC6A4');
  for (let i = 0; i < 14; i++) for (let j = 0; j < 8; j++) E(x, k, -0.8 + i * 1.05, pb + 0.6 + j * 1.05, 0.09, 0.09, 'rgba(120,95,65,.35)');
  pencilCup(x, k, 1.5, pb + 2.2, '#F1D8C9'); pencilCup(x, k, 4, pb + 2.2, '#D9E6D6');
  for (const [cx, cy, c] of [[7.5, pb + 6.2, '#F2B8A2'], [9.6, pb + 6.5, '#F3D98B'], [11.7, pb + 6.1, '#B9D9BF']]) { E(x, k, cx, cy, 0.85, 0.85, c); E(x, k, cx, cy, 0.38, 0.38, '#E8DCC8'); }
  line(x, k, [[8, pb + 1.4], [9.6, pb + 4.4]], '#9C9FA2', 0.14); line(x, k, [[11, pb + 1.4], [9.4, pb + 4.4]], '#9C9FA2', 0.14); E(x, k, 7.8, pb + 1.0, 0.5, 0.5, '#E58F7B'); E(x, k, 11.2, pb + 1.0, 0.5, 0.5, '#E58F7B');   // scissors
  RR(x, k, 0.5, pb + 5.2, 4.8, pb + 7.4, 0.3, '#C8A57B');
  // kids' drawings taped up on the right
  for (const [cx, cy, r, c1, c2] of [[17.5, F(12), -0.06, '#F3D98B', '#E58F7B'], [22, F(13.2), 0.05, '#B9D9BF', '#EDB6C6'], [19.6, F(16.8), 0.03, '#EDB6C6', '#F3D98B']]) {
    x.save(); x.translate(k.X(cx), k.Y(cy)); x.rotate(r); x.fillStyle = '#FBF8F2'; x.fillRect(-1.8 * k.U, -1.4 * k.U, 3.6 * k.U, 2.8 * k.U);
    x.fillStyle = c1; x.beginPath(); x.arc(-0.4 * k.U, -0.2 * k.U, 0.8 * k.U, 0, 7); x.fill(); x.fillStyle = c2; x.fillRect(0.2 * k.U, 0.2 * k.U, 1.1 * k.U, 0.9 * k.U); x.restore();
  }
}
function craftSide(x, k) { plasterK('#EDE5D8', '#DDD1BF')(x, k); }
function craftShelf(x, k) {   // a low birch cubby shelf against the back wall: books, baskets, a jar of crayons; plants on top
  const L = -3, Rr = 19, top = F(8.2);
  contact(x, k, (L + Rr) / 2, F(0), Rr - L + 2, 0.35);
  R(x, k, L, F(0), Rr, top, '#D7BF98'); R(x, k, L, top - 0.4, Rr, top, '#E2CDA9');
  const cw = (Rr - L) / 4;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    const a = L + i * cw + 0.35, b = a + cw - 0.7, y0 = F(0.6) + j * 3.7, y1 = y0 + 3.2;
    R(x, k, a, y0, b, y1, '#B79B74'); vgrad(x, k, a, y0, b, y1, [[0, 'rgba(60,40,20,0)'], [1, 'rgba(60,40,20,.3)']]);
    const kind = (i + j * 3) % 4;
    if (kind === 0 || kind === 2) books(x, k, a + 0.2, y0, Math.floor((b - a) / 0.55), ['#F2B8A2', '#F3D98B', '#B9D9BF', '#EDB6C6', '#E8DCC8', '#D9C8E8', '#E58F7B'], 2.2, 3.0);
    else { RR(x, k, a + 0.3, y0, b - 0.3, y0 + 2.6, 0.3, kind === 1 ? '#C8A57B' : '#E5D9C6'); for (let r = 0; r < 5; r++) R(x, k, a + 0.3, y0 + r * 0.5, b - 0.3, y0 + r * 0.5 + 0.18, 'rgba(110,80,50,.2)'); }
  }
  plant(x, k, L + 2.2, top, { potW: 1.8, potH: 1.6, pot: '#EDB6A0', h: 2.6, spread: 1, leaf: 0.55, n: 36 });
  pencilCup(x, k, L + 6, top, '#F3D98B');
  thing(x, k, L + 8, top, L + 11.5, top + 2.4, (c, kk) => { RR(c, kk, L + 8.2, top, L + 11.3, top + 2.2, 0.4, '#D9C8E8'); E(c, kk, L + 9.75, top + 2.25, 1.6, 0.4, '#E6DAF0'); round3d(c, kk, L + 8, top, L + 11.5, top + 2.4, 0.2); });   // a play-dough tub
  thing(x, k, L + 12.5, top, L + 16, top + 3, (c, kk) => { R(c, kk, L + 12.6, top, L + 15.9, top + 0.9, '#C8A57B'); E(c, kk, L + 14.25, top + 1.6, 1.4, 1.1, '#F2E3CC'); E(c, kk, L + 14.25, top + 1.6, 0.4, 0.4, '#C8A57B'); });   // a roll of drawing paper
  plant(x, k, Rr - 1.8, top, { potW: 1.6, potH: 1.4, pot: '#E9E1D3', h: 1.7, spread: 1.4, leaf: 0.45, n: 22, trail: 7 });
}
function craftMid(x, k) {   // a kids' easel with a half-done painting on the left, a tall plant on the right
  const ex = -5.5, b = F(0), top = F(13.5);
  contact(x, k, ex, b, 6, 0.32);
  line(x, k, [[ex - 2.6, b], [ex - 0.3, top]], '#CDAE85', 0.32); line(x, k, [[ex + 2.6, b], [ex + 0.3, top]], '#CDAE85', 0.32);
  R(x, k, ex - 2.4, F(6.6), ex + 2.4, F(7.0), '#BF9F76');   // the tray for the paint pots
  for (let i = 0; i < 4; i++) E(x, k, ex - 1.6 + i * 1.05, F(7.3), 0.38, 0.3, ['#E58F7B', '#F3D98B', '#9CC7A4', '#EDB6C6'][i]);
  R(x, k, ex - 2.3, F(7.4), ex + 2.3, F(12.8), '#FBF8F2');
  E(x, k, ex - 0.6, F(10.6), 1.3, 1.1, '#F3D98B'); E(x, k, ex + 0.9, F(9.2), 1.0, 0.8, '#9CC7A4'); line(x, k, [[ex - 1.8, F(8.3)], [ex - 0.2, F(8.9)], [ex + 1.6, F(8.2)]], '#E58F7B', 0.25);
  plant(x, k, 6, b, { potW: 2.6, potH: 2.4, pot: '#E9E1D3', h: 12, spread: 0.45, leaf: 1.3, n: 26, greens: ['#4F6B3E', '#5E7D48', '#6F8D55', '#43603A'] });
}
function craft() {
  const g = new THREE.Group(); seed = 53;
  box2(g, craftBack, craftSide, 10, '#C4AE92');
  g.add(floorPlane((x, k) => { woodFloor('#C7A57F', x, k); const { P, U } = k; x.fillStyle = 'rgba(236,226,208,.9)'; x.beginPath(); x.ellipse(P(-4), P(-30), 13 * U, 8 * U, 0, 0, 7); x.fill(); for (let i = 1; i < 4; i++) { x.strokeStyle = 'rgba(200,170,140,.5)'; x.lineWidth = 0.5 * U; x.beginPath(); x.ellipse(P(-4), P(-30), (13 - i * 2.6) * U, (8 - i * 1.6) * U, 0, 0, 7); x.stroke(); } lightPatch(x, k, -19, -6, -45, -28, 0.24); }, 3, 1024));
  g.add(layer(32, 16, 26, craftShelf, 7, -42, -32));
  g.add(layer(36, 18, 26, craftMid, 10, -30, -22));
  for (let i = 0; i < 9; i++) bokeh(g, srnd(-18.5, -6.5), srnd(F(8), F(20)), -ROOM_L + 0.6, srnd(1.4, 2.4), 0xFFFCF2, srnd(0.12, 0.22), -35);
  return Object.assign(g, { userData: { wall: ['#EFE8DC', '#DDD2C0'], aimDepth: 36, rise: 7, lift: -8, haze: '#C2B29C', hazeLen: 7, contact: 0.45 } });
}

const BUILD = { christmas, bakery, kitchen, cafe, craft };
const cache = {};
export function room(key) { if (!BUILD[key]) return null; return cache[key] || (cache[key] = BUILD[key]()); }
