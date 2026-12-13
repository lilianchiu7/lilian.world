// ---------- Moving between the toys (12-11 she: "every switch feels like a long wait, and it switches very abruptly") ----------
// Every page is its own HTML file, so a switch is a full page load. This file makes that load feel like one app:
//  1. leaving: a tap on any of our own links first fades the page into a frosted veil in the room's colour (200 ms), then navigates
//  2. arriving: the page opens already under the same veil (it is in the HTML, see the head of each page) and the veil lifts only
//     once the first real frame with the toy is on screen (frameDrawn below), so you never see a half-built page or a white flash
//  3. waiting less: sounds load after that first frame (afterFirstFrame), and once the page is idle the other toys' pages,
//     scripts and sounds are fetched into the browser cache, so the next switch starts warm
// No service worker (not allowed where this is hosted). @view-transition in the page CSS cross-fades the two veils where supported.
// chrome.js imports this, so it runs on every page before the scene is built.

const FILE = (location.pathname.split('/').pop() || 'index.html').replace('.html', '') || 'index';
const SHELF = FILE === 'workshop' && /(^|[?&])shelf(=|&|$)/.test(location.search);
const KEY = FILE + (SHELF ? '-shelf' : '');
const TOYS = ['butter', 'xmas', 'water', 'peanut', 'bread'];
const PAGES = [...TOYS, 'workshop'];
const ss = { get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} } };
const mark = n => { try { performance.mark(n); } catch (e) {} };
mark('nie-nav');
window.__navOK = true;   // the page's inline safety timer stands down: this file lifts the veil from here on

// ---------- the veil ----------
const LEAVE_MS = 200, LIFT_MS = 280, SAFETY_MS = 3500;
let veil = document.getElementById('veil');
if (!veil) { veil = document.createElement('div'); veil.id = 'veil'; veil.setAttribute('aria-hidden', 'true'); (document.body || document.documentElement).appendChild(veil); }
const root = document.documentElement.style;
// colours: [top, bottom] of a room's wall as "r,g,b" strings. stage.js paints the wall onto <body> as a gradient; we read it back from there
function wallNow() {
  const b = document.body && document.body.style.background, m = b && b.match(/rgba?\(([^)]+)\)/g);
  return m && m.length >= 2 ? [m[0], m[m.length - 1]].map(s => s.replace(/rgba?\(|\)/g, '').split(',').slice(0, 3).map(v => v.trim()).join(',')) : null;
}
function paintVeil(c) {
  if (!c) return;
  root.setProperty('--veil', `linear-gradient(180deg,rgba(${c[0]},.9),rgba(${c[1]},.9))`);
  root.setProperty('--wall', `linear-gradient(180deg,rgb(${c[0]}),rgb(${c[1]}))`);
}
// keep each page's room colour for the session, so the veil on the way into a page is already that page's colour
function keepWall() { const c = wallNow(); if (c) { ss.set('nie-veil:' + KEY, JSON.stringify(c)); if (state === 'up') paintVeil(c); } }
let state = 'down';   // down: covering (page loading) · lifting · up: gone · leaving: covering again before a navigation
function lift() {
  if (state !== 'down' && state !== 'leaving') return;
  state = 'lifting'; mark('nie-veil-out');
  veil.classList.remove('in', 'gone'); veil.classList.add('off');
  clearTimeout(lift.t); lift.t = setTimeout(() => { if (state === 'lifting') { state = 'up'; veil.classList.add('gone'); } }, LIFT_MS + 60);
  for (const f of liftWaiters.splice(0)) try { f(); } catch (e) { console.error(e); }
}
const liftWaiters = [];
export function onLift(f) { if (state === 'down') liftWaiters.push(f); else f(); }
export const veilDown = () => state === 'down';

// ---------- the first frame ----------
// Every page calls frameDrawn() right after renderer.render(). The first call marks the first frame; the veil starts lifting on the
// next animation frame, so the frame it reveals is already on screen. Later calls cost one comparison.
let drawn = false;
const firstWaiters = [];
export function frameDrawn() {
  if (drawn) return; drawn = true;
  mark('nie-first-frame');
  requestAnimationFrame(() => {
    lift();
    for (const f of firstWaiters.splice(0)) setTimeout(() => { try { f(); } catch (e) { console.error(e); } }, f.delay || 0);
  });
}
// work that should wait until the toy is on screen (sounds, prefetching). Runs even if frames never come (a safety, like the veil's).
export function afterFirstFrame(f, delay = 0) {
  f.delay = delay;
  if (drawn && state !== 'down') setTimeout(f, delay); else firstWaiters.push(f);
}
// safety: a page that cannot draw (no WebGL, a script error, a hidden tab that never gets frames) must not stay covered
function safety() {
  setTimeout(() => {
    if (state !== 'down') return;
    if (document.visibilityState === 'hidden') { addEventListener('visibilitychange', safety, { once: true }); return; }
    lift(); for (const f of firstWaiters.splice(0)) setTimeout(f, f.delay || 0);
  }, SAFETY_MS);
}
safety();

// ---------- leaving ----------
const OURS = new RegExp('/(' + PAGES.join('|') + ')\\.html$');
function pageOf(url) { const m = url.pathname.match(OURS); return m ? m[1] + (m[1] === 'workshop' && /(^|[?&])shelf(=|&|$)/.test(url.search) ? '-shelf' : '') : null; }
let leaveT = null;
export function go(href) {
  const url = new URL(href, location.href), to = pageOf(url);
  if (state === 'leaving') return;
  const c = JSON.parse(ss.get('nie-veil:' + to) || 'null') || wallNow();   // fade towards the next room's colour when we know it
  if (c) { paintVeil(c); ss.set('nie-veil', JSON.stringify(c)); }
  state = 'leaving'; mark('nie-leave');
  clearTimeout(lift.t); veil.classList.remove('off', 'gone'); veil.classList.add('in');
  void veil.offsetWidth;   // commit the restyle before the navigation starts
  clearTimeout(leaveT); leaveT = setTimeout(() => {
    location.href = url.href;
    // if the navigation never happens (offline, blocked), give the page back
    setTimeout(() => { if (state === 'leaving' && document.visibilityState === 'visible') lift(); }, 4000);
  }, LEAVE_MS);
}
document.addEventListener('click', e => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target && e.target.closest && e.target.closest('a[href]'); if (!a) return;
  if ((a.target && a.target !== '_self') || a.hasAttribute('download')) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || !pageOf(url)) return;
  if (url.pathname === location.pathname && url.search === location.search && url.hash) return;   // a jump inside this page
  e.preventDefault(); go(url.href);
});
// back / forward from the browser's page cache: the page comes back exactly as it was left, veil and all, so lift it
addEventListener('pageshow', e => {
  if (!e.persisted) return;
  clearTimeout(leaveT);
  if (state === 'leaving' || state === 'down') { state = 'down'; lift(); }
});

// colours: now, and whenever stage.js changes the scene
if (document.body) { keepWall(); new MutationObserver(keepWall).observe(document.body, { attributes: true, attributeFilter: ['style'] }); }

// ---------- warming the next switch ----------
// The other pages, their own scripts, and the sound files they will ask for. A page that has been opened in this session
// leaves the exact list of sound files it fetched (nie-snd:<page>); one that hasn't yet is guessed from its sound list.
const MODS = { butter: ['main'], xmas: ['xmas'], water: ['water'], peanut: ['peanut', 'peanut_beads'], bread: ['bread', 'souffle_sounds'], workshop: ['workshop', 'shelf'] };
const SHARED = ['nav', 'entrance', 'chrome', 'stage', 'rooms'];
const MANIFEST = { butter: ['sounds.json'], xmas: ['xmas_sounds.json'], bread: ['bread_sounds.json'], workshop: ['workshop_sounds.json', 'fill_sounds.json', 'bread_sounds.json'] };
// the water bag keeps its clip list in water.js (CLIPS), not in a json; copied here for warming only (a wrong name only costs a 404)
const FIXED = { water: ['w_squish_06c.mp3', 'w_squish_09c.mp3', 'w_crack_03c.mp3', 'w_crack_04c.mp3', 'w_pop_00.mp3', 'w_pop_02.mp3', 'w_pop_03.mp3'], workshop: ['shape_thud.mp3', 'fill_glitter.mp3'] };
const base = new URL('./', location.href);
const abs = p => new URL(p, base).href;
const warmed = new Set();
// a plain low-priority fetch into the HTTP cache. Not <link rel=prefetch>: some browsers and blockers refuse prefetches outright and
// print a console error for every one (the Claude preview pane did, 142 of them), while a fetch works the same everywhere.
function warm(url) {
  if (warmed.has(url)) return Promise.resolve(); warmed.add(url);
  return fetch(url, { priority: 'low', credentials: 'same-origin' }).then(r => r.arrayBuffer()).catch(() => {});
}
async function soundsOf(p) {
  const learned = JSON.parse(ss.get('nie-snd:' + p) || 'null'); if (learned) return learned;
  const out = (FIXED[p] || []).map(f => abs('./assets/' + f));
  for (const m of MANIFEST[p] || []) {
    try { const j = await (await fetch(abs('./assets/' + m))).json(); for (const k in j) for (const f of j[k] || []) out.push(abs('./assets/' + f)); } catch (e) {}
  }
  return out;
}
async function warmAll() {
  mark('nie-warm');
  const others = PAGES.filter(p => p !== FILE);
  // closest first: the toys next to this one in the switcher, then the rest
  const i = TOYS.indexOf(FILE); if (i >= 0) others.sort((a, b) => Math.abs((TOYS.indexOf(a) + 6) % 6 - i) - Math.abs((TOYS.indexOf(b) + 6) % 6 - i));
  const list = [];
  for (const p of others) { list.push(abs('./' + p + '.html')); for (const m of MODS[p]) list.push(abs('./src/' + m + '.js')); }
  for (const m of SHARED) list.push(abs('./src/' + m + '.js'));
  for (const p of others) for (const u of await soundsOf(p)) list.push(u);
  let k = 0; const lane = async () => { while (k < list.length) { const u = list[k++]; await warm(u); } };
  await Promise.all([lane(), lane(), lane()]);   // three at a time, so a touch never waits behind a queue of downloads
  mark('nie-warm-done');
}
// remember what this page fetched from assets/ (its sound files), for the next page's warming
function learnSounds() {
  try {
    const own = [...new Set(performance.getEntriesByType('resource').map(r => r.name).filter(n => /\/assets\/[^/]+\.(mp3|m4a|wav|ogg|json)$/.test(n)))];
    if (own.length) ss.set('nie-snd:' + FILE, JSON.stringify(own));
  } catch (e) {}
}
const idle = f => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 2500 }) : setTimeout(f, 300));
afterFirstFrame(() => idle(() => { learnSounds(); warmAll(); }), 1600);   // after the entrance has played
addEventListener('pagehide', learnSounds);
