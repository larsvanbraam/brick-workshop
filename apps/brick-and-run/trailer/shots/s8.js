stand(196, 1215);
CLEAR = [166, 1230, 70];
held.fancy0 = (t) => {
  const k = t - 0.32,
    z = 1257 - t * 30,
    up = k < 0 ? -k * 16 + k * k * -6 : Math.abs(Math.sin(k * 9)) * Math.exp(-k * 6) * 1.6;
  return red(
    166 - Math.max(0, k) * 2,
    ground(166, z) + 0.15 + Math.max(0, up),
    z,
    yawTo(-0.12 * ease(k * 3), -1),
    {
      pitch: k < 0 ? -0.2 : -0.12 * Math.exp(-k * 8),
      roll: k < 0 ? 0.08 : 0,
      wheelTurn: t * 30,
      speed: 30,
      grounded: k > 0,
    },
  );
};
window.go = () => {
  let hit = 0;
  for (const i of [0, 1]) {
    const v = veh('fancy0');
    brickAndRun.bump('fancy0', 19, { x: v.x + 3, z: v.z + (i - 1) * 2 });
  }
  each = (t) => {
    if (!hit && t > 0.32) {
      hit = 1;
      for (let i = 0; i < 8; i++) {
        const f = held.fancy0(t);
        brickAndRun.rubble.burst(
          { x: f.x + (i % 2 ? 3 : -3), y: f.y, z: f.z + (i >> 1) * 2 - 3 },
          [19, 28, 19, 2, 19],
          { x: i % 2 ? 6 : -6, z: 6 },
          0.5,
        );
      }
    }
  };
};
SHOT = (t) => {
  const f = held.fancy0(t),
    h = [166, 6, 64 - f.z];
  shine(front, h, [0.6, 0.5, -1], 1.9, '#ffd9b0');
  const s = t > 0.32 ? Math.sin(t * 90) * 0.25 * Math.exp(-(t - 0.32) * 9) : 0;
  return wc([179.5, 6.4 + s, 1225], [161.5, 9.4 + s, mix(1248, 64 - f.z, 0.35)], 56, -0.08);
};
