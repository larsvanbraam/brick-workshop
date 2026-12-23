stand(150, 1246.7, yawTo(1, -0.45));
brickAndRun.wield('stutter');
window.go = () => {
  const k = brickAndRun.probe.current;
  pin = null;
  each = () => {
    k.look.yaw = yawTo(1, -0.45);
    k.look.pitch = 0;
  };
  PACE = () => 0.5;
  const w = k.walker;
  SHOT = (t) => {
    const x = w.x + 64,
      z = 64 - w.z,
      d = 14.5 - 4 * ease(t / 1.3),
      n = 1.0966;
    const h = [x, 8, z];
    shine(front, h, [1, 0.7, 0.4], 1.7, '#ffd9b0');
    shine(rim, h, [-0.6, 0.5, -1], 3);
    return wc(
      [x + d / n, 5.9, z - (d * 0.45) / n],
      [x - 20 / n, 9.2 + 1.2 * ease(t / 1.3), z + 9 / n],
      40,
    );
  };
};
