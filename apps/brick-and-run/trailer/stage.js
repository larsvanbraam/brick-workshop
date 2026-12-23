/*
 * Runs in the page once the game does: what shots are made with. A shot sets
 *   SHOT   the camera, at a time into the shot: [from, to, degrees, roll] in scene units; `wc` makes it from world studs
 *   held   vehicles by ID, each with a pose or a function of time that gives one
 *   each   anything else to do every frame, PACE how fast time goes by (1 is real), LIT its light
 *   pin    where the player stands, which is what the world is drawn round; see `stand`
 *   CLEAR  [x, z, reach] in which parked cars and traffic are out of the way
 *   go     called when the world is there and the film starts to run
 */
const s = document.createElement('style');
s.textContent = 'body *{visibility:hidden!important} canvas.film{visibility:visible!important}';
document.head.append(s);
const { scene, gl } = brickAndRunScene;
gl.domElement.classList.add('film');
const { brickamiColumn } = await import('/src/world/map/column.ts');
window.ground = (x, z) => brickamiColumn(7, Math.floor(x), Math.floor(z)).height * 1.2;
window.S = (x, z) => [x - 64, 64 - z];
window.veh = (id) => brickAndRun.vehicles.find((v) => v.id === id);
Object.assign(window, {
  pin: null,
  SHOT: null,
  each: null,
  HEAT: 0,
  LIT: null,
  held: {},
  ARM: undefined,
  T: 0,
});
window.at = (id, x, y, z, yaw, more = {}) => {
  held[id] = {
    x,
    y,
    z,
    yaw,
    speed: 0,
    settled: true,
    velocityX: 0,
    velocityY: 0,
    velocityZ: 0,
    ...more,
  };
};
{
  const k = brickAndRun.probe.current;
  let v = k.arm;
  Object.defineProperty(k, 'arm', {
    configurable: true,
    get: () => ARM ?? v,
    set: (x) => {
      v = x;
    },
  });
}
window.apply = () => {
  const k = brickAndRun.probe.current,
    P = typeof pin === 'function' ? pin(T) : pin;
  if (P) {
    Object.assign(k.walker, { x: P[0], y: P[1], z: P[2], velocityY: 0 });
    if (P[3] !== undefined) k.look.yaw = P[3];
    if (P[4] !== undefined) k.look.pitch = P[4];
  }
  brickAndRun.live.current.heat.points = HEAT;
  brickAndRun.live.current.health.left = 1;
  for (const [id, h] of Object.entries(held)) {
    const v = veh(id);
    if (!v) continue;
    v.pilot = undefined;
    Object.assign(v, typeof h === 'function' ? h(T, v) : h);
  }
  if (window.CLEAR) {
    const [cx, cz, cr] = CLEAR,
      q = S(cx, cz);
    for (const v of brickAndRun.vehicles)
      if (!(v.id in held) && !v.driven && !v.rail && Math.hypot(v.x - q[0], v.z - q[1]) < cr) {
        v.x += 9000;
        v.settled = false;
      }
  }
  window.each?.(T);
};
setInterval(() => {
  if (!window.stepping) apply();
}, 8);
const r = gl.render.bind(gl);
const light = () => {
  const L = LIT ?? {};
  if (L.exp) gl.toneMappingExposure = L.exp;
  if (!LIT) return;
  let key, fill;
  scene.traverse((o) => {
    if (o.isDirectionalLight && o.castShadow) key = o;
    if (o.isHemisphereLight) fill = o;
  });
  if (L.key) {
    key.color.set(L.key[0]);
    key.intensity = L.key[1];
    if (L.key[2]) {
      const t = key.target.position,
        d = L.key[2],
        n = Math.hypot(...d);
      key.position.set(t.x + (d[0] / n) * 150, t.y + (d[1] / n) * 150, t.z + (d[2] / n) * 150);
      key.updateMatrixWorld(true);
    }
    gl.shadowMap.needsUpdate = true;
  }
  if (L.fill) {
    fill.color.set(L.fill[0]);
    fill.groundColor.set(L.fill[1]);
    fill.intensity = L.fill[2];
  }
  if (L.env !== undefined) scene.environmentIntensity = L.env;
};
gl.render = (s, c) => {
  if (s === scene && c?.isPerspectiveCamera) {
    if (SHOT) {
      const [f, t, fov, roll] = typeof SHOT === 'function' ? SHOT(T) : SHOT;
      c.position.set(...f);
      c.up.set(0, 1, 0);
      c.lookAt(...t);
      if (roll) c.rotateZ(roll);
      c.fov = fov;
      c.updateProjectionMatrix();
      c.updateMatrixWorld(true);
      s.traverse((o) => {
        if (o.renderOrder === -10 || o.renderOrder === -9) {
          o.position.copy(c.position);
          o.updateMatrixWorld(true);
        }
      });
    }
    light();
  }
  return r(s, c);
};
const cv = new OffscreenCanvas(1920, 1080),
  x = cv.getContext('2d');
x.imageSmoothingQuality = 'high';
window.grab = async () => {
  x.drawImage(gl.domElement, 0, 0, 1920, 1080);
  const bl = await cv.convertToBlob({ type: 'image/jpeg', quality: 0.96 });
  const a = new Uint8Array(await bl.arrayBuffer());
  let o = '';
  for (let i = 0; i < a.length; i += 32768) o += String.fromCharCode(...a.subarray(i, i + 32768));
  return btoa(o);
};
window.frame = (dt) => {
  window.stepping = true;
  T += dt;
  apply();
  tick(dt);
  return grab();
};
window.mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => mix(v, b[i], t)) : a + (b - a) * t);
window.ease = (t) => {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
};
brickAndRun.weather('clear', true);
brickAndRun.clock.paused = true;
brickAndRun.clock.set(0.74);
window.wc = (e, l, f, r) => {
  const a = S(e[0], e[2]),
    b = S(l[0], l[2]);
  return [[a[0], e[1], a[1]], [b[0], l[1], b[1]], f, r ?? 0];
};
window.stand = (x, z, yaw = 0, dy = 0.2) => {
  const a = S(x, z);
  pin = [a[0], ground(x, z) + dy, a[1], yaw, 0];
};

let D;
scene.traverse((o) => {
  if (o.isDirectionalLight) D ??= o.constructor;
});
window.front = new D('#ffd9b0', 0);
window.rim = new D('#ff2fa0', 0);
for (const l of [front, rim]) {
  l.castShadow = false;
  scene.add(l, l.target);
}
// aims a light at a world place from a direction
window.shine = (l, to, dir, level, color) => {
  const a = S(to[0], to[2]);
  l.target.position.set(a[0], to[1], a[1]);
  l.position.set(a[0] + dir[0] * 100, to[1] + dir[1] * 100, a[1] - dir[2] * 100);
  l.intensity = level;
  if (color) l.color.set(color);
  l.target.updateMatrixWorld();
};
window.yawTo = (dx, dz) => Math.atan2(-dx, dz); // a heading in world studs

// The red supercar, somewhere in world studs.
window.red = (x, y, z, yaw, m = {}) => {
  const a = S(x, z);
  return {
    kind: 'supercar',
    x: a[0],
    y,
    z: a[1],
    yaw,
    paint: 4,
    settled: true,
    occupied: true,
    occupant: HERO,
    velocityX: 0,
    velocityY: 0,
    velocityZ: 0,
    ...m,
  };
};
window.reset = async () => {
  window.stepping = false;
  live();
  Object.assign(window, {
    SHOT: null,
    each: null,
    LIT: null,
    PACE: undefined,
    ARM: undefined,
    HEAT: 0,
    T: 0,
    CLEAR: null,
    LOOK: undefined,
  });
  brickAndRun.damage.mend('fancy0');
  brickAndRun.damage.mend('starter');
  for (const id of Object.keys(held)) {
    const v = veh(id);
    if (v) {
      v.settled = false;
      v.occupied = false;
      v.siren = false;
      v.x = 9000;
      v.shed = undefined;
    }
  }
  held = {};
  front.intensity = rim.intensity = 0;
  brickAndRun.arm();
  brickAndRun.wield('fists');
  window.HERO ??= (await import('/src/play/wardrobe/outfits.ts')).outfitById('palms').look;
};
