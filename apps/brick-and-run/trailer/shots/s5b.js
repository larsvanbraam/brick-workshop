CLEAR = [1540, 1166, 60];
stand(1540, 1172);
const y = 4.85,
  Y = yawTo(1, 0),
  X = (t) => 1500 + t * 27;
held.fancy0 = (t) => red(X(t), y, 1165, Y, { wheelTurn: -t * 30, speed: 27 });
[
  [0, -15, 2.5, 1.1],
  [1, -19, -4.4, 2],
  [2, -30, 0, 0.4],
].forEach(
  ([i, dx, dz, p]) =>
    (held['separator' + i] = (t) => {
      const a = S(X(t) + dx + t * 2, 1165 + dz + Math.sin(t * 2.4 + p) * 0.8);
      return {
        x: a[0],
        y,
        z: a[1],
        yaw: Y,
        settled: true,
        occupied: true,
        siren: true,
        wheelTurn: -t * 30,
        speed: 27,
      };
    }),
);
held.skyhook = (t) => {
  const a = S(X(t) - 13, 1166 + Math.sin(t * 2));
  return {
    x: a[0],
    y: 17.5 + Math.sin(t * 3) * 0.5,
    z: a[1],
    yaw: Y + 0.18,
    pitch: -0.2,
    roll: 0.1 * Math.sin(t * 2 + 1),
    engine: 1,
    driven: false,
    grounded: false,
    settled: true,
    occupied: true,
  };
};
SHOT = (t) => {
  const c = X(t);
  shine(front, [c, 6, 1165], [0.8, 0.4, 0.5], 1.7, '#ffc9a8');
  return wc([c + 19, 5.6 + Math.sin(t * 37) * 0.05, 1170.2], [c - 8, 12.6, 1165], 58, -0.07);
};
