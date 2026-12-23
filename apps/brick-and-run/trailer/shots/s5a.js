CLEAR = [1520, 1166, 130];
stand(1525, 1140);
const y = 4.85,
  Y = yawTo(1, 0);
const X = (t) => 1470 + t * 27;
held.fancy0 = (t) =>
  red(X(t) + 10, y, 1167 + Math.sin(t * 3) * 1.2, Y + Math.cos(t * 3) * -0.12, {
    wheelTurn: -t * 30,
    speed: 27,
    roll: Math.cos(t * 3) * 0.05,
  });
[
  [0, -5, 5, 1.1],
  [1, -8, -5.4, 2],
  [2, -20, 3, 0.4],
  [3, -23, -3.4, 3],
].forEach(
  ([i, dx, dz, p]) =>
    (held['separator' + i] = (t) => {
      const a = S(X(t) + dx + t * 1.6, 1167 + dz + Math.sin(t * 2.4 + p) * 0.6);
      return {
        x: a[0],
        y,
        z: a[1],
        yaw: Y - Math.cos(t * 2.4 + p) * 0.1,
        roll: Math.cos(t * 2.4 + p) * 0.05,
        settled: true,
        occupied: true,
        siren: true,
        wheelTurn: -t * 30,
        speed: 27,
      };
    }),
);
SHOT = (t) => {
  const c = X(t) + 34;
  shine(front, [c - 15, 6, 1167], [1, 0.6, 0.2], 1.6, '#ffc9a8');
  return wc(
    [c, 11.5 + Math.sin(t * 41) * 0.05, 1167.5 + Math.sin(t * 33) * 0.05],
    [c - 30, 7.2, 1167],
    38,
    0.05,
  );
};
