// ---------- The UI kit every page shares (12-10 19:xx, after the 5-person usability test) ----------
// One source for: the top bar (Play | Make a new one, scene, reset), the toy switcher, the how-to bar with its "?",
// the goal line, and the ghost-hand demos. Before this each page carried its own copy and they had drifted apart
// (word "Scene" on one page, a palette emoji on the others, an extra headphones button, 3 hint styles, 4 bar tints).
// stage.js imports this, so the top bar is in place before any page script looks for #reset / #back / #restart.
// Play pages call playCoach() for the how-to bar. Workshop only gets the top bar; its own coach stays in workshop.js.

import { go } from './nav.js';   // 12-11 the veil between pages, first-frame timing, warming the next page (every page loads this file)

const PAGE = (location.pathname.split('/').pop() || 'index.html').replace('.html', '') || 'index';
// 12-11 the shelf is a mode of the workshop page (workshop.html?shelf): same scene, same squeeze, its own top-bar tab
export const SHELF = PAGE === 'workshop' && /(^|[?&])shelf(=|&|$)/.test(location.search);

// glyphs: monoline, 22px box, 1.5px stroke, ink #3a332c (the gesture glyphs below are drawn on a 34 box cropped to 30, so 2.05 there = 1.5px)
const g22 = d => `<svg viewBox="0 0 22 22" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const g34 = d => `<svg viewBox="2 2 30 30" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.05" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const dot = (x, y) => `<circle cx="${x}" cy="${y}" r=".85" fill="currentColor" stroke="none"/>`;
const ICON = {
  butter: g22('<path d="M3 10.5 8 7.5h11l-5 3z"/><path d="M3 10.5V15h11v-4.5M14 15l5-3V7.5"/><path d="M7 10.5V15"/>'),
  globe: g22('<circle cx="11" cy="9.3" r="6.3"/><path d="M6.4 14.2 5.2 18.8h11.6l-1.2-4.6"/>' + dot(9, 8) + dot(12.8, 6.6) + dot(12, 11)),
  bag: g22('<path d="M5 4.5h12"/><path d="M5.8 4.5C5.3 9 4.6 14 6 17.5c.5 1.2 1.6 1.8 2.8 1.8h4.4c1.2 0 2.3-.6 2.8-1.8 1.4-3.5.7-8.5.2-13"/><path d="M7.6 11.6c1.2-.8 2.3.8 3.4 0s2.3-.8 3.4 0"/>'),
  peanut: g22('<path d="M11 2.8c2.8 0 4.6 2 4.3 4.6-.2 1.6-1.4 2.3-1.4 3.6s1.2 2 1.4 3.6c.3 2.6-1.5 4.6-4.3 4.6s-4.6-2-4.3-4.6c.2-1.6 1.4-2.3 1.4-3.6S6.9 9 6.7 7.4C6.4 4.8 8.2 2.8 11 2.8z"/>' + dot(9.8, 6.4) + dot(12.2, 7.8) + dot(9.9, 14.2) + dot(12.2, 15.6)),
  pancakes: g22('<rect x="4.5" y="7.6" width="13" height="3.4" rx="1.7"/><rect x="3.8" y="11" width="14.4" height="3.4" rx="1.7"/><rect x="3" y="14.4" width="16" height="3.4" rx="1.7"/><path d="M9.6 7.6V5.4h2.8v2.2"/>'),
  scene: g22('<rect x="3" y="4.5" width="16" height="13" rx="2.5"/><path d="m3.6 15.2 4.4-4.4 3.4 3.4 2.4-2.4 4.6 4.6"/><circle cx="14.6" cy="8.6" r="1.4"/>'),
  reset: g22('<path d="M5 11a6 6 0 1 0 1.8-4.3"/><path d="M5 4v3.5h3.5"/>'),
  back: g22('<path d="M13.5 5 7.5 11l6 6"/>'),
  shelf: g22('<path d="M2.5 14.5h17"/><path d="M5.5 14.5v3.3l2.6-3.3M16.5 14.5v3.3l-2.6-3.3"/><path d="M5 14.5c0-2.6 1.4-4.4 3.6-4.4s3.6 1.8 3.6 4.4"/><rect x="13.2" y="8.2" width="4" height="6.3" rx="1"/>'),
  check: '<svg viewBox="0 0 12 12" width="8" height="8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6.2 5 8.6l4.5-5"/></svg>',
};
const GLYPH = {
  tap: g34('<circle cx="17" cy="17" r="3.2" fill="currentColor" stroke="none"/><path d="M10.5 12.5a8 8 0 0 0 0 9M23.5 12.5a8 8 0 0 1 0 9"/><path d="M6.5 9.5a13 13 0 0 0 0 15M27.5 9.5a13 13 0 0 1 0 15" opacity=".45"/>'),
  hold: g34('<circle cx="17" cy="17" r="3.4" fill="currentColor" stroke="none"/><circle cx="17" cy="17" r="8"/><circle cx="17" cy="17" r="12.5" opacity=".4"/>'),
  rub: g34('<circle cx="9" cy="20" r="3.2" fill="currentColor" stroke="none"/><path d="M13 20c2.5 0 3-5 5.5-5s3 5 5.5 5 3-5 4.5-5"/>'),
  spread: g34('<circle cx="12" cy="17" r="3" fill="currentColor" stroke="none"/><circle cx="22" cy="17" r="3" fill="currentColor" stroke="none"/><path d="M7 17H3.5M5.5 14.5 3 17l2.5 2.5M27 17h3.5M28.5 14.5 31 17l-2.5 2.5"/>'),
  pinch: g34('<circle cx="6.5" cy="17" r="3" fill="currentColor" stroke="none"/><circle cx="27.5" cy="17" r="3" fill="currentColor" stroke="none"/><path d="M11.5 17h4.5M13.5 14.5 16 17l-2.5 2.5M22.5 17H18M20.5 14.5 18 17l2.5 2.5"/>'),
  flatten: g34('<path d="M17 4v8M13.5 9 17 12.5 20.5 9"/><ellipse cx="17" cy="22" rx="11" ry="4.2"/><path d="M5 28h24" opacity=".45"/>'),
  turn: g34('<path d="M8 14a10 6 0 0 1 18 0"/><path d="M26 20a10 6 0 0 1-18 0"/><path d="M23.5 11l2.7 3-3.6.9M10.5 23l-2.7-3 3.6-.9"/>'),
};
// which glyph and which ghost-hand demo each gesture key uses
const KIND = { tap: 'tap', hold: 'hold', press: 'hold', flatten: 'flatten', rub: 'rub', knead: 'rub', split: 'spread', spread: 'spread', spread2: 'spread', stretch: 'spread', squish: 'pinch', squeeze: 'pinch', turn: 'turn' };
const TURN_HOW = 'Drag the little globe to look around';

// the five toys: switcher order, glyph, the one-line goal shown on arrival, and the how-to items [key, word, how-to, phase]
export const TOYS = [
  { page: 'butter', name: 'Butter', thumb: 'butter', icon: ICON.butter, goal: 'Crack all the wax off the butter', items: [
    ['tap', 'Tap', 'Tap quickly to crack the wax', 'crust'], ['rub', 'Rub', 'Hold and slide to scrape the wax', 'crust'],
    ['split', 'Split', 'Two fingers down, then spread them', 'crust'], ['hold', 'Hold', 'Press and hold the soft butter', 'soft'], ['turn', 'Turn', TURN_HOW]] },
  { page: 'xmas', name: 'Xmas ball', thumb: 'globe', icon: ICON.globe, goal: 'Squeeze until the snow bursts out', items: [
    ['hold', 'Hold', 'Press and hold until it cracks', 'crust'], ['tap', 'Tap', 'Tap quickly to knock on it', 'crust'],
    ['spread', 'Stretch', 'Two fingers down, then spread them', 'crust'], ['knead', 'Rub', 'Slide one finger to mix the snow in', 'soft'],
    ['spread2', 'Stretch', 'Two fingers down, then spread them', 'soft'], ['turn', 'Turn', TURN_HOW]] },
  { page: 'water', name: 'Water bag', thumb: 'bag', icon: ICON.bag, goal: 'Squeeze the balls until they pop', items: [
    ['press', 'Press', 'Press a ball, then let go', null], ['rub', 'Rub', 'Hold and slide to swirl the water', null],
    ['squish', 'Squish', 'Press with two fingers at once', null], ['turn', 'Turn', TURN_HOW]] },
  { page: 'peanut', name: 'Peanut', thumb: 'peanut', icon: ICON.peanut, goal: 'Press dents and watch them refill', items: [
    ['press', 'Press', 'Press quickly, then let go', null], ['stretch', 'Stretch', 'Hold and drag one finger, or spread two', null],
    ['flatten', 'Flatten', 'Press and hold still for a second', null], ['turn', 'Turn', TURN_HOW]] },
  { page: 'bread', name: 'Soufflé', thumb: 'souffle', icon: ICON.pancakes, goal: 'Squish it flat and watch it rise', items: [
    ['hold', 'Hold', 'Press and hold, then let go', null], ['rub', 'Rub', 'Hold and slide your finger', null],
    ['squeeze', 'Squeeze', 'Two fingers on the sides, pinch in', null], ['turn', 'Turn', TURN_HOW]] },
];
const TOY = TOYS.find(t => t.page === PAGE);

const CSS = `
.uk-top{position:fixed;top:calc(8px + env(safe-area-inset-top,0px));left:16px;right:16px;height:48px;display:flex;justify-content:space-between;align-items:center;gap:8px;pointer-events:none;z-index:6}
.uk-top,.uk-toys,.uk-bar,.uk-help,.uk-pill{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Helvetica Neue",sans-serif;-webkit-tap-highlight-color:transparent}
.uk-seg{display:flex;gap:2px;padding:1px;height:48px;box-sizing:border-box;border-radius:999px;pointer-events:auto;flex:none}
.uk-seg a{display:flex;align-items:center;height:44px;padding:0 13px;border-radius:999px;font-size:13.5px;font-weight:600;color:rgba(58,51,44,.66);text-decoration:none;white-space:nowrap}
.uk-seg a.on{background:rgba(255,255,255,.94);color:#3a332c;box-shadow:0 1px 4px rgba(58,51,44,.1)}
.uk-seg a.uk-shelf svg{display:none}
.uk-t1 .uk-seg a{padding:0 10px}
.uk-t2 .uk-seg a.uk-shelf{flex-direction:column;justify-content:center;gap:1px;padding:0 9px;font-size:9.5px;line-height:1}
.uk-t2 .uk-seg a.uk-shelf svg{display:block;width:20px;height:20px}
.uk-t3 .uk-seg a{padding:0 8px;font-size:13px}.uk-t3 .uk-acts{gap:4px}.uk-t3 .uk-ib{width:44px;height:44px}
.uk-acts{display:flex;gap:8px;flex:none}
.uk-acts>.uk-help,.uk-acts>.help,.uk-acts>.replay{position:static!important;inset:auto!important;margin:0!important;transform:none;opacity:1!important;pointer-events:auto!important;font-size:18px;font-weight:600;color:#3a332c;align-self:center}   /* 12-11 16:49 she: ? at the top right, one of the round buttons */
.uk-ib{appearance:none;-webkit-appearance:none;margin:0;padding:0;font:inherit;box-sizing:border-box;width:48px;height:48px;border-radius:50%;display:grid;place-items:center;color:#3a332c;cursor:pointer;pointer-events:auto}
.uk-ib:disabled{opacity:.36;cursor:default}
.uk-ib:active:not(:disabled),.uk-help:active{transform:scale(.94)}
.uk-toys{position:fixed;top:calc(64px + env(safe-area-inset-top,0px));left:16px;display:flex;gap:2px;padding:1px;height:48px;box-sizing:border-box;border-radius:999px;z-index:6}
.uk-toys a{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;color:#3a332c}
.uk-toys a.on{background:rgba(255,255,255,.94);box-shadow:0 1px 4px rgba(58,51,44,.1)}
.uk-seg,.uk-ib,.uk-toys,.uk-bar,.uk-help,.uk-pill{background:rgba(250,246,240,.68);border:1px solid rgba(255,255,255,.7);box-shadow:0 1px 2px rgba(58,51,44,.06),0 6px 20px rgba(58,51,44,.09);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}
.uk-bar{position:fixed;left:50%;bottom:calc(22px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);display:flex;gap:2px;padding:4px;box-sizing:border-box;max-width:calc(100vw - 144px);border-radius:22px;z-index:5;transition:opacity .3s,transform .35s}
.uk-folded .uk-bar{opacity:0;transform:translateX(-50%) translateY(10px);pointer-events:none}
.uk-g{appearance:none;-webkit-appearance:none;border:0;margin:0;background:transparent;font:inherit;position:relative;flex:1 1 0;min-width:56px;max-width:80px;min-height:54px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:7px 4px 6px;box-sizing:border-box;border-radius:18px;color:#3a332c;cursor:pointer}
.uk-g b{font-size:11.5px;font-weight:600;line-height:1}
.uk-g:active{background:rgba(255,255,255,.55)}
.uk-g.uk-p-soft{display:none}
.uk-phase-soft .uk-g.uk-p-soft{display:flex}
.uk-phase-soft .uk-g.uk-p-crust{display:none}
.uk-ok{position:absolute;top:5px;right:7px;width:13px;height:13px;border-radius:50%;background:#3a332c;color:#fff;display:grid;place-items:center;opacity:0;transform:scale(.5);transition:opacity .25s,transform .3s}
.uk-g.done .uk-ok{opacity:1;transform:scale(1)}
.uk-g.done svg,.uk-g.done b{opacity:.5}
.uk-help{appearance:none;-webkit-appearance:none;margin:0;padding:0;position:fixed;right:16px;bottom:calc(30px + env(safe-area-inset-bottom,0px));width:48px;height:48px;box-sizing:border-box;border-radius:50%;display:grid;place-items:center;font-size:18px;font-weight:600;line-height:1;color:#3a332c;cursor:pointer;z-index:6}
.uk-pill{position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translateX(-50%) translateY(4px);width:max-content;max-width:calc(100vw - 150px);box-sizing:border-box;padding:8px 14px;border-radius:16px;font-size:13px;font-weight:600;line-height:1.3;color:#3a332c;text-align:center;opacity:0;pointer-events:none;transition:opacity .3s,transform .3s;z-index:5}
.uk-pill.on{opacity:1;transform:translateX(-50%)}
/* 12-11 16:3x she: the goal line has no box. Half-see-through words that float up over the scene, swell and shrink twice like a soft flicker, then go */
.uk-goal{position:fixed;left:50%;top:calc(16% + env(safe-area-inset-top,0px));transform:translateX(-50%);width:max-content;max-width:calc(100vw - 48px);text-align:center;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","Helvetica Neue",sans-serif;font-size:clamp(15px,2vw,20px);font-weight:600;letter-spacing:.005em;line-height:1.25;color:rgba(255,255,255,.92);text-shadow:0 1px 3px rgba(40,30,20,.35),0 0 14px rgba(40,30,20,.22);pointer-events:none;opacity:0;z-index:30}
.uk-goal.go{animation:ukGoal 2.8s ease-in-out both}
@keyframes ukGoal{0%{opacity:0;transform:translateX(-50%) translateY(8px) scale(.94)}14%{opacity:.95;transform:translateX(-50%) translateY(0) scale(1.03)}28%{opacity:.5;transform:translateX(-50%) scale(.985)}42%{opacity:.95;transform:translateX(-50%) scale(1.035)}58%{opacity:.6;transform:translateX(-50%) scale(1)}74%{opacity:.75;transform:translateX(-50%) scale(1.01)}100%{opacity:0;transform:translateX(-50%) translateY(-6px) scale(1.02)}}
@media (prefers-reduced-motion:reduce){.uk-goal.go{animation-duration:2.4s}}
.uk-hand{position:fixed;left:0;top:0;width:48px;height:56px;margin:-6px 0 0 -14px;transform-origin:14px 6px;pointer-events:none;opacity:0;z-index:30;filter:drop-shadow(0 3px 6px rgba(58,51,44,.25))}
.uk-hand svg{display:block}
/* ---- 12-11 17:12 she: the serif is out ("bold, white, the other kind": sans-serif), the toys need a frame so they read as one set.
   --uk-font is the one line to change once she picks from the font audition ---- */
:root{--uk-font:"DM Sans",-apple-system,BlinkMacSystemFont,"Helvetica Neue",sans-serif;--uk-shade:0 1px 2px rgba(38,33,28,.38),0 0 10px rgba(38,33,28,.26)}
.uk-seg{background:none!important;border:0!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;gap:20px;padding:0 2px;align-items:center}
.uk-seg a,.uk-t1 .uk-seg a,.uk-t3 .uk-seg a{position:relative;height:auto;padding:6px 0 9px;border-radius:0;font-family:var(--uk-font);font-size:19px;font-weight:700;letter-spacing:0;color:#fff;opacity:.78;text-shadow:var(--uk-shade)}
.uk-seg a.on{background:none!important;box-shadow:none!important;color:#fff;opacity:1}
.uk-seg a.on::after{content:"";position:absolute;left:50%;bottom:0;width:5px;height:5px;margin-left:-2.5px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(38,33,28,.3)}
.uk-seg a.uk-shelf svg,.uk-t2 .uk-seg a.uk-shelf svg{display:none}
.uk-t2 .uk-seg a.uk-shelf{flex-direction:row;font-size:19px;padding:6px 0 9px}
.uk-t1 .uk-seg{gap:15px}.uk-t2 .uk-seg{gap:12px}.uk-t2 .uk-seg a{font-size:18px}.uk-t3 .uk-seg{gap:10px}.uk-t3 .uk-seg a,.uk-t3 .uk-seg a.uk-shelf{font-size:16px}
.uk-ib,.uk-acts>.uk-help{background:none!important;border:0!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;color:#fff;filter:drop-shadow(0 1px 2px rgba(38,33,28,.4)) drop-shadow(0 0 6px rgba(38,33,28,.22))}
.uk-acts>.uk-help,.uk-acts>.help,.uk-acts>.replay{font-family:var(--uk-font)!important;font-size:21px!important;font-weight:700!important;color:#fff!important}
.uk-ib svg{width:23px;height:23px;stroke-width:1.9}
.uk-toys{display:none!important}
.uk-bar{display:none!important}
.uk-pick{position:fixed;left:50%;bottom:calc(10px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);display:flex;align-items:flex-end;gap:12px;z-index:5;font-family:var(--uk-font);-webkit-tap-highlight-color:transparent}
.uk-pick a{position:relative;display:flex;flex-direction:column;align-items:center;padding-bottom:20px;text-decoration:none;color:#fff}
/* 12-11 17:18 she: no white tiles behind the toys ("better with nothing"). Just the toys, same angle, a soft shadow so they sit on the scene */
.uk-pick i{display:grid;place-items:center;width:42px;height:42px;transition:transform .35s cubic-bezier(.3,1.6,.5,1)}
.uk-pick img{display:block;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 2px 3px rgba(38,33,28,.28))}
.uk-pick span{position:absolute;bottom:0;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:14px;font-weight:700;line-height:1;text-shadow:var(--uk-shade);opacity:0;transition:opacity .25s}
.uk-pick a.on i{transform:scale(1.2) translateY(-3px)}
.uk-pick a.on span{opacity:1}
.uk-pick a:active i{transform:scale(.92)}
/* ==== 12-11 17:34 she picked direction C "bakery tags" from the design audition: one design system for the whole app.
   Cream tags with a punched hole, brown ink, a gold ring for "this one", a dashed stitch inside cards, toys on little white plates.
   Her words: the reference game "has UI design for everything, a branded set"; ours was "text on the screen with a drop shadow" ==== */
:root{--tg-cr:#FFF9EF;--tg-br:#5B4636;--tg-mu:#A08B74;--tg-gold:#C99A4A;--tg-st:#E7D6BC;--tg-sh:0 1px 2px rgba(91,70,54,.12),0 4px 12px rgba(91,70,54,.10)}
.uk-seg{gap:7px!important}
.uk-seg a,.uk-t1 .uk-seg a,.uk-t3 .uk-seg a,.uk-t2 .uk-seg a.uk-shelf{position:relative;padding:6px 11px 6px 19px;border-radius:5px 10px 10px 5px;background:var(--tg-cr);color:var(--tg-mu);opacity:1;text-shadow:none;font-size:14.5px;font-weight:700;box-shadow:var(--tg-sh)}
.uk-seg a::before{content:"";position:absolute;left:7px;top:50%;width:5px;height:5px;margin-top:-2.5px;border-radius:50%;background:rgba(91,70,54,.24);box-shadow:inset 0 1px 1px rgba(91,70,54,.25)}
.uk-seg a.on{color:var(--tg-br);background:var(--tg-cr)!important;box-shadow:inset 0 0 0 1.5px var(--tg-gold),var(--tg-sh)!important}
.uk-seg a.on::after{display:none}
.uk-t1 .uk-seg{gap:6px!important}.uk-t2 .uk-seg{gap:5px!important}.uk-t2 .uk-seg a,.uk-t2 .uk-seg a.uk-shelf{font-size:13.5px;padding:5px 9px 5px 16px}.uk-t2 .uk-seg a::before{left:6px}
.uk-t3 .uk-seg{gap:4px!important}.uk-t3 .uk-seg a,.uk-t3 .uk-seg a.uk-shelf{font-size:12.5px;padding:5px 7px 5px 14px}.uk-t3 .uk-seg a::before{left:5px;width:4px;height:4px;margin-top:-2px}
.uk-ib,.uk-acts>.uk-help{width:36px!important;height:36px!important;border-radius:50%!important;background:var(--tg-cr)!important;color:var(--tg-br)!important;box-shadow:var(--tg-sh)!important;filter:none!important}
.uk-acts>.uk-help,.uk-acts>.help,.uk-acts>.replay{font-size:17px!important;color:var(--tg-br)!important;text-shadow:none!important}
.uk-ib svg{width:19px;height:19px;stroke-width:2}
.uk-ib:disabled{opacity:.45}
/* the hanging card: one per screen, says where you are and what to do */
.uk-card,.wscard{position:fixed;left:50%;top:calc(66px + env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:6;box-sizing:border-box;width:max-content;min-width:min(250px,calc(100vw - 32px));max-width:calc(100vw - 24px);
  padding:13px 18px 12px;border-radius:10px;background:var(--tg-cr);color:var(--tg-br);text-align:center;font-family:var(--uk-font);box-shadow:0 1px 2px rgba(91,70,54,.1),0 6px 18px rgba(91,70,54,.12);outline:1.5px dashed var(--tg-st);outline-offset:-6px;pointer-events:none}
.uk-card::before,.wscard::before{content:"";position:absolute;left:50%;top:-12px;width:1.5px;height:13px;margin-left:-.75px;background:rgba(91,70,54,.3)}
.uk-card .ttl,.wscard .ttl{display:flex;align-items:center;justify-content:center;gap:8px}
.uk-card h3,.wscard h3{margin:0;font-size:18px;font-weight:700;letter-spacing:-.01em;line-height:1.15;color:var(--tg-br)}
.uk-card .badge,.wscard .badge{display:grid;place-items:center;width:26px;height:26px;flex:none;border-radius:50%;background:#fff;box-shadow:0 0 0 1.5px var(--tg-st)}
.uk-card .badge img{width:21px;height:21px;object-fit:contain}
.uk-card hr,.wscard hr{border:0;border-top:1px solid var(--tg-st);margin:9px 2px 8px}
.uk-card p,.wscard p{margin:0;font-size:13px;font-weight:500;color:var(--tg-mu);line-height:1.3}
.uk-goal{display:none!important}
.uk-pill{background:var(--tg-cr)!important;color:var(--tg-br)!important;border:0!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:var(--tg-sh)!important;outline:1.5px dashed var(--tg-st);outline-offset:-5px;font-family:var(--uk-font)!important;font-weight:600}
@media (max-height:520px){.uk-card hr,.uk-card p{display:none}.uk-card{padding:9px 14px}}
/* the toys sit on little white plates, like in the bakery */
.uk-pick{gap:8px}
.uk-pick a{padding-bottom:24px;color:var(--tg-br)}
.uk-pick i{width:48px;height:48px;border-radius:50%;background:radial-gradient(circle,#EFE5D5 55%,#E3D5BF 57%,#EDE2D0 67%);box-shadow:0 3px 8px rgba(91,70,54,.16)}   /* 12-11 17:38 she: not white, grey or beige */
.uk-pick img{width:70%;height:70%;filter:none}
.uk-pick a.on i{transform:none;box-shadow:0 0 0 2px var(--tg-gold),0 3px 10px rgba(91,70,54,.2)}
.uk-pick span{opacity:0;color:var(--tg-br);background:var(--tg-cr);padding:2px 6px;border-radius:3px;font-size:11px;font-weight:700;text-shadow:none;box-shadow:0 1px 2px rgba(91,70,54,.1)}
.uk-pick a.on span{opacity:1;box-shadow:inset 0 0 0 1px var(--tg-gold)}
@media (max-width:400px){.uk-pick{gap:4px}.uk-pick i{width:44px;height:44px}.uk-pick span{font-size:10px;padding:2px 4px}}
`;
const HAND = '<svg viewBox="0 0 48 56" width="48" height="56" aria-hidden="true"><circle class="uk-ring" cx="14" cy="6" r="13" fill="none" stroke="#fff" stroke-width="2.5" opacity="0"/><path d="M14 4c2.2 0 4 1.8 4 4v15.5l1.3-.4c2-.6 4 .7 4.3 2.7l.1.6 1.6-.4c2-.5 4 .8 4.3 2.8l.1.5 1.3-.3c2.1-.4 4.1 1 4.4 3.1l1.4 9.5c.9 6.2-3.3 11.9-9.5 12.8l-4.4.6c-4.1.6-8.2-1.1-10.7-4.4L4 36.6c-1.2-1.6-.9-3.9.7-5.1 1.5-1.1 3.6-1 4.9.3l.4.4V8c0-2.2 1.8-4 4-4z" fill="rgba(255,255,255,.9)" stroke="rgba(58,51,44,.55)" stroke-width="1.6" stroke-linejoin="round"/></svg>';

function mountTopBar() {
  if (!TOY && PAGE !== 'workshop') return;   // (the shelf is workshop.html?shelf)   // other pages (the sound audition pages) keep their own header
  if (document.querySelector('.uk-top')) return;
  const st = document.createElement('style'); st.id = 'ui-kit'; st.textContent = CSS; document.head.appendChild(st);
  
  for (const el of document.querySelectorAll('body > .top, body > .toys')) el.remove();
  const play = !!TOY;
  let last = 'butter';
  try {
    if (play) localStorage.setItem('nie-last-toy', PAGE + '.html');
    const l = localStorage.getItem('nie-last-toy'); if (l && /^(butter|xmas|water|peanut|bread)\.html$/.test(l)) last = l.replace('.html', '');
  } catch (e) {}
  const top = document.createElement('div');
  top.className = 'top uk-top';   // keeps "top": workshop.js measures the bar with querySelector('.top')
  // 12-11 she: "Play, make a new one, then a shelf". Three tabs; the shelf page has no buttons on the right
  const on = ' class="on" aria-current="page"', make = !play && !SHELF;
  top.innerHTML = `<nav class="uk-seg" aria-label="Mode"><a href="./index.html">Bakery</a><a href="./${last}.html"${play ? on : ''}>Play</a><a href="./workshop.html"${make ? on : ''}>Make</a>`
    + `<a class="uk-shelf${SHELF ? ' on' : ''}" href="./workshop.html?shelf"${SHELF ? ' aria-current="page"' : ''} aria-label="Shelf">${ICON.shelf}<span>Shelf</span></a></nav>`
    + '<div class="uk-acts">'
    + (SHELF ? '' : (play ? '' : `<button class="uk-ib" id="back" disabled aria-label="Back" title="Back">${ICON.back}</button>`)
    + `<button class="uk-ib" id="sceneBtn" aria-label="Scene" title="Scene">${ICON.scene}</button>`
    + (play ? `<button class="uk-ib" id="reset" aria-label="Reset" title="Reset">${ICON.reset}</button>` : `<button class="uk-ib" id="restart" aria-label="Start over" title="Start over">${ICON.reset}</button>`))
    + '</div>';
  document.body.insertBefore(top, document.body.firstChild);
  // never overflow: step down (less padding -> the Shelf tab becomes a small icon with its word under it -> smaller buttons) until the bar fits
  const fit = () => {
    top.classList.remove('uk-t1', 'uk-t2', 'uk-t3');
    const seg = top.querySelector('.uk-seg'), acts = top.querySelector('.uk-acts');
    const fits = () => seg.offsetWidth + acts.offsetWidth + 8 <= top.clientWidth;
    for (const c of ['uk-t1', 'uk-t2', 'uk-t3']) { if (fits()) return; top.classList.add(c); }
  };
  fit(); addEventListener('resize', fit); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  if (play) {
    // 12-11 17:05 she: the toy picker goes to the bottom, in place of the Tap / Rub / Split / Turn bar, and shows each toy as it really looks
    const nav = document.createElement('nav'); nav.className = 'uk-pick'; nav.setAttribute('aria-label', 'Toys');
    nav.innerHTML = TOYS.map(t => `<a href="./${t.page}.html" aria-label="${t.name}"${t.page === PAGE ? ' class="on" aria-current="page"' : ''}><i><img src="./assets/toys/thumb_${t.thumb}.png?v=1743" alt="" draggable="false"></i><span>${t.name}</span></a>`).join('');
    nav.addEventListener('click', e => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); if (a.classList.contains('on')) return; go(a.getAttribute('href')); });
    document.body.appendChild(nav);
    // 12-11 17:34 direction C: a hanging cream card says which toy and what to do (it replaces the floating goal line)
    const card = document.createElement('div'); card.className = 'uk-card'; card.setAttribute('aria-live', 'polite');
    card.innerHTML = `<div class="ttl"><h3>${TOY.name}</h3></div><hr><p>${TOY.goal}</p>`;
    document.body.appendChild(card);
  }
}
mountTopBar();

// where the toy sits on screen: stage.js tells us (the centre of the free band it frames the toy in)
let toyPoint = () => [innerWidth / 2, innerHeight / 2];
/* 12-11 17:20 she picked DM Sans (font audition #6). One loader for the whole app.
   AURA-FONT: the Aura build replaces this block, Slices have no network */
/* AURA: fonts come from the page's own @font-face (assets/fonts) */
/* /AURA-FONT */

export function setToyPoint(f) { toyPoint = f; }

// ---------- the how-to bar, its "?", the goal line and the ghost hand (Play pages) ----------
const NOOP = { touched() {}, done() {}, reset() {}, soft() {}, broken() {}, phase() {}, demo() {} };
let coachMade = null;
export function playCoach(opt = {}) {
  if (!TOY) return NOOP;
  if (coachMade) return coachMade;
  const body = document.body;
  const target = opt.target || (() => toyPoint());
  let phase = 'crust', foldT = null, pillT = null, touched = false, goalOn = false;

  const bar = document.createElement('div'); bar.className = 'uk-bar'; bar.id = 'ukBar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'How to play');
  bar.innerHTML = TOY.items.map(([k, word, how, ph]) => `<button class="uk-g${ph ? ' uk-p-' + ph : ''}" data-g="${k}" aria-label="${word}. ${how}">${GLYPH[KIND[k]]}<b>${word}</b><i class="uk-ok">${ICON.check}</i></button>`).join('');
  const help = document.createElement('button'); help.className = 'uk-help'; help.id = 'ukHelp'; help.setAttribute('aria-label', 'Show me how'); help.title = 'Show me how'; help.textContent = '?';
  const pill = document.createElement('div'); pill.className = 'uk-pill'; pill.id = 'ukPill'; pill.setAttribute('aria-live', 'polite');
  const goalEl = document.createElement('div'); goalEl.className = 'uk-goal'; goalEl.setAttribute('aria-live', 'polite');
  body.append(pill, goalEl, bar, help);
  { const acts = document.querySelector('.uk-acts'); if (acts) { acts.prepend(help); help.classList.add('uk-ib'); } }   // 12-11 16:49 she: the ? goes to the top right
  const hands = [false, true].map(m => { const h = document.createElement('div'); h.className = 'uk-hand'; h.innerHTML = HAND; h.mirror = m; body.appendChild(h); return h; });

  const items = () => [...bar.querySelectorAll('.uk-g')].filter(b => !b.classList.contains(phase === 'soft' ? 'uk-p-crust' : 'uk-p-soft'));
  const how = k => (TOY.items.find(i => i[0] === k) || [])[2] || '';
  const cardP = document.querySelector('.uk-card p');   // 12-11 17:39 she: no words on the product. The "how to" lines go into the hanging card
  function say(text, ms) { clearTimeout(pillT); if (cardP) { cardP.textContent = text; if (ms) pillT = setTimeout(() => { cardP.textContent = TOY.goal; }, ms); return; } pill.textContent = text; pill.classList.add('on'); goalOn = false; if (ms) pillT = setTimeout(() => pill.classList.remove('on'), ms); }
  function goal() { if (cardP) cardP.textContent = TOY.goal; pill.classList.remove('on'); goalOn = false; goalEl.textContent = TOY.goal; goalEl.classList.remove('go'); void goalEl.offsetWidth; goalEl.classList.add('go'); }   // 12-11 16:3x: flickers twice and goes by itself; no box, no staying
  function open() { clearTimeout(foldT); body.classList.remove('uk-folded'); }
  function fold() { clearTimeout(foldT); body.classList.add('uk-folded'); pill.classList.remove('on'); if (cardP && cardP.textContent !== TOY.goal) { clearTimeout(pillT); cardP.textContent = TOY.goal; } }

  // ghost hand: comes in, shows the gesture on the toy (or on the view ball for Turn), leaves
  let anims = [];
  function stopDemo() { for (const a of anims) a.cancel(); anims = []; }
  function run(h, frames, dur) {   // frames: [offset, x, y, scale, opacity, ring]
    const T = (x, y, s) => `translate(${x}px,${y}px) scale(${h.mirror ? -s : s},${s})`;
    anims.push(h.animate(frames.map(([o, x, y, s, op]) => ({ offset: o, transform: T(x, y, s), opacity: op })), { duration: dur, easing: 'ease-in-out' }));
    anims.push(h.querySelector('.uk-ring').animate(frames.map(([o, , , , , r]) => ({ offset: o, opacity: r || 0 })), { duration: dur, easing: 'ease-in-out' }));
  }
  const IN = (x, y, side = 1) => [[0, x + 56 * side, y + 86, 1, 0, 0], [0.2, x, y, 1, 0.95, 0]];
  const OUT = (x, y, side = 1) => [[1, x + 34 * side, y + 56, 1, 0, 0]];
  function demo(kind) {
    stopDemo();
    let [x, y] = target();
    const D = 0.86, A = 0.95;
    if (kind === 'turn') {
      const vb = document.getElementById('viewball'); if (vb) { const r = vb.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
      run(hands[0], [...IN(x, y), [0.3, x, y, D, A, 1], [0.48, x - 24, y, D, A, 1], [0.7, x + 24, y, D, A, 1], [0.82, x, y, D, A, 1], [0.88, x, y, 1, A, 0], ...OUT(x, y)], 2400);
    } else if (kind === 'spread' || kind === 'pinch') {
      const [a, b] = kind === 'spread' ? [14, 62] : [64, 18];
      for (const [h, s] of [[hands[0], 1], [hands[1], -1]]) run(h, [...IN(x + a * s, y, s), [0.32, x + a * s, y, D, A, 1], [0.72, x + b * s, y, D, A, 1], [0.8, x + b * s, y, 1, A, 0], ...OUT(x + b * s, y, s)], 2300);
    } else if (kind === 'rub') {
      run(hands[0], [...IN(x, y), [0.28, x, y, D, A, 1], [0.42, x - 34, y, D, A, 1], [0.56, x + 34, y, D, A, 1], [0.7, x - 34, y, D, A, 1], [0.8, x, y, D, A, 1], [0.86, x, y, 1, A, 0], ...OUT(x, y)], 2400);
    } else if (kind === 'tap') {
      run(hands[0], [...IN(x, y), [0.3, x, y, D, A, 1], [0.38, x, y, 1, A, 0], [0.48, x, y, D, A, 1], [0.56, x, y, 1, A, 0], [0.8, x, y, 1, A, 0], ...OUT(x, y)], 1800);
    } else if (kind === 'pulse') {   // the first visit: a finger pulsing on the toy, about 2 s
      run(hands[0], [...IN(x, y), [0.3, x, y, D, A, 1], [0.4, x, y, 1, A, 0.2], [0.5, x, y, D, A, 1], [0.6, x, y, 1, A, 0.2], [0.7, x, y, D, A, 1], [0.8, x, y, 1, A, 0], ...OUT(x, y)], 2200);
    } else {   // hold / press, and flatten (a longer hold)
      const end = kind === 'flatten' ? 0.84 : 0.78;
      run(hands[0], [...IN(x, y), [0.3, x, y, D, A, 1], [end, x, y, 0.8, A, 1], [end + 0.06, x, y, 1, A, 0], ...OUT(x, y)], kind === 'flatten' ? 2800 : 2000);
    }
  }
  // a touch on the toy (not on the kit) cuts the demo short
  addEventListener('pointerdown', e => { if (!(e.target.closest && e.target.closest('.uk-bar,.uk-help,.uk-top,.uk-toys'))) stopDemo(); }, { capture: true, passive: true });

  bar.addEventListener('click', e => {
    const b = e.target.closest('.uk-g'); if (!b) return; e.stopPropagation();
    const k = b.dataset.g; say(how(k), 3600); demo(KIND[k]);
  });
  help.addEventListener('click', e => {
    e.stopPropagation(); open(); goal(4200);
    const next = items().find(b => !b.classList.contains('done')) || items()[0];
    if (next) demo(KIND[next.dataset.g]);
  });
  // Turn is ticked by the view ball itself (stage.js), not by any drag on the toy
  addEventListener('nie-turn', () => api.done('turn'));

  const api = {
    touched() {
      if (touched) return; touched = true;
      if (goalOn) { clearTimeout(pillT); pillT = setTimeout(() => { if (goalOn) pill.classList.remove('on'); }, 3000); }
    },
    done(g) {
      const b = bar.querySelector('.uk-g[data-g="' + g + '"]'); if (!b || b.classList.contains('done')) return;
      b.classList.add('done');
      if (items().every(x => x.classList.contains('done'))) { clearTimeout(foldT); foldT = setTimeout(fold, 1500); }
    },
    phase(p) { phase = p; body.classList.toggle('uk-phase-soft', p === 'soft'); open(); },
    soft() { api.phase('soft'); },
    broken() { api.phase('soft'); },
    reset() { for (const b of bar.querySelectorAll('.uk-g.done')) b.classList.remove('done'); api.phase('crust'); touched = false; goal(); },
    demo,
  };
  goal();
  let seen = false; try { seen = localStorage.getItem('nie-ui1-seen-' + PAGE) === '1'; localStorage.setItem('nie-ui1-seen-' + PAGE, '1'); } catch (e) {}
  if (!seen) setTimeout(() => { if (!touched) demo('pulse'); }, 700);
  window.__coach = api;
  coachMade = api;
  return api;
}
