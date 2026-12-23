stand(1222, 1540, 0, 0);
CLEAR = [1170, 1570, 60];
const Y = yawTo(1, -0.35);
held.speedboat2 = (t) => {
  const a = S(1166 + t * 17, 1571 - t * 6);
  return {
    kind: 'speedboat',
    x: a[0],
    y: 3.9 + Math.abs(Math.sin(t * 6)) * 0.5,
    z: a[1],
    yaw: Y,
    pitch: 0.12 + Math.sin(t * 6) * 0.07,
    roll: -0.1,
    speed: 26,
    settled: true,
    occupied: true,
    occupant: HERO,
    paint: 4,
    velocityX: 20,
    velocityZ: 6,
    grounded: true,
  };
};
SHOT = (t) => {
  const h = [1175, 6, 1568];
  shine(front, h, [1, 0.6, 0.4], 1.8, '#ffd9b0');
  return wc([1192 + t * 9, 5.6, 1556 - t * 4], [1160 + t * 8, 12.5, 1576 - t * 2], 50, 0.06);
};
