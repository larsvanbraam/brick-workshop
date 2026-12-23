import { addRing, addRun } from '@brick-workshop/engine/examples/layout';
import type { Rotation } from '@brick-workshop/engine';
import type { Piece } from '@brick-workshop/game/world/houses.ts';

/**
 * Brickami's one-of-a-kind buildings, each a shape of its own so the city has something to steer by:
 * and the glass office towers that stand among the brick ones.
 */

export type Add = (
  partId: string,
  color: number,
  x: number,
  y: number,
  z: number,
  rotation?: Rotation,
) => void;

export function pile() {
  const pieces: Piece[] = [];
  const add: Add = (partId, color, x, y, z, rotation = 0) =>
    void pieces.push({ partId, color, x, y, z, rotation });
  return { pieces, add };
}

const GLASS = 43;
/** Plates two studs wide, by length. */
export const WIDE: Readonly<Record<number, string>> = {
  2: '3022',
  4: '3020',
  6: '3795',
  8: '3034',
  10: '3832',
  12: '2445',
  14: '91988',
  16: '4282',
};

export interface Box {
  x: number;
  z: number;
  /** Studs along x and z, both even. */
  w: number;
  d: number;
}

/** An even length cut into plates of at most fourteen, none shorter than six where it can be. */
function spans(length: number): number[] {
  const count = Math.ceil(length / 14);
  const out: number[] = [];
  let left = length;
  for (let i = count; i > 0; i--) {
    const size = Math.ceil(left / i / 2) * 2;
    out.push(size);
    left -= size;
  }
  return out;
}

/** A floor of plates over a box, laid along z or x; `cuts` says where they meet. */
export function floor(
  add: Add,
  { x, z, w, d }: Box,
  y: number,
  color: number,
  along: 'x' | 'z' = 'z',
  cuts = spans(along === 'z' ? d : w),
) {
  let at = 0;
  for (const size of cuts) {
    for (let i = 0; i < (along === 'z' ? w : d); i += 2)
      if (along === 'z') add(WIDE[size]!, color, x + i, y, z + at);
      else add(WIDE[size]!, color, x + at, y, z + i, 90);
    at += size;
  }
}

/**
 * Walls round a box, a colour for each course from the bottom, and inside a wall under every joint of
 * the floor to come that would otherwise hang in the air. Gives the height of their top.
 */
export function walls(
  add: Add,
  box: Box,
  y: number,
  colors: readonly number[],
  open: (x: number, z: number, course: number) => boolean = () => false,
) {
  const { x, z, w, d } = box;
  const cuts = spans(d);
  colors.forEach((color, course) => {
    addRing(add, 'brick', color, x, z, w, d, y + course * 3, course, (cx, cz) =>
      open(cx - x, cz - z, course),
    );
    let at = 0;
    cuts.slice(0, -1).forEach((size, i) => {
      if (i) addRun(add, 'brick', 71, 'x', x + 1, y + course * 3, z + at, w - 2);
      at += size;
    });
  });
  return y + colors.length * 3;
}

export const repeat = (colors: readonly number[], times: number) =>
  Array.from({ length: times }, () => colors).flat();

/** A doorway in the middle of the front (+z), four studs wide and six bricks tall. */
const doorway =
  ({ w, d }: Box) =>
  (x: number, z: number, course: number) =>
    z === d - 1 && course < 6 && x >= w / 2 - 2 && x < w / 2 + 2;

/** The cells of a disc `size` studs across, as the run each row of z covers. */
function disc(size: number) {
  const r = size / 2;
  return Array.from({ length: size }, (_, z) => {
    const half = Math.sqrt(Math.max(0, r * r - (z + 0.5 - r) ** 2));
    const from = Math.round(r - half);
    return { from, to: size - from };
  });
}

/** One course of a round wall: the rim of a disc, its runs laid the other way every course. */
export function roundCourse(
  add: Add,
  size: number,
  x: number,
  y: number,
  z: number,
  color: number,
  course: number,
  open: (x: number, z: number) => boolean = () => false,
) {
  const rows = disc(size);
  const inside = (cx: number, cz: number) => {
    const row = rows[cz];
    return !!row && cx >= row.from && cx < row.to;
  };
  // Corners count as touching the outside, so the rim holds together all the way round.
  const rim = (cx: number, cz: number) =>
    inside(cx, cz) &&
    !open(cx, cz) &&
    [-1, 0, 1].some((ox) => [-1, 0, 1].some((oz) => !inside(cx + ox, cz + oz)));
  const along = course % 2 ? 'z' : 'x';
  for (let line = 0; line < size; line++) {
    let from = -1;
    for (let i = 0; i <= size; i++) {
      const on = i < size && (along === 'x' ? rim(i, line) : rim(line, i));
      if (on && from < 0) from = i;
      if (on || from < 0) continue;
      if (along === 'x') addRun(add, 'brick', color, 'x', x + from, y, z + line, i - from);
      else addRun(add, 'brick', color, 'z', x + line, y, z + from, i - from);
      from = -1;
    }
  }
}

/** A round floor of plates, for a disc of at most fourteen studs. */
export function roundFloor(add: Add, size: number, x: number, y: number, z: number, color: number) {
  // The disc is the same both ways round, so a row's run serves as a column's.
  const rows = disc(size);
  for (let i = 0; i < size; i += 2) {
    const from = Math.min(rows[i]!.from, rows[i + 1]!.from);
    add(WIDE[size - from * 2]!, color, x + i, y, z + from);
  }
}

/** A giant 2 x 4 brick, twelve studs to the stud, with its eight studs on top. */
export const BIG_BRICK = { width: 48, depth: 24, height: 44 } as const;
export function buildBigBrick(color = 4): Piece[] {
  const { pieces, add } = pile();
  const box: Box = { x: 0, z: 0, w: BIG_BRICK.width, d: BIG_BRICK.depth };
  const door = doorway(box);
  // Smooth all over, but for the strip of windows that gives away that people work in it.
  const colors = Array.from({ length: 12 }, (_, i) => (i === 8 ? GLASS : color));
  let y = walls(add, box, 0, colors, door);
  floor(add, box, y, color);
  y += 1;
  for (let sx = 0; sx < 4; sx++)
    for (let sz = 0; sz < 2; sz++) {
      const [x, z] = [sx * 12 + 2, sz * 12 + 2];
      for (let course = 0; course < 2; course++)
        roundCourse(add, 8, x, y + course * 3, z, color, course);
      roundFloor(add, 8, x, y + 6, z, color);
    }
  return pieces;
}

/** A slab of offices with a brick-shaped hole right through it, and the piece that is missing. */
export const MISSING_PIECE = { width: 44, depth: 12, height: 142 } as const;
export function buildMissingPiece(): Piece[] {
  const { pieces, add } = pile();
  const slab: Box = { x: 0, z: 0, w: 32, d: 12 };
  const storey = [15, GLASS, GLASS, 15] as const;
  const full = (y: number, storeys: number, open?: Parameters<typeof walls>[4]) => {
    for (let i = 0; i < storeys; i++) {
      y = walls(add, slab, y, storey, i ? undefined : open);
      floor(add, slab, y++, 71);
    }
    return y;
  };
  const lobby = doorway(slab);
  let y = walls(add, slab, 0, [72, GLASS, GLASS, GLASS, GLASS, GLASS, 72], lobby);
  floor(add, slab, y++, 71);
  y = full(y, 3);
  // The hole: only the two ends go up, lined in red as if something had been pulled out.
  for (let i = 0; i < 3; i++) {
    for (const x of [0, 20]) {
      const end: Box = { ...slab, x, w: 12 };
      const inner = x ? 0 : 11;
      const top = walls(add, end, y, storey, (cx, cz) => cx === inner && cz > 0 && cz < 11);
      for (let course = 0; course < storey.length; course++)
        addRun(add, 'brick', 4, 'z', x + inner, y + course * 3, 1, 10);
      if (i < 2) floor(add, end, top, 71);
    }
    y += storey.length * 3;
    if (i < 2) y += 1;
  }
  // Over the gap the floor runs lengthwise, each plate with an end on either side.
  floor(add, slab, y++, 4, 'x', [10, 12, 10]);
  y = full(y, 3);
  addRing(add, 'brick', 15, 0, 0, 32, 12, y, 0);
  // The missing piece, on the pavement beside it.
  const lost: Box = { x: 34, z: 0, w: 8, d: 12 };
  const top = walls(add, lost, 0, repeat([4], 6));
  floor(add, lost, top, 4);
  for (const z of [1, 7]) {
    add('3003', 4, 35, top + 1, z);
    add('3003', 4, 39, top + 1, z);
    add('3003', 4, 35, top + 1, z + 2);
    add('3003', 4, 39, top + 1, z + 2);
  }
  return pieces;
}

/** Five boxes stacked by somebody in a hurry, no two in line, each in its own colour. */
export const LOOSE_FIT = { width: 24, depth: 22, height: 192 } as const;
export function buildLooseFit(): Piece[] {
  const { pieces, add } = pile();
  const stack = [
    { x: 4, z: 4, color: 72 },
    { x: 4, z: 8, color: 322 },
    { x: 8, z: 8, color: 14 },
    { x: 8, z: 2, color: 29 },
    { x: 2, z: 2, color: 25 },
  ] as const;
  let y = 0;
  stack.forEach(({ x, z, color }, i) => {
    const box: Box = { x, z, w: 16, d: 14 };
    const below = stack[i - 1];
    // Its own floor first, laid the way it sticks out, so that it holds on to the box below.
    if (below) floor(add, box, y++, 15, below.x === x ? 'z' : 'x');
    y = walls(add, box, y, repeat([color, GLASS, GLASS, color], 3), i ? undefined : doorway(box));
    floor(add, box, y++, 15);
  });
  const roof = stack.at(-1)!;
  addRing(add, 'brick', 15, roof.x, roof.z, 16, 14, y, 0);
  return pieces;
}

/** A beach hotel in steps, a hedge along the edge of every terrace. */
export const STEPS = { width: 44, depth: 34, height: 84 } as const;
export function buildSteps(): Piece[] {
  const { pieces, add } = pile();
  let y = 0;
  for (let tier = 0; tier < 4; tier++) {
    const box: Box = { x: tier * 5, z: tier * 4, w: 44 - tier * 10, d: 34 - tier * 8 };
    // The tiers stay on even studs of the floor under them, whatever their inset.
    const coat = tier % 2 ? 323 : 15;
    // A course more at the bottom, over the door.
    const colors = [...repeat([coat, GLASS, coat], 2), ...(tier ? [] : [coat])];
    y = walls(add, box, y, colors, tier ? undefined : doorway(box));
    floor(add, box, y++, 19);
    if (tier === 3) {
      addRing(add, 'brick', 15, box.x, box.z, box.w, box.d, y, 0);
      break;
    }
    // The hedge, broken now and then by a taller bush.
    for (let x = box.x; x < box.x + box.w; x += 2)
      for (const z of [box.z, box.z + box.d - 2]) {
        add('3003', 2, x, y, z);
        if ((x - box.x) % 8 === 4) add('3941', 10, x, y + 3, z);
      }
  }
  return pieces;
}

/** A round tower with a balcony all the way round on every floor. */
export const ROUND_ONE = { width: 14, depth: 14, height: 178 } as const;
export function buildRoundOne(): Piece[] {
  const { pieces, add } = pile();
  const size = 14;
  let y = 0;
  for (let course = 0; course < 4; course++)
    roundCourse(add, 12, 1, y + course * 3, 1, course ? GLASS : 72, course);
  y += 12;
  roundFloor(add, size, 0, y++, 0, 15);
  for (let storey = 0; storey < 15; storey++) {
    for (let course = 0; course < 3; course++)
      roundCourse(add, 12, 1, y + course * 3, 1, course === 2 ? 15 : GLASS, course + storey);
    y += 9;
    roundFloor(add, size, 0, y++, 0, storey % 5 === 4 ? 322 : 15);
  }
  for (let course = 0; course < 2; course++) roundCourse(add, 8, 3, y + course * 3, 3, 322, course);
  roundFloor(add, 8, 3, y + 6, 3, 322);
  return pieces;
}

/** The pictures: a wide hall behind a tall sign, with a lit canopy over the doors. */
export const PICTURES = { width: 30, depth: 26, height: 98 } as const;
export function buildPictures(): Piece[] {
  const { pieces, add } = pile();
  const hall: Box = { x: 0, z: 0, w: 30, d: 22 };
  const door = (x: number, z: number, course: number) =>
    z === 21 && course < 6 && ((x >= 5 && x < 11) || (x >= 19 && x < 25));
  const colors = [0, 288, 288, 288, 288, 288, 14, 288, 288, 14, 288, 288];
  let y = walls(add, hall, 0, colors, door);
  floor(add, hall, y++, 72);
  addRing(add, 'brick', 14, 0, 0, 30, 22, y, 0);
  // The sign: a fin up the front, in stripes, from the pavement to well over the roof.
  for (let course = 0; course < 32; course++) {
    const color = course > 28 ? 14 : course % 4 === 3 ? 15 : 4;
    // Laid across by turns, so its two halves hold together.
    if (course % 2) for (const x of [13, 15]) add('3003', color, x, course * 3, 22);
    else {
      addRun(add, 'brick', color, 'x', 13, course * 3, 22, 4);
      addRun(add, 'brick', color, 'x', 13, course * 3, 23, 4);
    }
  }
  // Posts and a lit canopy either side of it.
  for (const x of [4, 18]) {
    for (const px of [x, x + 7])
      for (const pz of [22, 25]) for (let i = 0; i < 6; i++) add('3062b', 15, px, i * 3, pz);
    for (const z of [22, 24]) add(WIDE[8]!, 15, x, 18, z, 90);
    addRun(add, 'brick', 46, 'x', x, 19, 25, 8);
  }
  return pieces;
}

export interface GlassPlan {
  width: number;
  depth: number;
  storeys: number;
  frame: number;
  glass: number;
}

/** Plates from a glass tower's foot to its roof. */
export const glassHeight = ({ storeys }: Pick<GlassPlan, 'storeys'>) => 16 + (storeys - 1) * 10 + 3;

/** An office tower in glass, slimmer from two thirds of the way up. */
export function buildGlass({ width, depth, storeys, frame, glass }: GlassPlan): Piece[] {
  const { pieces, add } = pile();
  let box: Box = { x: 0, z: 0, w: width, d: depth };
  let y = walls(
    add,
    box,
    0,
    [frame, glass, glass, glass, glass],
    (x, z, course) => z === depth - 1 && course < 5 && x >= width / 2 - 2 && x < width / 2 + 2,
  );
  floor(add, box, y++, frame);
  const setback = storeys > 4 ? Math.ceil(storeys * 0.65) : Infinity;
  for (let storey = 1; storey < storeys; storey++) {
    if (storey === setback) box = { x: 2, z: 2, w: width - 4, d: depth - 4 };
    y = walls(add, box, y, [glass, glass, frame]);
    floor(add, box, y++, frame);
  }
  addRing(add, 'brick', frame, box.x, box.z, box.w, box.d, y, 0);
  return pieces;
}

/** Every one-off, with its footprint and where it stands (see `city/structures.ts`). */
export const ICONS = [
  { id: 'icon0', name: 'The Big Brick', size: BIG_BRICK, color: 4, build: () => buildBigBrick() },
  {
    id: 'icon1',
    name: 'The Missing Piece',
    size: MISSING_PIECE,
    color: 15,
    build: buildMissingPiece,
  },
  { id: 'icon2', name: 'Loose Fit Tower', size: LOOSE_FIT, color: 14, build: buildLooseFit },
  { id: 'icon3', name: 'Hotel Step Right Up', size: STEPS, color: 323, build: buildSteps },
  { id: 'icon4', name: 'The Well-Rounded Tower', size: ROUND_ONE, color: 15, build: buildRoundOne },
  { id: 'icon5', name: 'The Moving Bricktures', size: PICTURES, color: 288, build: buildPictures },
] as const;
