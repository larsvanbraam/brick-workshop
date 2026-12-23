/*
 * Runs in the page before the game does: takes over its clock. `live()` lets time run, `tick(seconds)` moves it on
 * by hand and draws once, however long that takes, so every frame of a shot is a whole one.
 */
navigator.getGamepads = () => [];
window.WebSocket = class extends EventTarget {
  send() {}
  close() {}
};
const real = performance.now.bind(performance),
  R = requestAnimationFrame.bind(window),
  D = Date.now.bind(Date);
let base = 0,
  held = null,
  q = [],
  id = 1e6;
const d0 = D() - real();
const now = () => held ?? real() + base;
performance.now = now;
Date.now = () => Math.round(now() + d0);
window.requestAnimationFrame = (f) => {
  if (held === null)
    return R(() => {
      if (held === null) f(now());
      else q.push([0, f]);
    });
  q.push([++id, f]);
  return id;
};
const C = cancelAnimationFrame.bind(window);
window.cancelAnimationFrame = (i) => {
  if (i > 1e6) q = q.filter(([k]) => k !== i);
  else C(i);
};
window.live = () => {
  if (held === null) return;
  base = held - real();
  held = null;
  q.splice(0).forEach(([, f]) => requestAnimationFrame(f));
};
window.still = () => {
  held ??= now();
};
window.tick = (dt) => {
  still();
  held += dt * 1000;
  const t = held;
  q.splice(0).forEach(([, f]) => f(t));
};
