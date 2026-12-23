CLEAR = [1450, 1160, 45];
stand(1440, 1150);
const R = 17,
  cx = 1447,
  cz = 1151; // round a corner, tail out
const A = (t) => -0.2 + t * 1.25;
held.fancy0 = (t) => {
  const a = A(t);
  const x = cx + R * Math.cos(a),
    z = cz + R * Math.sin(a);
  const dx = -Math.sin(a),
    dz = Math.cos(a);
  return red(x, 4.85, z, yawTo(dx, dz) - 0.62, {
    steer: -1,
    slide: 0.62,
    roll: 0.07,
    wheelTurn: -t * 30,
    speed: 26,
  });
};
window.go = () => {
  let last = 0;
  const V3 = brickAndRunScene.scene.position.constructor,
    C = [...'ab'].map((_, i) =>
      brickAndRunScene.scene.fog.color.clone().set(['#ffd9e8', '#ff9fce'][i]),
    );
  each = (t) => {
    while (last < t) {
      last += 0.012;
      const f = held.fancy0(last),
        b = [f.x + Math.sin(f.yaw) * 4, f.z + Math.cos(f.yaw) * 4],
        s = Math.random() < 0.5 ? -1 : 1;
      brickAndRun.fireworks.add(
        C[Math.random() < 0.4 ? 1 : 0],
        new V3(b[0] + Math.cos(f.yaw) * 2.6 * s, 5.4, b[1] - Math.sin(f.yaw) * 2.6 * s),
        new V3(Math.random() * 4 - 2, 1.5 + Math.random() * 2, Math.random() * 4 - 2),
        0.7 + Math.random() * 0.9,
        0.7 + Math.random() * 0.6,
      );
    }
  };
};
SHOT = (t) => {
  const a = A(t),
    x = cx + R * Math.cos(a),
    z = cz + R * Math.sin(a);
  shine(front, [x, 5, z], [-0.3, 0.7, 0.6], 1.7, '#ffc9a8');
  return wc([1444, 6.3, 1176], [mix(x, 1452, 0.35), 8, mix(z, 1165, 0.35)], 50, 0.1);
};
