import type { Paint, Side } from '@brick-workshop/walk/minifig-paint';

/** What is printed on the clothes (see `minifig-paint.ts` for the sheet they are drawn on). */

type Pen = CanvasRenderingContext2D;
export const SKIN = '#f2cd37';

const fill = (pen: Pen, color: string, x = 0, y = 0, w = 100, h = 100) => {
  pen.fillStyle = color;
  pen.fillRect(x, y, w, h);
};
const shape = (pen: Pen, color: string, points: readonly (readonly [number, number])[]) => {
  pen.fillStyle = color;
  pen.beginPath();
  points.forEach(([x, y], i) => pen[i ? 'lineTo' : 'moveTo'](x, y));
  pen.closePath();
  pen.fill();
};
const dot = (pen: Pen, color: string, x: number, y: number, rx: number, ry = rx) => {
  pen.fillStyle = color;
  pen.beginPath();
  pen.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  pen.fill();
};
const line = (
  pen: Pen,
  color: string,
  wide: number,
  points: readonly (readonly [number, number])[],
) => {
  pen.strokeStyle = color;
  pen.lineWidth = wide;
  pen.lineCap = pen.lineJoin = 'round';
  pen.beginPath();
  points.forEach(([x, y], i) => pen[i ? 'lineTo' : 'moveTo'](x, y));
  pen.stroke();
};
/** The same made-up numbers every time. */
const dice = (seed: number) => () => {
  seed = (seed * 16807 + 11) % 2147483647;
  return seed / 2147483647;
};

/** A palm: a bent trunk and a crown of drooping leaves. */
function palm(pen: Pen, color: string, x: number, y: number, size: number, lean = 1) {
  line(pen, color, size * 0.09, [
    [x, y],
    [x + size * 0.06 * lean, y - size * 0.35],
    [x + size * 0.2 * lean, y - size * 0.75],
  ]);
  const [tx, ty] = [x + size * 0.2 * lean, y - size * 0.75];
  for (const [dx, dy] of [
    [-0.5, 0.05],
    [-0.42, -0.24],
    [-0.12, -0.38],
    [0.22, -0.36],
    [0.46, -0.18],
    [0.5, 0.1],
    [0.24, 0.24],
    [-0.28, 0.24],
  ] as const) {
    const [ex, ey] = [tx + dx * size, ty + dy * size];
    pen.fillStyle = color;
    pen.beginPath();
    pen.moveTo(tx, ty);
    pen.quadraticCurveTo(tx + dx * size * 0.6, ty + dy * size - size * 0.16, ex, ey);
    pen.quadraticCurveTo(tx + dx * size * 0.45, ty + dy * size * 0.7 + size * 0.02, tx, ty);
    pen.fill();
  }
}
/** One big leaf, feathered. */
function frond(pen: Pen, color: string, x: number, y: number, size: number, turn: number) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  line(pen, color, size * 0.05, [
    [0, 0],
    [0, -size],
  ]);
  for (let i = 1; i < 8; i++) {
    const up = (-size * i) / 8;
    const wide = size * 0.34 * Math.sin((i / 8) * Math.PI * 0.9 + 0.25);
    for (const side of [-1, 1])
      line(pen, color, size * 0.055, [
        [0, up],
        [side * wide, up - size * 0.13],
      ]);
  }
  pen.restore();
}

const [SEA, DEEP, FOAM] = ['#1fa9bd', '#12496b', '#6fd3dc'] as const;
const leaves = (pen: Pen, seed: number) => {
  const next = dice(seed);
  fill(pen, SEA);
  // Washed a little unevenly.
  for (let i = 0; i < 9; i++) {
    pen.globalAlpha = 0.16;
    dot(pen, FOAM, next() * 100, next() * 100, 10 + next() * 18, 8 + next() * 10);
  }
  pen.globalAlpha = 1;
};
export const PALM_SHIRT: Paint = {
  id: 'palm-shirt',
  draw: (pen, side) => {
    leaves(pen, { front: 3, right: 5, back: 7, left: 9 }[side]);
    if (side === 'front') {
      palm(pen, DEEP, 73, 60, 30);
      palm(pen, DEEP, 22, 38, 25, -1);
      palm(pen, DEEP, 38, 99, 26);
      frond(pen, DEEP, 14, 78, 26, 0.2);
      palm(pen, DEEP, 84, 98, 24, -1);
      // Open at the neck, a collar, and buttons down the front.
      shape(pen, SKIN, [[36, 0], [64, 0], [50, 27]]); // prettier-ignore
      shape(pen, FOAM, [[29, 6], [37, 5], [50, 28], [42, 33]]); // prettier-ignore
      shape(pen, FOAM, [[71, 6], [63, 5], [50, 28], [58, 33]]); // prettier-ignore
      line(pen, '#14808f', 1.2, [[50, 28], [50, 100]]); // prettier-ignore
      for (const y of [40, 55, 70, 85]) dot(pen, '#e9f7f8', 52.5, y, 1.6);
      // What shows of a tattoo.
      for (const x of [43, 47, 51, 55]) line(pen, '#4b5a4a', 1.3, [[x, 5], [x + 1.6, 9]]); // prettier-ignore
    } else if (side === 'back') {
      palm(pen, DEEP, 30, 52, 32);
      palm(pen, DEEP, 72, 72, 34, -1);
      frond(pen, DEEP, 50, 34, 24, -0.4);
      palm(pen, DEEP, 26, 98, 28);
      frond(pen, DEEP, 88, 36, 22, 0.3);
    } else {
      frond(pen, DEEP, 34, 60, 36, -0.2);
      palm(pen, DEEP, 66, 96, 34);
    }
  },
};
/** Bare from the elbow down, and not much of it left to write on. */
export const TATTOOED: Paint = {
  id: 'tattooed',
  draw: (pen, side) => {
    fill(pen, SKIN);
    const next = dice({ front: 21, right: 34, back: 55, left: 89 }[side]);
    const ink = '#3f4d46';
    for (let i = 0; i < 15; i++) {
      const [x, y] = [next() * 100, 46 + next() * 50];
      const kind = i % 4;
      pen.globalAlpha = 0.82;
      if (kind === 0) {
        dot(pen, ink, x, y, 8, 5);
        dot(pen, SKIN, x, y, 4, 2.2);
      } else if (kind === 1) frond(pen, ink, x, y + 8, 20, next() * 6);
      else if (kind === 2)
        line(pen, ink, 3, [[x - 12, y], [x - 4, y - 5], [x + 4, y + 4], [x + 12, y - 2]]); // prettier-ignore
      else shape(pen, ink, [[x, y - 8], [x + 3, y - 2], [x + 9, y], [x + 3, y + 3], [x, y + 9], [x - 3, y + 3], [x - 9, y], [x - 3, y - 2]]); // prettier-ignore
    }
    pen.globalAlpha = 1;
    // The sleeve, with a cuff.
    pen.save();
    pen.beginPath();
    pen.rect(0, 0, 100, 44);
    pen.clip();
    leaves(pen, 13);
    palm(pen, DEEP, 46, 44, 38);
    pen.restore();
    fill(pen, '#14808f', 0, 42, 100, 2.5);
    // A watch, or what one can see of it.
    fill(pen, '#d9b24a', 0, 91, 100, 5);
    if (side === 'front') dot(pen, '#f7f4e6', 50, 93, 13, 6);
  },
};
const denim = (pen: Pen, side: Side, base: string, worn: string, shoe: string, sole: string) => {
  fill(pen, base);
  // Worn at the thighs, a little less towards the seams.
  for (let i = 0; i < 9 && side !== 'right' && side !== 'left'; i++) {
    pen.globalAlpha = 0.075;
    dot(pen, worn, 50, side === 'front' ? 36 : 28, 44 - i * 4, 38 - i * 3.4);
  }
  pen.globalAlpha = 1;
  if (side === 'right' || side === 'left') line(pen, '#4f7ea6', 2, [[50, 0], [50, 84]]); // prettier-ignore
  line(pen, '#4f7ea6', 2.5, [[0, 82], [100, 82]]); // prettier-ignore
  fill(pen, shoe, 0, 84, 100, 16);
  fill(pen, sole, 0, 96, 100, 4);
  if (side !== 'back') {
    for (const x of [34, 50, 66]) line(pen, '#9aa7b4', 2.4, [[x - 7, 87], [x + 7, 90]]); // prettier-ignore
  }
};
export const JEANS: Paint = {
  id: 'jeans',
  draw: (pen, side) => denim(pen, side, '#6f9fc8', '#a9cbe6', '#f3f5f7', '#c6ccd2'),
};

/** A face about the middle of a head's first hundred: eyes, and whatever is given to draw round them. */
const face = (
  id: string,
  more: (pen: Pen, x: number) => void,
  skin = SKIN,
  eyes = true,
): Paint => ({
  id,
  draw: (pen, side) => {
    fill(pen, skin);
    if (side !== 'front') return more(pen, { right: -50, back: -150, left: 150 }[side]);
    if (eyes)
      for (const x of [36, 64]) {
        dot(pen, '#111', x, 48, 5.2, 6.4);
        dot(pen, '#fff', x + 1.6, 45.5, 1.7);
      }
    more(pen, 50);
  },
});
/** Drawn about `x`, the middle of the face, which on the other sides lies off the sheet. */
const beard = (pen: Pen, x: number, color: string) => {
  pen.fillStyle = color;
  pen.beginPath();
  pen.moveTo(x - 62, 40);
  pen.lineTo(x - 48, 40);
  pen.quadraticCurveTo(x - 44, 62, x - 24, 62);
  pen.quadraticCurveTo(x, 54, x + 24, 62);
  pen.quadraticCurveTo(x + 44, 62, x + 48, 40);
  pen.lineTo(x + 62, 40);
  pen.lineTo(x + 58, 78);
  pen.quadraticCurveTo(x, 118, x - 58, 78);
  pen.closePath();
  pen.fill();
};
export const BEARDED = face('bearded', (pen, x) => {
  beard(pen, x, '#2d1d15');
  // A moustache that means it, and something of a mouth.
  dot(pen, '#1d120c', x - 13, 64, 16, 5.4);
  dot(pen, '#1d120c', x + 13, 64, 16, 5.4);
  dot(pen, '#c9826a', x, 72.5, 9, 2.6);
  for (const way of [-1, 1])
    line(pen, '#2d1d15', 3.6, [[x + way * 22, 36], [x + way * 9, 38.5]]); // prettier-ignore
});
export const SMUDGED = face('smudged', (pen, x) => {
  for (const way of [-1, 1])
    line(pen, '#4a2f1c', 3.4, [[x + way * 22, 35], [x + way * 8, 39]]); // prettier-ignore
  line(pen, '#7a2a1c', 2.6, [[x - 15, 73], [x - 4, 75], [x + 14, 69]]); // prettier-ignore
  line(pen, '#b3261e', 2.4, [[x + 20, 28], [x + 26, 39]]); // prettier-ignore
  pen.globalAlpha = 0.35;
  dot(pen, '#4b4238', x - 25, 64, 11, 7);
  dot(pen, '#4b4238', x + 27, 58, 7, 9);
  dot(pen, '#6d5a3a', x, 80, 26, 9);
  pen.globalAlpha = 1;
});
export const SMOOTH = face('smooth', (pen, x) => {
  // One eyebrow up, naturally.
  line(pen, '#111', 3.2, [[x - 22, 37], [x - 8, 38]]); // prettier-ignore
  line(pen, '#111', 3.2, [[x + 7, 34], [x + 15, 29], [x + 23, 32]]); // prettier-ignore
  line(pen, '#6b2b16', 2.6, [[x - 11, 70], [x + 3, 71], [x + 14, 66]]); // prettier-ignore
});
export const JOLLY = face('jolly', (pen, x) => {
  for (const way of [-1, 1]) {
    line(pen, '#fff', 5, [[x + way * 23, 35], [x + way * 9, 37]]); // prettier-ignore
    pen.globalAlpha = 0.5;
    dot(pen, '#e2553d', x + way * 27, 60, 8, 6);
    pen.globalAlpha = 1;
  }
});
export const ROYAL = face('royal', (pen, x) => {
  for (const way of [-1, 1])
    line(pen, '#5b3517', 4, [[x + way * 23, 33], [x + way * 8, 38]]); // prettier-ignore
  line(pen, '#6b2b16', 2.4, [[x - 9, 71], [x + 9, 71]]); // prettier-ignore
});
export const GREEN_GRIN = face(
  'green-grin',
  (pen, x) => {
    for (const way of [-1, 1]) {
      dot(pen, '#fff', x + way * 15, 43, 11, 12.5);
      dot(pen, '#111', x + way * 13, 45, 4, 5);
      line(pen, '#1c5c22', 3, [[x + way * 30, 24], [x + way * 16, 21], [x + way * 5, 29]]); // prettier-ignore
    }
    // Rather more teeth than there is room for.
    pen.fillStyle = '#fff';
    pen.strokeStyle = '#14441a';
    pen.lineWidth = 2.6;
    pen.beginPath();
    pen.moveTo(x - 36, 60);
    pen.quadraticCurveTo(x, 70, x + 36, 60);
    pen.quadraticCurveTo(x + 24, 90, x, 90);
    pen.quadraticCurveTo(x - 24, 90, x - 36, 60);
    pen.closePath();
    pen.fill();
    pen.stroke();
    line(pen, '#14441a', 1.4, [[x - 30, 74], [x + 30, 74]]); // prettier-ignore
    for (let i = -3; i < 4; i++) line(pen, '#14441a', 1.4, [[x + i * 8, 64], [x + i * 7, 88]]); // prettier-ignore
  },
  '#4fae3a',
  false,
);
/** A web, from a middle outward. */
const web = (pen: Pen, x: number, y: number, ink = '#5a0b10') => {
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2 + 0.1;
    line(pen, ink, 0.9, [[x, y], [x + Math.cos(angle) * 160, y + Math.sin(angle) * 160]]); // prettier-ignore
  }
  for (let ring = 1; ring < 11; ring++)
    line(
      pen,
      ink,
      0.9,
      Array.from({ length: 33 }, (_, i) => {
        const angle = (i / 32) * Math.PI * 2 + 0.1;
        const far = ring * 12 * (i % 2 ? 0.9 : 1);
        return [x + Math.cos(angle) * far, y + Math.sin(angle) * far] as const;
      }),
    );
};
export const WEBBED_HEAD: Paint = {
  id: 'webbed-head',
  draw: (pen, side) => {
    fill(pen, '#cf1f2b');
    web(pen, { front: 50, right: -50, back: 50, left: 150 }[side], 55);
    if (side !== 'front') return;
    for (const way of [-1, 1]) {
      const eye = (grow: number, color: string) =>
        shape(pen, color, [
          [50 + way * (5 - grow * 0.6), 55 + grow],
          [50 + way * (32 + grow), 33 - grow],
          [50 + way * (33 + grow), 48],
          [50 + way * (20 + grow * 0.4), 62 + grow],
        ]);
      eye(3.4, '#111');
      eye(0, '#f7fbff');
    }
  },
};
export const WEBBED: Paint = {
  id: 'webbed',
  draw: (pen, side) => {
    const flank = side === 'right' || side === 'left';
    fill(pen, flank ? '#1d3f94' : '#cf1f2b');
    if (flank) return;
    web(pen, 50, 30);
    for (const way of [0, 1])
      shape(pen, '#1d3f94', [[way * 100, 38], [way ? 82 : 18, 50], [way ? 78 : 22, 100], [way * 100, 100]]); // prettier-ignore
    // Eight legs, and none of them anybody else's.
    const ink = side === 'front' ? '#111' : '#f7fbff';
    dot(pen, ink, 50, 40, 5, 6);
    dot(pen, ink, 50, 52, 6.5, 9);
    for (const way of [-1, 1])
      for (const [ky, ey] of [[26, 34], [36, 47], [52, 62], [62, 78]] as const) // prettier-ignore
        line(pen, ink, 2.2, [[50 + way * 4, 45], [50 + way * 17, ky], [50 + way * 23, ey]]); // prettier-ignore
  },
};
export const WEBBED_ARMS: Paint = {
  id: 'webbed-arms',
  draw: (pen) => {
    fill(pen, '#cf1f2b');
    web(pen, 50, 10);
  },
};
export const WEBBED_LEGS: Paint = {
  id: 'webbed-legs',
  draw: (pen) => {
    fill(pen, '#1d3f94');
    fill(pen, '#cf1f2b', 0, 60);
    pen.save();
    pen.beginPath();
    pen.rect(0, 60, 100, 40);
    pen.clip();
    web(pen, 50, 60);
    pen.restore();
  },
};
export const VEST: Paint = {
  id: 'vest',
  draw: (pen, side) => {
    fill(pen, SKIN);
    const next = dice({ front: 31, right: 37, back: 41, left: 43 }[side]);
    const cloth = '#e7e1d2';
    if (side === 'front' || side === 'back') {
      const low = side === 'front' ? 36 : 24;
      shape(pen, cloth, [[20, 4], [32, 4], [36, low], [64, low], [68, 4], [80, 4], [84, 34], [100, 42], [100, 100], [0, 100], [0, 42], [16, 34]]); // prettier-ignore
      if (side === 'front') {
        pen.globalAlpha = 0.5;
        for (const x of [42, 47, 53, 58]) line(pen, '#7a5a34', 1.2, [[x, 14], [x + 2, 19]]); // prettier-ignore
        pen.globalAlpha = 1;
      }
    } else fill(pen, cloth, 0, 42);
    // It was white this morning.
    for (let i = 0; i < 13; i++) {
      pen.globalAlpha = 0.16 + next() * 0.2;
      dot(
        pen,
        next() < 0.75 ? '#5d5345' : '#8f2a1c',
        next() * 100,
        44 + next() * 56,
        4 + next() * 13,
        3 + next() * 8,
      );
    }
    pen.globalAlpha = 1;
  },
};
export const BAREFOOT: Paint = {
  id: 'barefoot',
  draw: (pen, side) => {
    fill(pen, '#5b5348');
    for (const [x, y] of [
      [30, 30],
      [66, 52],
      [44, 68],
    ] as const) {
      // prettier-ignore
      pen.globalAlpha = 0.3;
      dot(pen, '#2e2a24', x, y, 12, 8);
    }
    pen.globalAlpha = 1;
    fill(pen, SKIN, 0, 86);
    if (side === 'front') for (const x of [22, 36, 50, 64, 78]) line(pen, '#b8901c', 1.8, [[x, 93], [x, 100]]); // prettier-ignore
  },
};
export const TUXEDO: Paint = {
  id: 'tuxedo',
  draw: (pen, side) => {
    fill(pen, '#0c0f14');
    if (side !== 'front') return;
    shape(pen, '#fbfbf8', [[32, 0], [68, 0], [52, 66], [48, 66]]); // prettier-ignore
    for (const way of [-1, 1]) {
      shape(pen, '#2b313b', [[50 + way * 19, 0], [50 + way * 30, 16], [50 + way * 22, 24], [50 + way * 27, 30], [50 + way * 2, 68]]); // prettier-ignore
      shape(pen, '#0c0f14', [[50, 14], [50 + way * 13, 7], [50 + way * 13, 21]]); // prettier-ignore
    }
    fill(pen, '#0c0f14', 47, 11, 6, 6);
    for (const y of [30, 42, 54]) dot(pen, '#0c0f14', 50, y, 1.5);
    dot(pen, '#3c4452', 50, 78, 2.2);
    shape(pen, '#fbfbf8', [[70, 38], [82, 36], [82, 42], [71, 43]]); // prettier-ignore
    dot(pen, '#d3202c', 27, 30, 4.4);
  },
};
export const SANTA: Paint = {
  id: 'santa',
  draw: (pen, side) => {
    fill(pen, '#c2181f');
    if (side === 'front') fill(pen, '#f8f6f0', 44, 0, 12);
    fill(pen, '#15120f', 0, 70, 100, 13);
    fill(pen, '#f8f6f0', 0, 90, 100, 10);
    if (side === 'front') {
      fill(pen, '#e0b03a', 39, 67, 22, 19);
      fill(pen, '#15120f', 44, 71.5, 12, 10);
    }
  },
};
export const SANTA_ARMS: Paint = {
  id: 'santa-arms',
  draw: (pen) => {
    fill(pen, '#c2181f');
    fill(pen, '#f8f6f0', 0, 80);
  },
};
export const BOOTS = (id: string, cloth: string, boot: string, trim?: string): Paint => ({
  id,
  draw: (pen) => {
    fill(pen, cloth);
    fill(pen, boot, 0, 62);
    if (trim) fill(pen, trim, 0, 58, 100, 7);
  },
});
export const TABARD: Paint = {
  id: 'tabard',
  draw: (pen, side) => {
    fill(pen, '#8c9299');
    for (let y = 0; y < 100; y += 7)
      for (let x = (y / 7) % 2 ? 0 : 4; x < 104; x += 8) dot(pen, '#6c727a', x, y, 2.6, 2);
    if (side === 'right' || side === 'left') return;
    shape(pen, '#1f4fa8', [[18, 0], [50, 0], [50, 100], [10, 100]]); // prettier-ignore
    shape(pen, '#e9c33b', [[82, 0], [50, 0], [50, 100], [90, 100]]); // prettier-ignore
    // The arms of Clutchalot: one brick, rampant.
    fill(pen, '#c2181f', 33, 40, 34, 18);
    for (const x of [37, 46, 55]) fill(pen, '#c2181f', x, 35, 7, 6);
    fill(pen, '#4a3420', 0, 78, 100, 8);
  },
};
export const MAIL: Paint = {
  id: 'mail',
  draw: (pen) => {
    fill(pen, '#8c9299');
    for (let y = 0; y < 100; y += 8)
      for (let x = (y / 8) % 2 ? 0 : 5; x < 104; x += 10) dot(pen, '#6c727a', x, y, 3.4, 2.6);
  },
};
export const ERMINE: Paint = {
  id: 'ermine',
  draw: (pen, side) => {
    fill(pen, '#7a1026');
    if (side === 'front') {
      fill(pen, '#f6f2e6', 34, 0, 32);
      for (const [x, y] of [[41, 22], [57, 34], [43, 50], [58, 64], [42, 80], [57, 92]] as const) // prettier-ignore
        shape(pen, '#1a1410', [[x, y - 4], [x + 2.6, y + 3], [x, y + 1.6], [x - 2.6, y + 3]]); // prettier-ignore
      line(pen, '#e0b03a', 4, [[22, 4], [36, 26], [50, 32], [64, 26], [78, 4]]); // prettier-ignore
      dot(pen, '#e0b03a', 50, 37, 7);
      dot(pen, '#1f8f4a', 50, 37, 3.6);
    }
    fill(pen, '#e0b03a', 0, 80, 100, 6);
  },
};
export const ZOOT: Paint = {
  id: 'zoot',
  draw: (pen, side) => {
    fill(pen, '#f3d51f');
    if (side !== 'front') return;
    shape(pen, '#fdfdf5', [[34, 0], [66, 0], [50, 50]]); // prettier-ignore
    for (const way of [-1, 1])
      shape(pen, '#d9b90f', [[50 + way * 17, 0], [50 + way * 31, 14], [50 + way * 24, 24], [50, 56]]); // prettier-ignore
    shape(pen, '#151515', [[46, 6], [54, 6], [57, 44], [50, 52], [43, 44]]); // prettier-ignore
    for (const [x, y] of [[49, 14], [53, 24], [47, 32], [52, 42]] as const) dot(pen, '#fff', x, y, 1.8); // prettier-ignore
    for (const y of [64, 78]) dot(pen, '#8d7605', 50, y, 2.2);
    shape(pen, '#e2453a', [[70, 32], [82, 26], [80, 38]]); // prettier-ignore
  },
};
export const BANDED: Paint = {
  id: 'banded',
  draw: (pen) => {
    fill(pen, '#f4f4f0');
    for (let y = 8; y < 100; y += 22) fill(pen, '#1f3f7a', 0, y, 100, 10);
  },
};
export const HOODIE: Paint = {
  id: 'hoodie',
  draw: (pen, side) => {
    fill(pen, '#5c5f66');
    if (side === 'front') {
      shape(pen, '#4b4e55', [[26, 62], [74, 62], [84, 90], [16, 90]]); // prettier-ignore
      for (const x of [44, 56]) line(pen, '#e8e8e8', 2, [[x, 8], [x - 1, 36]]); // prettier-ignore
      pen.fillStyle = '#ffd23f';
      pen.font = '900 17px Impact, sans-serif';
      pen.textAlign = 'center';
      pen.fillText('STUD', 50, 56);
    }
  },
};
