
/* 12-11 15:4x she rotated the unfolded Duo from sideways to upright and the page stayed sideways-wide: the right side cut off, a blank band at the bottom.
   iPhone browsers report the new size late after a turn, and can keep the old zoom. After every turn: re-apply the viewport tag, then re-measure a few times. */
(function () {
  const m = document.querySelector('meta[name=viewport]'), base = m && m.content;
  const again = () => { if (m) { m.content = base + ',x=1'; m.content = base; } window.scrollTo(0, 0); [60, 250, 600, 1200].forEach(t => setTimeout(() => dispatchEvent(new Event('resize')), t)); };
  addEventListener('orientationchange', again);
  if (window.screen && screen.orientation) screen.orientation.addEventListener('change', again);
  let lw = innerWidth; if (window.visualViewport) visualViewport.addEventListener('resize', () => { if (Math.abs(innerWidth - lw) > 40) { lw = innerWidth; again(); } });
})();
