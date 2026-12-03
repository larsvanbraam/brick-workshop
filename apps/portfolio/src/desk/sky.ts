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

/**
 * Whether the sky has anything moving in it, so it is drawn every frame. Clouds drift and birds
 * or a plane pass in any weather, so it always does; the window still draws only a small canvas.
 */
export function moves(_outside: Outside) {
  return true;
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
  // The city's glow on the horizon after dark, stronger under cloud, which throws it back.
  if (night || phase === 'dusk') {
    const glow = context.createLinearGradient(0, height * 0.45, 0, height);
    const strength = (night ? 0.28 : 0.15) + grey * 0.3;
    glow.addColorStop(0, 'rgba(255, 150, 70, 0)');
    glow.addColorStop(1, `rgba(255, 150, 70, ${strength})`);
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);
  }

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

  // Clouds, drifting with the wind, lit by the time of day: a darker body, a lighter top (or,
  // at night, an underside the city lights up).
  const clouds =
    sky === 'clear' ? 1 : sky === 'cloudy' ? 4 : sky === 'fog' ? 0 : sky === 'storm' ? 9 : 7;
  const lit = night
    ? mix('#3a3e56', '#000000', grey * 0.3)
    : mix(phase === 'day' ? '#ffffff' : '#ffd3b0', '#6d7480', grey * 0.8);
  const shade = night
    ? mix('#1d2236', '#000000', grey * 0.3)
    : mix(phase === 'day' ? '#d9e2ee' : '#c79a8a', '#4d535c', grey * 0.8);
  const cloudRandom = sequence(31);
  for (let cloud = 0; cloud < clouds; cloud++) {
    const size = height * (0.07 + cloudRandom() * 0.08) * (grey > 0.5 ? 1.5 : 1);
    const speed = 6 + cloudRandom() * 8 + (sky === 'storm' ? 12 : 0);
    const span = width + size * 5;
    const x = ((cloudRandom() * span + time * speed) % span) - size * 2.5;
    const y = height * (0.06 + cloudRandom() * 0.38);
    puff(context, x, y + size * 0.12, size, shade);
    puff(context, x - size * 0.05, y - size * 0.06, size * 0.92, lit);
  }

  // Something crosses now and then: a plane's blinking lights at night, birds by day.
  passersBy(context, outside, time);

  // The skyline, its windows lit as it gets dark; snow on its roofs when it snows. The Dom
  // tower stands over it, Utrecht's own.
  const city = CITY[phase];
  const body = mix(city.body, greyTone, grey * 0.4);
  domTower(context, width * 0.3, height, height * 0.62, body, night || phase === 'dusk');
  let x = 0;
  while (x < width) {
    const w = width * (0.06 + random() * 0.1);
    const h = height * (0.15 + random() * 0.3);
    context.fillStyle = body;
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

/**
 * The Dom tower: a square brick shaft in two stages, then the open octagonal lantern and its
 * spire, in silhouette; after dark its lantern is lit, as it is.
 */
function domTower(
  context: CanvasRenderingContext2D,
  middle: number,
  ground: number,
  tall: number,
  color: string,
  lit: boolean,
) {
  const unit = tall / 10;
  context.fillStyle = color;
  // The shaft, narrowing at each stage.
  context.fillRect(middle - unit * 1.1, ground - unit * 5.2, unit * 2.2, unit * 5.2);
  context.fillRect(middle - unit * 0.9, ground - unit * 6.8, unit * 1.8, unit * 1.6);
  // The lantern: narrower again, with tall openings.
  context.fillRect(middle - unit * 0.6, ground - unit * 8.6, unit * 1.2, unit * 1.8);
  // The spire.
  context.beginPath();
  context.moveTo(middle - unit * 0.45, ground - unit * 8.6);
  context.lineTo(middle, ground - tall);
  context.lineTo(middle + unit * 0.45, ground - unit * 8.6);
  context.fill();
  // Pinnacles at the stages' corners.
  for (const [dx, top] of [
    [-1.1, 5.2],
    [1.1, 5.2],
    [-0.9, 6.8],
    [0.9, 6.8],
  ]) {
    context.beginPath();
    context.moveTo(middle + dx * unit - unit * 0.12, ground - top * unit);
    context.lineTo(middle + dx * unit, ground - (top + 0.5) * unit);
    context.lineTo(middle + dx * unit + unit * 0.12, ground - top * unit);
    context.fill();
  }
  // The openings: dark by day, warm at night.
  context.fillStyle = lit ? 'rgba(255, 200, 110, 0.9)' : 'rgba(0, 0, 0, 0.25)';
  for (const dx of [-0.3, 0.15])
    context.fillRect(middle + dx * unit, ground - unit * 8.3, unit * 0.15, unit * 1.2);
  for (const dx of [-0.55, -0.15, 0.25, 0.6])
    context.fillRect(middle + dx * unit - unit * 0.1, ground - unit * 6.5, unit * 0.15, unit * 1.1);
}

/** A plane by night, birds by day: each crossing the window every so often. */
function passersBy(context: CanvasRenderingContext2D, outside: Outside, time: number) {
  const { width, height } = context.canvas;
  const night = outside.phase === 'night' || outside.phase === 'dusk';
  const every = night ? 40 : 28;
  const crossing = 14;
  const since = time % every;
  if (since > crossing || outside.sky === 'fog') return;
  const along = since / crossing;
  if (night) {
    // A plane, high and slow: a red light blinking, a white one steady.
    const x = width * (1.1 - 1.2 * along);
    const y = height * (0.18 + 0.06 * along);
    context.fillStyle = 'rgba(255, 255, 255, 0.85)';
    context.fillRect(x, y, 1.5, 1.5);
    if (Math.floor(time * 1.4) % 2 === 0) {
      context.fillStyle = '#ff4a3a';
      context.fillRect(x + 3, y + 1, 2, 2);
    }
    return;
  }
  // Three birds in a loose line, wings beating.
  context.strokeStyle = 'rgba(30, 34, 44, 0.75)';
  context.lineWidth = 1.2;
  for (let bird = 0; bird < 3; bird++) {
    const x = width * (-0.1 + 1.2 * along) - bird * 10;
    const y = height * 0.32 + bird * 5 + Math.sin(time * 2 + bird) * 2;
    const flap = Math.sin(time * 12 + bird * 2) * 2.5;
    context.beginPath();
    context.moveTo(x - 4, y - flap);
    context.lineTo(x, y);
    context.lineTo(x + 4, y - flap);
    context.stroke();
  }
}

/** The glass itself: a faint glint across it, and drops on it when it rains. */
export function drawGlass(context: CanvasRenderingContext2D, outside: Outside, time: number) {
  const { width, height } = context.canvas;
  const glint = context.createLinearGradient(0, 0, width, height);
  glint.addColorStop(0.2, 'rgba(255, 255, 255, 0)');
  glint.addColorStop(0.32, 'rgba(255, 255, 255, 0.09)');
  glint.addColorStop(0.38, 'rgba(255, 255, 255, 0)');
  glint.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
  glint.addColorStop(0.6, 'rgba(255, 255, 255, 0.05)');
  glint.addColorStop(0.64, 'rgba(255, 255, 255, 0)');
  context.fillStyle = glint;
  context.fillRect(0, 0, width, height);
  if (outside.sky !== 'rain' && outside.sky !== 'storm' && outside.sky !== 'drizzle') return;
  // Drops on the pane, some running down.
  const drops = sequence(211);
  context.fillStyle = 'rgba(230, 240, 255, 0.35)';
  for (let drop = 0; drop < 40; drop++) {
    const x = drops() * width;
    const runs = drops() < 0.3;
    const speed = 6 + drops() * 10;
    const y = runs ? (drops() * height + time * speed) % height : drops() * height;
    const size = 1 + drops() * 1.8;
    context.beginPath();
    context.arc(x, y, size, 0, Math.PI * 2);
    context.fill();
    if (runs) context.fillRect(x - 0.4, y - size * 5, 0.8, size * 5);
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
