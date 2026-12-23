stand(200, 1328); // the ramp goes up toward low z at x 172
window.fly = (t) => {
  const v = 26,
    z0 = 1356,
    y0 = 17.5;
  return { z: z0 - v * t, y: y0 + 15 * t - 15 * t * t, p: 0.32 - 0.52 * t };
};
held.fancy0 = (t) => {
  const f = fly(t);
  return red(172, f.y, f.z, yawTo(0, -1), {
    pitch: f.p,
    roll: t * 0.12,
    grounded: false,
    wheelTurn: t * 26,
    speed: 26,
  });
};
PACE = () => 0.42;
SHOT = (t) => {
  const f = fly(t),
    d = 30;
  const e = [172 + 0.912 * d, 19.4, mix(1346 - 0.41 * d, 1336 - 0.41 * d, t / 0.95)];
  shine(front, [172, f.y, f.z], [1, 0.35, -0.3], 1.5, '#ffd0b0');
  return wc(e, [e[0] - 91, e[1] + 10.5, e[2] + 41], 44);
};
window.go = () => {
  let n = 0;
  each = (t) => {
    if (n < 2 && t > 0.34 + n * 0.2) {
      n++;
      const v = veh('fancy0');
      brickAndRun.bump('fancy0', 19, { x: v.x + 3, z: v.z + (n - 2) * 2 });
    }
  };
};
