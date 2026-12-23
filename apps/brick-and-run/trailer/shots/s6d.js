const { VAULTS } = await import('/src/world/places/safes.ts');
const s = VAULTS[0];
stand(s.x + 4, s.z + 13, 0);
CLEAR = [s.x, s.z, 30];
LIT = { fill: ['#ffb0dc', '#5a3a90', 1.1], env: 0.35 };
window.go = () => {
  window.n = 0;
  const a = S(s.x, s.z + 3);
  each = (t) => {
    if (t > 0.08 && !n) {
      n = 1;
      brickAndRun.fireworks.explode({ x: a[0], y: 4.8, z: a[1] });
      brickAndRun.blasts.push({
        hazard: { x: a[0], y: 6, z: a[1], radius: 11, velocityX: 0, velocityZ: 0 },
        until: performance.now() + 200,
      });
      for (let i = 0; i < 5; i++)
        brickAndRun.rubble.burst(
          { x: a[0] + i - 2, y: 6, z: a[1] },
          [14, 2, 14, 10, 14, 2, 71, 14],
          { x: (i - 2) * 3, z: -12 },
          0.7,
        );
    }
  };
  PACE = () => 0.55;
  SHOT = (t) => {
    shine(front, [s.x, 8, s.z], [-0.5, 0.6, 1], 1.5, '#ffd9b0');
    return wc(
      mix([s.x - 3, 6.6, s.z + 13], [s.x - 2.4, 6.9, s.z + 11.5], t / 0.5),
      [s.x, 8.2, s.z],
      50,
      0.05,
    );
  };
};
