import * as THREE from 'three';
import { room } from './rooms.js';
import { setToyPoint } from './chrome.js';
import { afterFirstFrame } from './nav.js';
const idle = f => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 3000 }) : setTimeout(f, 200));   // 12-10 19:xx the shared UI kit (top bar, how-to bar); importing it here puts the top bar up on every page

// The surface every squishy sits on. Several looks to try side by side: tap "Scene" in the top bar.
// The pick is remembered on this phone, and both squishies share it.

const C = () => { const c = document.createElement('canvas'); c.width = c.height = 1024; return [c, c.getContext('2d')]; };
const rnd = (a, b) => a + Math.random() * (b - a);

function flat(name, hex) {   // a plain coloured ground: the floor itself is invisible, the page colour shows, and only the shadow is drawn on it
  return { name, wall: [hex, hex], shadowOnly: true, lip: 0xffffff, rough: 1, repeat: 1,
    draw(x) { x.fillStyle = hex; x.fillRect(0, 0, 1024, 1024); },
    swatch(x) { x.fillStyle = hex; x.fillRect(0, 0, 1024, 1024); x.filter = 'blur(40px)'; x.fillStyle = 'rgba(40,30,50,.22)'; x.beginPath(); x.ellipse(560, 600, 300, 120, 0, 0, 7); x.fill(); x.filter = 'none'; } };
}
const SCENES = {

  // ---- 12-10 13:4x: flat coloured grounds, only the toy's soft shadow on them. She said no white ground, so these are real colours. ----
  // 12-11 16:4x she: Make a new one on a white ground like her cookie-decorating reference: no room, a soft shadow under the toy
  white: flat('White', '#E8E4DC'),   // 12-11 16:4x she: not pure white, the cream disappears on it; a little beige-grey
  blush: flat('Blush', '#E6C3BC'),
  sage: flat('Sage', '#B7C7AE'),
  sky: flat('Sky', '#B4CCDF'),
  butter: flat('Butter', '#E9D49A'),
  lilac: flat('Lilac', '#C7B9DE'),

  // ---- 12-10: scenes with a real object under the toy. All mid-tone and matte, so the shadow shows. ----
  board: {
    name: 'Cutting board', wall: ['#E9E4DC', '#CFC6B8'], lip: 0xE4E1DB, rough: 0.95, repeat: 1.0, base: 0.2, room: 'kitchen',
    draw(x) {   // r2 she: "the tabletop has no texture". A natural flax linen cloth now: you can see the weave, the slubs and two soft folds
      weave(x, '#B29E7D', { pitch: 8 });   // mid flax: the workshop's key light is strong, a paler cloth came out almost white
    },
    swatch(x) { woodBoard(x); },
    props: buildBoard,
  },
  plate: {
    name: 'Stoneware plate', wall: ['#EEEBE4', '#D6D1C6'], lip: 0x8E968A, rough: 0.95, repeat: 1.2, base: 0.05, room: 'cafe',
    draw(x) {   // sage linen tablecloth (r2: a real weave instead of hairlines)
      weave(x, '#5A6451', { pitch: 6, k: 0.45 });
    },
    swatch(x) { x.fillStyle = '#58624F'; x.fillRect(0, 0, 1024, 1024); x.fillStyle = '#E3D6C0'; x.beginPath(); x.arc(512, 512, 420, 0, 7); x.fill(); x.fillStyle = '#8A4528'; x.beginPath(); x.arc(512, 512, 330, 0, 7); x.fill(); },
    props: buildPlate,
  },
  tray: {
    name: 'Baking tray', wall: ['#EDE6DC', '#D3C7B6'], lip: 0x5B4636, rough: 0.6, repeat: 1.3, base: 0.06, room: 'craft',
    draw(x) {   // walnut table under the tray (r2: planks, grain, pores)
      woodTop(x, '#6B5141');
    },
    swatch(x) { parchment(x); },
    props: buildTray,
  },
  concrete: {
    name: 'Concrete + pin', wall: ['#ECEBE8', '#D2D0CB'], lip: 0x8F8E8A, rough: 0.92, repeat: 1.2, room: 'bakery',
    draw(x) {   // r2: cast concrete with cloudy patches, trowel sweeps, sand grains, air pockets and a dusting of flour
      concreteTop(x);
    },
    props: buildPin,
  },
  oak: {
    name: 'Oak desk', wall: ['#EFE4D6', '#DCCBB6'], lip: 0xD9C2A0, rough: 0.62, repeat: 1.6,
    draw(x) {
      x.fillStyle = '#E6D2B4'; x.fillRect(0, 0, 1024, 1024);
      for (let i = 0; i < 180; i++) {
        const y0 = Math.random() * 1024, amp = rnd(4, 18), f = rnd(0.002, 0.008), ph = Math.random() * 6;
        x.strokeStyle = Math.random() < 0.5 ? 'rgba(176,134,88,.16)' : 'rgba(255,246,230,.20)'; x.lineWidth = rnd(0.6, 2.8); x.beginPath();
        for (let px = 0; px <= 1024; px += 16) { const y = y0 + Math.sin(px * f + ph) * amp; px ? x.lineTo(px, y) : x.moveTo(px, y); } x.stroke();
      }
    },
  },
  marble: {
    name: 'White marble', wall: ['#F1F1F0', '#DEDEDC'], lip: 0xE9E8E5, rough: 0.22, clearcoat: 0.6, repeat: 1.2,
    draw(x) {
      x.fillStyle = '#F4F3F0'; x.fillRect(0, 0, 1024, 1024);
      x.filter = 'blur(3px)';
      for (let i = 0; i < 14; i++) {
        x.strokeStyle = `rgba(120,120,128,${rnd(0.08, 0.22)})`; x.lineWidth = rnd(1, 5); x.beginPath();
        let px = rnd(-200, 1024), py = rnd(-100, 0); x.moveTo(px, py);
        for (let k = 0; k < 14; k++) { px += rnd(-60, 120); py += rnd(50, 110); x.lineTo(px, py); } x.stroke();
      }
      x.filter = 'none';
    },
  },
  dots: {
    name: 'Pink dots', wall: ['#E9D3D5', '#D3AEB2'], lip: 0xC99A9F, rough: 0.9, repeat: 2.2, room: 'christmas',
    draw(x) {
      x.fillStyle = '#C48C93'; x.fillRect(0, 0, 1024, 1024); x.fillStyle = '#963B50';   // 12-10 17:47 she: a bit deeper
      for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) { x.beginPath(); x.arc(c * 64 + (r % 2) * 32 + 16, r * 64 + 16, 8, 0, 7); x.fill(); }
    },
  },
  gingham: {
    name: 'Red gingham', wall: ['#F3EBE1', '#E0D2BF'], lip: 0xB86A66, rough: 0.9, repeat: 1.4, room: 'kitchen',
    draw(x) {
      x.fillStyle = '#DCCDB8'; x.fillRect(0, 0, 1024, 1024); x.fillStyle = 'rgba(160,28,36,.55)';
      for (let i = 0; i < 1024; i += 128) { x.fillRect(i, 0, 64, 1024); x.fillRect(0, i, 1024, 64); }
      weave(x, null, { pitch: 6, crease: false, k: 0.6 });   // r2: the cotton weave on top of the checks
    },
  },
  mat: {
    name: 'Craft mat', wall: ['#ECEFEA', '#D9DFD8'], lip: 0x2C7556, rough: 0.7, repeat: 1.5,
    draw(x) {
      x.fillStyle = '#2F7D5B'; x.fillRect(0, 0, 1024, 1024);
      for (let i = 0; i <= 1024; i += 32) {
        x.strokeStyle = i % 160 === 0 ? 'rgba(220,245,230,.55)' : 'rgba(220,245,230,.22)'; x.lineWidth = i % 160 === 0 ? 2.4 : 1.2;
        x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 1024); x.moveTo(0, i); x.lineTo(1024, i); x.stroke();
      }
    },
  },
  tile: {
    name: 'Mint tiles', wall: ['#F1F6F3', '#DDE9E3'], lip: 0xF4F7F5, rough: 0.3, clearcoat: 0.8, repeat: 1.8,
    draw(x) {
      x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, 1024, 1024);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { x.fillStyle = `hsl(156,${rnd(32, 40)}%,${rnd(82, 86)}%)`; x.fillRect(c * 256 + 6, r * 256 + 6, 244, 244); }
    },
  },
};
// 12-11 15:0x she: keep our kitchen scene, but the board bare (no tomatoes, basil leaves or knife). Preview only, behind ?paper on the workshop
SCENES.paper = Object.assign({}, SCENES.board, { props: buildBareBoard });
const ORDER = ['board', 'plate', 'tray', 'concrete', 'dots', 'gingham'];   // 12-10 she dropped oak, marble, mint tiles, then the green craft mat
// 12-10 17:47 she: one scene per toy. Butter with the rolling pin, souffle on the plate, peanut on the board, Christmas ball on the pink dots.
// Water was not named: it gets the baking tray so no two toys share a scene. A pick from the scene menu is remembered for that toy only.
const PAGE = (location.pathname.split('/').pop() || 'index.html').replace('.html', '') || 'index';
// 12-11 16:3x she: water bag on 'Concrete + pin' (the butter's scene), and the peanut's board without the tomatoes (the bare board)
const PAGE_SCENE = { butter: 'concrete', bread: 'plate', peanut: 'paper', xmas: 'dots', water: 'concrete' };
let current = PAGE_SCENE[PAGE] || 'board';
try { const s = localStorage.getItem('nie-scene7-' + PAGE); if (SCENES[s] && ORDER.includes(s)) current = s; } catch (e) {}
const PAPER = PAGE === 'workshop' && !/classic/.test(location.search + location.hash);   // 12-11: bare board is the default now
if (PAPER) current = /concrete/.test(location.search + location.hash) ? 'concrete' : 'white';   // 12-11 16:4x she: white ground for the workshop (?concrete brings back Concrete + pin)   // 12-11 16:4x she: the workshop on 'Concrete + pin' too (was the bare board, whose front edge cut into the shapes tray)


// ---------- props for the object scenes. Everything is built around the toy at x=0, z=0, top surface at y = topY ----------
const canvasTex = (draw, rep = 1) => { const [c, x] = C(); draw(x); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; return t; };
function woodBoard(x) {   // end of a maple board: warm, mid-tone, long grain plus knife marks
  x.fillStyle = '#8A5C34'; x.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 220; i++) { const y0 = Math.random() * 1024, amp = rnd(2, 10), f = rnd(0.003, 0.01), ph = Math.random() * 6; x.strokeStyle = Math.random() < 0.55 ? 'rgba(70,40,18,.26)' : 'rgba(200,150,100,.18)'; x.lineWidth = rnd(0.6, 2.4); x.beginPath(); for (let px = 0; px <= 1024; px += 16) { const y = y0 + Math.sin(px * f + ph) * amp; px ? x.lineTo(px, y) : x.moveTo(px, y); } x.stroke(); }
  for (let i = 0; i < 70; i++) { x.strokeStyle = `rgba(90,60,35,${rnd(0.08, 0.2)})`; x.lineWidth = rnd(0.5, 1.2); const cx = rnd(150, 870), cy = rnd(150, 870), a = rnd(0, 3.2), l = rnd(30, 130); x.beginPath(); x.moveTo(cx - Math.cos(a) * l, cy - Math.sin(a) * l); x.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l); x.stroke(); }
}
function parchment(x) {
  x.fillStyle = '#96784F'; x.fillRect(0, 0, 1024, 1024);
  x.filter = 'blur(10px)'; for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,250,240' : '150,120,80'},.12)`; x.beginPath(); x.ellipse(rnd(0, 1024), rnd(0, 1024), rnd(30, 140), rnd(8, 30), rnd(0, 3), 0, 7); x.fill(); } x.filter = 'none';
  for (let i = 0; i < 26; i++) { x.strokeStyle = `rgba(140,110,70,${rnd(0.12, 0.25)})`; x.lineWidth = 1.2; x.beginPath(); let px = rnd(0, 1024), py = rnd(0, 1024); x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += rnd(-120, 120); py += rnd(-120, 120); x.lineTo(px, py); } x.stroke(); }   // crease lines
}
// ---------- r2 (12-10 20:xx) table materials. She: "the tabletop has no texture". Every table top is a real material now. ----------
// All painted on the 1024 canvas so they tile: anything that crosses an edge is drawn again on the other side.
const wrap = (x, f) => { for (const ox of [-1024, 0, 1024]) for (const oy of [-1024, 0, 1024]) { x.save(); x.translate(ox, oy); f(); x.restore(); } };
function weave(x, base, { pitch = 8, crease = true, k = 1 } = {}) {   // k: thread contrast (a dark cloth needs less or it reads as plaid)   // linen / cotton: threads both ways with their own tone, over-under, slubs, soft folds
  if (base) { x.fillStyle = base; x.fillRect(0, 0, 1024, 1024); }
  const h = pitch / 2;
  for (let i = 0; i < 1024; i += h) { x.fillStyle = Math.random() < 0.5 ? `rgba(255,252,244,${rnd(0.03, 0.11) * k})` : `rgba(60,48,34,${rnd(0.03, 0.10) * k})`; x.fillRect(0, i, 1024, h - 1); }   // weft
  for (let i = 0; i < 1024; i += h) { x.fillStyle = Math.random() < 0.5 ? `rgba(255,252,244,${rnd(0.02, 0.08) * k})` : `rgba(60,48,34,${rnd(0.02, 0.08) * k})`; x.fillRect(i, 0, h - 1, 1024); }   // warp
  x.fillStyle = 'rgba(40,30,20,.07)'; for (let yy = 0; yy < 1024; yy += h) for (let xx = (yy / h) % 2 ? h : 0; xx < 1024; xx += pitch) x.fillRect(xx + h - 1, yy, 1, h);   // where a thread dips under the next
  for (let i = 0; i < 700; i++) {   // slubs: short thick bits of thread
    const yy = ((Math.random() * 1024 / h) | 0) * h, xx = rnd(0, 1024), l = rnd(12, 70), a = rnd(0.06, 0.16) * k, lite = Math.random() < 0.6;
    x.fillStyle = lite ? `rgba(255,250,238,${a})` : `rgba(70,55,38,${a})`; x.fillRect(xx, yy, l, h); if (xx + l > 1024) x.fillRect(xx - 1024, yy, l, h);
  }
  if (crease) {   // two soft folds across the cloth, a lit side and a shaded side
    x.filter = 'blur(7px)';
    for (const y0 of [rnd(150, 400), rnd(600, 900)]) for (const [dy, c] of [[-5, 'rgba(255,250,240,.16)'], [6, 'rgba(60,45,30,.13)']]) { x.strokeStyle = c; x.lineWidth = 9; x.beginPath(); for (let px = -20; px <= 1044; px += 16) { const y = y0 + dy + Math.sin(px / 1024 * Math.PI * 2) * 22; px > -20 ? x.lineTo(px, y) : x.moveTo(px, y); } x.stroke(); }
    x.filter = 'none';
  }
}
function woodTop(x, base) {   // planks running left-right: each its own tone, long wavy grain, pores, a seam between planks
  x.fillStyle = base; x.fillRect(0, 0, 1024, 1024);
  const P = 256;
  for (let p = 0; p < 1024; p += P) {
    x.fillStyle = Math.random() < 0.5 ? `rgba(255,235,210,${rnd(0.03, 0.09)})` : `rgba(30,18,10,${rnd(0.04, 0.12)})`; x.fillRect(0, p, 1024, P);
    x.save(); x.beginPath(); x.rect(0, p, 1024, P); x.clip();
    const ph = rnd(0, 6), cy = p + rnd(60, 200);
    for (let i = 0; i < 46; i++) {
      const y0 = p + rnd(-20, P + 20), amp = rnd(3, 14), f = (1 + (Math.random() * 3 | 0)) * Math.PI * 2 / 1024;
      x.strokeStyle = Math.random() < 0.6 ? `rgba(35,20,10,${rnd(0.10, 0.28)})` : `rgba(210,170,130,${rnd(0.08, 0.18)})`; x.lineWidth = rnd(0.6, 2.6);
      x.beginPath(); for (let px = 0; px <= 1024; px += 8) { const y = y0 + Math.sin(px * f + ph) * amp + Math.sin(px * f * 3 + i) * 1.5; px ? x.lineTo(px, y) : x.moveTo(px, y); } x.stroke();
    }
    for (let i = 0; i < 9; i++) { const r = 18 + i * 14; x.strokeStyle = `rgba(35,20,10,${rnd(0.08, 0.16)})`; x.lineWidth = rnd(1, 2.2); x.beginPath(); x.ellipse(512 + rnd(-6, 6), cy, r * 5.5, r * 0.5, 0, Math.PI, Math.PI * 2); x.stroke(); }   // a cathedral arch in the middle of the plank
    for (let i = 0; i < 1400; i++) { x.fillStyle = `rgba(25,14,8,${rnd(0.12, 0.3)})`; x.fillRect(rnd(0, 1024), rnd(p, p + P), rnd(2, 7), 1); }   // open pores
    x.restore();
    x.fillStyle = 'rgba(25,14,8,.45)'; x.fillRect(0, p, 1024, 2); x.fillStyle = 'rgba(255,230,200,.10)'; x.fillRect(0, p + 2, 1024, 1);
  }
}
function concreteTop(x) {
  x.fillStyle = '#7A7772'; x.fillRect(0, 0, 1024, 1024);
  x.filter = 'blur(34px)';
  const clouds = Array.from({ length: 46 }, () => [rnd(0, 1024), rnd(0, 1024), rnd(50, 180), rnd(30, 110), rnd(0, 3), Math.random() < 0.5 ? `rgba(255,252,246,${rnd(0.05, 0.10)})` : `rgba(45,42,38,${rnd(0.06, 0.12)})`]);
  wrap(x, () => clouds.forEach(([cx, cy, rx, ry, a, c]) => { x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy, rx, ry, a, 0, 7); x.fill(); }));
  x.filter = 'blur(5px)';   // trowel sweeps
  const arcs = Array.from({ length: 16 }, () => [rnd(0, 1024), rnd(0, 1024), rnd(160, 380), rnd(0, 6), rnd(0.6, 1.3), Math.random() < 0.6 ? 'rgba(255,252,246,.06)' : 'rgba(40,38,34,.06)', rnd(14, 34)]);
  wrap(x, () => arcs.forEach(([cx, cy, r, a0, sw, c, w]) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.arc(cx, cy, r, a0, a0 + sw); x.stroke(); }));
  x.filter = 'none';
  for (let i = 0; i < 14000; i++) { x.fillStyle = Math.random() < 0.5 ? `rgba(230,226,218,${rnd(0.08, 0.22)})` : `rgba(40,38,35,${rnd(0.08, 0.22)})`; x.fillRect(rnd(0, 1024), rnd(0, 1024), rnd(0.8, 1.8), rnd(0.8, 1.8)); }   // sand
  for (let i = 0; i < 2200; i++) { x.fillStyle = `rgba(48,46,43,${rnd(0.18, 0.5)})`; x.beginPath(); x.arc(rnd(0, 1024), rnd(0, 1024), rnd(0.6, 2.6), 0, 7); x.fill(); }   // air pockets
  const dust = Array.from({ length: 5 }, () => [rnd(0, 1024), rnd(0, 1024), rnd(60, 150)]);   // flour, brushed around while working
  x.filter = 'blur(16px)'; wrap(x, () => dust.forEach(([cx, cy, r]) => { x.fillStyle = 'rgba(245,242,236,.10)'; x.beginPath(); x.ellipse(cx, cy, r * 1.6, r, rnd(0, 3), 0, 7); x.fill(); })); x.filter = 'none';
  for (const [cx, cy, r] of dust) for (let i = 0; i < 900; i++) { const a = rnd(0, 6.3), d = r * Math.sqrt(Math.random()) * 1.4; x.fillStyle = `rgba(250,248,244,${rnd(0.15, 0.45)})`; x.fillRect((cx + Math.cos(a) * d + 1024) % 1024, (cy + Math.sin(a) * d * 0.7 + 1024) % 1024, rnd(0.8, 1.8), rnd(0.8, 1.8)); }
}
const roundedRect = (w, h, r) => { const p = new THREE.Shape(); p.moveTo(-w / 2 + r, -h / 2); p.lineTo(w / 2 - r, -h / 2); p.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r); p.lineTo(w / 2, h / 2 - r); p.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); p.lineTo(-w / 2 + r, h / 2); p.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); p.lineTo(-w / 2, -h / 2 + r); p.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2); return p; };
const shade = m => { m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return m; };

function tomato(r) {
  const g = new THREE.Group(); g.userData.tomato = true;   // the workshop takes these off its board (12-11 she)
  const geo = new THREE.SphereGeometry(r, 32, 20); geo.scale(1, 0.86, 1);
  g.add(new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: 0xC8321F, roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.3, envMapIntensity: 0.6 })));   // 12-11 r4 she: fruit was too glossy. Semi-gloss, not a mirror
  const leaf = new THREE.MeshStandardMaterial({ color: 0x3F6B2A, roughness: 0.7 });
  for (let k = 0; k < 5; k++) { const s = new THREE.Mesh(new THREE.ConeGeometry(r * 0.12, r * 0.6, 4), leaf); s.rotation.set(Math.PI / 2 - 0.25, 0, 0); s.position.set(0, r * 0.86, 0); const h = new THREE.Group(); h.add(s); s.position.z = r * 0.25; h.rotation.y = k * 1.256; g.add(h); }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.04, r * 0.05, r * 0.3, 6), leaf); stem.position.y = r * 0.98; g.add(stem);
  return g;
}
function basil(len) {
  const p = new THREE.Shape(); p.moveTo(0, 0); p.quadraticCurveTo(len * 0.45, len * 0.38, len, 0); p.quadraticCurveTo(len * 0.45, -len * 0.38, 0, 0);
  const geo = new THREE.ShapeGeometry(p, 12); const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); pos.setZ(i, -y * y * 2.2 + Math.sin(pos.getX(i) / len * 3) * 0.02); }   // a cupped, slightly wavy leaf
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: 0x4E8A34, roughness: 0.45, sheen: 0.5, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; return m;
}
function buildBoard(g, y) {
  // r2 she: "the cutting board could be a little bigger". 18% bigger; everything on it keeps its place relative to the board's middle
  const S = 1.18, at = (px, pz) => [0.2 + (px - 0.2) * S, -0.8 + (pz + 0.8) * S];
  const geo = new THREE.ExtrudeGeometry(roundedRect(5.4 * S, 5.0 * S, 0.35 * S), { depth: 0.2, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 3, curveSegments: 10 });
  geo.rotateX(-Math.PI / 2); geo.translate(0, y - 0.24, 0);
  const t = canvasTex(woodBoard, 0.32); t.rotation = 0.04;
  const board = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.75, sheen: 0.2 }));
  board.position.set(0.2, 0, -0.8); board.rotation.y = -0.06; g.add(shade(board));
  const hole = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 8, 20), new THREE.MeshStandardMaterial({ color: 0x8A633E, roughness: 0.8 })); hole.rotation.x = -Math.PI / 2; { const [hx, hz] = at(2.5, -2.2); hole.position.set(hx, y + 0.001, hz); } g.add(hole);
  [[-1.35, -2.1, 0.27], [-0.9, -2.55, 0.24], [1.45, -2.3, 0.26], [1.25, 1.35, 0.2]].forEach(([px, pz, r]) => { const tm = shade(tomato(r)); [px, pz] = at(px, pz); tm.position.set(px, y + r * 0.84, pz); tm.rotation.y = Math.random() * 6; g.add(tm); });
  [[-1.7, -2.5, 0.9, 0.6], [1.0, -2.7, 2.4, 0.5], [1.75, -1.85, -1.9, 0.45], [-1.15, 1.25, 2.7, 0.42], [0.85, 1.55, -0.6, 0.38]].forEach(([px, pz, ry, l]) => { const b = basil(l); [px, pz] = at(px, pz); b.position.set(px, y + 0.02, pz); b.rotation.z = ry; b.receiveShadow = true; b.castShadow = true; g.add(b); });
  // a chef's knife lying at the back
  const knife = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.025, 0.42), new THREE.MeshPhysicalMaterial({ color: 0xD9DCDF, metalness: 1, roughness: 0.22 })); blade.position.set(1.0, -0.06, 0); knife.add(blade);
  const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 1.0, 6, 12), new THREE.MeshStandardMaterial({ color: 0x2B211B, roughness: 0.55 })); handle.rotation.z = Math.PI / 2; handle.position.x = -0.55; handle.scale.set(1, 1, 1.25); knife.add(handle);
  { const [kx, kz] = at(-0.4, -3.05); knife.position.set(kx, y + 0.04, kz); } knife.rotation.y = 0.12; g.add(shade(knife));
}
function buildBareBoard(g, y) {   // the same board as buildBoard, without the tomatoes, basil and knife
  const S = 1.18;
  const geo = new THREE.ExtrudeGeometry(roundedRect(5.4 * S, 5.0 * S, 0.35 * S), { depth: 0.2, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 3, curveSegments: 10 });
  geo.rotateX(-Math.PI / 2); geo.translate(0, y - 0.24, 0);
  const t = canvasTex(woodBoard, 0.32); t.rotation = 0.04;
  const board = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.75, sheen: 0.2 }));
  board.position.set(0.2, 0, -0.8); board.rotation.y = -0.06; g.add(shade(board));
}
function buildPlate(g, y) {
  const prof = [[0, 0], [1.75, 0], [1.98, 0.05], [2.22, 0.15], [2.42, 0.2], [2.48, 0.19], [2.46, 0.15], [2.2, 0.08], [1.85, -0.02], [1.6, -0.04], [0, -0.04]].map(([r, h]) => new THREE.Vector2(r, h));
  const geo = new THREE.LatheGeometry(prof, 96); geo.translate(0, y, 0);
  const speck = canvasTex(x => { x.fillStyle = '#8A4528'; x.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 5000; i++) { x.fillStyle = `rgba(240,220,190,${rnd(0.15, 0.45)})`; x.beginPath(); x.arc(rnd(0, 1024), rnd(0, 1024), rnd(0.6, 2), 0, 7); x.fill(); } }, 1);
  speck.repeat.set(20, 2);
  const plate = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: speck, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3, side: THREE.DoubleSide }));
  g.add(shade(plate));
  // a brown rim line, like hand-dipped glaze
  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.47, 0.022, 8, 96), new THREE.MeshPhysicalMaterial({ color: 0xE6D8C0, roughness: 0.4, clearcoat: 0.5 })); rim.rotation.x = -Math.PI / 2; rim.position.y = y + 0.19; g.add(rim);
  // folded terracotta napkin + fork on the right, at the back
  const nap = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 2.6, 8, 1, 12), new THREE.MeshStandardMaterial({ color: 0xBFAE90, roughness: 0.95 }));
  { const p = nap.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.sin(p.getZ(i) * 3 + p.getX(i)) * 0.015); nap.geometry.computeVertexNormals(); }
  nap.position.set(2.0, y - 0.01, -3.5); nap.rotation.y = 1.25; g.add(shade(nap));
  const steel = new THREE.MeshPhysicalMaterial({ color: 0xCFD2D4, metalness: 1, roughness: 0.25 });
  const fork = new THREE.Group();
  const fh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 1.5), steel); fh.position.z = 0.55; fork.add(fh);
  for (let k = 0; k < 4; k++) { const tine = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 0.55), steel); tine.position.set(-0.09 + k * 0.06, 0, -0.55); fork.add(tine); }
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.25), steel); neck.position.z = -0.2; fork.add(neck);
  fork.position.set(2.0, y + 0.06, -3.45); fork.rotation.y = 1.25; g.add(shade(fork));
}
function buildTray(g, y) {
  const al = new THREE.MeshPhysicalMaterial({ color: 0x55585C, metalness: 0.85, roughness: 0.48 });
  const W = 6.4, D = 6.4, base = new THREE.Mesh(new THREE.BoxGeometry(W, 0.04, D), al); base.position.set(0, y - 0.05, 0); g.add(shade(base));
  for (const [w, d, px, pz] of [[W, 0.06, 0, -D / 2], [W, 0.06, 0, D / 2], [0.06, D, -W / 2, 0], [0.06, D, W / 2, 0]]) { const r = new THREE.Mesh(new THREE.BoxGeometry(w, 0.26, d), al); r.position.set(px, y + 0.08, pz); g.add(shade(r)); }
  // crinkled parchment paper
  const pg = new THREE.PlaneGeometry(W - 0.25, D - 0.25, 60, 50); pg.rotateX(-Math.PI / 2);
  const p = pg.attributes.position; for (let i = 0; i < p.count; i++) { const px = p.getX(i), pz = p.getZ(i); p.setY(i, Math.max(0, Math.sin(px * 2.1 + pz * 0.7) * 0.012 + Math.sin(px * 0.6 - pz * 3.1) * 0.01) + Math.max(0, Math.abs(px) - (W / 2 - 0.5)) * 0.25 + Math.max(0, Math.abs(pz) - (D / 2 - 0.5)) * 0.25); }
  pg.computeVertexNormals(); pg.translate(0, y - 0.005, 0);
  g.add(shade(new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: canvasTex(parchment, 1), roughness: 0.85 }))));
  // two star cookie cutters at the back
  const star = (R) => { const s = new THREE.Shape(), h = new THREE.Path(); for (let k = 0; k <= 10; k++) { const a = k / 10 * Math.PI * 2 - Math.PI / 2, r = k % 2 ? R * 0.48 : R; const f = k ? 'lineTo' : 'moveTo'; s[f](Math.cos(a) * r, Math.sin(a) * r); h[f](Math.cos(a) * (r - 0.035), Math.sin(a) * (r - 0.035)); } s.holes.push(h); return s; };
  const cut = new THREE.MeshPhysicalMaterial({ color: 0xC9CDD1, metalness: 1, roughness: 0.2 });
  [[-1.3, -2.55, 0.5, 0.3], [1.4, -2.4, 0.38, -0.4]].forEach(([px, pz, R, ry]) => { const geo = new THREE.ExtrudeGeometry(star(R), { depth: 0.22, bevelEnabled: false }); geo.rotateX(-Math.PI / 2); const m = new THREE.Mesh(geo, cut); m.position.set(px, y, pz); m.rotation.y = ry; g.add(shade(m)); });
}
function buildPin(g, y) {
  const wood = new THREE.MeshPhysicalMaterial({ color: 0xC99A66, roughness: 0.6, sheen: 0.3 });
  const pin = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 3.4, 40), wood); body.rotation.z = Math.PI / 2; pin.add(body);
  for (const sx of [-1, 1]) { const hnd = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.8, 6, 16), wood); hnd.rotation.z = Math.PI / 2; hnd.position.x = sx * 2.2; pin.add(hnd); const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.25, 12), wood); neck.rotation.z = Math.PI / 2; neck.position.x = sx * 1.78; pin.add(neck); }
  pin.position.set(0.2, y + 0.3, -2.9); pin.rotation.y = 0.22; g.add(shade(pin));
  // a little flour pile at the back left
  const pile = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xF3F0EA, roughness: 1 })); pile.scale.set(1.1, 0.32, 0.9); pile.position.set(-1.5, y, -2.2); g.add(shade(pile));
}

const texCache = {};
// 12-11 the scene picker used to paint all six table cloths at full size (and JPEG-encode each one) on every page open, before the
// first frame: about 0.6 s of the 0.9 s it took to open a toy. Now only the cloth in use is painted at open; the picker's little
// swatches are painted when the picker is first opened (or in idle time later), shrunk, and kept for the whole visit (sessionStorage),
// so the other pages reuse them. Each swatch is still painted by the same painter at the same 1024 size, so it looks the same.
function texFor(key) {
  if (texCache[key]) return texCache[key];
  const [c, x] = C(); SCENES[key].draw(x);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(SCENES[key].repeat * 1.6, SCENES[key].repeat * 1.6); t.anisotropy = 8;
  return (texCache[key] = { tex: t, canvas: c });
}
const SW = 168;   // the swatch is shown 56 px wide; 168 is enough for a 3x screen
function swatchFor(key) {
  const sk = 'nie-swatch:' + key;
  try { const v = sessionStorage.getItem(sk); if (v) return v; } catch (e) {}
  let src; if (SCENES[key].swatch) { const [c2, x2] = C(); SCENES[key].swatch(x2); src = c2; } else src = texFor(key).canvas;
  const s = document.createElement('canvas'); s.width = s.height = SW; s.getContext('2d').drawImage(src, 0, 0, SW, SW);
  const url = s.toDataURL('image/jpeg', 0.8);
  try { sessionStorage.setItem(sk, url); } catch (e) {}
  return url;
}

const topMat = new THREE.MeshPhysicalMaterial({ roughness: 0.6 });
const lipMat = new THREE.MeshPhysicalMaterial({ roughness: 0.55 });
lipMat.fog = false; lipMat.envMapIntensity = 0.3;   // the edge stays crisp while the cloth behind the toy hazes into the room
const shadowMat = new THREE.ShadowMaterial({ color: 0x2A2030, opacity: 0.22 });   // the clean scene: the ground is invisible, only the shadow shows on the page colour
let stage = null;   // { top, lip, props, y }
let turn = 0;
// the point on the table top's texture that sits right under the toy (table spans z TABLE_BACK..11.2, toy at z 0; the UVs are scaled so this stays put)
const UNDER_TOY = [0.5, 0.7];
function applyTurn() {
  if (!stage) return;
  stage.props.rotation.y = turn;
  const t = topMat.map; if (t) { t.center.set(UNDER_TOY[0], UNDER_TOY[1]); t.rotation = turn; }
}
export function getTurn() { return turn; }
// 12-11 16:4x she, on the white ground: the shadow is too heavy, and a see-through toy should cast a much lighter one than a solid one. 0..1, 1 = the scene's normal strength
export function setShadowStrength(k) { shadowMat.opacity = 0.22 * Math.max(0, Math.min(1, k)); }
// 12-11 the shelf page paints its wall in the room's own wall colours: [top, bottom]
export function sceneWall() { const s = SCENES[current], r = s.room ? room(s.room) : null; return (r ? r.userData.wall : s.wall).slice(); }
export function setTurn(a) { turn = a; applyTurn(); }
// The room follows the view most of the way round, so the tree stays behind the toy, but not all the way, so the layers still slide past each other (depth).
// Up and down it follows too: looking down more lowers the room, so the band above the table's far edge keeps showing the tree and not just floor.
const ROOM_FOLLOW = 0.85;
function aimRoom(yaw = view.yaw, pitch = view.pitch) {
  if (!stage || !stage.back) return;
  const b = stage.back, r = b.children[0];
  b.rotation.y = yaw * ROOM_FOLLOW;
  const D = r ? r.userData.aimDepth : 0, p = Math.min(0.95, Math.max(0.1, pitch));
  // r2: a room may rise further when the view goes low (rise), so a low view still finds the counter and not just the upper wall
  b.position.y = (r ? r.userData.lift || 0 : 0) + Math.min(r ? r.userData.rise ?? 2.5 : 2.5, -D * (Math.tan(p) - Math.tan(PITCH0)) * ROOM_FOLLOW);
  // the soft dark band just behind the far edge only makes sense while you look towards that edge
  if (stage.contact) { const f = Math.cos(yaw), k = Math.min(1, Math.max(0, (f - 0.35) / 0.5)); stage.contact.visible = !!r && k > 0; stage.contact.material.opacity = k * (r ? r.userData.contact ?? 0.5 : 0); }
}
// 12-10 19:xx a tester: "the cloth stays razor sharp right up to the horizon and then cuts straight into the blurred room".
// Depth haze: the table fades into the room's colour past the toy, the way a shallow lens softens the far end of a table.
// Starts just behind the toy (in camera depth), so the toy itself is never touched. Only for scenes with a room.
function hazeRoom(camera, dist, R) {
  if (!stage) return;
  let sc = stage.back; while (sc && !sc.isScene) sc = sc.parent; if (!sc) return;
  const r = stage.back.children[0], hz = r && r.userData.haze;
  if (!hz) { if (sc.fog && sc.fog.userData && sc.fog.userData.room) sc.fog = null; return; }
  if (!sc.fog || !sc.fog.userData || !sc.fog.userData.room) { sc.fog = new THREE.Fog(0xffffff, 1, 2); sc.fog.userData = { room: true }; }
  sc.fog.color.set(hz);
  sc.fog.near = dist + R * 1.05; sc.fog.far = sc.fog.near + (r.userData.hazeLen || 10);
}
function applyScene(key) {
  const s = SCENES[key]; current = key;
  topMat.map = texFor(key).tex; topMat.roughness = s.rough; topMat.clearcoat = s.clearcoat || 0; topMat.clearcoatRoughness = 0.15; topMat.needsUpdate = true;
  lipMat.color.setHex(s.lip).multiplyScalar(s.room ? 0.15 : 1); lipMat.roughness = s.room ? 0.9 : s.rough;   // a slightly darker rolled edge, so the table reads as a table against the room
  if (stage) {
    stage.top.material = s.shadowOnly ? shadowMat : topMat; stage.lip.visible = !s.shadowOnly;
    const drop = s.base || 0;   // the board / plate / tray sits on the table, and the toy sits on it
    stage.top.position.y = stage.y - drop - 0.175; stage.lip.position.y = stage.y - drop - LIP_DROP;
    for (const o of [...stage.props.children]) { stage.props.remove(o); o.traverse(m => { if (m.isMesh) m.geometry.dispose(); }); }
    if (s.props) s.props(stage.props, stage.y);
    applyTurn();
    // 12-10 18:xx the room behind the table (rooms.js). Built once per room, then just shown or hidden.
    const r = s.room ? room(s.room) : null;
    for (const o of [...stage.back.children]) if (o !== r) stage.back.remove(o);
    if (r && r.parent !== stage.back) stage.back.add(r);
    aimRoom();
  }
  const r = s.room ? room(s.room) : null, wall = r ? r.userData.wall : s.wall;
  document.body.style.background = `linear-gradient(180deg,${wall[0]} 0%,${wall[1]} 100%)`;
  try { localStorage.setItem('nie-scene7-' + PAGE, key); } catch (e) {}
  document.querySelectorAll('.scn button').forEach(b => b.classList.toggle('on', b.dataset.k === key));
}

let pickerMounted = false;
function mountPicker() {   // 12-10 19:xx the scene button itself now comes from the shared top bar (chrome.js); this only wires it up
  const btn = document.getElementById('sceneBtn'); if (!btn || pickerMounted) return; pickerMounted = true;
  const css = document.createElement('style');
  css.textContent = `.scn{position:fixed;top:calc(64px + env(safe-area-inset-top,0px));right:16px;display:grid;grid-template-columns:repeat(3,auto);gap:8px;padding:10px;border-radius:18px;background:rgba(250,246,240,.9);border:1px solid rgba(255,255,255,.7);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:0 8px 30px rgba(58,51,44,.12);z-index:20}
.scn button{all:unset;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:5px;width:74px;min-height:76px;font-size:11.5px;font-weight:600;color:#3a332c;text-align:center}
.scn i{width:56px;height:56px;border-radius:14px;background-size:cover;box-shadow:inset 0 0 0 1px rgba(60,47,34,.1)}
.scn button.on i{box-shadow:0 0 0 2.5px #3a332c}
.scn[hidden]{display:none}`;
  document.head.appendChild(css);
  const pop = document.createElement('div'); pop.className = 'scn'; pop.hidden = true;
  for (const k of ORDER) {
    const b = document.createElement('button'); b.dataset.k = k;
    b.innerHTML = `<i></i>${SCENES[k].name}`;
    b.classList.toggle('on', k === current);
    b.onclick = e => { e.stopPropagation(); applyScene(k); };
    pop.appendChild(b);
  }
  document.body.appendChild(pop);
  const paintOne = b => { const i = b.querySelector('i'); if (i.style.backgroundImage) return false; i.style.backgroundImage = `url(${swatchFor(b.dataset.k)})`; return true; };
  const paintAll = () => { for (const b of pop.children) paintOne(b); };
  btn.onclick = e => { e.stopPropagation(); paintAll(); pop.hidden = !pop.hidden; };
  // in idle time a few seconds after the toy is up, one swatch per idle moment, so the first open is instant too
  afterFirstFrame(() => {
    const next = () => { const b = [...pop.children].find(b => !b.querySelector('i').style.backgroundImage); if (!b) return; paintOne(b); idle(next); };
    idle(next);
  }, 4000);
  addEventListener('pointerdown', e => { if (!pop.hidden && !pop.contains(e.target) && !btn.contains(e.target)) pop.hidden = true; });
}

// 12-10 19:xx the far edge moved back from -4.8 to TABLE_BACK, so the horizon sits clearly above the toy instead of touching its top.
// The camera is untouched; only the table got deeper.
const TABLE_BACK = -6.6, TABLE_FRONT = 11.2, LIP_R = 0.22, LIP_DROP = 0.11;   // the lip stands 0.11 proud of the top, so from above it reads as a thin dark edge (a flush one was 1-2 px)
export function table(topY) {
  const g = new THREE.Group(), depth = TABLE_FRONT - TABLE_BACK;
  const geo = new THREE.BoxGeometry(16, 0.35, depth);
  { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * depth / 16); }   // same pattern scale as the old 16-deep table
  const top = new THREE.Mesh(geo, topMat);
  top.position.set(0, topY - 0.175, (TABLE_FRONT + TABLE_BACK) / 2); top.receiveShadow = true; g.add(top);   // runs well past the camera so its front edge never shows
  // a rounded lip along the far edge catches the light, so the back edge of the table reads (12-10 19:xx: thicker and darker)
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(LIP_R, LIP_R, 16, 24), lipMat);
  lip.rotation.z = Math.PI / 2; lip.position.set(0, topY - LIP_DROP, TABLE_BACK); g.add(lip);
  // contact: a soft shade standing just behind the far edge, so the room sits behind the table instead of being pasted onto it
  const cc = document.createElement('canvas'); cc.width = 4; cc.height = 128; const cx = cc.getContext('2d'), cg = cx.createLinearGradient(0, 128, 0, 0);
  cg.addColorStop(0, 'rgba(48,34,26,1)'); cg.addColorStop(0.35, 'rgba(48,34,26,.8)'); cg.addColorStop(0.6, 'rgba(48,34,26,.3)'); cg.addColorStop(1, 'rgba(48,34,26,0)'); cx.fillStyle = cg; cx.fillRect(0, 0, 4, 128);
  const ct = new THREE.CanvasTexture(cc); ct.colorSpace = THREE.SRGBColorSpace;
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(16.4, 1.6), new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
  contact.position.set(0, topY - 0.3 + 0.8, TABLE_BACK - LIP_R - 0.04); contact.renderOrder = -10; contact.userData.noFit = true; g.add(contact);
  const props = new THREE.Group(); g.add(props);
  const back = new THREE.Group(); g.add(back);
  stage = { top, lip, props, back, contact, y: topY };
  mountPicker(); applyScene(current);
  return g;
}

// Frame the toy: looking slightly down at it so the table runs back to its far edge behind it.
export function frameCamera(camera, w, h, halfWidth, floorY) {
  camera.aspect = w / h;
  const portrait = h > w; camera.fov = portrait ? 42 : 34;
  const fit = (portrait ? halfWidth * 1.0 : halfWidth * 2.1);
  const dist = Math.max(portrait ? 4.2 : 5.2, fit / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(camera.aspect, 1.4)));
  camera.position.set(0, dist * 0.5, dist * 0.87);
  camera.lookAt(0, portrait ? floorY * 1.5 : floorY * 0.35, -0.2);   // portrait: aim lower so the toy sits above the how-to card
  camera.updateProjectionMatrix();
}

// ---------- 12-10 14:1x: one framing rule for every toy ----------
// She: each toy came in at a different size (ball filled the screen, water bag ran up behind the top bar, butter small).
// Now every page measures its own toy (visible meshes only, in the toy's own space so turning it doesn't change the number)
// and puts the camera so that toy fills the same share of the free band between the top bars and the bottom card, centred in that band.
const FIT = { top: 112, bottom: 150, fill: 0.88 };   // 12-10 16:5x she: every toy a little bigger when it opens
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const PITCH0 = Math.atan2(0.5, 0.866);   // the default: looking down about 30 degrees
const view = { yaw: 0, pitch: PITCH0, zoom: 1 };
let HOME = { yaw: 0, pitch: PITCH0 };
// 12-10 17:18 she said the floating words (Crunch, Snow inside...) cover the toy.
// One shared rule for every page: higher, smaller, fainter, and a quick blip that fades on its own, like a sound-effect caption on an action.
{
  const st = document.createElement('style');
  st.textContent = `#toast{top:calc(env(safe-area-inset-top,0px) + 118px)!important;font-size:15px!important;font-weight:600!important;color:rgba(60,47,34,.5)!important;letter-spacing:.02em;text-shadow:none!important;transition:opacity .25s!important}
#toast[style*="opacity: 1"]{animation:toastBlip 1.2s ease-out forwards}
@keyframes toastBlip{0%{opacity:0;transform:translateY(6px) scale(.9)}12%{opacity:1;transform:translateY(0) scale(1.06)}24%{opacity:1;transform:scale(1)}55%{opacity:.85}100%{opacity:0;transform:translateY(-12px)}}`;
  document.head.appendChild(st);
}
// a page can open at its own camera angle (12-10 16:56 she sent the butter angle she wants); double-tap on the ball returns to it
export function setHomeView(v) { HOME = { yaw: v.yaw ?? 0, pitch: v.pitch ?? PITCH0 }; view.yaw = HOME.yaw; view.pitch = HOME.pitch; }
let lastFit = null, ballMounted = false;
setToyPoint(() => [innerWidth / 2, (FIT.top + innerHeight - FIT.bottom) / 2]);   // the ghost hand in chrome.js aims at the middle of the band the toy is framed in
const refit = () => { if (lastFit) fitToy(...lastFit); };

// ---------- the view ball (12-10 14:1x she: squeezing kept moving the scene by accident) ----------
// Dragging on empty space no longer turns anything. A small globe sits in the bottom-right corner:
// drag it left/right to walk round the toy, up/down to look from higher or lower. Double-tap it to go back to the start view.
function mountViewBall() {
  ballMounted = true;
  const css = document.createElement('style'); css.textContent = `
    #viewball{position:fixed;right:calc(14px + env(safe-area-inset-right,0px));bottom:calc(118px + env(safe-area-inset-bottom,0px));width:58px;height:58px;border-radius:50%;z-index:6;touch-action:none;cursor:grab;
      background:radial-gradient(circle at 34% 28%,rgba(255,255,255,.95),rgba(255,255,255,.55) 45%,rgba(214,206,194,.55) 100%);
      box-shadow:0 6px 18px rgba(60,47,34,.18),inset 0 -6px 12px rgba(60,47,34,.12);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
    #viewball svg{width:100%;height:100%;display:block;pointer-events:none}
    #viewball.on{cursor:grabbing;transform:scale(1.06)}
    @media (min-width:600px){#viewball{width:66px;height:66px;bottom:calc(126px + env(safe-area-inset-bottom,0px))}}`;
  document.head.appendChild(css);
  const el = document.createElement('div'); el.id = 'viewball'; el.setAttribute('aria-label', 'Turn the view');
  el.innerHTML = '<svg viewBox="-50 -50 100 100"><g id="vbLines" fill="none" stroke="rgba(60,47,34,.38)" stroke-width="2"></g><circle r="5" fill="#3C2F22" id="vbDot"/></svg>';
  document.body.appendChild(el);
  const lines = el.querySelector('#vbLines'), dot = el.querySelector('#vbDot');
  const draw = () => {   // a little globe: meridians follow the turn, the latitude ring follows the tilt; the dot marks where you are looking from
    let d = '';
    for (let k = 0; k < 4; k++) { const a = view.yaw + k * Math.PI / 4, rx = Math.abs(Math.cos(a)) * 40; d += `<ellipse rx="${rx.toFixed(1)}" ry="40"/>`; }
    const t = Math.sin(view.pitch) * 40; d += `<ellipse rx="40" ry="${(Math.abs(t) * 0.9 + 4).toFixed(1)}" cy="${(-(view.pitch - PITCH0) * 30).toFixed(1)}"/>`;
    lines.innerHTML = d + '<circle r="40"/>';
    dot.setAttribute('cy', (-(view.pitch - PITCH0) * 55 + 18).toFixed(1));
  };
  draw();
  let drag = null, lastTap = 0;
  el.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch }; el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (err) {}
    const now = performance.now(); if (now - lastTap < 320) { view.yaw = HOME.yaw; view.pitch = HOME.pitch; view.zoom = 1; dispatchEvent(new Event('resize')); draw(); } lastTap = now; });
  el.addEventListener('pointermove', e => { if (!drag || drag.id !== e.pointerId) return; e.stopPropagation();
    view.yaw = drag.yaw - (e.clientX - drag.x) * 0.012;
    view.pitch = Math.min(1.25, Math.max(0.1, drag.pitch + (e.clientY - drag.y) * 0.008));   // from almost flat on the table to almost straight down
    if (!drag.turned && (Math.abs(view.yaw - drag.yaw) > 0.35 || Math.abs(view.pitch - drag.pitch) > 0.3)) { drag.turned = true; dispatchEvent(new Event('nie-turn')); }   // ticks Turn in the how-to bar (chrome.js)
    refit(); draw(); });
  const end = e => { if (drag && drag.id === e.pointerId) { drag = null; el.classList.remove('on'); } };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  window.__view = view;
}
const fitCache = new WeakMap();
export function measureToy(root) {
  if (fitCache.has(root)) return fitCache.get(root);
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), box = new THREE.Box3(), b = new THREE.Box3(), m = new THREE.Matrix4();
  root.traverse(o => {
    if (!o.isMesh || o.userData.noFit) return;
    for (let p = o; p; p = p.parent) { if (!p.visible) return; if (p === root) break; }
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    b.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)); box.union(b);
  });
  const s = box.getBoundingSphere(new THREE.Sphere()); fitCache.set(root, s); return s;
}
// the same framing for a known ball of space (the workshop, whose things change step by step): no view ball, no lights moved
export function fitSphere(camera, w, h, c, R, opt) {
  mountPinch();
  camera.aspect = w / h; camera.fov = h > w ? 40 : 34;
  const band = Math.max(120, h - FIT.top - FIT.bottom), tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = R / Math.sin(Math.min(Math.atan(tv * band / h), Math.atan(tv * camera.aspect * 0.86)) * FIT.fill) / view.zoom;
  pinchTarget = { camera, root: opt && opt.root }; aimRoom(0, PITCH0); hazeRoom(camera, dist, R);
  camera.position.set(c.x, c.y + dist * Math.sin(PITCH0), c.z + dist * Math.cos(PITCH0)); camera.lookAt(c);
  camera.setViewOffset(w, h, 0, -((FIT.top + h - FIT.bottom) / 2 - h / 2), w, h); camera.updateProjectionMatrix();
}
export function fitToy(camera, w, h, root, opt = {}) {
  const s = measureToy(root), R = s.radius * (opt.scale || 1);
  window.__fit = { r: +s.radius.toFixed(2), c: s.center.toArray().map(v => +v.toFixed(2)), parts: [] };
  if (!window.__fitParts) { window.__fitParts = true; root.traverse(o => { if (o.isMesh && o.visible) { o.geometry.computeBoundingSphere(); window.__fit.parts.push([o.name || o.material?.type, +o.geometry.boundingSphere.radius.toFixed(2), o.parent === root ? 'top' : '']); } }); window.__fit.parts.sort((a, b) => b[1] - a[1]); window.__fit.parts.length = Math.min(6, window.__fit.parts.length); }
  const c = root.localToWorld(s.center.clone()); c.x = root.position.x; c.z = root.position.z;   // keep it centred left-right even if the measured middle is off to one side
  camera.aspect = w / h; const portrait = h > w; camera.fov = portrait ? 40 : 34;
  const top = FIT.top, bottom = FIT.bottom, band = Math.max(120, h - top - bottom);
  const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const angV = Math.atan(tv * band / h), angH = Math.atan(tv * camera.aspect * 0.86);
  const dist = R / Math.sin(Math.min(angV, angH) * FIT.fill) / view.zoom;   // the toy's ball of space takes `fill` of the free band
  const cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
  camera.position.set(c.x + dist * cp * Math.sin(view.yaw), c.y + dist * sp, c.z + dist * cp * Math.cos(view.yaw)); camera.lookAt(c);
  // the lights and the reflections go round with the camera, so the toy keeps the same nice lighting from whatever side you look
  const sc = root.parent;
  if (sc) { sc.traverse(o => { if (o.isDirectionalLight) { o.userData.p0 ||= o.position.clone(); o.position.copy(o.userData.p0).applyAxisAngle(Y_AXIS, view.yaw); } }); if (sc.environmentRotation) sc.environmentRotation.y = view.yaw; }
  aimRoom(); hazeRoom(camera, dist, R);
  lastFit = [camera, w, h, root, opt]; if (!ballMounted) mountViewBall(); pinchTarget = { camera, root }; mountPinch();
  const yc = (top + h - bottom) / 2;   // centre of the free band, in screen pixels
  camera.setViewOffset(w, h, 0, -(yc - h / 2), w, h);
  camera.updateProjectionMatrix();
}

// ---------- two fingers on empty space = zoom the camera (12-10 16:5x she asked for pinch to zoom) ----------
// Two fingers on the toy still squeeze it (each page handles that); only when both fingers land off the toy does it zoom.
// A trackpad pinch or the mouse wheel zooms too. Double-tap on the view ball resets it.
let pinchTarget = null, pinchMounted = false;
window.__stageDbg = { get back() { return stage && stage.back; }, get camera() { return pinchTarget && pinchTarget.camera; }, get scene() { return SCENES; } };   // r2: for checking where the room lands on screen (console only)
function mountPinch() {
  if (pinchMounted) return; pinchMounted = true;
  const touches = new Map(), ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
  let pin = null;
  const onToy = (x, y) => {
    if (!pinchTarget || !pinchTarget.root) return false;
    v2.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(v2, pinchTarget.camera);
    return ray.intersectObject(pinchTarget.root, true).length > 0;
  };
  const apply = z => { view.zoom = Math.min(2.2, Math.max(0.6, z)); dispatchEvent(new Event('resize')); };
  const isUI = e => e.target && e.target.closest && e.target.closest('button, a, .top, .toys, .modes, .dock, #viewball, .strip, .how, .bar, .uk-top, .uk-toys, .uk-bar, .uk-help');
  addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || isUI(e)) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY, toy: onToy(e.clientX, e.clientY) });
    if (touches.size === 2) { const [a, b] = [...touches.values()]; if (!a.toy && !b.toy) pin = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: view.zoom }; }
  }, { capture: true, passive: true });
  addEventListener('pointermove', e => {
    const t = touches.get(e.pointerId); if (!t) return; t.x = e.clientX; t.y = e.clientY;
    if (pin && touches.size >= 2) { const [a, b] = [...touches.values()]; apply(pin.z0 * Math.hypot(a.x - b.x, a.y - b.y) / pin.d0); }
  }, { capture: true, passive: true });
  const up = e => { touches.delete(e.pointerId); if (touches.size < 2) pin = null; };
  addEventListener('pointerup', up, { capture: true, passive: true }); addEventListener('pointercancel', up, { capture: true, passive: true });
  addEventListener('wheel', e => { if (isUI(e)) return; e.preventDefault(); apply(view.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))); }, { passive: false });
  window.__zoom = z => apply(z);
}
