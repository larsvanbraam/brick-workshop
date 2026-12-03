/** The view out of the window: a deep blue night, stars, a moon and a city's lit windows. */
export function drawNightSky(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')!;
  const { width, height } = canvas;
  const sky = context.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#050a1c');
  sky.addColorStop(0.7, '#14244a');
  sky.addColorStop(1, '#2b3d6b');
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);
  // Stars, placed by a fixed sequence so the sky is the same on every visit.
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  context.fillStyle = '#ffffff';
  for (let star = 0; star < 60; star++) {
    context.globalAlpha = 0.4 + random() * 0.6;
    context.fillRect(random() * width, random() * height * 0.6, 1.5, 1.5);
  }
  context.globalAlpha = 1;
  // The moon.
  context.fillStyle = '#fff6d8';
  context.shadowColor = '#fff6d8';
  context.shadowBlur = 18;
  context.beginPath();
  context.arc(width * 0.72, height * 0.24, height * 0.08, 0, Math.PI * 2);
  context.fill();
  context.shadowBlur = 0;
  // A skyline with a few windows still lit: someone else is coding late too.
  context.fillStyle = '#070b16';
  let x = 0;
  while (x < width) {
    const w = width * (0.06 + random() * 0.1);
    const h = height * (0.15 + random() * 0.3);
    context.fillRect(x, height - h, w, h);
    context.fillStyle = '#ffcf6e';
    for (let wy = height - h + 6; wy < height - 4; wy += 9)
      for (let wx = x + 3; wx < x + w - 4; wx += 7)
        if (random() < 0.18) context.fillRect(wx, wy, 3, 4);
    context.fillStyle = '#070b16';
    x += w + 1;
  }
}
