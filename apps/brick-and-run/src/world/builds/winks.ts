import { pile } from './icons.ts';
import type { Design } from './homes.ts';
import { ball, sculpt } from './sculpt.ts';
import type { Block, Shape } from './sculpt.ts';

/** Things that stand about Brickami for no good reason at all. All of them face +z. */

const [RED, YELLOW, WHITE, BLACK, PALE] = [4, 14, 15, 0, 151];
const [STONE, DARK, ORANGE, WOOD, GREEN, VERDIGRIS, GLASS] = [71, 72, 25, 70, 2, 378, 43];

const carved = (block: Block, color: number, shape: Shape): Design => ({
  width: block.w,
  depth: block.d,
  height: block.h * 3,
  color,
  build: () => {
    const { pieces, add } = pile();
    sculpt(add, block, shape);
    return pieces;
  },
});

/** A rubber duck, the size of a ferry. */
export const duck = () => {
  const body = ball(8, 4, 9.5, 8, 6.2, 9.5);
  const head = ball(8, 12, 13, 5, 5.2, 5);
  const beak = ball(8, 11, 18.5, 2.8, 1.5, 3.6);
  const tail = ball(8, 8.5, 2, 3, 3.4, 3);
  return carved({ w: 16, d: 22, h: 15 }, YELLOW, (x, c, z) => {
    if (beak(x, c, z) < 1 && z > 15) return ORANGE;
    if (head(x, c, z) < 1) return c === 11 && z > 14 && (x === 4 || x === 11) ? BLACK : YELLOW;
    return body(x, c, z) < 1 || tail(x, c, z) < 1 ? YELLOW : null;
  });
};

/** What lives in Loch Click: three humps and a long neck. */
export const monster = () => {
  /** Humps along its back: the middle of each and how high it comes out of the water. */
  const humps = [
    [6, 7],
    [18.5, 10],
    [31, 9],
  ] as const;
  return carved({ w: 46, d: 5, h: 18 }, GREEN, (x, c, z) => {
    const y = (c + 0.5) * 1.2;
    const rim = z === 0 || z === 4 ? 1.6 : 0;
    // The neck, with a head on it that looks where it is going.
    if (x >= 38 && x < 42 && c < 18 && !rim) return GREEN;
    if (c >= 14 && c < 18 && x >= 38 && x < [44, 45, 43, 42][c - 14]!) {
      if (c === 16 && rim && x === 41) return BLACK;
      return rim && x > 42 ? null : GREEN;
    }
    for (const [middle, high] of humps) {
      const top = high * Math.sqrt(Math.max(0, 1 - ((x + 0.5 - middle) / 6.6) ** 2)) - rim;
      if (y < top) return (x + z) % 5 === 0 && y > top - 1.3 && !rim ? 10 : GREEN;
    }
    return null;
  });
};

/** Older than the city, which was put up on a Tuesday. */
export const henge = () =>
  carved({ w: 30, d: 30, h: 12 }, STONE, (x, c, z) => {
    const mottled = (x * 7 + z * 5 + c * 3) % 11 === 0 ? DARK : STONE;
    // One pair of stones and what lies over them on each side, but for the side that gave up.
    for (const [a, b, fallen] of [
      [x, z, false],
      [x, 29 - z, false],
      [z, x, false],
      [z, 29 - x, true],
    ] as const) {
      if (b < 3 && ((a >= 8 && a < 12) || (a >= 18 && a < 22)) && c < 9) return mottled;
      if (b < 3 && a >= 7 && a < 23 && c >= 9 && c < 11 && !fallen) return mottled;
    }
    // The one that fell off, where it fell.
    if (x >= 20 && x < 23 && z >= 8 && z < 22 && c < 2) return mottled;
    // Single stones at the corners, and one lying down in the middle.
    for (const [sx, sz, high] of [
      [3, 3, 7],
      [24, 3, 5],
      [3, 24, 6],
      [24, 24, 3],
    ] as const)
      if (x >= sx && x < sx + 3 && z >= sz && z < sz + 3 && c < high) return mottled;
    return x >= 11 && x < 17 && z >= 13 && z < 16 && c < 2 ? DARK : null;
  });

/** Officially a weather balloon. */
export const saucer = () => {
  const lean = 0.3;
  return carved({ w: 26, d: 26, h: 11 }, STONE, (x, c, z) => {
    const [dx, dz] = [x + 0.5 - 13, z + 0.5 - 13];
    const out = Math.hypot(dx, dz);
    // Its own up, from the ground it is stuck in at an angle.
    const up = (c + 0.5) * 1.2 - 5.4 - dx * lean;
    if (out < 5 && up > 1.4 && up < 1.4 + Math.sqrt(25 - out * out) * 0.95) return GLASS;
    const thick = 1.7 * (1 - (out / 12) ** 2) + 0.8;
    if (out < 12 && Math.abs(up) <= thick) {
      const turn = Math.floor(((Math.atan2(dz, dx) / Math.PI + 1) / 2) * 20);
      return out > 10.4 ? (turn % 2 ? 46 : RED) : out > 6.4 && out < 7.6 ? DARK : 151;
    }
    // The earth it threw up on its way in, which is all that keeps it there.
    return up < 0 && out < 11.6 - c * 0.25 ? ((x + z * 3 + c) % 5 ? 308 : WOOD) : null;
  });
};

/** To all who walked to the bathroom at night. */
export const foot = () =>
  carved({ w: 12, d: 26, h: 15 }, YELLOW, (x, c, z) => {
    const inside = x >= 1 && x < 11;
    // What it stands on, and why it will never walk again.
    if (c < 3 && x >= 2 && x < 10 && z >= 14 && z < 24) return RED;
    if (z < 8) {
      const round = Math.hypot(x + 0.5 - 6, (z + 0.5 - 4) * 1.1);
      return c < 15 && round < (c < 3 ? 4.6 : c > 10 ? 4.4 : 3.9) ? YELLOW : null;
    }
    const sole = z < 12 ? (z < 10 ? 1 : 2) : 3;
    const over = Math.max(5, 11 - Math.floor((z - 8) * 0.55));
    if (z < 21) return inside && c >= sole && c < over ? YELLOW : null;
    // Five toes, the big one on the inside.
    const toe = [0, 1, 1, 1, 0, 2, 2, 0, 3, 3, 0, 4][x]!;
    const long = [0, 26, 25, 24, 23][toe]!;
    if (!toe || z >= long || c < 3 || c >= (toe === 1 ? 6 : 5)) return null;
    return z === long - 1 && c === (toe === 1 ? 5 : 4) ? WHITE : YELLOW;
  });

/** The city's founder, and what the city thinks of him. */
export const statue = () =>
  carved({ w: 12, d: 10, h: 24 }, VERDIGRIS, (x, c, z) => {
    if (c < 5) {
      const edge = c === 0 || c === 4 ? 0 : 1;
      return x >= 1 + edge && x < 11 - edge && z >= edge && z < 10 - edge
        ? c === 2 && z === 8 && x > 3 && x < 8
          ? YELLOW
          : STONE
        : null;
    }
    const y = c - 5;
    const deep = z >= 3 && z < 6;
    if (y < 5)
      return deep && ((x >= 3 && x < 5) || (x >= 7 && x < 9))
        ? VERDIGRIS
        : y === 4 && deep && x >= 3 && x < 9
          ? VERDIGRIS
          : null;
    if (y < 10) {
      if (deep && x >= 3 && x < 9) return VERDIGRIS;
      // One hand on his hip, the other pointing at where the road was meant to go.
      if (deep && x >= 1 && x < 3 && y > 6) return VERDIGRIS;
      return x >= 9 && x < 11 && y >= 8 && z >= 3 && z < 10 ? VERDIGRIS : null;
    }
    if (y < 13) return x >= 4 && x < 8 && z >= 2 && z < 6 ? VERDIGRIS : null;
    // Put there by persons unknown, every single weekend.
    const cone = [0, 1, 1, 2, 2, 2][y - 13];
    if (cone === undefined) return null;
    const half = [3, 2, 2, 1, 1, 1][y - 13]!;
    return Math.abs(x - 5.5) < half && Math.abs(z - 3.5) < half
      ? y === 15 || y === 17
        ? WHITE
        : ORANGE
      : null;
  });

/** Lunch, on a wall. */
export const banana = () =>
  carved({ w: 26, d: 2, h: 16 }, WHITE, (x, c) => {
    if (c === 0) return DARK;
    const [dx, dy] = [x + 0.5 - 13, (c + 0.5) * 1.2 - 17];
    const out = Math.hypot(dx, dy);
    const turn = Math.atan2(dy, dx);
    // The tape goes over it.
    if (Math.abs(dx * 0.8 + (dy + 9.5) * 1.1) < 1.05 && Math.abs(dx) < 4.5) return STONE;
    if (out > 7.4 && out < 11.4 && turn < -0.35 && turn > -Math.PI + 0.35)
      return turn > -0.55 || turn < -Math.PI + 0.5 ? WOOD : YELLOW;
    return WHITE;
  });

/** It is locked. */
export const door = () =>
  carved({ w: 10, d: 4, h: 13 }, RED, (x, c, z) => {
    if (c === 0) return STONE;
    if (z < 1 || z > 2) return null;
    if (x < 1 || x > 8) return null;
    if (x === 1 || x === 8 || c === 12) return WHITE;
    if (z === 2)
      return c === 6 && x === 6 ? YELLOW : (c === 4 || c === 8) && x > 2 && x < 7 ? 320 : RED;
    return RED;
  });

/** Studs from one of the mountain's faces to the next. */
export const FACE = { width: 19, depth: 14, courses: 15 } as const;

/** The four who are up there, and how far the money went. */
export function face(which: number): Design {
  const middle = FACE.width / 2;
  const back = 5.2;
  return carved({ w: FACE.width, d: FACE.depth, h: FACE.courses }, PALE, (x, c, z) => {
    const u = Math.floor(Math.abs(x + 0.5 - middle));
    const out = Math.hypot(x + 0.5 - middle, z + 0.5 - back);
    const hair = which === 1 || which === 2;
    if (c > 12) return hair ? null : out < 4.4 ? PALE : null;
    const skin = c === 0 || c === 12 ? 7.2 : 8.4;
    // Hair: over the top and down the back, longer on the one than on the other.
    const front = z + 0.5 - back;
    if (hair && (c > 9 || front < (which === 2 && c > 1 ? 2.5 : c > 5 ? 1 : -9)) && out < 9.3)
      return c === 10 && which === 2 && (x < 6 || x > 14) && front > 4 ? PALE : STONE;
    if (out >= skin) return null;
    if (front < 3) return PALE;
    // The last one was never finished: below the eyes it is still a mountain.
    if (which === 3 && c < 6) return (x * 5 + c * 7 + z) % 4 === 0 ? STONE : PALE;
    const eyes = c === 7 || c === 8;
    if (which === 1) {
      // Glasses, and a moustache one could moor a boat to.
      if (c === 8 && u === 0) return BLACK;
      if (c >= 6 && c <= 9 && u >= 1 && u <= 6)
        return eyes && u > 1 && u < 6 ? (u === 3 || u === 4 ? BLACK : WHITE) : BLACK;
      return (c === 4 && u < 6) || (c === 3 && u > 3 && u < 7) ? STONE : PALE;
    }
    if (eyes && u >= 3 && u <= 4) return which === 0 && x > middle && c === 8 ? PALE : BLACK;
    if (which === 3) return PALE;
    if (which === 2) return (c === 3 && u < 4) || (c === 4 && u > 0 && u < 4) ? BLACK : PALE;
    return (c === 3 && u < 4) || (c === 4 && u > 2 && u < 6) ? BLACK : PALE;
  });
}

/** What the last of them has been waiting behind since the budget ran out. */
export const scaffold = (): Design => ({
  width: 18,
  depth: 2,
  height: 33,
  color: YELLOW,
  build: () => {
    const { pieces, add } = pile();
    for (const x of [0, 8, 16])
      for (let c = 0; c < 10; c++)
        add('3003', c % 2 ? YELLOW : DARK, x, c * 3 + (c > 4 ? 1 : 0), 0);
    for (const y of [15, 31]) {
      add('3832', WOOD, 0, y, 0, 90);
      add('3034', WOOD, 10, y, 0, 90);
    }
    return pieces;
  },
});
