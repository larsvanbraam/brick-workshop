import { getPart, seatOnSideStuds } from '../core.ts';
import type { Facing, Rotation } from '../core.ts';
import { addAreaMap, addRun, glazeWindows } from './layout.ts';
import type { ExampleBrickAdder, ExampleDefinition } from './types.ts';

/**
 * An 80s bedroom office in a cut-away corner: a wood-veneer desk with a beige desktop PC, a CRT
 * on top of it, a keyboard, a ball mouse, a red anglepoise lamp, a push-button phone, floppies,
 * cassettes, a Rubik's cube and a rubber duck; behind it a panelled wall with striped wallpaper,
 * a cork board, a poster and a shelf of books, and a side wall with a curtained window that
 * steps down toward the front.
 *
 * It is also the homepage of the portfolio app, which paints a terminal on the CRT's screen, art
 * on the project boxes and the poster, and sky behind the window: `RETRO_DESK_ANCHORS` says where.
 *
 * Grid units: studs along x and z, plates up y. The front of the desk is low z, which the default
 * camera faces, and x runs left to right as seen from the front.
 */
export const RETRO_DESK_BOARD = 52;
/**
 * The room is drawn from x 0; the board leaves a strip outside its side wall for a garden, so
 * everything is shifted this far right as it goes in.
 */
const OFFSET = 2;
/** How wide the room is, side wall included. */
const ROOM_WIDTH = 48;

const BLACK = 0;
const BLUE = 1;
const GREEN = 2;
const RED = 4;
const YELLOW = 14;
const WHITE = 15;
const TAN = 19;
const ORANGE = 25;
const DARK_TAN = 28;
const PINK = 29;
const TRANS_GREEN = 34;
const TRANS_RED = 36;
const WALNUT = 70;
const LIGHT_GREY = 71;
const DARK_GREY = 72;
const MEDIUM_NOUGAT = 84;
const NOUGAT = 92;
const VERY_LIGHT_GREY = 151;
const DARK_BLUE = 272;
const DARK_GREEN = 288;
const PEARL_GOLD = 297;
const DARK_BROWN = 308;
const DARK_RED = 320;
const AZURE = 322;
const BRIGHT_GREEN = 10;
const MAGENTA = 26;
const MEDIUM_LILAC = 85;
const BRIGHT_LIGHT_ORANGE = 191;

/** A box in grid units: studs along x and z, plates along y, each as [from, to). */
export interface DeskBox {
  x: [number, number];
  y: [number, number];
  z: [number, number];
}

const box = (x: [number, number], y: [number, number], z: [number, number]): DeskBox => ({
  x,
  y,
  z,
});

/** The desk top: plates at y 0, the veneer and everything standing on it from y 1. */
const DESK = { x: [1, 48], z: [0, 26] } as const;
/** The back wall runs along x behind the desk; the side wall along z on its left. */
const BACK_Z = 26;
const SIDE_X = 0;
/** The chair rail's plate course, the wall's top course and the crown on it. */
const RAIL_Y = 24;
const WALL_TOP = 67;

const PC = box([10, 32], [1, 10], [10, 22]);
const MONITOR = box([11, 31], [10, 47], [11, 16]);
const SCREEN = box([13, 29], [16, 44], [12, 12]);
const KEYBOARD = box([10, 33], [1, 5], [2, 8]);
const MOUSE_PAD = box([34, 40], [1, 2], [1, 7]);
const PHONE = box([2, 6], [1, 7], [1, 5]);
const MUG = box([7, 9], [1, 9], [1, 3]);
const LAMP_BASE = box([1, 5], [1, 4], [9, 13]);
const LAMP_SHADE = box([5, 9], [20, 22], [6, 10]);
const FLOPPIES = box([33, 35], [1, 7], [10, 12]);
const CASSETTES = box([33, 37], [1, 4], [13, 15]);
const CUBE = box([44, 46], [1, 6], [2, 4]);
const DUCK = box([26, 28], [47, 55], [12, 16]);
const CACTUS = box([41, 43], [1, 16], [20, 22]);
const WINDOW = box([0, 1], [32, 41], [16, 24]);
const CORK = box([3, 10], [28, 49], [26, 27]);
const POSTER = box([34, 45], [28, 52], [26, 27]);
/** Sticky notes on the monitor's bezel. */
const STICKY_NOTES = [
  { x: 11, y: 34, color: YELLOW },
  { x: 12, y: 37, color: PINK },
];
/** A succulent on the right of the desk, and a cup of pencils between the mug and the lamp. */
const SUCCULENT = box([46, 48], [1, 10], [6, 8]);
const PENCILS = box([7, 9], [1, 10], [6, 8]);
/** A potted palm in the back corner of the desk, behind the lamp. */
const PALM = box([3, 5], [1, 20], [20, 22]);
/** Ivy on the outside of the side wall, each leaf on a side-stud brick in the wall. */
const IVY = [
  { z: 3, y: 6 },
  { z: 8, y: 18 },
  { z: 9, y: 31 },
];
/** Shutters outside the window, each two upright tiles on side-stud bricks in the wall. */
const SHUTTERS = [14, 15, 24, 25].map((z) => ({ z, y: 34 }));
/** The light switch on the side wall, by the window. */
const SWITCH = { y: 34, z: 12 };
const SHELF = box([1, 21], [55, 66], [24, 26]);
/**
 * A green plate behind the boxes, studs up: the one spot on the desk a visitor can build on, with
 * a couple of bricks already on it to say so.
 */
const SANDBOX = box([34, 40], [1, 2], [19, 25]);

/** The project boxes, piled on the right of the desk, bottom first. */
const BOXES: readonly DeskBox[] = [
  box([37, 45], [2, 8], [9, 15]),
  box([38, 45], [8, 14], [10, 15]),
  box([37, 44], [14, 17], [9, 14]),
];
/** The boxes' colours: each project's own, bottom first (Brick Workshop, Setlist, Roadtrip). */
const BOX_COLORS: readonly number[] = [RED, BRIGHT_GREEN, ORANGE];

const moved = (area: DeskBox): DeskBox => ({
  ...area,
  x: [area.x[0] + OFFSET, area.x[1] + OFFSET],
});

/** Where the portfolio app hangs what bricks can't show, and what each thing is, on the board. */
export const RETRO_DESK_ANCHORS = {
  pc: moved(PC),
  monitor: moved(MONITOR),
  /** The screen's face, recessed a stud behind the bezel: x and y span it, z is its plane. */
  screen: moved(SCREEN),
  keyboard: moved(KEYBOARD),
  mouse: moved(MOUSE_PAD),
  phone: moved(PHONE),
  mug: moved(MUG),
  lampBase: moved(LAMP_BASE),
  /** The lamp's dome; the light hangs just under it. */
  lampShade: moved(LAMP_SHADE),
  floppies: moved(FLOPPIES),
  cassettes: moved(CASSETTES),
  cube: moved(CUBE),
  duck: moved(DUCK),
  cactus: moved(CACTUS),
  palm: moved(PALM),
  succulent: moved(SUCCULENT),
  pencils: moved(PENCILS),
  /** The window's opening in the side wall; the sky goes just outside it. */
  window: moved(WINDOW),
  cork: moved(CORK),
  /** The poster's face, recessed a stud inside its frame on the back wall. */
  poster: moved(POSTER),
  shelf: moved(SHELF),
  /** The plate a visitor builds on: its top studs are at `y[1]`. */
  sandbox: moved(SANDBOX),
  boxes: BOXES.map(moved),
  boxColors: BOX_COLORS,
  /** Where a minifigure can stand: on the desk, by the Rubik's cube. */
  figure: { x: 41 + OFFSET, y: 1, z: 3 },
};

/** A deterministic hash in [0, 1) for scattering shades. */
function hash(...values: number[]) {
  let h = 2166136261;
  for (const value of values) {
    h ^= Math.round(value * 7919);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10007) / 10007;
}

/** Lays a 1-wide row along `axis`, one piece per run of a colour, split to stagger joints. */
function layRow(
  add: ExampleBrickAdder,
  kind: 'brick' | 'plate' | 'tile' | 'groove',
  axis: 'x' | 'z',
  fixed: number,
  from: number,
  to: number,
  y: number,
  colorAt: (at: number) => number | null,
  stagger = 0,
  /** The part for a lone cell of this colour, in place of a plain 1 x 1. */
  single?: (color: number) => string | undefined,
) {
  let at = from;
  while (at < to) {
    const color = colorAt(at);
    if (color === null) {
      at++;
      continue;
    }
    let end = at + 1;
    while (end < to && colorAt(end) === color) end++;
    if (kind === 'groove') {
      // Tongue-and-groove boards: 1 x 2 grooved bricks, a 1 x 1 where a run is odd, placed
      // first on odd courses so the joints alternate.
      let start = at;
      const one = () => {
        add('3005', color, axis === 'x' ? start : fixed, y, axis === 'x' ? fixed : start);
        start++;
      };
      if (stagger % 2 && end - start > 1) one();
      while (end - start >= 2) {
        add(
          '4216',
          color,
          axis === 'x' ? start : fixed,
          y,
          axis === 'x' ? fixed : start,
          axis === 'x' ? 90 : 0,
        );
        start += 2;
      }
      if (end - start === 1) one();
      at = end;
      continue;
    }
    const lone = end - at === 1 ? single?.(color) : undefined;
    if (lone) {
      add(lone, color, axis === 'x' ? at : fixed, y, axis === 'x' ? fixed : at);
      at = end;
      continue;
    }
    let length = end - at;
    let start = at;
    // Odd courses start long runs with a short piece, so joints don't line up course to course.
    if (stagger % 2 && length >= 4) {
      const first = length % 2 ? 3 : 2;
      addRun(
        add,
        kind,
        color,
        axis,
        axis === 'x' ? start : fixed,
        y,
        axis === 'x' ? fixed : start,
        first,
      );
      start += first;
      length -= first;
    }
    addRun(
      add,
      kind,
      color,
      axis,
      axis === 'x' ? start : fixed,
      y,
      axis === 'x' ? fixed : start,
      length,
    );
    at = end;
  }
}

/** The largest plate or brick the desk uses: 4 x 8 studs. */
const MAX_AREA = 32;
const FILLERS: Record<'plate' | 'brick', readonly [number, number, string][]> = {
  plate: [
    [4, 8, '3035'],
    [4, 6, '3032'],
    [4, 4, '3031'],
    [2, 8, '3034'],
    [2, 6, '3795'],
    [2, 4, '3020'],
    [2, 3, '3021'],
    [2, 2, '3022'],
    [1, 8, '3460'],
    [1, 6, '3666'],
    [1, 4, '3710'],
    [1, 3, '3623'],
    [1, 2, '3023b'],
    [1, 1, '3024'],
  ],
  brick: [
    [2, 8, '3007'],
    [2, 6, '2456'],
    [2, 4, '3001'],
    [2, 3, '3002'],
    [2, 2, '3003'],
    [1, 8, '3008'],
    [1, 6, '3009'],
    [1, 4, '3010'],
    [1, 3, '3622'],
    [1, 2, '3004'],
    [1, 1, '3005'],
  ],
};

/**
 * Lays every plate or brick bigger than 4 x 8 as smaller ones covering the same area. The big
 * ones (16 x 16 plates and the like) only fill hidden layers here: the desk's core, the inside of
 * the PC and the monitor. Each design a build uses is one more mesh to load, and a big plate's
 * hundreds of studs make it one of the heaviest, so the desk sticks to sizes it uses anyway.
 */
function withoutBigParts(add: ExampleBrickAdder): ExampleBrickAdder {
  return (partId, color, x, y, z, rotation = 0, options) => {
    const part = getPart(partId);
    const plain = (part.kind === 'plate' || part.kind === 'brick') && !part.family && !part.shape;
    if (!plain || part.width * part.depth <= MAX_AREA || options) {
      add(partId, color, x, y, z, rotation, options);
      return;
    }
    const turned = rotation === 90 || rotation === 270;
    const width = turned ? part.depth : part.width;
    const depth = turned ? part.width : part.depth;
    const fillers = FILLERS[part.kind as 'plate' | 'brick'];
    const used = Array.from({ length: depth }, () => new Array<boolean>(width).fill(false));
    for (let dz = 0; dz < depth; dz++)
      for (let dx = 0; dx < width; dx++) {
        if (used[dz][dx]) continue;
        for (const [short, long, filler] of fillers) {
          const shapes: [number, number, Rotation][] = [
            [long, short, 90],
            [short, long, 0],
          ];
          const fit = shapes.find(
            ([w, d]) =>
              dx + w <= width &&
              dz + d <= depth &&
              used.slice(dz, dz + d).every((row) => row.slice(dx, dx + w).every((cell) => !cell)),
          );
          if (!fit) continue;
          const [w, d, turn] = fit;
          // A filler's own footprint at rotation 0 runs `short` along x and `long` along z.
          add(filler, color, x + dx, y, z + dz, short === long ? 0 : turn);
          for (let row = dz; row < dz + d; row++) used[row].fill(true, dx, dx + w);
          break;
        }
      }
  };
}

/** `addAreaMap` lays its map from x = 0, z = 0; this shifts it to a corner. */
function shifted(add: ExampleBrickAdder, dx: number, dz: number): ExampleBrickAdder {
  return (partId, color, x, y, z, rotation, options) =>
    add(partId, color, x + dx, y, z + dz, rotation, options);
}

/** A rectangle of one character for `addAreaMap`. */
function rect(width: number, depth: number, char = 'a') {
  return Array.from({ length: depth }, () => char.repeat(width));
}

/**
 * Mounts a piece on the side stud of a 1 x 1 side-stud brick standing at x, y, z, its stud facing
 * `facing`; the brick goes in too. Returns false when the stud can't be reached.
 */
function addOnSideStud(
  add: ExampleBrickAdder,
  host: { x: number; y: number; z: number; color: number },
  facing: Facing,
  piece: { partId: string; color: number; rotation?: Rotation },
) {
  const rotation = ({ '-x': 0, '+z': 90, '+x': 180, '-z': 270 } as Record<Facing, Rotation>)[
    facing
  ];
  // The brick's body keeps to its cell; its stud reaches half a stud out of it.
  const x = facing === '-x' ? host.x - 0.5 : host.x;
  const z = facing === '-z' ? host.z - 0.5 : host.z;
  // Seated away from the board's edge, where the grid has room on every side, then moved back.
  const far = 16;
  const brick = {
    id: 'host',
    partId: '87087',
    color: host.color,
    x: x + far,
    y: host.y,
    z: z + far,
    rotation,
  };
  const seat = seatOnSideStuds(
    {
      id: 'piece',
      partId: piece.partId,
      color: piece.color,
      x: x + far,
      y: host.y,
      z: z + far,
      rotation: piece.rotation ?? 0,
      facing,
    },
    brick,
  );
  if (!seat) throw new Error(`retro-desk: no side stud facing ${facing} at ${host.x}, ${host.z}`);
  add('87087', host.color, x, host.y, z, rotation);
  const back = (value: number) => Math.round((value - far) * 100) / 100;
  add(piece.partId, piece.color, back(seat.x), seat.y, back(seat.z), seat.rotation, { facing });
}

/**
 * Outside the side wall, a strip of garden: grass with flowers, sprigs and tall grass, a
 * drainpipe from the gutter to the ground, and ivy climbing the low end of the wall.
 */
function addGarden(add: ExampleBrickAdder) {
  const strip = { x: SIDE_X - 2, z: [0, BACK_Z + 1] } as const;
  const ground = Array.from({ length: strip.z[1] - strip.z[0] }, (_, z) =>
    [0, 1].map((dx) => (hash(dx, z, 13) < 0.25 ? 'd' : 'g')).join(''),
  );
  addAreaMap(shifted(add, strip.x, strip.z[0]), ground, 0, {
    g: ['plate', GREEN],
    d: ['plate', DARK_GREEN],
  });
  // Flowers in clumps of one colour, sprigs and grass between them.
  for (const z of [0, 10]) {
    add('18674', DARK_GREEN, strip.x, 1, z);
    add('4727', GREEN, strip.x, 2, z);
    add('24866', RED, strip.x, 5, z);
  }
  for (const z of [5, 13, 20]) add('32607', DARK_GREEN, strip.x, 1, z);
  add('30093', GREEN, strip.x, 1, 22.5, 90);
  for (const z of [16, 17, 18]) add('6141', YELLOW, strip.x + (z % 2), 1, z);
  // The drainpipe, round bricks from the grass to the window sill, which holds it to the wall,
  // and on up to the cornice, with a hopper at the top.
  const pipe = { x: SIDE_X - 1, z: WINDOW.z[1] - 1 };
  for (let y = 1; y + 3 <= WINDOW.y[0] - 1; y += 3) add('3062b', DARK_GREY, pipe.x, y, pipe.z);
  let y = WINDOW.y[0];
  for (; y + 3 <= WALL_TOP - 1; y += 3) add('3062b', DARK_GREY, pipe.x, y, pipe.z);
  add('4589', DARK_GREY, pipe.x, y, pipe.z);
  // Ivy on side studs up the outside of the wall.
  for (const { z, y } of IVY)
    addOnSideStud(add, { x: SIDE_X, y, z, color: wallColor(z + 1, y) }, '-x', {
      partId: '2423',
      color: z === 8 ? GREEN : DARK_GREEN,
      rotation: 90,
    });
}

/** The desk: a plate core with a veneer of plank tiles, open only where something stands. */
function addDesk(add: ExampleBrickAdder, standing: (x: number, z: number) => boolean) {
  const width = DESK.x[1] - DESK.x[0];
  const depth = DESK.z[1] - DESK.z[0];
  addAreaMap(shifted(add, DESK.x[0], DESK.z[0]), rect(width, depth), 0, { a: ['plate', WALNUT] });
  // Planks run along x in mixed lengths; most are medium nougat, some lighter, a few dark.
  const PLANKS: readonly [number, string][] = [
    [8, '4162'],
    [6, '6636'],
    [4, '2431'],
    [3, '63864'],
    [2, '3069b'],
    [1, '3070b'],
  ];
  for (let z = DESK.z[0]; z < DESK.z[1]; z++) {
    let x = DESK.x[0];
    while (x < DESK.x[1]) {
      if (standing(x, z)) {
        x++;
        continue;
      }
      let end = x;
      while (end < DESK.x[1] && !standing(end, z)) end++;
      while (x < end) {
        const want = [8, 6, 4, 6, 3, 8][Math.floor(hash(x, z) * 6)];
        const [length, partId] = PLANKS.find(([size]) => size <= Math.min(want, end - x))!;
        const shade = hash(z, x, 3);
        // The front row is the darker edge banding.
        const color =
          z === DESK.z[0] ? WALNUT : shade < 0.68 ? MEDIUM_NOUGAT : shade < 0.9 ? NOUGAT : WALNUT;
        add(partId, color, x, 1, z, length > 1 ? 90 : 0);
        x += length;
      }
    }
  }
}

/** How high the side wall stands at each z: full at the back, stepping down to the front. */
function sideWallTop(z: number) {
  const CUT = [9, 12, 12, 18, 21, 24, 28, 31, 37, 40, 46, 52, 58];
  return z < CUT.length ? CUT[z] : WALL_TOP;
}

/** The colour of a wall cell along the wall at `at`, in the course starting at `y`. */
function wallColor(at: number, y: number) {
  if (y < RAIL_Y) {
    // Panelling: boards of reddish brown, a few lighter, with dark seams between them.
    if (at % 6 === 3) return DARK_BROWN;
    return hash(Math.floor((at + 3) / 6), 11) < 0.25 ? MEDIUM_NOUGAT : WALNUT;
  }
  // Pinstriped wallpaper.
  return at % 5 === 0 ? DARK_TAN : TAN;
}

/**
 * The poster, laid into the wall inside its frame as a grid of 1 x 1 bricks: a synthwave sunset, with stars in a dark sky,
 * a striped sun on the horizon and a pink grid running to it.
 */
function posterColor(x: number, y: number) {
  const row = (POSTER.y[1] - 3 - y) / 3; // 0 at the top
  const fromSun = Math.abs(x + 0.5 - (POSTER.x[0] + POSTER.x[1]) / 2);
  const sun = [0, 0, 2.5, 3, 3, 2.5][row] ?? 0;
  if (row <= 1) return hash(x, y, 9) < 0.18 ? WHITE : row === 0 ? DARK_BLUE : MEDIUM_LILAC;
  if (fromSun < sun) return row % 2 ? YELLOW : BRIGHT_LIGHT_ORANGE;
  if (row <= 4) return row === 4 ? MAGENTA : MEDIUM_LILAC;
  if (row === 5) return MAGENTA;
  return (x - POSTER.x[0]) % 3 === 1 || row === 7 ? PINK : BLACK;
}

/** The wallpaper's pinstripes are round 1 x 1 bricks, a little proud of their own shadow. */
function pinstripe(y: number) {
  return (color: number) => (y > RAIL_Y && color === DARK_TAN ? '3062b' : undefined);
}

/** The cork board: cork in two shades, set into the wall, with notes pinned to it. */
function corkColor(x: number, y: number) {
  const notes: Record<string, number> = {
    '4,31': YELLOW,
    '5,31': YELLOW,
    '7,43': YELLOW,
    '8,43': YELLOW,
  };
  return notes[`${x},${y}`] ?? (hash(x, y, 5) < 0.4 ? NOUGAT : MEDIUM_NOUGAT);
}

/** Notes pinned to the cork board on side studs, standing a little off it. */
const PINNED_NOTES = [
  { x: 3, y: 34, color: AZURE },
  { x: 7, y: 34, color: PINK },
  { x: 6, y: 37, color: WHITE },
  { x: 4, y: 40, color: YELLOW },
];
/** Where the dado moulding runs along the back wall's top panelling course, on side studs. */
const MOULDING = [1, 5, 33, 37, 41];
/** The plaque on the back of the back wall, in two rows of side-stud bricks. */
const PLAQUE = { x: [18, 30] as const, rows: [34, 37] as const };

function addWalls(add: ExampleBrickAdder) {
  const courses: number[] = [];
  for (let y = 0; y < RAIL_Y; y += 3) courses.push(y);
  for (let y = RAIL_Y + 1; y < WALL_TOP; y += 3) courses.push(y);
  const inside = (area: DeskBox, x: number, y: number) =>
    x >= area.x[0] && x < area.x[1] && y >= area.y[0] && y < area.y[1];
  const border = courses.at(-1)!;
  courses.forEach((y, course) => {
    // The back wall, x 0 to the board's edge. The top course is the border, done below.
    const moulding = y === RAIL_Y - 3;
    const plaque = (PLAQUE.rows as readonly number[]).includes(y);
    if (y !== border)
      layRow(
        add,
        y < RAIL_Y ? 'groove' : 'brick',
        'x',
        BACK_Z,
        0,
        ROOM_WIDTH,
        y,
        (x) =>
          (moulding && MOULDING.some((at) => x >= at && x < at + 4)) ||
          (plaque && x >= PLAQUE.x[0] && x < PLAQUE.x[1]) ||
          PINNED_NOTES.some((note) => note.x === x && note.y === y)
            ? null
            : inside(CORK, x, y)
              ? corkColor(x, y)
              : inside(POSTER, x, y)
                ? null
                : wallColor(x, y),
        course,
        pinstripe(y),
      );
    // The poster: a 1 x 1 brick a pixel, so each can take its own colour (the portfolio app
    // shows pictures on it, a pixel at a time).
    if (y >= POSTER.y[0] && y < POSTER.y[1])
      for (let x = POSTER.x[0]; x < POSTER.x[1]; x++) add('3005', posterColor(x, y), x, y, BACK_Z);
    // The side wall, cut away toward the front, with the window left open.
    const inWindow = (z: number) =>
      z >= WINDOW.z[0] && z < WINDOW.z[1] && y + 3 > WINDOW.y[0] - 1 && y < WINDOW.y[1] + 2;
    layRow(
      add,
      y < RAIL_Y ? 'groove' : 'brick',
      'z',
      SIDE_X,
      DESK.z[0],
      BACK_Z,
      y,
      (z) =>
        y + 3 > sideWallTop(z) ||
        inWindow(z) ||
        (y === border && z >= 13) ||
        (z === SWITCH.z && y === SWITCH.y) ||
        IVY.some((leaf) => leaf.z === z && leaf.y === y) ||
        SHUTTERS.some((shutter) => shutter.z === z && shutter.y === y)
          ? null
          : wallColor(z + 1, y),
      course + 1,
      pinstripe(y),
    );
  });

  // The wallpaper border along the top: tiles on side studs, dark red and tan.
  const tiles = (count: number) => (count % 2 ? TAN : DARK_RED);
  add('3005', DARK_RED, 0, border, BACK_Z);
  let n = 0;
  for (let x = 1; x + 4 <= ROOM_WIDTH; x += 4)
    for (const dx of [0, 2])
      if (dx === 0) addBorderHost(add, x, border, '-z', [tiles(n++), tiles(n++)]);
  addRun(add, 'brick', DARK_RED, 'x', 45, border, BACK_Z, 3);
  for (let z = 13; z + 4 <= 25; z += 4)
    addBorderHost(add, z, border, '+x', [tiles(n++), tiles(n++)]);
  add('3005', DARK_RED, SIDE_X, border, 25);
  // The dado moulding: dark tiles on side studs under the chair rail.
  for (const x of MOULDING)
    addSideStrip(add, x, RAIL_Y - 3, '-z', WALNUT, [DARK_BROWN, DARK_BROWN]);
  // The plaque on the back: a black strip over a gold one, like a display stand's label.
  for (let x = PLAQUE.x[0]; x < PLAQUE.x[1]; x += 4) {
    addSideStrip(add, x, PLAQUE.rows[1], '+z', BLACK, [BLACK, BLACK]);
    addSideStrip(add, x, PLAQUE.rows[0], '+z', BLACK, [PEARL_GOLD, PEARL_GOLD]);
  }
  // Notes pinned to the cork board.
  for (const note of PINNED_NOTES)
    addOnSideStud(add, { x: note.x, y: note.y, z: BACK_Z, color: MEDIUM_NOUGAT }, '-z', {
      partId: '3070b',
      color: note.color,
    });
  // Shutters either side of the window, outside.
  for (const { z, y } of SHUTTERS)
    addOnSideStud(add, { x: SIDE_X, y, z, color: wallColor(z + 1, y) }, '-x', {
      partId: '2431',
      color: DARK_GREEN,
    });
  // A light switch by the window.
  addOnSideStud(add, { x: SIDE_X, y: SWITCH.y, z: SWITCH.z, color: TAN }, '+x', {
    partId: '3070b',
    color: WHITE,
  });
  // A radiator under the window, on the chair rail.
  for (const y of [RAIL_Y + 1, RAIL_Y + 4])
    for (let z = WINDOW.z[0] + 1; z + 2 <= WINDOW.z[1] - 1; z += 2)
      add('2877', WHITE, SIDE_X + 1, y, z);

  // The window: a sill sticking into the room, two frames, and a lintel of two plates.
  const glazed = glazeWindows(add, 47);
  // The sill runs through the wall, out over the garden and into the room.
  addAreaMap(
    shifted(add, SIDE_X - 1, WINDOW.z[0]),
    rect(3, WINDOW.z[1] - WINDOW.z[0]),
    WINDOW.y[0] - 1,
    {
      a: ['plate', WHITE],
    },
  );
  layRow(add, 'tile', 'z', SIDE_X + 1, WINDOW.z[0], WINDOW.z[1], WINDOW.y[0], () => WHITE);
  for (let z = WINDOW.z[0]; z < WINDOW.z[1]; z += 4) glazed('60594', WHITE, SIDE_X, WINDOW.y[0], z);
  layRow(add, 'plate', 'z', SIDE_X, WINDOW.z[0], WINDOW.z[1], WINDOW.y[1], () => WHITE);
  layRow(add, 'plate', 'z', SIDE_X, WINDOW.z[0], WINDOW.z[1], WINDOW.y[1] + 1, () => TAN);

  // The chair rail: a plate course sticking a stud into the room along both walls.
  const rail = Array.from({ length: BACK_Z + 1 }, (_, z) =>
    Array.from({ length: ROOM_WIDTH }, (_, x) =>
      (x <= SIDE_X + 1 && sideWallTop(z) > RAIL_Y) || z >= BACK_Z - 1 ? 'r' : ' ',
    ).join(''),
  );
  addAreaMap(add, rail, RAIL_Y, { r: ['plate', DARK_BROWN] });
  // The cornice along the top of the full-height walls: a plate course a stud into the room and
  // curved slopes coving down to it.
  const crown = Array.from({ length: BACK_Z + 1 }, (_, z) =>
    Array.from({ length: ROOM_WIDTH }, (_, x) =>
      (x <= SIDE_X + 1 && sideWallTop(z) >= WALL_TOP) || z >= BACK_Z - 1 ? 'c' : ' ',
    ).join(''),
  );
  addAreaMap(add, crown, WALL_TOP, { c: ['plate', DARK_BROWN] });
  for (let x = 0; x < ROOM_WIDTH; x++) add('11477', WALNUT, x, WALL_TOP + 1, BACK_Z - 1, 0);
  for (let z = 0; z < BACK_Z - 1; z++)
    if (sideWallTop(z) >= WALL_TOP) add('11477', WALNUT, SIDE_X, WALL_TOP + 1, z, 270);
}

/** A 1 x 4 brick with side studs in the wall's top course, two 1 x 2 tiles on its face. */
function addBorderHost(
  add: ExampleBrickAdder,
  along: number,
  y: number,
  facing: '-z' | '+x',
  colors: [number, number],
) {
  addSideStrip(add, along, y, facing, DARK_RED, colors);
}

/**
 * A 1 x 4 brick with side studs standing in a wall course, its studs facing into the room (-z on
 * the back wall, +x on the side wall) or out of the back (+z), with two 1 x 2 tiles on them.
 */
function addSideStrip(
  add: ExampleBrickAdder,
  along: number,
  y: number,
  facing: '-z' | '+x' | '+z',
  hostColor: number,
  colors: [number, number],
) {
  const back = facing !== '+x';
  const host =
    facing === '-z'
      ? { partId: '30414', x: along, z: BACK_Z - 0.5, rotation: 270 as Rotation }
      : facing === '+z'
        ? { partId: '30414', x: along, z: BACK_Z, rotation: 90 as Rotation }
        : { partId: '30414', x: SIDE_X, z: along, rotation: 180 as Rotation };
  const brick = { id: 'host', color: hostColor, y, ...host };
  add(host.partId, hostColor, host.x, y, host.z, host.rotation);
  colors.forEach((color, index) => {
    const at = along + index * 2;
    const seat = seatOnSideStuds(
      {
        id: 'tile',
        partId: '3069b',
        color,
        x: back ? at : SIDE_X + 1,
        y,
        z: facing === '-z' ? BACK_Z - 1 : facing === '+z' ? BACK_Z + 1 : at,
        // Turned so the tile lies along the wall, a stud tall.
        rotation: 90,
        facing,
      },
      brick,
    );
    if (!seat) throw new Error(`retro-desk: no border stud at ${at}`);
    add('3069b', color, seat.x, seat.y, seat.z, seat.rotation, { facing });
  });
}

/** Posts and rails a stud proud of the back wall, standing on the chair rail. */
function addPost(add: ExampleBrickAdder, x: number, from: number, to: number, color: number) {
  for (let y = from; y + 3 <= to; y += 3) add('3005', color, x, y, BACK_Z - 1);
  for (let y = from + Math.floor((to - from) / 3) * 3; y < to; y++)
    add('3024', color, x, y, BACK_Z - 1);
}

function addCorkAndPoster(add: ExampleBrickAdder) {
  const front = BACK_Z - 1;
  // The cork board's frame: posts either side, a rail below and a plate across the top.
  addPost(add, CORK.x[0] - 1, RAIL_Y + 1, CORK.y[1], DARK_BROWN);
  addPost(add, CORK.x[1], RAIL_Y + 1, CORK.y[1], DARK_BROWN);
  layRow(add, 'brick', 'x', front, CORK.x[0], CORK.x[1], RAIL_Y + 1, () => DARK_BROWN);
  layRow(add, 'plate', 'x', front, CORK.x[0] - 1, CORK.x[1] + 1, CORK.y[1], () => DARK_BROWN);
  // Pins on the rail.
  add('98138', RED, CORK.x[0] + 1, RAIL_Y + 4, front);
  add('98138', BLUE, CORK.x[0] + 5, RAIL_Y + 4, front);
  // The poster's frame, black, the poster recessed inside it.
  addPost(add, POSTER.x[0] - 1, RAIL_Y + 1, POSTER.y[1], BLACK);
  addPost(add, POSTER.x[1], RAIL_Y + 1, POSTER.y[1], BLACK);
  layRow(add, 'brick', 'x', front, POSTER.x[0], POSTER.x[1], RAIL_Y + 1, () => BLACK);
  // Across the top: one long plate from the left post, and a short one on the right post.
  add('60479', BLACK, POSTER.x[0] - 1, POSTER.y[1], front, 90);
  add('3024', BLACK, POSTER.x[1], POSTER.y[1], front);
  layRow(add, 'tile', 'x', front, POSTER.x[0] - 1, POSTER.x[1] + 1, POSTER.y[1] + 1, () => BLACK);
}

function addShelf(add: ExampleBrickAdder) {
  const shelfY = SHELF.y[0];
  // Posts: on the cork board's frame, and one more behind the monitor.
  addPost(add, CORK.x[0] - 1, CORK.y[1] + 1, shelfY, DARK_BROWN);
  addPost(add, CORK.x[1], CORK.y[1] + 1, shelfY, DARK_BROWN);
  addPost(add, 19, RAIL_Y + 1, shelfY, DARK_BROWN);
  // The board, two studs deep.
  addAreaMap(shifted(add, SHELF.x[0], SHELF.z[0]), rect(SHELF.x[1] - SHELF.x[0], 2), shelfY, {
    a: ['plate', WALNUT],
  });
  // Books, spines out, in muted colours and three heights; one lies flat to break the row.
  const y = shelfY + 1;
  const books = [DARK_RED, DARK_GREEN, DARK_BLUE, TAN, BLACK, DARK_RED, WALNUT, DARK_TAN];
  let x = SHELF.x[0] + 1;
  for (let index = 0; index < 9; index++, x++) {
    const color = books[index % books.length];
    add('3004', color, x, y, SHELF.z[0]);
    const tall = hash(index, 7);
    if (tall > 0.45) add('3023b', color, x, y + 3, SHELF.z[0]);
    if (tall > 0.8) add('3004', color, x, y + 4, SHELF.z[0]);
  }
  // The book lying flat, with a mug-sized trophy on it.
  add('3021', DARK_BLUE, x + 1, y, SHELF.z[0], 90);
  add('3021', WHITE, x + 1, y + 1, SHELF.z[0], 90);
  add('3021', DARK_BLUE, x + 1, y + 2, SHELF.z[0], 90);
  add('4032a', PEARL_GOLD, x + 1, y + 3, SHELF.z[0]);
  add('3062b', PEARL_GOLD, x + 1, y + 4, SHELF.z[0]);
  // A floppy box: a grey box of disks standing in it.
  const fx = x + 5;
  add('3021', DARK_GREY, fx, y, SHELF.z[0], 90);
  layRow(add, 'plate', 'x', SHELF.z[0], fx, fx + 3, y + 1, () => DARK_GREY);
  layRow(add, 'plate', 'x', SHELF.z[0] + 1, fx, fx + 3, y + 1, () => DARK_GREY);
  [BLACK, BLUE, RED].forEach((color, index) => add('3069b', color, fx + index, y + 2, SHELF.z[0]));
  // A potted plant at the end, flowering.
  const px = SHELF.x[1] - 2;
  add('3941', ORANGE, px, y, SHELF.z[0]);
  add('18674', DARK_BROWN, px, y + 3, SHELF.z[0]);
  add('4727', GREEN, px, y + 4, SHELF.z[0]);
  add('24866', YELLOW, px, y + 7, SHELF.z[0]);
}

function addCurtains(add: ExampleBrickAdder) {
  const left = [WINDOW.z[0] - 2, WINDOW.z[0] - 1];
  const right = [WINDOW.z[1], WINDOW.z[1] + 1];
  const top = 46;
  for (const z of [...left, ...right])
    for (let y = RAIL_Y + 1; y + 3 <= top; y += 3)
      // Pleats: the folds catch the light differently, so mix two reds.
      add('3062b', hash(z, y) < 0.3 ? RED : DARK_RED, SIDE_X + 1, y, z);
  // The rod, resting on the curtains.
  layRow(add, 'plate', 'z', SIDE_X + 1, left[0], right[1] + 1, top, () => DARK_BROWN);
}

/** The desktop PC: a beige case with floppy slots, a rainbow badge and its lights. */
function addPc(add: ExampleBrickAdder) {
  const width = PC.x[1] - PC.x[0];
  const depth = PC.z[1] - PC.z[0];
  const at = shifted(add, PC.x[0], PC.z[0]);
  addAreaMap(at, rect(width, depth), PC.y[0], { a: ['brick', TAN] });
  const rainbow = [RED, ORANGE, YELLOW, GREEN, BLUE];
  for (let layer = 0; layer < 6; layer++) {
    const y = PC.y[0] + 3 + layer;
    const front = Array.from({ length: width }, (_, dx) => {
      const x = PC.x[0] + dx;
      if (x >= 12 && x < 16 && layer >= 1) return layer - 1 < rainbow.length ? 'r' : 'f';
      if (x >= 20 && x < 30 && (layer === 1 || layer === 3)) return 's';
      if (x === 30 && layer === 2) return 'p';
      if (x === 30 && layer === 4) return 't';
      return 'f';
    }).join('');
    addAreaMap(at, [front, ...rect(width, depth - 1, 'b')], y, {
      f: ['plate', TAN],
      b: ['plate', TAN],
      r: ['plate', rainbow[Math.min(layer - 1, rainbow.length - 1)] ?? TAN],
      s: ['plate', BLACK],
      p: ['plate', TRANS_GREEN],
      t: ['plate', TRANS_RED],
    });
  }
  // The top, tiled round where the monitor stands.
  const under = (x: number, z: number) =>
    (z >= MONITOR.z[0] && z < 16 && x >= MONITOR.x[0] && x < MONITOR.x[1]) ||
    (z >= 16 && z < 20 && x >= 12 && x < 30) ||
    (z >= 20 && z < 22 && x >= 14 && x < 28);
  const lid = Array.from({ length: depth }, (_, dz) =>
    Array.from({ length: width }, (_, dx) => (under(PC.x[0] + dx, PC.z[0] + dz) ? ' ' : 't')).join(
      '',
    ),
  );
  addAreaMap(at, lid, PC.y[1], { t: ['tile', TAN] });
}

/** The CRT on the case: a bezel a stud proud of a recessed screen, and a back that tapers. */
function addMonitor(add: ExampleBrickAdder) {
  const [x0, x1] = MONITOR.x;
  const bezel = MONITOR.z[0];
  // The body behind the screen: courses of 4-deep bricks, joints alternating.
  const width = x1 - x0;
  for (let y = MONITOR.y[0], course = 0; y + 3 <= MONITOR.y[1] - 1; y += 3, course++) {
    const row = course % 2 ? 'aaaabbbbbbbbbbbbcccc' : 'aaaaaaaaaabbbbbbbbbb';
    // The face behind the bezel is the dark glass of the screen, in scanlines of two darks.
    const glass = Array.from({ length: width }, (_, dx) =>
      x0 + dx >= SCREEN.x[0] && x0 + dx < SCREEN.x[1] && y >= SCREEN.y[0] && y < SCREEN.y[1]
        ? 'g'
        : row[dx],
    ).join('');
    addAreaMap(shifted(add, x0, bezel + 1), [glass, ...Array(3).fill(row.slice(0, width))], y, {
      a: ['brick', TAN],
      b: ['brick', TAN],
      c: ['brick', TAN],
      g: ['brick', course % 2 ? DARK_BLUE : BLACK],
    });
  }
  addAreaMap(shifted(add, x0, bezel + 1), rect(width, 4), MONITOR.y[1] - 1, {
    a: ['plate', TAN],
  });
  // The tapering back: two steps, each topped with 45° slopes falling away to the back.
  const steps = [
    { x: [12, 30], z: [16, 20], top: 43, color: TAN },
    { x: [14, 28], z: [20, 22], top: 37, color: DARK_TAN },
  ] as const;
  for (const step of steps) {
    const stepWidth = step.x[1] - step.x[0];
    const stepDepth = step.z[1] - step.z[0];
    for (let y = MONITOR.y[0], course = 0; y + 3 <= step.top; y += 3, course++) {
      // A dark band of vents along the sides.
      const vent = course === 6;
      addAreaMap(shifted(add, step.x[0], step.z[0]), rect(stepWidth, stepDepth), y, {
        a: ['brick', vent ? DARK_TAN : step.color],
      });
    }
    addAreaMap(shifted(add, step.x[0], step.z[0]), rect(stepWidth, stepDepth), step.top, {
      a: ['plate', step.color],
    });
    for (let x = step.x[0]; x < step.x[1]; x += 2)
      add('3039', step.color, x, step.top + 1, step.z[0], 180);
    if (stepDepth > 2)
      layRow(add, 'tile', 'x', step.z[0] + 2, step.x[0], step.x[1], step.top + 1, () => step.color);
    if (stepDepth > 3)
      layRow(add, 'tile', 'x', step.z[0] + 3, step.x[0], step.x[1], step.top + 1, () => step.color);
  }

  // The bezel: a chin with knobs and a power light, columns either side, a bar across the top.
  const [sx0, sx1] = SCREEN.x;
  const [sy0, sy1] = SCREEN.y;
  layRow(add, 'brick', 'x', bezel, x0, x1, MONITOR.y[0], () => TAN);
  const knobs = [24, 26];
  const led = 28;
  layRow(
    add,
    'brick',
    'x',
    bezel,
    x0,
    x1,
    MONITOR.y[0] + 3,
    (x) => (knobs.includes(x) || x === led ? null : TAN),
    1,
  );
  for (const x of knobs)
    addOnSideStud(add, { x, y: MONITOR.y[0] + 3, z: bezel, color: TAN }, '-z', {
      partId: '6141',
      color: DARK_GREY,
    });
  addOnSideStud(add, { x: led, y: MONITOR.y[0] + 3, z: bezel, color: TAN }, '-z', {
    partId: '6141',
    color: TRANS_GREEN,
  });
  for (const [from, to] of [
    [x0, sx0],
    [sx1, x1],
  ]) {
    for (let y = sy0; y + 3 <= sy1; y += 3) {
      // Two sticky notes on the left of the bezel, on side studs.
      const note = from === x0 ? STICKY_NOTES.find((entry) => entry.y === y) : undefined;
      layRow(add, 'brick', 'x', bezel, from, to, y, (x) => (note?.x === x ? null : TAN));
      if (note)
        addOnSideStud(add, { x: note.x, y, z: bezel, color: TAN }, '-z', {
          partId: '3070b',
          color: note.color,
        });
    }
    for (let y = sy0 + Math.floor((sy1 - sy0) / 3) * 3; y < sy1; y++)
      layRow(add, 'plate', 'x', bezel, from, to, y, () => TAN);
  }
  // The ledge under the screen, tiled smooth.
  layRow(add, 'tile', 'x', bezel, sx0, sx1, sy0, () => TAN);
  // Two long bricks across the top, each reaching down onto a column.
  add('6111', TAN, x0, sy1, bezel, 90);
  add('6111', TAN, x0 + 10, sy1, bezel, 90);
  // The top: vent grilles in rows, plain tiles round them, and the duck's spot left open.
  const top = MONITOR.y[1];
  for (let z = MONITOR.z[0]; z < MONITOR.z[1]; z++)
    for (let x = x0; x < x1;) {
      if (x >= DUCK.x[0] && x < DUCK.x[1] && z >= DUCK.z[0]) {
        x = DUCK.x[1];
        continue;
      }
      const vent = z > bezel && z < MONITOR.z[1] - 1 && x >= 13 && x + 2 <= 25 && (x - 13) % 3 < 2;
      if (vent && (x - 13) % 3 === 0) {
        add('2412b', DARK_TAN, x, top, z, 90);
        x += 2;
      } else {
        add('3070b', TAN, x, top, z);
        x++;
      }
    }
}

/** A beige keyboard: a stepped case, light alpha keys, grey modifiers and an orange Escape. */
function addKeyboard(add: ExampleBrickAdder) {
  const [x0, x1] = KEYBOARD.x;
  const [z0, z1] = KEYBOARD.z;
  const width = x1 - x0;
  addAreaMap(shifted(add, x0, z0), rect(width, z1 - z0), 1, { a: ['plate', TAN] });
  // The raised back half, two rows of keys up a plate, and the bezel all round.
  addAreaMap(shifted(add, x0, z0 + 3), rect(width, z1 - z0 - 3), 2, { a: ['plate', TAN] });
  layRow(add, 'tile', 'x', z0, x0, x1, 2, () => TAN);
  layRow(add, 'tile', 'x', z1 - 1, x0, x1, 3, (x) => (x >= x1 - 4 && x < x1 - 1 ? null : TAN));
  // Three status lights on the back bezel.
  for (let x = x1 - 4; x < x1 - 1; x++)
    add('98138', x === x1 - 4 ? TRANS_GREEN : BLACK, x, 3, z1 - 1);
  for (const z of [z0 + 1, z0 + 2]) {
    add('3070b', TAN, x0, 2, z);
    add('3070b', TAN, x1 - 1, 2, z);
  }
  for (const z of [z0 + 3, z0 + 4]) {
    add('3070b', TAN, x0, 3, z);
    add('3070b', TAN, x1 - 1, 3, z);
  }
  const numpad = x1 - 6;
  const space = [x0 + 5, x0 + 12];
  for (let z = z0 + 1; z < z1 - 1; z++) {
    const y = z < z0 + 3 ? 2 : 3;
    for (let x = x0 + 1; x < x1 - 1; x++) {
      if (x === numpad - 1) {
        add('3070b', TAN, x, y, z); // the gap before the numpad
        continue;
      }
      if (z === z0 + 1 && x >= space[0] && x < space[1]) continue;
      const modifier =
        x === x0 + 1 || x === numpad - 2 || x >= numpad || (z === z0 + 1 && x >= space[1]);
      const color =
        x === x0 + 1 && z === z1 - 2
          ? ORANGE
          : x === numpad - 2 && z === z0 + 2
            ? DARK_TAN
            : modifier
              ? LIGHT_GREY
              : VERY_LIGHT_GREY;
      add('54200', color, x, y, z, 0);
    }
  }
  layRow(add, 'plate', 'x', z0 + 1, space[0], space[1], 2, () => TAN);
  layRow(add, 'tile', 'x', z0 + 1, space[0], space[1], 3, () => VERY_LIGHT_GREY);
}

function addMouse(add: ExampleBrickAdder) {
  const [x0, x1] = MOUSE_PAD.x;
  const [z0, z1] = MOUSE_PAD.z;
  addAreaMap(shifted(add, x0, z0), rect(x1 - x0, z1 - z0), 1, { a: ['plate', DARK_BLUE] });
  // The ball mouse: a body with a curved back and two buttons, the pad tiled round it.
  const mx = x0 + 2;
  const mz = z0 + 2;
  add('3021', TAN, mx, 2, mz);
  add('3070b', DARK_TAN, mx, 3, mz);
  add('3070b', DARK_TAN, mx + 1, 3, mz);
  add('15068', TAN, mx, 3, mz + 1, 0);
  const pad = Array.from({ length: z1 - z0 }, (_, dz) =>
    Array.from({ length: x1 - x0 }, (_, dx) =>
      dx >= 2 && dx < 4 && dz >= 2 && dz < 5 ? ' ' : 't',
    ).join(''),
  );
  addAreaMap(shifted(add, x0, z0), pad, 2, { t: ['tile', DARK_BLUE] });
}

/** A red anglepoise: a round foot, a thick post, an arm climbing toward the keyboard, a dome. */
function addLamp(add: ExampleBrickAdder) {
  const [bx] = LAMP_BASE.x;
  const [bz] = LAMP_BASE.z;
  add('60474', RED, bx, 1, bz);
  // The post is 2 x 2 throughout, so each joint holds the arm on four studs; a black collar
  // marks the hinge.
  add('3941', RED, bx + 1, 2, bz + 1);
  add('3941', RED, bx + 1, 5, bz + 1);
  add('4032a', BLACK, bx + 1, 8, bz + 1);
  add('3941', RED, bx + 1, 9, bz + 1);
  // The arm: 2 x 2 plates, each a stud further toward the front or the right than the one it
  // stands on, so every joint shares two studs.
  let [x, z] = [bx + 1, bz + 1];
  let y = 12;
  for (let step = 0; step < 8; step++, y++) {
    add('3022', step === 3 ? BLACK : RED, x, y, z);
    if (step % 2) z--;
    else x++;
  }
  // The dome sits centred on the last plate.
  add('3960', RED, x - 1, y, z);
}

/** A push-button phone: keypad in grey, the handset resting across the top. */
function addPhone(add: ExampleBrickAdder) {
  const [x0] = PHONE.x;
  const [z0] = PHONE.z;
  add('3031', TAN, x0, 1, z0);
  layRow(add, 'brick', 'x', z0 + 3, x0, x0 + 4, 2, () => TAN);
  for (let dz = 0; dz < 3; dz++)
    for (let dx = 1; dx < 4; dx++)
      add('3070b', dx === 3 && dz === 0 ? RED : DARK_GREY, x0 + dx, 2, z0 + dz);
  for (let dz = 0; dz < 3; dz++) add('3070b', TAN, x0, 2, z0 + dz);
  // The handset, on its cradle.
  add('6141', DARK_TAN, x0, 5, z0 + 3);
  add('6141', DARK_TAN, x0 + 3, 5, z0 + 3);
  add('2431', TAN, x0, 6, z0 + 3, 90);
}

function addMug(add: ExampleBrickAdder) {
  const [x] = MUG.x;
  const [z] = MUG.z;
  add('3941', WHITE, x, 1, z);
  add('4032a', RED, x, 4, z);
  add('3941', WHITE, x, 5, z);
  add('14769', DARK_BROWN, x, 8, z);
}

/** Floppy disks in a stack, cassettes beside them, and a half-solved Rubik's cube. */
function addMedia(add: ExampleBrickAdder) {
  const [fx] = FLOPPIES.x;
  const [fz] = FLOPPIES.z;
  [BLACK, DARK_BLUE, RED, BLACK, BLUE].forEach((color, index) =>
    add('3022', color, fx, 1 + index, fz),
  );
  add('3069b', LIGHT_GREY, fx, 6, fz + 1, 90);
  add('3070b', WHITE, fx, 6, fz);
  add('3070b', WHITE, fx + 1, 6, fz);

  const [cx] = CASSETTES.x;
  const [cz] = CASSETTES.z;
  for (const [level, shell] of [
    [1, BLACK],
    [2, DARK_GREY],
  ] as const) {
    add('3020', shell, cx, level, cz, 90);
  }
  add('2431', WHITE, cx, 3, cz, 90);
  add('98138', BLACK, cx, 3, cz + 1);
  add('98138', WHITE, cx + 1, 3, cz + 1);
  add('98138', WHITE, cx + 2, 3, cz + 1);
  add('98138', BLACK, cx + 3, 3, cz + 1);

  const [ux] = CUBE.x;
  const [uz] = CUBE.z;
  const faces = [WHITE, YELLOW, RED, ORANGE, BLUE, GREEN];
  let n = 0;
  for (let dz = 0; dz < 2; dz++)
    for (let dx = 0; dx < 2; dx++) {
      add('3005', faces[n++ % faces.length], ux + dx, 1, uz + dz);
      // The top layer is solved: all white.
      add('3024', faces[(n + 3) % faces.length], ux + dx, 4, uz + dz);
      add('3070b', WHITE, ux + dx, 5, uz + dz);
    }
}

/** The rubber duck on the monitor, facing the room: beak forward, tail up at the back. */
function addDuck(add: ExampleBrickAdder) {
  const [x] = DUCK.x;
  const [z] = DUCK.z;
  const y = DUCK.y[0];
  add('3020', YELLOW, x, y, z);
  add('3002', YELLOW, x, y + 1, z);
  add('54200', YELLOW, x, y + 1, z + 3, 180);
  add('54200', YELLOW, x + 1, y + 1, z + 3, 180);
  add('30367c', YELLOW, x, y + 4, z + 1);
  add('54200', ORANGE, x, y + 4, z, 0);
  add('54200', ORANGE, x + 1, y + 4, z, 0);
}

/** A potted cactus with arms on rounded plates, flowering on top. */
function addSandbox(add: ExampleBrickAdder) {
  const [x] = SANDBOX.x;
  const [z] = SANDBOX.z;
  add('3958', GREEN, x, 1, z);
  add('3001', RED, x + 1, 2, z + 3, 90);
  add('3003', YELLOW, x + 3, 2, z + 1);
}

function addCactus(add: ExampleBrickAdder) {
  const [x] = CACTUS.x;
  const [z] = CACTUS.z;
  add('3941', NOUGAT, x, 1, z);
  add('4032a', DARK_BROWN, x, 4, z);
  add('3062b', GREEN, x, 5, z);
  add('35480', GREEN, x, 8, z);
  add('3062b', GREEN, x, 9, z);
  add('3062b', GREEN, x + 1, 9, z);
  add('3062b', DARK_GREEN, x, 12, z);
  add('98138', PINK, x, 15, z);
  add('6141', DARK_GREEN, x + 1, 12, z);
  // A sprig growing at the foot of the cactus.
  add('32607', DARK_GREEN, x + 1, 5, z);
}

/** A succulent in a pot on the right of the desk, and a pencil cup by the phone. */
function addDeskBits(add: ExampleBrickAdder) {
  const [sx] = SUCCULENT.x;
  const [sz] = SUCCULENT.z;
  add('3941', WHITE, sx, 1, sz);
  add('18674', DARK_BROWN, sx, 4, sz);
  add('4727', DARK_GREEN, sx, 5, sz);
  add('24866', RED, sx, 8, sz);
  const [px] = PENCILS.x;
  const [pz] = PENCILS.z;
  add('3941', DARK_GREY, px, 1, pz);
  for (const [dx, dz, color] of [
    [0, 0, YELLOW],
    [1, 1, RED],
    [1, 0, BLUE],
  ] as const) {
    add('3062b', color, px + dx, 4, pz + dz);
    add('4589', dx === 1 && dz === 0 ? BLUE : TAN, px + dx, 7, pz + dz);
  }
}

/** An 80s potted palm: a pot, a stem and two layers of big leaves. */
function addPalm(add: ExampleBrickAdder) {
  const [x] = PALM.x;
  const [z] = PALM.z;
  add('3941', TAN, x, 1, z);
  add('18674', DARK_BROWN, x, 4, z);
  // The stem stands on the jumper's centre stud; each canopy hangs on it by its own centre.
  const [sx, sz] = [x + 0.5, z + 0.5];
  add('3062b', WALNUT, sx, 5, sz);
  add('3062b', WALNUT, sx, 8, sz);
  add('2417', GREEN, sx - 2, 11, sz - 3);
  add('3062b', WALNUT, sx, 12, sz);
  add('2417', DARK_GREEN, sx - 2, 15, sz - 3);
  add('32607', GREEN, sx - 1, 16, sz - 3);
}

/** The project boxes: solid blocks, tiled on top except where the next box stands. */
function addBoxes(add: ExampleBrickAdder) {
  // A plate of veneer under the pile, so the bottom box stands on the desk's surface rather than
  // a plate down in it, its whole face showing.
  const [bottom] = BOXES;
  addAreaMap(
    shifted(add, bottom.x[0], bottom.z[0]),
    rect(bottom.x[1] - bottom.x[0], bottom.z[1] - bottom.z[0]),
    1,
    { a: ['plate', MEDIUM_NOUGAT] },
  );
  BOXES.forEach((slot, index) => {
    const above = BOXES[index + 1];
    const width = slot.x[1] - slot.x[0];
    const depth = slot.z[1] - slot.z[0];
    const at = shifted(add, slot.x[0], slot.z[0]);
    let y = slot.y[0];
    while (y < slot.y[1] - 1) {
      const kind = slot.y[1] - 1 - y >= 3 ? 'brick' : 'plate';
      addAreaMap(at, rect(width, depth), y, { a: [kind, BOX_COLORS[index]] });
      y += kind === 'brick' ? 3 : 1;
    }
    const under = (x: number, z: number) =>
      !!above && x >= above.x[0] && x < above.x[1] && z >= above.z[0] && z < above.z[1];
    const lid = Array.from({ length: depth }, (_, dz) =>
      Array.from({ length: width }, (_, dx) =>
        under(slot.x[0] + dx, slot.z[0] + dz) ? 'p' : 't',
      ).join(''),
    );
    addAreaMap(at, lid, y, { t: ['tile', WHITE], p: ['plate', BOX_COLORS[index]] });
  });
}

/** Cells of the desk top that something stands on, so the veneer leaves their studs open. */
function standingOnDesk(x: number, z: number) {
  const on = (area: DeskBox) => x >= area.x[0] && x < area.x[1] && z >= area.z[0] && z < area.z[1];
  return (
    [
      PC,
      KEYBOARD,
      MOUSE_PAD,
      PHONE,
      MUG,
      FLOPPIES,
      CASSETTES,
      CUBE,
      CACTUS,
      SANDBOX,
      PALM,
      SUCCULENT,
      PENCILS,
      ...BOXES,
    ].some(on) ||
    (x >= LAMP_BASE.x[0] && x < LAMP_BASE.x[1] && z >= LAMP_BASE.z[0] && z < LAMP_BASE.z[1])
  );
}

export const retroDesk: ExampleDefinition = {
  id: 'retro-desk',
  name: 'Retro Desk',
  tags: ['interior', 'props', 'portfolio'],
  expectedPieceCount: 2105,
  buildArea: RETRO_DESK_BOARD,
  brickIdPrefix: 'retro-desk',
  build(drawn) {
    const add = withoutBigParts(shifted(drawn, OFFSET, 0));
    addGarden(add);
    addDesk(add, standingOnDesk);
    addWalls(add);
    addCorkAndPoster(add);
    addShelf(add);
    addCurtains(add);
    addPc(add);
    addMonitor(add);
    addKeyboard(add);
    addMouse(add);
    addLamp(add);
    addPhone(add);
    addMug(add);
    addMedia(add);
    addDuck(add);
    addCactus(add);
    addSandbox(add);
    addPalm(add);
    addDeskBits(add);
    addBoxes(add);
  },
};
