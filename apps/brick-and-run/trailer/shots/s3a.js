for (const i of [1, 2]) at('fancy' + i, 9000, 0, 9000 + i * 30, 0);
stand(1624.5, 1210.5, yawTo(-6, 7));
brickAndRun.wield('fists');
held.fancy0 = { ...red(1632, ground(1632, 1211) + 0.1, 1211, Math.PI), occupied: false };
LIT = { fill: ['#ffb0dc', '#5a3a90', 1.25], env: 0.35 };
window.go = () => {
  SHOT = (t) => {
    const h = [1624.5, 8, 1210.5];
    shine(front, h, [-1, 0.6, 0.5], 1.5, '#ffd9b0');
    shine(rim, h, [1, 0.4, -0.8], 3);
    ARM = mix(0.1, 1.5, ease((t - 0.35) / 0.4));
    return wc(
      mix([1618.6, 7.6, 1217.6], [1619.2, 7.9, 1216.9], t / 1.1),
      [1626.8, 8.2, 1208.4],
      46,
    );
  };
};
