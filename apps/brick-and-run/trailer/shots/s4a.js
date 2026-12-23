window.hit = 0;
const v = veh('fancy0');
held.fancy0 = { ...red(1624, ground(1624, 1211) + 0.1, 1213, Math.PI), occupied: false };
stand(1628.4, 1213, 0);
for (const i of [3, 4]) at('fancy' + i, 9000, 0, 9000 + i * 30, 0);
window.go = () => {
  delete held.fancy0;
  pin = null;
  v.pace = 1.5;
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', code: 'KeyE', bubbles: true }));
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'e', code: 'KeyE', bubbles: true }));
  each = () => {
    if (v.driven) {
      v.yaw = Math.PI;
      v.x = 1624 - 64;
      if (v.speed < 26) v.speed += 1.2;
      const z = 64 - v.z;
      if (!window.hit && z < 1207.2) {
        window.hit = 1;
        const r = brickAndRun.rubble,
          W = Array(9).fill(47);
        for (const x of [1620, 1622, 1624, 1626, 1628])
          for (const y of [5, 7.5, 10]) {
            const a = S(x, 1201);
            r.burst({ x: a[0], y, z: a[1] }, W, { x: (x - 1624) * 1.6, z: 11 }, 0.55);
          }
      }
    }
  };
  PACE = () => {
    const z = 64 - v.z;
    return z > 1207 ? 1 : z > 1196 ? 0.45 : 0.7;
  };
  SHOT = () => {
    const h = [1624, 8, 1200];
    shine(front, h, [-0.4, 0.7, -1], 1.7, '#ffd0b0');
    return wc([1619.5, 6.3, 1181], [1624.5, 9.6, 1202], 54, -0.06);
  };
};
