import type { Piece } from '@brick-workshop/game/world/houses.ts';
import type { Design } from './homes.ts';
import { pile, roundFloor } from './icons.ts';
import type { Add } from './icons.ts';

/**
 * The Studium: a closed bowl of two tiers with a roof all the way round, drawn in sections. Each
 * has the pitch on its -z side and the street on its +z side, so quarter turns put it anywhere
 * round the ground. From tread to seat is one plate and from there to the next tread three, which
 * is as much as a minifigure climbs: every row can be walked to.
 */

const [WHITE, STONE, DARK, BLACK, YELLOW, GLASS, LAMP] = [15, 71, 72, 0, 14, 43, 46];

/** Studs from the front row to the street, and the length of a section. */
export const BOWL = 24;
export const SECTION = 36;
/** The walkway between the tiers and the floor of the upper one, in plates. */
const WALKWAY = 15;
const BALCONY = WALKWAY + 15;
const EAVES = 75;
/** The top of the roof, and of the glass along its edge. */
export const ROOF = EAVES + 4;
export const EDGE = ROOF + 1;
/** Where the upper tier starts, the wall under it stands, and the facade. */
const [FRONT, BACK, WALL] = [10, 12, 22];
/** The way in through a gate's section, wide enough for a car. */
const GATE = { from: 12, to: 24 } as const;
/** Studs to a bay of the facade. */
const BAY = 6;
/** The round tower's place in a corner: where it starts, and how wide it is. */
export const TURRET = { at: 14, size: 12 } as const;

type Axis = 'x' | 'z';
type Sizes = readonly (readonly [length: number, part: string])[];
const BRICKS: Sizes = [
  [16, '2465'], [12, '6112'], [10, '6111'], [8, '3008'], [6, '3009'], [4, '3010'], [3, '3622'],
  [2, '3004'], [1, '3005'],
]; // prettier-ignore
const PLATES: Sizes = [[8, '3460'], [6, '3666'], [4, '3710'], [2, '3023b'], [1, '3024']]; // prettier-ignore
/** Plates two studs deep, and four. */
const SLIM: Sizes = [
  [16, '4282'], [14, '91988'], [12, '2445'], [10, '3832'], [8, '3034'], [6, '3795'], [4, '3020'],
  [2, '3022'],
]; // prettier-ignore
const DEEP: Sizes = [
  [12, '3029'], [10, '3030'], [8, '3035'], [6, '3032'], [4, '3031'], [2, '3020'],
]; // prettier-ignore

/** Adds a piece that lies along x, or along z with the two swapped. */
const lay = (
  add: Add,
  axis: Axis,
  part: string,
  color: number,
  at: number,
  y: number,
  z: number,
) => (axis === 'x' ? add(part, color, at, y, z, 90) : add(part, color, z, y, at));

/** The longest pieces that fit from `from` to `to`, the first of them no longer than `first`. */
function strip(
  add: Add,
  sizes: Sizes,
  color: number,
  axis: Axis,
  [from, to]: readonly [number, number],
  y: number,
  z: number,
  first = Infinity,
) {
  for (let at = from; at < to;) {
    const most = Math.min(to - at, at === from ? first : Infinity);
    const [length, part] = sizes.find(([size]) => size <= most)!;
    // Four studs deep and two long is a 2 x 4 the other way round.
    const across = sizes === DEEP && length === 2;
    if (across)
      add(part, color, axis === 'x' ? at : z, y, axis === 'x' ? z : at, axis === 'x' ? 0 : 90); // prettier-ignore
    else lay(add, axis, part, color, at, y, z);
    at += length;
  }
}

export interface Seats {
  lower: number;
  upper: number;
  /** The crown of the facade, and the roof's edge. */
  crown: number;
}

/** Every row: the stud it starts at, and the plates up to its tread. */
const ROWS = [
  ...[0, 1, 2, 3].map((k) => ({ at: k * 2, top: 3 + k * 4, upper: false })),
  ...[0, 1, 2, 3, 4, 5].map((k) => ({ at: FRONT + k * 2, top: BALCONY + 5 + k * 4, upper: true })),
];
type Row = (typeof ROWS)[number];
type Span = readonly [number, number];

/** What a row stands on: a course of brick on the tread below. */
function riser(add: Add, axis: Axis, { at, top, upper }: Row, span: Span, seats: Seats) {
  // The front row's is a plate lower, for whoever climbs in off the grass.
  if (!at) for (const y of [0, 1]) strip(add, PLATES, seats.crown, axis, span, y, at);
  else {
    const color = upper ? (at === FRONT ? seats.crown : seats.upper) : seats.lower;
    strip(add, BRICKS, color, axis, span, top - 4, at, at % 4 ? 6 : 12);
  }
}

/** Its tread, which also carries the riser behind it. */
const tread = (add: Add, axis: Axis, { at, top }: Row, span: Span, first = at % 4 ? 12 : 6) =>
  strip(add, at + 4 > WALL ? SLIM : DEEP, STONE, axis, span, top - 1, at, first);

/** The seats along it, with an aisle every twelve studs. */
function seating(add: Add, axis: Axis, { at, top, upper }: Row, [from, to]: Span, seats: Seats) {
  for (let x = from; x < to; x += 12) {
    const aisle = Math.min(to, x + 4);
    strip(add, PLATES, WHITE, axis, [x, aisle], top, at + 1);
    const color = upper ? seats.upper : seats.lower;
    strip(add, PLATES, color, axis, [aisle, Math.min(to, x + 12)], top, at + 1);
  }
}

/** The wall between the tiers, down to the ground and up to the balcony; `door` is a bay with a way through. */
function between(add: Add, axis: Axis, x: number, color: number, door = false) {
  for (let i = 0; i < 4; i++) lay(add, axis, '3009', DARK, x, i * 3, BACK);
  for (const y of [12, 13]) lay(add, axis, '3666', DARK, x, y, BACK);
  if (!door) return lay(add, axis, '3754', color, x, WALKWAY, BACK);
  for (const post of [x, x + BAY - 1]) lay(add, axis, '2453b', color, post, WALKWAY, BACK);
}

/**
 * The facade: an arcade at the foot, two storeys of glass and a crown, with fins from top to
 * bottom. Bays are six studs; what is left over at the end is plain wall.
 */
function facade(add: Add, axis: Axis, [from, to]: Span, crown: number, gate = false) {
  const put = (part: string, color: number, x: number, y: number, z = WALL) =>
    lay(add, axis, part, color, x, y, z);
  const course = (color: number, y: number) =>
    strip(add, BRICKS, color, axis, [from, to], y, WALL, 10);
  const end = from + Math.floor((to - from) / BAY) * BAY;
  const inGate = (x: number) => gate && x >= GATE.from && x < GATE.to;
  for (let x = from; x < end; x += BAY) {
    if (!inGate(x)) {
      for (const leg of [x, x + BAY - 1]) put('2453b', WHITE, leg, 0);
      put('3307', WHITE, x, 15);
    }
    for (const y of [24, 39]) put('59349', GLASS, x, y);
    put('3754', (x / BAY) % 2 ? WHITE : crown, x, 57);
  }
  if (gate) {
    for (const x of [GATE.from, GATE.to - 1]) put('2453b', crown, x, 0);
    for (const y of [15, 18]) put('6112', crown, GATE.from, y);
  }
  for (let x = end; x < to; x += 2) {
    for (const y of [0, 24, 39, 57]) put('2454b', WHITE, x, y);
    for (const y of [15, 18]) put('3004', WHITE, x, y);
  }
  course(crown, 21);
  course(WHITE, 54);
  course(WHITE, 72);
  for (let i = 0; i < 5; i++) {
    for (let x = from + BAY; x <= end && x < to; x += BAY)
      if (!gate || x <= GATE.from || x >= GATE.to) put('2454b', WHITE, x - 1, i * 15, WALL + 1);
    // Half a fin at each end: the next section has the other.
    put('2453b', WHITE, from, i * 15, WALL + 1);
    if (end === to) put('2453b', WHITE, to - 1, i * 15, WALL + 1);
  }
}

/** Steps two studs square going up along +x, a brick at a time. */
function steps(add: Add, x: number, y: number, z: number, count: number) {
  for (let i = 0; i < count; i++)
    for (let course = 0; course <= i; course++)
      add('3003', course === i ? YELLOW : WHITE, x + i * 2, y + course * 3, z);
}

const design = (
  width: number,
  depth: number,
  height: number,
  color: number,
  draw: (add: Add) => void,
): Design => ({
  width,
  depth,
  height,
  color,
  build: (): Piece[] => {
    const { pieces, add } = pile();
    draw(add);
    return pieces;
  },
});

/** The sides of the way through the lower tier, up as far as the treads beside them. */
function gateSides(add: Add) {
  for (const x of [GATE.from, GATE.to - 1]) {
    for (const i of [0, 1, 2, 3]) strip(add, BRICKS, WHITE, 'z', [i * 2, BACK], i * 3, x);
    for (const y of [12, 13]) strip(add, PLATES, WHITE, 'z', [6, BACK], y, x);
  }
}

/** The edge of the roof: glass a plate over the rest of it, eight studs deep, and a rim along it. */
function brim(add: Add, axis: Axis, [from, to]: Span, crown: number) {
  for (let x = from; x < to; x += 4)
    if (axis === 'x') add(to - x < 4 ? '3034' : '3035', GLASS, x, ROOF, 2);
    else add(to - x < 4 ? '3034' : '3035', GLASS, 2, ROOF, x, 90);
  strip(add, BRICKS, crown, axis, [from, to], EDGE, 2, 10);
}

/** A straight section of the bowl; with a `gate` there is a way in through the middle of it. */
export const stand = (seats: Seats, gate = false, width: number = SECTION): Design =>
  design(width, BOWL, EDGE + 3, WHITE, (add) => {
    const all: Span = [0, width];
    for (const row of ROWS) {
      const spans: Span[] = gate && !row.upper ? [[0, GATE.from], [GATE.to, width]] : [all]; // prettier-ignore
      for (const span of spans) {
        riser(add, 'x', row, span, seats);
        tread(add, 'x', row, span);
        seating(add, 'x', row, span, seats);
      }
    }
    if (gate) {
      gateSides(add);
      // The walkway goes on over it.
      add('3029', STONE, GATE.from, WALKWAY - 1, 6, 90);
      add('6112', seats.crown, GATE.from, WALKWAY, 6, 90);
    }
    strip(add, DEEP, STONE, 'x', all, WALKWAY - 1, FRONT, 12);
    // Up from the street to the walkway, and from there to the upper tier.
    const stairs = !gate && width === SECTION;
    for (let x = 0; x < width; x += BAY)
      if (!gate || x < GATE.from || x >= GATE.to)
        between(add, 'x', x, seats.lower, stairs && x === 12);
      else lay(add, 'x', '3754', seats.lower, x, WALKWAY, BACK);
    if (stairs) {
      steps(add, 5, 0, 14, 5);
      steps(add, 20, WALKWAY, 8, 6);
    }
    strip(add, DEEP, STONE, 'x', all, BALCONY, FRONT, 12);
    facade(add, 'x', all, seats.crown, gate);
    // The roof: ribs out over the seats, a skin across them and an edge of glass.
    for (let x = 0; x < width; x += BAY) add('2465', WHITE, x, EAVES, 8);
    for (let z = 8; z < BOWL; z += 4)
      strip(add, DEEP, WHITE, 'x', all, ROOF - 1, z, z % 8 ? 6 : 12);
    brim(add, 'x', all, seats.crown);
    strip(add, BRICKS, seats.crown, 'x', all, ROOF, BOWL - 1, 10);
  });

/** A corner of the bowl, the pitch off its -x, -z corner: every row turns through it, up to the tower. */
export const corner = (seats: Seats): Design =>
  design(BOWL, BOWL, EDGE + 3, WHITE, (add) => {
    const { at: tower } = TURRET;
    for (const row of ROWS) {
      const { at } = row;
      // One arm goes round the corner, and the other comes up to it.
      const arms = (far: number, near: number) =>
        [['x', [0, at > 12 ? tower : far]], ['z', [0, Math.min(near, tower)]]] as const; // prettier-ignore
      for (const [axis, span] of arms(at + 1, at)) if (span[1]) riser(add, axis, row, span, seats);
      for (const [axis, span] of arms(at + 4, at))
        if (span[1]) tread(add, axis, row, span, at === FRONT ? 10 : 12);
      for (const [axis, span] of arms(at + 2, at + 1)) seating(add, axis, row, span, seats);
    }
    for (const y of [WALKWAY - 1, BALCONY]) {
      strip(add, DEEP, STONE, 'x', [0, tower], y, FRONT, 12);
      strip(add, DEEP, STONE, 'z', [0, FRONT], y, FRONT, 6);
    }
    for (const axis of ['x', 'z'] as const) {
      for (const x of [0, BAY]) between(add, axis, x, seats.lower);
      facade(add, axis, [0, tower], seats.crown);
    }
    for (let i = 0; i < 4; i++) add('3005', DARK, BACK, i * 3, BACK);
    for (const y of [12, 13]) add('3024', DARK, BACK, y, BACK);
    add('2453b', seats.lower, BACK, WALKWAY, BACK);
    // The roof: ribs out from both walls, and a skin that turns the corner with them.
    for (const x of [0, 6, 12]) add('2465', WHITE, x, EAVES, 8);
    for (const z of [0, 6]) add('2465', WHITE, 8, EAVES, z, 90);
    add('6111', WHITE, tower, EAVES, 12, 90);
    for (const z of [0, 4]) strip(add, DEEP, WHITE, 'x', [8, BOWL], ROOF - 1, z);
    strip(add, DEEP, WHITE, 'x', [0, BOWL], ROOF - 1, 8);
    strip(add, SLIM, WHITE, 'x', [0, BOWL], ROOF - 1, 12, 12);
    for (const z of [14, 18]) strip(add, DEEP, WHITE, 'x', [0, tower], ROOF - 1, z);
    strip(add, SLIM, WHITE, 'x', [0, tower], ROOF - 1, WALL, 12);
    brim(add, 'x', [0, 8], seats.crown);
    brim(add, 'z', [0, 2], seats.crown);
    for (const axis of ['x', 'z'] as const)
      strip(add, BRICKS, seats.crown, axis, [0, tower], ROOF, BOWL - 1);
  });

/** Plates to a storey of a corner tower, and how tall it is altogether. */
const STOREY = 19;
export const TURRET_TOP = STOREY * 6;

/** A tower in a corner of the bowl, eight-sided and banded, holding up its end of the roof. */
export const turretTower = (band: number): Design =>
  design(TURRET.size, TURRET.size, TURRET_TOP, WHITE, (add) => {
    for (let y = 0; y < TURRET_TOP; y += STOREY) {
      const ring = (side: string, bend: string, color: number, at: number) => {
        for (const far of [0, 11]) {
          add(side, color, 3, at, far, 90);
          add(side, color, far, at, 3);
        }
        for (const near of [1, 10])
          for (const along of [2, 8]) {
            add(bend, color, along, at, near, 90);
            add(bend, color, near, at, along);
          }
      };
      ring('3754', '2454b', WHITE, y);
      ring('3009', '3004', band, y + 15);
      roundFloor(add, TURRET.size, 0, y + 18, 0, band);
    }
  });

/** The lights on top of a tower: two rings of them. */
export const beacon = (): Design =>
  design(12, 12, 9, LAMP, (add) => {
    roundFloor(add, 12, 0, 0, 0, BLACK);
    for (const [x, z] of [
      [5, 0],
      [5, 10],
      [0, 5],
      [10, 5],
      [2, 2],
      [8, 2],
      [2, 8],
      [8, 8],
    ] as const)
      // prettier-ignore
      add('3941', LAMP, x, 1, z);
    roundFloor(add, 12, 0, 4, 0, BLACK);
    for (const x of [3, 7]) for (const z of [3, 7]) add('3941', LAMP, x, 5, z);
    roundFloor(add, 8, 2, 8, 2, WHITE);
  });

/** A rack of floodlights, for the roof's edge. */
export const floods = (): Design =>
  design(12, 2, 9, LAMP, (add) => {
    for (const y of [0, 4, 8]) add('2445', BLACK, 0, y, 0, 90);
    for (const y of [1, 5]) for (let x = 0; x < 12; x += 2) add('3941', LAMP, x, y, 0);
  });

const GLYPHS: Readonly<Record<string, readonly string[]>> = {
  S: ['.XXX', 'X...', '.XX.', '...X', '...X', 'XXX.'],
  T: ['XXXX', 'XXXX', '.XX.', '.XX.', '.XX.', '.XX.'],
  U: ['X..X', 'X..X', 'X..X', 'X..X', 'X..X', '.XX.'],
  D: ['XXX.', 'X..X', 'X..X', 'X..X', 'X..X', 'XXX.'],
  I: ['XX', 'XX', 'XX', 'XX', 'XX', 'XX'],
  M: ['X...X', 'XX.XX', 'X.X.X', 'X...X', 'X...X', 'X...X'],
  2: ['XXX.', '...X', '..X.', '.X..', 'X...', 'XXXX'],
  4: ['X..X', 'X..X', 'XXXX', '...X', '...X', '...X'],
  x: ['....', 'X..X', '.XX.', '.XX.', 'X..X', '....'],
};

/** Words in bricks on a board `width` studs wide, to be read from +z, each dot `scale` studs across. */
export function lettering(
  add: Add,
  text: string,
  width: number,
  y: number,
  z: number,
  [ink, board]: readonly [number, number],
  scale = 1,
) {
  const lines = Array.from({ length: 6 }, (_, i) =>
    [...text].map((letter) => GLYPHS[letter]![i]).join('.'),
  );
  const spare = width / scale - lines[0]!.length;
  const blank = '.'.repeat(width / scale);
  const full = lines.map(
    (line) => '.'.repeat(Math.floor(spare / 2)) + line + '.'.repeat(Math.ceil(spare / 2)),
  );
  let course = 0;
  for (const line of [blank, ...full, blank].reverse())
    for (let again = 0; again < scale; again++, course++) {
      // The scene is the world's mirror image, so it is laid back to front.
      const dots = [...line].reverse();
      for (let from = 0; from < dots.length;) {
        let to = from;
        while (to < dots.length && dots[to] === dots[from]) to++;
        const color = dots[from] === 'X' ? ink : board;
        const span = [from * scale, to * scale] as const;
        strip(add, BRICKS, color, 'x', span, y + course * 3, z, course % 2 ? 10 : 16);
        from = to;
      }
    }
  return y + course * 3;
}

/** What stands before the main gates: a canopy on pillars, with the name over it. */
export const portal = (crown: number): Design =>
  design(40, 6, 54, crown, (add) => {
    for (const x of [2, 12, 26, 36])
      for (let i = 0; i < 3; i++) add('30144', i === 1 ? WHITE : crown, x, i * 9, 1);
    for (const [part, x] of [
      ['3028', 0],
      ['3027', 12],
      ['3028', 28],
    ] as const)
      // prettier-ignore
      add(part, WHITE, x, 27, 0, 90);
    const top = lettering(add, 'STUDIUM', 40, 28, 4, [WHITE, crown]);
    strip(add, SLIM, WHITE, 'x', [0, 40], top, 3, 10);
    strip(add, PLATES, YELLOW, 'x', [0, 40], top + 1, 4, 6);
  });

/** The scoreboard, on the roof over an end: the score is what it always is. */
export const scoreboard = (): Design =>
  design(34, 4, 56, BLACK, (add) => {
    strip(add, SLIM, DARK, 'x', [0, 34], 6, 2);
    for (const x of [2, 16, 32]) {
      for (let i = 0; i < 2; i++) add('3003', DARK, x, i * 3, 2);
      for (let i = 0; i < 3; i++) add('2454b', DARK, x, 7 + i * 15, 2, 90);
      // A plain back, for whoever sees it from the street.
      if (x < 30)
        for (let i = 0; i < 6; i++)
          add('3754', WHITE, x + 2 + (i % 2) * 6, 7 + Math.floor(i / 2) * 15, 2, 90);
    }
    const top = lettering(add, '2x4', 34, 7, 3, [YELLOW, BLACK], 2);
    strip(add, SLIM, WHITE, 'x', [0, 34], top, 2, 10);
  });

/** Where the substitutes sit: a bench in front of glass. */
export const dugout = (seat: number): Design =>
  design(12, 4, 14, seat, (add) => {
    for (let i = 0; i < 4; i++) add('6112', i ? GLASS : WHITE, 0, i * 3, 0, 90);
    for (const x of [0, 11]) {
      add('3622', WHITE, x, 0, 1);
      for (let i = 1; i < 4; i++) add('3005', WHITE, x, i * 3, 3);
    }
    add('3832', seat, 1, 0, 1, 90);
    add('3029', WHITE, 0, 12, 0, 90);
    add('3460', seat, 0, 13, 3, 90);
    add('3710', seat, 8, 13, 3, 90);
  });

/** A ticket booth, sold out. */
export const booth = (color: number): Design =>
  design(6, 6, 24, color, (add) => {
    for (let course = 0; course < 6; course++) {
      const glass = course > 1 && course < 5;
      // Laid the other way round every other course.
      const [long, short] = course % 2 ? (['z', 'x'] as const) : (['x', 'z'] as const);
      for (const at of [0, 5]) {
        strip(add, BRICKS, glass ? GLASS : course ? WHITE : color, long, [0, 6], course * 3, at);
        strip(add, BRICKS, glass ? GLASS : course ? WHITE : color, short, [1, 5], course * 3, at);
      }
    }
    add('3958', color, 0, 18, 0);
    add('3031', color, 1, 19, 1);
    add('3003', YELLOW, 2, 20, 2);
    add('3022', YELLOW, 2, 23, 2);
  });

/** A flag in the club's colours, on a pole. */
export const banner = (color: number): Design =>
  design(6, 2, 53, color, (add) => {
    add('3022', DARK, 0, 0, 0);
    for (let i = 0; i < 11; i++) add('3062b', WHITE, 0, 1 + i * 3, 0);
    for (let i = 0; i < 6; i++) add('3009', i % 3 === 1 ? WHITE : color, 0, 34 + i * 3, 0, 90);
    add('3024', YELLOW, 0, 52, 0);
  });
