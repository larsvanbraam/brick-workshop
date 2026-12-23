stand(1470, 1150);
CLEAR = [1455, 1160, 50];
const a = S(1462, 1166);
held.starter = { x: a[0], y: 4.9, z: a[1], yaw: yawTo(-1, 0.35), speed: 0, settled: true };
window.go = () => {
  window.n = 0;
  each = (t) => {
    if (t > 0.1 && !n) {
      n = 1;
      delete held.starter;
      const v = veh('starter');
      for (let i = 0; i < 4; i++)
        brickAndRun.bump('starter', 30, { x: v.x + 1, z: v.z + (i - 1.5) });
    }
  };
  PACE = (t) => (t < 0.1 ? 1 : 0.45);
  SHOT = (t) => {
    const h = [1460, 6, 1166];
    shine(front, h, [-1, 0.6, 0.4], 1.9, '#ffd9b0');
    return wc(mix([1446, 6, 1168], [1447.5, 6.3, 1168], t / 1.2), [1461, 9.5, 1166], 46, -0.05);
  };
};
