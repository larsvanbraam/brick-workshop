import {
  createExampleAssembly,
  footprint,
  getPart,
  placeBrick,
  planInstructionSteps,
  validateAssembly,
} from '@brick-workshop/engine';
import type { Assembly, Brick, Rotation } from '@brick-workshop/engine';
import { DESK_BRICKS } from './scene-units.ts';

/**
 * The little model each booklet builds as you read it: one of the engine's examples, or a small
 * build made here. The engine's instruction planner splits it into steps, and those are shared
 * out over the booklet's pages, so each page adds its share of pieces.
 */

const BLACK = 0;
const BLUE = 1;
const RED = 4;
const ORANGE = 25;
const LIGHT_GREY = 71;
const DARK_GREY = 72;
const AZURE = 322;
const TRANS_CLEAR = 47;

/** How big the Brick Shift chamber is, in studs, and how far in from the board's edge. */
const CHAMBER = 12;
const AREA = 16;
const INSET = (AREA - CHAMBER) / 2;

/**
 * A corner of a Brick Shift chamber: a grey floor, an orange stud wall and a blue one, a gravity
 * cube, a floor button and S.T.U.D., the robot. Each piece goes through `placeBrick`, so it can
 * only be built the way the engine allows.
 */
export function shiftChamber(): Assembly {
  let assembly: Assembly = { name: 'Brick Shift chamber', bricks: [], buildArea: AREA };
  let next = 1;
  const add = (
    partId: string,
    color: number,
    x: number,
    y: number,
    z: number,
    rotation: Rotation = 0,
  ) => {
    const brick: Brick = {
      id: `chamber-${next++}`,
      partId,
      color,
      x: x + INSET,
      y,
      z: z + INSET,
      rotation,
    };
    const result = placeBrick(assembly, brick);
    if (!result.ok) throw new Error(`${partId} at ${x}, ${y}, ${z}: ${result.issues[0]?.message}`);
    assembly = result.assembly;
  };
  // The floor: six 4 x 6 plates, turned to lie 6 along x.
  for (const x of [0, 6]) for (const z of [0, 4, 8]) add('3032', DARK_GREY, x, 0, z, 90);
  // Five courses of wall, the joints staggered course to course: blue along the back, orange
  // down the left.
  for (let course = 0; course < 5; course++) {
    const y = 1 + course * 3;
    const offset = course % 2 ? 2 : 0;
    // Back wall: x 1 to 11 along z 11, turned to run along x.
    const back = offset ? [2, 4, 4, 1] : [4, 4, 2, 1];
    let x = 1;
    for (const length of back) {
      add(length === 4 ? '3010' : length === 2 ? '3004' : '3005', BLUE, x, y, CHAMBER - 1, 90);
      x += length;
    }
    // Left wall: z 0 to 11 along x 0; a 1 x n brick runs along z unturned.
    const left = offset ? [2, 4, 4, 2] : [4, 4, 4];
    let z = 0;
    for (const length of left) {
      add(length === 4 ? '3010' : '3004', ORANGE, 0, y, z, 0);
      z += length;
    }
  }
  // A gravity cube, two bricks tall, with a clear cap.
  add('3003', LIGHT_GREY, 5, 1, 4);
  add('3003', LIGHT_GREY, 5, 4, 4);
  add('3003', TRANS_CLEAR, 5, 7, 4);
  // The floor button it belongs on.
  add('4032a', RED, 8, 1, 2);
  // S.T.U.D.: a body, a head and an eye.
  add('3003', AZURE, 8, 1, 8);
  add('3062b', LIGHT_GREY, 8, 4, 8);
  add('3062b', BLACK, 9, 4, 9);
  return assembly;
}

/** Which model each booklet builds, by project id; a booklet without one builds nothing. */
const MODELS: Partial<Record<string, () => Assembly>> = {
  'brick-workshop': () => withDeskPlates(createExampleAssembly('flower-stall')),
  'brick-island': () => withDeskPlates(createExampleAssembly('seaside-lighthouse')),
  'brick-shift': shiftChamber,
};

/**
 * The plain plates the desk already loads, by their size, short side first: `2x6`. A booklet
 * model's big baseplates are laid in these instead, since one 16 x 16 plate's studs weigh as much
 * to download as half the desk.
 */
const DESK_PLATES = (() => {
  const plates = new Map<string, string>();
  for (const { partId } of DESK_BRICKS) {
    const part = getPart(partId);
    if (part.kind !== 'plate' || part.family || part.shape) continue;
    const [short, long] = [part.width, part.depth].sort((a, b) => a - b);
    if (short <= 2) plates.set(`${short}x${long}`, partId);
  }
  return plates;
})();

/** Lays a run of `length` studs, `short` wide, in the longest desk plates that fit. */
function strip(short: number, length: number) {
  const pieces: { partId: string; long: number }[] = [];
  let left = length;
  while (left > 0) {
    let long = left;
    while (long > 0 && !DESK_PLATES.has(`${short}x${long}`)) long--;
    if (!long) return null;
    pieces.push({ partId: DESK_PLATES.get(`${short}x${long}`)!, long });
    left -= long;
  }
  return pieces;
}

/**
 * The model with each big plain plate on the ground swapped for strips of the desk's own plates,
 * which hold everything on them up the same way. Plates higher up are left alone: split, a
 * plate that bridges a gap would fall apart.
 */
function withDeskPlates(assembly: Assembly): Assembly {
  const bricks: Brick[] = [];
  for (const brick of assembly.bricks) {
    const part = getPart(brick.partId);
    const { width, depth } = footprint(brick);
    const plain = part.kind === 'plate' && !part.family && !part.shape && !brick.facing;
    if (
      !plain ||
      brick.y !== 0 ||
      width * depth <= 16 ||
      DESK_PLATES.has(`${Math.min(width, depth)}x${Math.max(width, depth)}`)
    ) {
      bricks.push(brick);
      continue;
    }
    // Strips two studs wide (one for an odd edge) along the plate's longer side.
    const alongX = width >= depth;
    const [length, across] = alongX ? [width, depth] : [depth, width];
    const pieces: Brick[] = [];
    for (let offset = 0; offset < across; offset += 2) {
      const short = Math.min(2, across - offset);
      const run = strip(short, length);
      if (!run) {
        pieces.length = 0;
        break;
      }
      let along = 0;
      for (const { partId, long } of run) {
        // A plate is `short` wide along x and `long` deep along z unturned.
        pieces.push({
          ...brick,
          id: `${brick.id}-${pieces.length + 1}`,
          partId,
          x: brick.x + (alongX ? along : offset),
          z: brick.z + (alongX ? offset : along),
          rotation: alongX ? 90 : 0,
        });
        along += long;
      }
    }
    bricks.push(...(pieces.length ? pieces : [brick]));
  }
  const result = { ...assembly, bricks };
  const issues = validateAssembly(result);
  if (issues.length) throw new Error(`${assembly.name}: ${issues[0].message}`);
  return result;
}

export interface BookletModel {
  assembly: Assembly;
  /** The engine's instruction steps, each the indexes of its pieces in `assembly.bricks`. */
  steps: readonly (readonly number[])[];
  /** For each booklet page, which of `steps` it adds: [first, end). */
  pages: readonly (readonly [number, number])[];
}

const built = new Map<string, BookletModel | null>();

/** The model for a booklet with `pages` steps, planned once and kept. */
export function bookletModel(projectId: string, pages: number): BookletModel | null {
  const key = `${projectId}:${pages}`;
  if (built.has(key)) return built.get(key)!;
  const make = MODELS[projectId];
  const model = make && pages > 0 ? planModel(make(), pages) : null;
  built.set(key, model);
  return model;
}

function planModel(assembly: Assembly, pages: number): BookletModel {
  const index = new Map(assembly.bricks.map((brick, at) => [brick.id, at]));
  const steps = planInstructionSteps(assembly).map((step) =>
    step.brickIds.map((id) => index.get(id)!),
  );
  return {
    assembly,
    steps,
    pages: sharePages(
      steps.map((step) => step.length),
      pages,
    ),
  };
}

/**
 * Shares steps out over pages in order, each page taking about its share of the pieces and at
 * least one step.
 */
export function sharePages(sizes: readonly number[], pages: number): [number, number][] {
  const total = sizes.reduce((sum, size) => sum + size, 0);
  const result: [number, number][] = [];
  let start = 0;
  let placed = 0;
  for (let page = 0; page < pages; page++) {
    const left = pages - page - 1;
    let end = start;
    const goal = (total * (page + 1)) / pages;
    // Take steps until the page's share is reached, leaving one for each page still to come.
    while (
      end < sizes.length &&
      (end === start || (end < sizes.length - left && placed + sizes[end] / 2 <= goal))
    ) {
      placed += sizes[end];
      end++;
    }
    if (page === pages - 1) end = sizes.length;
    result.push([start, end]);
    start = end;
  }
  return result;
}

/** Every part the booklets' models use, so the build bakes them. */
export function bookletParts(): string[] {
  return Object.values(MODELS).flatMap((make) => make!().bricks.map((brick) => brick.partId));
}
