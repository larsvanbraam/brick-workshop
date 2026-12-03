import type { Outside, Phase, Sky } from './outside.ts';

/**
 * The view out of the window: Utrecht's sky as it is now. A gradient for the time of day, the
 * sun along its arc or the moon and stars, clouds as the weather has them, a skyline whose
 * windows light up as it gets dark, and rain, drizzle or snow falling past. Drawn again every
 * frame while something moves (`moves`), and once otherwise.
 */

/** Top, middle and bottom of the sky, by time of day. */
const GRADIENTS: Record<Phase, [string, string, string]> = {
  night: ['#050a1c', '#14244a', '#2b3d6b'],
  dawn: ['#2a3a6e', '#c27a92', '#ffc58a'],
  day: ['#3a78c9', '#7fb2e6', '#cfe5f7'],
  golden: ['#3c66ad', '#e9a45e', '#ffd58c'],
  dusk: ['#18214d', '#764878', '#df7a5a'],
};

/** How grey the weather turns the sky, 0 to 1. */
const GREY: Record<Sky, number> = {
  clear: 0,
  cloudy: 0.12,
  overcast: 0.55,
  fog: 0.7,
  drizzle: 0.55,
  rain: 0.65,
  snow: 0.5,
  storm: 0.8,
};

/** The skyline's colour and how many of its windows are lit, by time of day. */
const CITY: Record<Phase, { body: string; lit: number }> = {
  night: { body: '#070b16', lit: 0.18 },
  dawn: { body: '#262640', lit: 0.08 },
  day: { body: '#56627a', lit: 0 },
  golden: { body: '#4a3f52', lit: 0.02 },
  dusk: { body: '#1f1a33', lit: 0.12 },
};

/** Whether the sky has anything moving in it, so it is drawn every frame. */
export function moves(outside: Outside) {
  return (
    outside.sky === 'rain' ||
    outside.sky === 'drizzle' ||
    outside.sky === 'snow' ||
    outside.sky === 'storm' ||
    outside.season === 'autumn'
  );
}

function mix(hex: string, toward: string, amount: number) {
  const parse = (value: string) => [1, 3, 5].map((at) => parseInt(value.slice(at, at + 2), 16));
  const [a, b] = [parse(hex), parse(toward)];
  return `rgb(${a.map((channel, index) => Math.round(channel + (b[index] - channel) * amount)).join(',')})`;
}

/** A sequence that starts the same on every draw, so the city and the stars stay put. */
function sequence(seed: number) {
  let state = seed;
  return () => ((state = (state * 16807) % 2147483647) - 1) / 2147483646;
}

/** Draws the sky for a moment outside, `time` seconds in, for what moves. */
export function drawSky(canvas: HTMLCanvasElement, outside: Outside, time = 0) {
  const context = canvas.getContext('2d')!;
  const { width, height } = canvas;
  const { phase, sky } = outside;
  const night = phase === 'night';
  const grey = GREY[sky];
  const greyTone = night ? '#1c2230' : '#8d96a3';

  const gradient = context.createLinearGradient(0, 0, 0, height);
  GRADIENTS[phase].forEach((color, index) =>
    gradient.addColorStop([0, 0.65, 1][index], mix(color, greyTone, grey)),
  );
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);

  const random = sequence(7);
  const clearish = grey < 0.3;
  // Stars, and the moon, on a night the clouds leave open.
  if (night && clearish) {
    context.fillStyle = '#ffffff';
    for (let star = 0; star < 60; star++) {
      context.globalAlpha = (0.4 + random() * 0.6) * (1 - grey * 2);
      context.fillRect(random() * width, random() * height * 0.6, 1.5, 1.5);
    }
    context.globalAlpha = 1;
  }
  if (clearish || sky === 'overcast') {
    if (night)
      disc(context, width * 0.72, height * 0.24, height * 0.08, '#fff6d8', clearish ? 1 : 0.25);
    else {
      // The sun along its arc, low and warm at either end of the day.
      const along = Math.max(0, Math.min(1, outside.sun));
      const x = width * (0.1 + 0.8 * along);
      const y = height * (0.78 - 0.6 * Math.sin(Math.PI * along));
      const low = phase !== 'day';
      disc(context, x, y, height * 0.075, low ? '#ffd07a' : '#fff4c8', clearish ? 1 : 0.3);
    }
  }

  // Clouds, drifting slowly, lit by the time of day.
  const clouds =
    sky === 'clear' ? 0 : sky === 'cloudy' ? 3 : sky === 'fog' ? 0 : sky === 'storm' ? 8 : 6;
  const cloudColor = night
    ? mix('#2a3350', '#000000', grey * 0.5)
    : mix(phase === 'day' ? '#f4f7fb' : '#f0c4a4', '#59606b', grey);
  const cloudRandom = sequence(31);
  for (let cloud = 0; cloud < clouds; cloud++) {
    const size = height * (0.08 + cloudRandom() * 0.1) * (grey > 0.5 ? 1.4 : 1);
    const speed = 3 + cloudRandom() * 4;
    const x = ((cloudRandom() * (width + size * 4) + time * speed) % (width + size * 4)) - size * 2;
    const y = height * (0.08 + cloudRandom() * 0.35);
    puff(context, x, y, size, cloudColor);
  }

  // The skyline, its windows lit as it gets dark; snow on its roofs when it snows.
  const city = CITY[phase];
  let x = 0;
  while (x < width) {
    const w = width * (0.06 + random() * 0.1);
    const h = height * (0.15 + random() * 0.3);
    context.fillStyle = mix(city.body, greyTone, grey * 0.4);
    context.fillRect(x, height - h, w, h);
    context.fillStyle = '#ffcf6e';
    for (let wy = height - h + 6; wy < height - 4; wy += 9)
      for (let wx = x + 3; wx < x + w - 4; wx += 7)
        if (random() < city.lit) context.fillRect(wx, wy, 3, 4);
    if (sky === 'snow') {
      context.fillStyle = '#f4f8ff';
      context.fillRect(x, height - h - 2, w, 3);
    }
    x += w + 1;
  }

  // What falls: rain streaks, fine drizzle or snowflakes, each where its own sequence put it.
  const falling = sequence(97);
  if (sky === 'rain' || sky === 'storm' || sky === 'drizzle') {
    const drizzle = sky === 'drizzle';
    const count = drizzle ? 45 : 90;
    const speed = drizzle ? 140 : 300;
    const length = drizzle ? 4 : 11;
    context.strokeStyle = night ? 'rgba(180, 200, 255, 0.45)' : 'rgba(225, 235, 250, 0.6)';
    context.lineWidth = 1;
    context.beginPath();
    for (let drop = 0; drop < count; drop++) {
      const dx = falling() * (width + 40);
      const dy = (falling() * height + time * speed) % (height + length);
      context.moveTo(dx - dy * 0.12, dy - length);
      context.lineTo(dx - dy * 0.12 - length * 0.12, dy);
    }
    context.stroke();
  }
  if (sky === 'snow') {
    context.fillStyle = 'rgba(255, 255, 255, 0.9)';
    for (let flake = 0; flake < 80; flake++) {
      const size = 1 + falling() * 2;
      const fy = (falling() * height + time * (18 + size * 10)) % height;
      const fx = falling() * width + Math.sin(time * 1.3 + flake) * 5;
      context.fillRect(fx, fy, size, size);
    }
  }
  // Autumn: a few leaves blowing past, unless it pours.
  if (outside.season === 'autumn' && sky !== 'rain' && sky !== 'storm' && sky !== 'snow') {
    const leaves = sequence(53);
    for (let leaf = 0; leaf < 5; leaf++) {
      const speed = 25 + leaves() * 20;
      const lx = ((leaves() * width + time * speed) % (width + 20)) - 10;
      const ly = height * (0.3 + leaves() * 0.5) + Math.sin(time * 2 + leaf) * 8;
      context.save();
      context.translate(lx, ly);
      context.rotate(time * 3 + leaf);
      context.fillStyle = ['#d9822b', '#b5521f', '#e0a43a'][leaf % 3];
      context.fillRect(-3, -1.5, 6, 3);
      context.restore();
    }
  }
  if (sky === 'fog') {
    const fog = context.createLinearGradient(0, 0, 0, height);
    fog.addColorStop(0, 'rgba(200, 206, 214, 0.35)');
    fog.addColorStop(1, 'rgba(210, 215, 222, 0.85)');
    context.fillStyle = fog;
    context.fillRect(0, 0, width, height);
  }
  // A cold winter's glass frosts at the corners.
  if (outside.season === 'winter' && (outside.temperature ?? 10) <= 2) {
    for (const [cx, cy] of [
      [0, 0],
      [width, 0],
      [0, height],
      [width, height],
    ]) {
      const frost = context.createRadialGradient(cx, cy, 0, cx, cy, height * 0.45);
      frost.addColorStop(0, 'rgba(235, 245, 255, 0.55)');
      frost.addColorStop(1, 'rgba(235, 245, 255, 0)');
      context.fillStyle = frost;
      context.fillRect(0, 0, width, height);
    }
  }
}

function disc(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha: number,
) {
  context.save();
  context.globalAlpha = alpha;
  context.fillStyle = color;
  context.shadowColor = color;
  context.shadowBlur = 18;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

/** A cloud: a few overlapping circles on a flat bottom. */
function puff(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
) {
  context.fillStyle = color;
  context.beginPath();
  for (const [dx, dy, r] of [
    [0, 0, 1],
    [0.9, -0.3, 1.2],
    [1.9, 0, 0.9],
    [0.9, 0.25, 1],
  ]) {
    context.moveTo(x + dx * size + r * size, y + dy * size);
    context.arc(x + dx * size, y + dy * size, r * size, 0, Math.PI * 2);
  }
  context.fill();
}
