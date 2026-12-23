window.LOOK = (await import('/src/play/wardrobe/outfits.ts')).outfitById('shark').look;
LOOK = { ...LOOK, torso: 1, arms: 1, hips: 1, legs: 1, headgear: { ...LOOK.headgear, color: 1 } };
stand(158, 1243, yawTo(1, -0.3));
setTimeout(() => brickAndRun.wield('revolver'), 900);
CLEAR = [158, 1243, 40];
window.go = () => {
  window.n = 0;
  const fire = () => {
    for (const t of ['keydown', 'keyup'])
      window.dispatchEvent(new KeyboardEvent(t, { key: 'g', code: 'KeyG', bubbles: true }));
  };
  each = (t) => {
    if (t > 0.05 + n * 0.45 && n < 4) {
      n++;
      fire();
    }
  };
  SHOT = (t) => {
    const h = [158, 8, 1243];
    shine(front, h, [1, 0.5, 0.6], 1.9, '#ffe0c8');
    shine(rim, h, [-0.6, 0.5, -1], 3);
    return wc(
      mix([163.2, 6.7, 1243.4], [162.6, 6.9, 1243.1], t / 2.2),
      [157.5, 8.9, 1242.9],
      56,
      0.05,
    );
  };
};
