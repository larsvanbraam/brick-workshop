import { MODELS, dressed } from './models';
import type { Placement } from './models';
import { PART_BOXES } from './part-boxes';
import { VEHICLES } from './vehicle';
import type { Vehicle, VehicleKind } from './vehicle';

/**
 * How a vehicle comes apart: which of its pieces a knock takes off, and where they are when they fly. They
 * go from where it was hit, and never from under a piece that is still on it, down to the floor, the seat
 * and the wheels. What holds a person up goes last, all at once.
 */

/** What a vehicle has lost. Numbers are places in its model: the body first, then a patrol car's lights. */
export interface Shed {
  /** How many of the steps down it has had. */
  stage: number;
  pieces: ReadonlySet<number>;
  /** Which of the model's moving parts. */
  wheels: ReadonlySet<number>;
  /** A wheel short: the corner it is down on, to its right (1) or left (-1), at its front (1) or back (-1). */
  limp?: { side: 1 | -1; end: 1 | -1 };
}

/** A piece on its way, in scene units: a box turned about the upright, and what it was. */
export interface Loose {
  at: { x: number; y: number; z: number };
  size: { x: number; y: number; z: number };
  yaw: number;
  color: number;
  /** The piece itself, placed about the middle of its box. */
  piece: Placement;
}
/** A wheel, or handlebars: more than a box. */
export interface LooseWheel {
  at: { x: number; y: number; z: number };
  yaw: number;
  parts: readonly Placement[];
}

/** How worn it is at each step down, and how much of what can come off is off by then. */
export const STAGES = [
  { worn: 0.2, off: 0.24 },
  { worn: 0.5, off: 0.58 },
  { worn: 0.75, off: 0.92 },
] as const;
/** From here on it is a wheel short, too. */
export const LOSES_WHEEL = 0.8;

/** Left to the last: what the driver sits on and holds. */
const KEPT = new Set(['4079', '3829c01']);
/**
 * A car's base is one great slab, and flying off whole it looks like nothing that was ever a car: it breaks
 * into bricks its length, with a plate for each mudguard. Placed about the slab's own origin.
 */
const CRUMBLES: Readonly<Record<string, readonly Omit<Placement, 'color'>[]>> = {
  '12622': [
    ...[-80, -40, 0, 40, 80].map((z) => ({ part: '3001', at: [0, 0, z] as const })),
    ...[-60, 60].flatMap((z) =>
      [-45, 45].map((x) => ({
        part: '3020',
        at: [x, -8, z] as const,
        turn: [0, 0, 1, 0, 1, 0, -1, 0, 0] as const,
      })),
    ),
  ],
};
/** The pieces something flies off as: itself, but for what breaks. */
const crumbs = (piece: Placement): readonly Placement[] =>
  CRUMBLES[piece.part]?.map(({ part, at, turn }) => ({
    part,
    color: piece.color,
    at: [piece.at[0] + at[0], piece.at[1] + at[1], piece.at[2] + at[2]] as const,
    ...(turn ? { turn } : {}),
  })) ?? [piece];
/** A piece this near the ground, in LDraw units, with nothing under it is part of the floor. */
const LOW = 45;
/** LDraw units in a stud. */
const STUD = 20;

/** Whether a kind comes apart when it is wrecked. What flies or runs on rails burns. */
export const comesApart = (kind: VehicleKind) =>
  VEHICLES[kind].handling === 'ground' || VEHICLES[kind].handling === 'boat';

interface Box {
  min: [number, number, number];
  max: [number, number, number];
}
interface Plan {
  boxes: readonly Box[];
  /** For each piece, those that rest on it. */
  over: readonly (readonly number[])[];
  /** What everything else stands on, or hangs from by way of that. */
  floor: readonly number[];
  /** Pieces that may come off before the end. */
  spare: readonly number[];
}

/** A piece's box in its model's frame. */
function boxOf({ part, at, turn = [1, 0, 0, 0, 1, 0, 0, 0, 1] }: Placement): Box {
  const own = PART_BOXES[part] ?? [-10, 0, -10, 10, 24, 10];
  const min: Box['min'] = [Infinity, Infinity, Infinity];
  const max: Box['max'] = [-Infinity, -Infinity, -Infinity];
  for (const x of [own[0], own[3]])
    for (const y of [own[1], own[4]])
      for (const z of [own[2], own[5]])
        for (const axis of [0, 1, 2] as const) {
          const row = axis * 3;
          const [a, b, c] = [turn[row]!, turn[row + 1]!, turn[row + 2]!] as const;
          const value = a * x + b * y + c * z + at[axis];
          min[axis] = Math.min(min[axis], value);
          max[axis] = Math.max(max[axis], value);
        }
  return { min, max };
}

/** Whether a piece stands on another: over it, and on its top, or a plate down between its mudguards. */
const restsOn = (upper: Box, lower: Box) =>
  upper.max[1] - lower.min[1] > -5 &&
  upper.max[1] - lower.min[1] < 9 &&
  [0, 2].every(
    (axis) =>
      Math.min(upper.max[axis]!, lower.max[axis]!) - Math.max(upper.min[axis]!, lower.min[axis]!) >
      4,
  );

const plans = new Map<string, Plan>();

/** Where a vehicle's pieces are and what holds up what: the same for all of its kind. */
export function planOf(vehicle: Pick<Vehicle, 'kind' | 'beacon'>): Plan {
  const key = `${vehicle.kind}${vehicle.beacon ? '!' : ''}`;
  let plan = plans.get(key);
  if (plan) return plan;
  const pieces = piecesOf(vehicle);
  const boxes = pieces.map(boxOf);
  const over = boxes.map((lower) =>
    boxes.flatMap((upper, index) => (upper !== lower && restsOn(upper, lower) ? [index] : [])),
  );
  const held = new Set(over.flat());
  // Down by the wheels with nothing under it. Higher up it hangs from what is over it.
  const low = (index: number) => !held.has(index) && boxes[index]!.max[1] > -LOW;
  const floor = pieces.flatMap((_, index) => (low(index) ? [index] : []));
  let spare = pieces.flatMap(({ part }, index) => (low(index) || KEPT.has(part) ? [] : [index]));
  // A motorcycle is a frame with its fairing round it, and nothing on top of anything.
  if (vehicle.kind === 'motorcycle') spare = pieces.map((_, index) => index).slice(1);
  plans.set(key, (plan = { boxes, over, floor, spare }));
  return plan;
}

const piecesOf = (vehicle: Pick<Vehicle, 'kind' | 'beacon' | 'paint'>): readonly Placement[] => {
  const { body, beacons = [] } = dressed(vehicle);
  return [...body, ...beacons];
};

/** A spot in the scene as the vehicle's model has it, seen from above. */
function inModel({ x, z, yaw }: Pick<Vehicle, 'x' | 'z' | 'yaw'>, at: { x: number; z: number }) {
  const [dx, dz] = [at.x - x, at.z - z];
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
  // The scene turned back by the heading; the model's left is the scene's right.
  return { x: -(dx * cos - dz * sin) * STUD, z: (dx * sin + dz * cos) * STUD };
}

/** What is left of a vehicle without these pieces that no longer holds on to its floor. */
export function adrift(vehicle: Pick<Vehicle, 'kind' | 'beacon'>, gone: ReadonlySet<number>) {
  const { over, floor, spare } = planOf(vehicle);
  if (vehicle.kind === 'motorcycle') return [];
  const holds = new Set(floor);
  // Grows for as long as there is more: a set's own loop sees what is added on the way.
  for (const index of holds) {
    for (const above of over[index]!) if (!gone.has(above)) holds.add(above);
    over.forEach((list, under) => {
      if (!gone.has(under) && list.includes(index)) holds.add(under);
    });
  }
  return spare.filter((index) => !gone.has(index) && !holds.has(index));
}

/** What a vehicle has left on it once it is this worn, hit at a spot; null while that is no less than now. */
export function shedding(
  vehicle: Pick<Vehicle, 'kind' | 'beacon' | 'shed' | 'x' | 'z' | 'yaw'>,
  worn: number,
  at: { x: number; z: number },
): Shed | null {
  const { kind, shed: was } = vehicle;
  if (!comesApart(kind)) return null;
  const stage = STAGES.filter((step) => worn >= step.worn).length;
  const { moving } = MODELS[kind];
  // Two wheels less one is not a vehicle.
  const four = VEHICLES[kind].track > 0;
  const limps = four && worn >= LOSES_WHEEL && !was?.wheels.size;
  if (stage <= (was?.stage ?? 0) && !limps) return null;
  const { boxes, over, spare } = planOf(vehicle);
  const hit = inModel(vehicle, at);
  const far = (x: number, z: number) => Math.hypot(x - hit.x, z - hit.z);
  const pieces = new Set(was?.pieces);
  const share = STAGES[stage - 1]?.off ?? 0;
  const left = spare
    .filter((index) => !pieces.has(index))
    .map((index) => {
      const { min, max } = boxes[index]!;
      // From the nearest side of it: a long piece may be hit at its end.
      const near = far(
        Math.max(min[0], Math.min(max[0], hit.x)),
        Math.max(min[2], Math.min(max[2], hit.z)),
      );
      return { index, near };
    })
    .sort((a, b) => a.near - b.near);
  while (pieces.size < Math.round(spare.length * share)) {
    const next = left.findIndex(({ index }) => over[index]!.every((above) => pieces.has(above)));
    if (next < 0) break;
    pieces.add(left.splice(next, 1)[0]!.index);
  }
  for (const index of adrift(vehicle, pieces)) pieces.add(index);
  const wheels = new Set(was?.wheels);
  let limp = was?.limp;
  if (limps) {
    const nearest = moving
      .map(({ pivot, spin }, index) => ({ index, spin, near: far(pivot[0], pivot[2]) }))
      .filter(({ spin }) => spin === 'wheel')
      .sort((a, b) => a.near - b.near)[0];
    if (nearest) {
      wheels.add(nearest.index);
      // The model's left is at +x, and its front at -z.
      const [x, , z] = moving[nearest.index]!.pivot;
      limp = { side: x > 0 ? -1 : 1, end: z < 0 ? 1 : -1 };
    }
  }
  return { stage, pieces, wheels, ...(limp ? { limp } : {}) };
}

/** A spot in the vehicle's model, in the scene. */
function inScene({ kind, x, y, z, yaw }: Vehicle, [px, py, pz]: readonly [number, number, number]) {
  const [left, back] = [-px / STUD, pz / STUD];
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
  return {
    x: x + left * cos + back * sin,
    y: y - (VEHICLES[kind].draught ?? 0) - py / STUD,
    z: z - left * sin + back * cos,
  };
}

/** Everything that is off by `now` and was not by `before`, where it was: `now` null for the lot. */
export function comeOff(vehicle: Vehicle, before: Shed | undefined, now: Shed | null) {
  const off = piecesOf(vehicle).filter(
    (_, index) => !before?.pieces.has(index) && (!now || now.pieces.has(index)),
  );
  const pieces = off.flatMap(crumbs).map((piece): Loose => {
    const { min, max } = boxOf(piece);
    const [mx, my, mz] = [0, 1, 2].map((axis) => (min[axis]! + max[axis]!) / 2) as [
      number,
      number,
      number,
    ];
    const [x, y, z] = [0, 1, 2].map((axis) => (max[axis]! - min[axis]!) / STUD);
    return {
      at: inScene(vehicle, [mx, my, mz]),
      size: { x: x!, y: y!, z: z! },
      yaw: vehicle.yaw,
      color: piece.color,
      piece: { ...piece, at: [piece.at[0] - mx, piece.at[1] - my, piece.at[2] - mz] },
    };
  });
  const wheels: LooseWheel[] = [];
  MODELS[vehicle.kind].moving.forEach(({ pivot, parts }, index) => {
    if (before?.wheels.has(index) || (now && !now.wheels.has(index))) return;
    wheels.push({ at: inScene(vehicle, pivot), yaw: vehicle.yaw, parts });
  });
  return { pieces, wheels };
}
