import type { MinifigOutfit } from '@brick-workshop/walk/minifig';
import { keptOf } from '@brick-workshop/walk/frame-rate';
import type { WalkBox, WalkWorld } from '@brick-workshop/walk/walk';
import { carPoses, stepRail } from './rail';
import type { RailPath, RailSpec, RailTrain } from './rail';
import type { Shed } from './shed';

/**
 * Vehicles a minifigure can drive or fly, in scene units (a stud wide, 0.4 a plate high). They
 * move through the same world of boxes the walker collides with: wheels climb a brick's step and
 * roll off ledges, bodies stop against walls, and aircraft land on whatever they come down on.
 * The handling is arcade, not simulation: each vehicle is a few numbers (top speed, how hard it
 * turns) that make it easy to drive for a child and different enough from the next to be fun.
 */

export type VehicleKind =
  | 'bike'
  | 'motorcycle'
  | 'car'
  | 'racecar'
  | 'tractor'
  | 'supercar'
  | 'ambulance'
  | 'helicopter'
  | 'airplane'
  | 'airliner'
  | 'train'
  | 'metro'
  | 'speedboat'
  | 'jetski';

/** How a vehicle moves: on its wheels, hovering, flying on its wings, along rails, or afloat. */
export type Handling = 'ground' | 'helicopter' | 'airplane' | 'rail' | 'boat';

export interface VehicleSpec {
  kind: VehicleKind;
  /** What the game calls it: "the car". */
  name: string;
  handling: Handling;
  /** The body: nose to tail, side to side and ground to top, in studs. */
  length: number;
  width: number;
  height: number;
  /** How high the deck is, which a minifigure can stand on while it is parked. */
  deck: number;
  /** Where the wheels touch the ground: between front and rear axles, and between left and right. */
  wheelbase: number;
  /** 0 for a single track (a bike or a motorcycle), which leans into turns instead of rolling. */
  track: number;
  /** The highest ledge it drives up without stopping: two bricks for wheels. */
  step: number;
  /** Studs a second. */
  maxSpeed: number;
  reverseSpeed: number;
  acceleration: number;
  braking: number;
  /** How fast it rolls to a stop with nothing pressed. */
  drag: number;
  /** Radians a second at full lock. */
  turnRate: number;
  /** The speed below which it turns less: a car does not spin on the spot. */
  turnSpeed: number;
  /** How far a single-track vehicle leans in a turn, or an aircraft banks, in radians. */
  lean: number;
  /** A helicopter's climb and sink, studs a second. */
  climbSpeed?: number;
  /** How far behind it the follow camera hangs, in studs. */
  follow: number;
  /** Airplanes: the speed it lifts off at, and below which it can no longer stay up. */
  takeoffSpeed?: number;
  stallSpeed?: number;
  /** Boats: how deep the hull sits in the water, in studs. Heights are over the water, not the keel. */
  draught?: number;
}

const BRICK = 1.2;
/** What wheels drive up without stopping: two bricks, so a kerb or a low wall is no barrier. */
const CLIMB = 2 * BRICK + 0.05;

export const VEHICLES: Readonly<Record<VehicleKind, VehicleSpec>> = Object.freeze({
  bike: {
    kind: 'bike',
    name: 'bike',
    handling: 'ground',
    length: 6,
    width: 1.6,
    height: 3.2,
    deck: 2.2,
    wheelbase: 4.3,
    track: 0,
    step: CLIMB,
    maxSpeed: 10,
    reverseSpeed: 3,
    acceleration: 6,
    braking: 16,
    drag: 4,
    turnRate: 2.4,
    turnSpeed: 3,
    lean: 0.32,
    follow: 11,
  },
  motorcycle: {
    kind: 'motorcycle',
    name: 'motorcycle',
    handling: 'ground',
    length: 8,
    width: 2,
    height: 3.6,
    deck: 2.6,
    wheelbase: 6,
    track: 0,
    step: CLIMB,
    maxSpeed: 18,
    reverseSpeed: 3,
    acceleration: 10,
    braking: 20,
    drag: 5,
    turnRate: 2.3,
    turnSpeed: 4,
    lean: 0.42,
    follow: 13,
  },
  car: {
    kind: 'car',
    name: 'car',
    handling: 'ground',
    length: 10.4,
    width: 5.4,
    height: 4.8,
    deck: 3.6,
    wheelbase: 6,
    track: 4.4,
    step: CLIMB,
    maxSpeed: 15,
    reverseSpeed: 5,
    acceleration: 8,
    braking: 20,
    drag: 5,
    turnRate: 1.9,
    turnSpeed: 4,
    lean: 0.05,
    follow: 15,
  },
  racecar: {
    kind: 'racecar',
    name: 'race car',
    handling: 'ground',
    length: 15,
    width: 6.4,
    height: 3.6,
    deck: 2.4,
    wheelbase: 9,
    track: 5.6,
    step: CLIMB,
    maxSpeed: 22,
    reverseSpeed: 6,
    acceleration: 12,
    braking: 26,
    drag: 6,
    turnRate: 2,
    turnSpeed: 5,
    lean: 0.03,
    follow: 18,
  },
  // Slow, and hard to stop: it turns short on its small front wheels.
  tractor: {
    kind: 'tractor',
    name: 'tractor',
    handling: 'ground',
    length: 9.8,
    width: 6.6,
    height: 6.6,
    deck: 4.4,
    wheelbase: 5.5,
    track: 5.8,
    step: CLIMB,
    maxSpeed: 8,
    reverseSpeed: 4,
    acceleration: 5,
    braking: 14,
    drag: 6,
    turnRate: 1.7,
    turnSpeed: 2.5,
    lean: 0.02,
    follow: 16,
  },
  // Quicker than the race car, and it holds the road better: worth stealing.
  supercar: {
    kind: 'supercar',
    name: 'supercar',
    handling: 'ground',
    length: 15,
    width: 6.4,
    height: 4.4,
    deck: 3.8,
    wheelbase: 8,
    track: 5.2,
    step: CLIMB,
    maxSpeed: 26,
    reverseSpeed: 7,
    acceleration: 15,
    braking: 30,
    drag: 6,
    turnRate: 2.2,
    turnSpeed: 5,
    lean: 0.02,
    follow: 18,
  },
  // Tall and heavy, and quicker than it looks.
  ambulance: {
    kind: 'ambulance',
    name: 'ambulance',
    handling: 'ground',
    length: 15,
    width: 6.4,
    height: 9.6,
    deck: 9,
    wheelbase: 8,
    track: 5.2,
    step: CLIMB,
    maxSpeed: 17,
    reverseSpeed: 5,
    acceleration: 9,
    braking: 22,
    drag: 5,
    turnRate: 1.9,
    turnSpeed: 4,
    lean: 0.07,
    follow: 21,
  },
  helicopter: {
    kind: 'helicopter',
    name: 'helicopter',
    handling: 'helicopter',
    length: 12,
    width: 4,
    height: 8.4,
    deck: 7.2,
    wheelbase: 6,
    track: 3,
    step: 0.3,
    maxSpeed: 13,
    reverseSpeed: 6,
    acceleration: 10,
    braking: 10,
    drag: 0,
    turnRate: 1.7,
    turnSpeed: 0,
    lean: 0.22,
    follow: 26,
    climbSpeed: 7,
  },
  airplane: {
    kind: 'airplane',
    name: 'airplane',
    handling: 'airplane',
    length: 14,
    width: 4,
    height: 4,
    deck: 3,
    wheelbase: 6,
    track: 3,
    step: CLIMB,
    maxSpeed: 20,
    reverseSpeed: 3,
    acceleration: 5,
    braking: 10,
    drag: 3,
    turnRate: 1.1,
    turnSpeed: 4,
    lean: 0.6,
    follow: 24,
    takeoffSpeed: 12,
    stallSpeed: 9,
  },
  // Big and heavy: it needs most of a runway to get up, and all of the sky to turn round in.
  airliner: {
    kind: 'airliner',
    name: 'airliner',
    handling: 'airplane',
    length: 30,
    width: 4,
    height: 10,
    deck: 5.6,
    wheelbase: 16,
    track: 3,
    step: CLIMB,
    maxSpeed: 32,
    reverseSpeed: 3,
    acceleration: 5.5,
    braking: 13,
    drag: 3,
    turnRate: 0.75,
    turnSpeed: 5,
    lean: 0.4,
    follow: 46,
    takeoffSpeed: 19,
    stallSpeed: 13,
  },
  // The steam train's locomotive: it only moves along its rails (see `rail.ts`), so most of this
  // is for getting in and out. The width is the track's, so it is reached from the track's edge.
  train: {
    kind: 'train',
    name: 'train',
    handling: 'rail',
    length: 14,
    width: 8,
    height: 9,
    deck: 4,
    wheelbase: 8,
    track: 6,
    step: CLIMB,
    maxSpeed: 14,
    reverseSpeed: 5,
    acceleration: 3.5,
    braking: 9,
    drag: 1.2,
    turnRate: 0,
    turnSpeed: 0,
    lean: 0,
    follow: 26,
  },
  metro: {
    kind: 'metro',
    name: 'metro',
    handling: 'rail',
    length: 18,
    width: 8,
    height: 10.4,
    deck: 4,
    wheelbase: 13,
    track: 6,
    step: CLIMB,
    maxSpeed: 34,
    reverseSpeed: 12,
    acceleration: 7,
    braking: 15,
    drag: 2.2,
    turnRate: 0,
    turnSpeed: 0,
    lean: 0,
    follow: 30,
  },
  // Quick, wide in its turns and slow to stop: there are no brakes on water, only reverse.
  speedboat: {
    kind: 'speedboat',
    name: 'speedboat',
    handling: 'boat',
    length: 14,
    width: 6,
    height: 4.3,
    deck: 1.6,
    wheelbase: 8,
    track: 4,
    step: 0,
    maxSpeed: 17,
    reverseSpeed: 4,
    acceleration: 7,
    braking: 11,
    drag: 4,
    turnRate: 1.35,
    turnSpeed: 5,
    lean: 0.24,
    follow: 19,
    draught: 0.4,
  },
  // Turns on a tile.
  jetski: {
    kind: 'jetski',
    name: 'jet ski',
    handling: 'boat',
    length: 8,
    width: 3.6,
    height: 4.1,
    deck: 1.1,
    wheelbase: 5,
    track: 0,
    step: 0,
    maxSpeed: 16,
    reverseSpeed: 4,
    acceleration: 10,
    braking: 14,
    drag: 5,
    turnRate: 2.1,
    turnSpeed: 4,
    lean: 0.4,
    follow: 13,
    draught: 0.4,
  },
});

/** Whether a kind takes to the air: what gets out of one in flight falls, or flies. */
export const isAircraft = (kind: VehicleKind) =>
  VEHICLES[kind].handling === 'helicopter' || VEHICLES[kind].handling === 'airplane';
/** Whether a kind goes on the water, and nowhere else. */
export const isBoat = (kind: VehicleKind) => VEHICLES[kind].handling === 'boat';

/**
 * A vehicle in the world. Positions are in scene units, with y at the bottom of its wheels, or for a
 * boat at the water's surface.
 */
export interface Vehicle {
  id: string;
  kind: VehicleKind;
  x: number;
  y: number;
  z: number;
  /** Heading: 0 faces -z and positive turns left, as the walker's yaw does. */
  yaw: number;
  /** Nose up is positive; for an airplane it steers the climb, otherwise it follows the ground. */
  pitch: number;
  /** Rolling left is positive. */
  roll: number;
  /** Signed speed along the heading, studs a second. */
  speed: number;
  /** A helicopter's or a boat's drift, which is free of its heading. */
  velocityX: number;
  velocityZ: number;
  velocityY: number;
  grounded: boolean;
  /** Steering as it eases toward the input, -1 (left) to 1 (right), for the front wheel. */
  steer: number;
  /**
   * How far to the left of its nose it is going, in radians: a slide, with the handbrake on in a turn.
   * Nothing, or left out, while the tyres hold.
   */
  slide?: number;
  /** How far the wheels have turned, in radians. */
  wheelTurn: number;
  /** How fast the rotor or propeller spins, 0 to 1, and how far it has turned. */
  engine: number;
  propeller: number;
  /** Whether someone is at the controls. */
  driven: boolean;
  /** A train's rails and where it is on them; its position and heading follow from it. */
  rail?: { path: RailPath; spec: RailSpec; train: RailTrain };
  /** An LDraw colour for the bodywork, in place of the model's own. */
  paint?: number;
  /** What has been knocked off it (see `shed.ts`); left out while it is whole. */
  shed?: Shed;
  /** How much quicker than its kind it is, on wheels or water: top speed, acceleration and brakes. */
  pace?: number;
  /** Not kept in a save game, unless the player is in it: passing traffic. */
  transient?: boolean;
  /** Told when the player drives it into something, with the speed it had, in studs a second. */
  onCrash?: (vehicle: Vehicle, before: number) => void;
  /** Someone else at the wheel, drawn while the vehicle drives itself, and what they wear. */
  occupant?: MinifigOutfit;
  occupied?: boolean;
  /** Blue lights on the windscreen, flashing while `siren` is set: a patrol car. */
  beacon?: boolean;
  siren?: boolean;
  /**
   * Moves the vehicle while nobody drives it: traffic and patrol cars. It sets the vehicle's place
   * itself and `settled` to show or hide it; without one an empty vehicle rolls to a stop.
   */
  pilot?: (vehicle: Vehicle, delta: number) => void;
  /**
   * Whether it has found the ground under its spawn: a vehicle waits, hidden, until the world
   * round it has loaded.
   */
  settled: boolean;
}

export interface DriveInput {
  /** Forward (1) or back (-1): the accelerator and the brake, or an airplane's throttle. */
  throttle: number;
  /** Right (1) or left (-1). */
  steer: number;
  /** Climbing (1) or sinking (-1), for aircraft; an airplane pulls up or dives. */
  rise: number;
  /** The handbrake. */
  brake: boolean;
}

export const IDLE: DriveInput = Object.freeze({ throttle: 0, steer: 0, rise: 0, brake: false });

const GRAVITY = 40;
/** The largest move checked in one piece, so a fast frame cannot pass through a thin wall. */
const SUBSTEP = 0.25;
const EPSILON = 1e-3;
/** How far under the body a wheel looks for ground before the vehicle falls instead. */
const PROBE = 0.08;

/** A wheel short: how hard it pulls to one side, of full steering, and what is left of its speed. */
const LIMP = { pull: 0.24, pace: 0.68 } as const;

const paced = new Map<string, VehicleSpec>();

/** A vehicle's own spec: its kind's, quicker if it has a `pace`. */
export function specOf({
  kind,
  pace: own = 1,
  shed,
}: Pick<Vehicle, 'kind' | 'pace' | 'shed'>): VehicleSpec {
  const spec = VEHICLES[kind];
  const pace = shed?.limp ? own * LIMP.pace : own;
  if (pace === 1 || (spec.handling !== 'ground' && spec.handling !== 'boat')) return spec;
  const key = `${kind}:${pace}`;
  let quick = paced.get(key);
  if (!quick) {
    quick = {
      ...spec,
      maxSpeed: spec.maxSpeed * pace,
      reverseSpeed: spec.reverseSpeed * pace,
      acceleration: spec.acceleration * pace,
      braking: spec.braking * pace,
    };
    paced.set(key, quick);
  }
  return quick;
}

/** A vehicle parked at a spot, waiting for the ground under it to load. */
export function parkVehicle(
  id: string,
  kind: VehicleKind,
  x: number,
  z: number,
  yaw: number,
  y = Number.NaN,
): Vehicle {
  return {
    id,
    kind,
    x,
    y,
    z,
    yaw,
    pitch: 0,
    roll: 0,
    speed: 0,
    velocityX: 0,
    velocityZ: 0,
    velocityY: 0,
    grounded: true,
    steer: 0,
    wheelTurn: 0,
    engine: 0,
    propeller: 0,
    driven: false,
    settled: false,
  };
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
/** Moves `value` toward `target` by at most `step`. */
const approach = (value: number, target: number, step: number) =>
  value < target ? Math.min(target, value + step) : Math.max(target, value - step);
const ease = (value: number, target: number, rate: number, dt: number) =>
  value + (target - value) * Math.min(1, rate * dt);

/** The heading's forward direction in the scene: -z at yaw 0. */
export function forwardOf(yaw: number) {
  return { x: -Math.sin(yaw), z: -Math.cos(yaw) };
}

/** A point in the vehicle's frame (right and forward of its middle) in the scene. */
function local(x: number, z: number, yaw: number, right: number, forward: number) {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return { x: x + cos * right - sin * forward, z: z - sin * right - cos * forward };
}

/**
 * The centres of the squares the body is checked with: a row along its length, each as wide as
 * the body, so a long vehicle turned at an angle is not checked as one big box.
 */
function bodyCentres(spec: VehicleSpec, x: number, z: number, yaw: number) {
  const count = Math.max(1, Math.ceil(spec.length / spec.width));
  const span = Math.max(0, spec.length - spec.width);
  const centres: { x: number; z: number }[] = [];
  for (let i = 0; i < count; i++) {
    const forward = count === 1 ? 0 : span / 2 - (span * i) / (count - 1);
    centres.push(local(x, z, yaw, 0, forward));
  }
  return centres;
}

/** The boxes the body fills, from `bottom` to `top`, a little narrower than its sides. */
function bodyBoxes(
  spec: VehicleSpec,
  x: number,
  z: number,
  yaw: number,
  bottom: number,
  top: number,
): WalkBox[] {
  const half = spec.width * 0.42;
  return bodyCentres(spec, x, z, yaw).map((centre) => ({
    minX: centre.x - half,
    maxX: centre.x + half,
    minY: bottom,
    maxY: top,
    minZ: centre.z - half,
    maxZ: centre.z + half,
  }));
}

const NONE: ReadonlySet<WalkBox> = new Set();

/** The pieces the body would press into with its bottom at `bottom`, but those in `ignore`. */
function bodyHits(
  world: WalkWorld,
  spec: VehicleSpec,
  x: number,
  z: number,
  yaw: number,
  bottom: number,
  ignore: ReadonlySet<WalkBox> = NONE,
) {
  const hits = new Set<WalkBox>();
  for (const box of bodyBoxes(spec, x, z, yaw, bottom, bottom + spec.height))
    for (const hit of world.query(box)) if (!ignore.has(hit)) hits.add(hit);
  return hits;
}

/** Whether the body would press into a piece with its bottom at `bottom`. */
function bodyBlocked(
  world: WalkWorld,
  spec: VehicleSpec,
  x: number,
  z: number,
  yaw: number,
  bottom: number,
) {
  return bodyHits(world, spec, x, z, yaw, bottom).size > 0;
}

/** Whether every piece in the way is one the vehicle is already stuck in. */
const onlyStuckIn = (hits: Iterable<WalkBox>, stuck: ReadonlySet<WalkBox>) => {
  for (const hit of hits) if (!stuck.has(hit)) return false;
  return true;
};

/**
 * The top of the ground at a point, at or below `below`: the highest top there that does not
 * reach above it, or 0 (the bottom of the world) when nothing does. With `walls`, a piece that
 * reaches up past `below` makes it Infinity: a stacked wall is not a ledge to climb course by
 * course.
 */
export function groundAt(world: WalkWorld, x: number, z: number, below: number, walls = false) {
  if (!walls) return groundUnder(world, x, z, below, null);
  const found: WalkBox[] = [];
  const top = groundUnder(world, x, z, below, found);
  return found.length ? Infinity : top;
}

/**
 * The top of the ground at a point, at or below `below`, leaving out the pieces in `ignore`; with
 * `walls`, the pieces there that reach up past it are added to that list.
 */
function groundUnder(
  world: WalkWorld,
  x: number,
  z: number,
  below: number,
  walls: WalkBox[] | null,
  ignore: ReadonlySet<WalkBox> = NONE,
) {
  const r = 0.3;
  return groundIn(world, x - r, x + r, z - r, z + r, below, walls, ignore);
}

/** As `groundUnder`, over a patch of ground rather than round a point. */
function groundIn(
  world: WalkWorld,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  below: number,
  walls: WalkBox[] | null,
  ignore: ReadonlySet<WalkBox> = NONE,
) {
  let top = 0;
  for (const box of world.query({
    minX,
    maxX,
    minY: -1,
    maxY: below + (walls ? 0.1 : 0),
    minZ,
    maxZ,
  })) {
    if (ignore.has(box)) continue;
    if (box.maxY <= below + EPSILON) top = Math.max(top, box.maxY);
    else walls?.push(box);
  }
  return top;
}

/** Whether the world round a point has loaded: anything stands in its column. */
export function hasGround(world: WalkWorld, x: number, z: number) {
  return (
    world.query({
      minX: x - 0.5,
      maxX: x + 0.5,
      minY: -1,
      maxY: world.ceiling + 50,
      minZ: z - 0.5,
      maxZ: z + 0.5,
    }).length > 0
  );
}

/** Where the wheels touch: front and rear, left and right (one each for a single track). */
function contacts(spec: VehicleSpec, x: number, z: number, yaw: number) {
  const front = spec.wheelbase / 2;
  const side = spec.track / 2;
  if (!side) return [local(x, z, yaw, 0, front), local(x, z, yaw, 0, -front)];
  return [
    local(x, z, yaw, -side, front),
    local(x, z, yaw, side, front),
    local(x, z, yaw, -side, -front),
    local(x, z, yaw, side, -front),
  ];
}

/**
 * The ground under each wheel, no higher than `below`, in the order `contacts` gives them; with
 * `ends`, also under the nose and the tail, which ride up a ledge before the wheels reach it.
 */
function wheelGround(
  world: WalkWorld,
  spec: VehicleSpec,
  x: number,
  z: number,
  yaw: number,
  below: number,
) {
  return contacts(spec, x, z, yaw).map((point) => groundAt(world, point.x, point.z, below));
}

/**
 * The highest ground anywhere under the vehicle, no higher than `below`: under its wheels and
 * under every part of its body, so a brick it meets with a corner or between its wheels lifts it
 * like one under a wheel. With `walls`, the pieces that reach up past `below` there are added to
 * that list; the pieces in `ignore` are left out.
 */
function groundUnderBody(
  world: WalkWorld,
  spec: VehicleSpec,
  x: number,
  z: number,
  yaw: number,
  below: number,
  walls: WalkBox[] | null = null,
  ignore: ReadonlySet<WalkBox> = NONE,
) {
  let top = 0;
  for (const point of contacts(spec, x, z, yaw))
    top = Math.max(top, groundUnder(world, point.x, point.z, below, walls, ignore));
  for (const box of bodyBoxes(spec, x, z, yaw, 0, 0))
    top = Math.max(
      top,
      groundIn(world, box.minX, box.maxX, box.minZ, box.maxZ, below, walls, ignore),
    );
  return top;
}

/**
 * Settles a parked vehicle onto the ground once the world under it has loaded. Returns whether it
 * has.
 */
export function settleVehicle(world: WalkWorld, vehicle: Vehicle) {
  if (vehicle.settled) return true;
  if (vehicle.rail) {
    // A train stands on its rails wherever the ground is.
    followRails(vehicle);
    vehicle.grounded = true;
    vehicle.settled = true;
    return true;
  }
  if (!hasGround(world, vehicle.x, vehicle.z)) return false;
  const spec = VEHICLES[vehicle.kind];
  const water = spec.handling === 'boat' ? waterAt(world, vehicle.x, vehicle.z) : null;
  if (water !== null) {
    Object.assign(vehicle, { y: water, velocityX: 0, velocityZ: 0, velocityY: 0 });
    vehicle.grounded = true;
    vehicle.settled = true;
    return true;
  }
  const saved = Number.isFinite(vehicle.y);
  let y = saved ? vehicle.y : world.ceiling;
  // Rests on the highest ground under its wheels, then climbs out of anything still in the way;
  // one left up in the air (a saved flight) stays there.
  const ground = groundUnderBody(world, spec, vehicle.x, vehicle.z, vehicle.yaw, y + spec.step);
  const airborne = saved && y - ground > spec.step;
  // Something over it has loaded and its floor has not: wheels do not hang in the air.
  if (airborne && !ground && spec.handling === 'ground') return false;
  if (!airborne) y = ground;
  for (
    let tries = 0;
    tries < 64 && bodyBlocked(world, spec, vehicle.x, vehicle.z, vehicle.yaw, y + EPSILON);
    tries++
  )
    y += 0.4;
  vehicle.y = y;
  vehicle.grounded = !airborne;
  if (airborne && spec.handling === 'airplane') vehicle.speed = spec.takeoffSpeed ?? 20;
  if (airborne && spec.handling === 'helicopter') vehicle.engine = 1;
  vehicle.velocityY = 0;
  vehicle.settled = true;
  return true;
}

/**
 * The body at a spot on its wheels: the height it would stand at there, and what is in the way: a
 * wall or a ledge too high to climb under a wheel, or a piece the body presses into. The pieces in
 * `ignore` are left out, as if they were not there.
 */
function footing(
  world: WalkWorld,
  spec: VehicleSpec,
  vehicle: Vehicle,
  x: number,
  z: number,
  yaw: number,
  ignore: ReadonlySet<WalkBox> = NONE,
) {
  const blockers: WalkBox[] = [];
  const top = groundUnderBody(world, spec, x, z, yaw, vehicle.y + spec.step, blockers, ignore);
  // On the ground it follows the ground down a step; in the air it keeps its height.
  const y = vehicle.grounded && top >= vehicle.y - spec.step ? top : Math.max(top, vehicle.y);
  const bottom = y + Math.min(spec.step, 0.5) + EPSILON;
  for (const hit of bodyHits(world, spec, x, z, yaw, bottom, ignore)) blockers.push(hit);
  return { y, blockers };
}

/**
 * Tries the body at a new spot on its wheels: the height it would stand at there, or null when
 * something is in the way. A vehicle that ended up inside something (it came down on a post, or a
 * piece was built through it) passes through what it is `stuck` in, so it can always get out.
 */
function rollTo(
  world: WalkWorld,
  spec: VehicleSpec,
  vehicle: Vehicle,
  x: number,
  z: number,
  yaw: number,
  stuck = NONE,
) {
  const at = footing(world, spec, vehicle, x, z, yaw, stuck);
  return at.blockers.length ? null : at;
}

/** What the vehicle is stuck in where it stands: usually nothing. */
function stuckIn(world: WalkWorld, spec: VehicleSpec, vehicle: Vehicle): ReadonlySet<WalkBox> {
  return new Set(footing(world, spec, vehicle, vehicle.x, vehicle.z, vehicle.yaw).blockers);
}

/** Moves the vehicle by `dx`, `dz` on its wheels, sliding along walls. Returns whether it hit one. */
function drive(world: WalkWorld, spec: VehicleSpec, vehicle: Vehicle, dx: number, dz: number) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / SUBSTEP));
  let hit = false;
  for (let i = 0; i < steps; i++) {
    const tries = [
      [dx / steps, dz / steps],
      [dx / steps, 0],
      [0, dz / steps],
    ] as const;
    let moved = false;
    // Only when no way is clear does it look at what it is stuck in, to let it out.
    let stuck: ReadonlySet<WalkBox> | null = null;
    for (let pass = 0; pass < 2 && !moved; pass++) {
      if (pass === 1) {
        stuck = stuckIn(world, spec, vehicle);
        if (!stuck.size) break;
      }
      for (const [mx, mz] of tries) {
        const x = vehicle.x + mx;
        const z = vehicle.z + mz;
        const at = rollTo(world, spec, vehicle, x, z, vehicle.yaw, stuck ?? NONE);
        if (!at) continue;
        vehicle.x = x;
        vehicle.z = z;
        if (vehicle.grounded || at.y > vehicle.y) vehicle.y = at.y;
        if (mx !== dx / steps || mz !== dz / steps) hit = true;
        moved = true;
        break;
      }
    }
    if (!moved) {
      hit = true;
      break;
    }
  }
  return hit;
}

/** Falls, or stays on, whatever is under the wheels. */
function fall(world: WalkWorld, spec: VehicleSpec, vehicle: Vehicle, dt: number) {
  const ground = groundUnderBody(
    world,
    spec,
    vehicle.x,
    vehicle.z,
    vehicle.yaw,
    vehicle.y + EPSILON,
  );
  if (vehicle.grounded && vehicle.y - ground <= PROBE) {
    vehicle.y = ground;
    vehicle.velocityY = 0;
    return;
  }
  vehicle.grounded = false;
  vehicle.velocityY -= GRAVITY * dt;
  const next = vehicle.y + vehicle.velocityY * dt;
  if (next <= ground) {
    vehicle.y = ground;
    vehicle.velocityY = 0;
    vehicle.grounded = true;
  } else vehicle.y = next;
}

/** The nose's and the left side's rise over the wheels, for how the body tilts on uneven ground. */
function groundTilt(world: WalkWorld, spec: VehicleSpec, vehicle: Vehicle) {
  const ground = wheelGround(world, spec, vehicle.x, vehicle.z, vehicle.yaw, vehicle.y + EPSILON);
  if (ground.length === 2)
    return { pitch: Math.atan2(ground[0] - ground[1], spec.wheelbase), roll: 0 };
  const [fl, fr, rl, rr] = ground;
  return {
    pitch: Math.atan2((fl + fr - rl - rr) / 2, spec.wheelbase),
    roll: Math.atan2((fl + rl - fr - rr) / 2, spec.track),
  };
}

/** A wheeled vehicle's speed after the throttle, brakes and rolling resistance. */
function accelerate(spec: VehicleSpec, vehicle: Vehicle, input: DriveInput, dt: number) {
  const { throttle } = input;
  let speed = vehicle.speed;
  if (!vehicle.grounded) return speed;
  if (throttle > 0) {
    if (speed < 0) speed = approach(speed, 0, spec.braking * dt);
    // Pulls hardest from a standstill and less toward top speed.
    else speed += spec.acceleration * throttle * (1 - 0.6 * (speed / spec.maxSpeed)) * dt;
  } else if (throttle < 0) {
    if (speed > 0) speed = approach(speed, 0, spec.braking * -throttle * dt);
    else speed -= spec.acceleration * 0.6 * -throttle * dt;
  } else speed = approach(speed, 0, spec.drag * dt);
  // Sideways it scrubs off speed instead of stopping dead.
  const { slide = 0 } = vehicle;
  if (slide) speed = approach(speed, 0, Math.abs(Math.sin(slide)) * SLIDE.scrub * dt);
  if (input.brake) speed = approach(speed, 0, spec.braking * (slide ? 0.3 : 1.2) * dt);
  return clamp(speed, -spec.reverseSpeed, spec.maxSpeed);
}

/** How fast the heading turns for the steering at this speed, radians a second. */
function turning(spec: VehicleSpec, vehicle: Vehicle) {
  const grip = clamp(Math.abs(vehicle.speed) / spec.turnSpeed, 0, 1);
  const fast = 1 - 0.3 * clamp(Math.abs(vehicle.speed) / spec.maxSpeed, 0, 1);
  return -vehicle.steer * spec.turnRate * grip * fast * Math.sign(vehicle.speed);
}

/**
 * What makes a jump of a ramp: how fast it has to go, how steeply it has to point up and how far
 * the ground has to tip away under its nose, in radians; and how much more than physics it gets.
 */
const RAMP = { speed: 8, pitch: 0.3, drop: 0.5, spring: 1.25 } as const;

/**
 * The handbrake in a turn: how fast it has to go, how much quicker it comes round, how fast the tyres
 * find their grip again with the brake on and off, in shares a second, the widest it gets, and what
 * going sideways costs, in studs a second each second.
 */
const SLIDE = { speed: 8, turn: 1.55, loose: 1.1, grip: 3.6, most: 0.95, scrub: 11 } as const;

/** Works out how far out of line it is after turning by `turned`. */
function slideOn(spec: VehicleSpec, vehicle: Vehicle, brake: boolean, turned: number, dt: number) {
  const was = vehicle.slide ?? 0;
  const starts = brake && Math.abs(vehicle.steer) > 0.35 && vehicle.speed > SLIDE.speed;
  if (!was && !starts) return;
  if (!vehicle.driven || !spec.track || vehicle.speed < SLIDE.speed * 0.4) {
    delete vehicle.slide;
    return;
  }
  // The nose comes round, and the rest of it goes on the way it was going.
  const loose = vehicle.grounded ? (brake ? SLIDE.loose : SLIDE.grip) : 0;
  // With the brake off the back follows the nose again, nearly.
  const wider = brake || !vehicle.grounded ? turned : turned * 0.25;
  const slide = clamp(was - wider, -SLIDE.most, SLIDE.most) * (1 - Math.min(1, loose * dt));
  if (Math.abs(slide) < 0.015 && !brake) delete vehicle.slide;
  else vehicle.slide = slide;
}

function stepGround(
  world: WalkWorld,
  spec: VehicleSpec,
  vehicle: Vehicle,
  input: DriveInput,
  dt: number,
) {
  // Coming down with its nose up is not taking off.
  const flying = !vehicle.grounded;
  vehicle.speed = accelerate(spec, vehicle, input, dt);
  vehicle.steer = ease(vehicle.steer, input.steer, 8, dt);
  const { yaw: before } = vehicle;
  const swing = vehicle.slide !== undefined && input.brake ? SLIDE.turn : 1;
  const yaw = before + turning(spec, vehicle) * swing * (vehicle.grounded ? 1 : 0.4) * dt;
  // Turning only if the body fits the new heading where it stands, or presses into nothing it was
  // not already stuck in.
  if (
    yaw !== vehicle.yaw &&
    (rollTo(world, spec, vehicle, vehicle.x, vehicle.z, yaw) ||
      rollTo(world, spec, vehicle, vehicle.x, vehicle.z, yaw, stuckIn(world, spec, vehicle)))
  )
    vehicle.yaw = yaw;
  slideOn(spec, vehicle, input.brake, vehicle.yaw - before, dt);
  const forward = forwardOf(vehicle.yaw + (vehicle.slide ?? 0));
  const hit = drive(
    world,
    spec,
    vehicle,
    forward.x * vehicle.speed * dt,
    forward.z * vehicle.speed * dt,
  );
  // A wall stops it dead; a glancing one slows it as it slides along.
  if (hit) {
    vehicle.speed *= keptOf(Math.abs(vehicle.speed) > 4 ? 0.82 : 0.5, dt);
    delete vehicle.slide;
  }
  fall(world, spec, vehicle, dt);
  const tilt = vehicle.grounded
    ? groundTilt(world, spec, vehicle)
    : // In the air the nose follows where it is going, up and then down.
      {
        pitch: clamp(Math.atan2(vehicle.velocityY, Math.abs(vehicle.speed) + 8), -0.4, 0.5),
        roll: 0,
      };
  // Over the end of a ramp the ground under its nose falls away while it still points up: off it goes.
  if (
    !flying &&
    vehicle.grounded &&
    vehicle.speed > RAMP.speed &&
    vehicle.pitch > RAMP.pitch &&
    tilt.pitch < vehicle.pitch - RAMP.drop
  ) {
    vehicle.grounded = false;
    vehicle.velocityY = vehicle.speed * Math.sin(vehicle.pitch) * RAMP.spring;
    vehicle.y += PROBE * 2;
    return hit;
  }
  vehicle.pitch = ease(vehicle.pitch, tilt.pitch, vehicle.grounded ? 10 : 4, dt);
  // Single-track vehicles lean into the turn; four wheels roll with the ground.
  const lean = spec.track
    ? // Four wheels lean out of a slide.
      tilt.roll + (vehicle.slide ?? 0) * 0.09
    : -vehicle.steer * spec.lean * clamp(Math.abs(vehicle.speed) / (spec.maxSpeed * 0.5), 0, 1);
  vehicle.roll = ease(vehicle.roll, lean, 6, dt);
  return hit;
}

/**
 * Whether a flying body fits at `x`, `z` with its bottom at `bottom`, or presses only into what it
 * is already in with its bottom at `from` where it is.
 */
function clearOf(
  world: WalkWorld,
  spec: VehicleSpec,
  vehicle: Vehicle,
  x: number,
  z: number,
  bottom: number,
  from: number,
) {
  const hits = bodyHits(world, spec, x, z, vehicle.yaw, bottom);
  if (!hits.size) return true;
  return onlyStuckIn(hits, bodyHits(world, spec, vehicle.x, vehicle.z, vehicle.yaw, from));
}

/** Moves a flying body by `dx`, `dz`, stopping against walls. Returns which way it was stopped. */
function fly(
  world: WalkWorld,
  spec: VehicleSpec,
  vehicle: Vehicle,
  dx: number,
  dz: number,
  dy: number,
) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.hypot(dx, dz), Math.abs(dy)) / SUBSTEP));
  const stopped = { x: false, z: false, down: false, up: false };
  for (let i = 0; i < steps; i++) {
    for (const axis of ['x', 'z'] as const) {
      if (stopped[axis]) continue;
      const move = (axis === 'x' ? dx : dz) / steps;
      if (!move) continue;
      const x = axis === 'x' ? vehicle.x + move : vehicle.x;
      const z = axis === 'z' ? vehicle.z + move : vehicle.z;
      // Skimming along the ground, it slides up over a low lip rather than stopping.
      const bottom = vehicle.y + (vehicle.grounded ? spec.step : 0) + EPSILON;
      if (clearOf(world, spec, vehicle, x, z, bottom, bottom)) {
        vehicle.x = x;
        vehicle.z = z;
      } else stopped[axis] = true;
    }
    const move = dy / steps;
    if (move && !stopped.down && !stopped.up) {
      const y = vehicle.y + move;
      const ground = groundUnderBody(
        world,
        spec,
        vehicle.x,
        vehicle.z,
        vehicle.yaw,
        vehicle.y + EPSILON,
      );
      if (move < 0 && y <= ground) {
        vehicle.y = ground;
        stopped.down = true;
      } else if (
        move > 0 &&
        !clearOf(world, spec, vehicle, vehicle.x, vehicle.z, y + EPSILON, vehicle.y + EPSILON)
      ) {
        stopped.up = true;
      } else vehicle.y = y;
    }
  }
  if (vehicle.y >= world.ceiling) {
    vehicle.y = world.ceiling;
    stopped.up = true;
  }
  return stopped;
}

/** Whether the vehicle stands on something rather than hanging in the air. */
function onGround(world: WalkWorld, spec: VehicleSpec, vehicle: Vehicle) {
  const ground = groundUnderBody(
    world,
    spec,
    vehicle.x,
    vehicle.z,
    vehicle.yaw,
    vehicle.y + EPSILON,
  );
  return vehicle.y - ground <= PROBE;
}

/** How long a rotor or propeller takes to wind up, and to wind down again. */
const SPIN_UP = 1.6;

function stepHelicopter(
  world: WalkWorld,
  spec: VehicleSpec,
  vehicle: Vehicle,
  input: DriveInput,
  dt: number,
) {
  const airborne = !onGround(world, spec, vehicle);
  // Left alone in the air it keeps its rotor turning and settles to the ground.
  vehicle.engine = approach(vehicle.engine, vehicle.driven || airborne ? 1 : 0, dt / SPIN_UP);
  vehicle.propeller += vehicle.engine * 26 * dt;
  const lift = vehicle.engine > 0.9;
  vehicle.grounded = !airborne;
  // Off the ground it flies where it is pushed; on its skids it only turns, and only rising
  // lifts it off.
  const flying = lift && (airborne || input.rise > 0);
  const climb = spec.climbSpeed ?? 10;
  let rise: number;
  if (!vehicle.driven) rise = airborne ? (lift ? -0.25 : -2) : 0;
  else rise = lift ? input.rise : -2;
  if (rise < -1) vehicle.velocityY -= GRAVITY * dt;
  else vehicle.velocityY = ease(vehicle.velocityY, rise * climb, 3, dt);
  if (flying) vehicle.yaw += -input.steer * spec.turnRate * dt;
  const forward = forwardOf(vehicle.yaw);
  const push = flying
    ? input.throttle * (input.throttle > 0 ? spec.maxSpeed : spec.reverseSpeed)
    : 0;
  vehicle.velocityX = ease(vehicle.velocityX, forward.x * push, airborne ? 1.4 : 6, dt);
  vehicle.velocityZ = ease(vehicle.velocityZ, forward.z * push, airborne ? 1.4 : 6, dt);
  const stopped = fly(
    world,
    spec,
    vehicle,
    vehicle.velocityX * dt,
    vehicle.velocityZ * dt,
    vehicle.velocityY * dt,
  );
  if (stopped.x) vehicle.velocityX = 0;
  if (stopped.z) vehicle.velocityZ = 0;
  if (stopped.down || stopped.up) vehicle.velocityY = 0;
  if (stopped.down) vehicle.grounded = true;
  vehicle.speed = vehicle.velocityX * forward.x + vehicle.velocityZ * forward.z;
  // Dips its nose to fly forward and banks into a turn.
  const steer = flying ? input.steer : 0;
  vehicle.steer = ease(vehicle.steer, steer, 4, dt);
  vehicle.pitch = ease(vehicle.pitch, -(vehicle.speed / spec.maxSpeed) * 0.22, 3, dt);
  vehicle.roll = ease(vehicle.roll, -vehicle.steer * spec.lean, 3, dt);
  return stopped.x || stopped.z;
}

function stepAirplane(
  world: WalkWorld,
  spec: VehicleSpec,
  vehicle: Vehicle,
  input: DriveInput,
  dt: number,
) {
  const takeoff = spec.takeoffSpeed ?? 20;
  const stall = spec.stallSpeed ?? 15;
  vehicle.engine = approach(
    vehicle.engine,
    vehicle.driven ? 0.35 + 0.65 * Math.max(0, input.throttle, vehicle.speed / spec.maxSpeed) : 0,
    dt / SPIN_UP,
  );
  vehicle.propeller += vehicle.engine * 30 * dt;
  const airborne = !onGround(world, spec, vehicle);
  if (!airborne) {
    vehicle.grounded = true;
    // Rolls on its wheels like a car, then lifts off once it is fast enough: pulling up does it
    // sooner, and holding the throttle at speed does it by itself.
    const hit = stepGround(
      world,
      spec,
      vehicle,
      vehicle.driven ? input : { ...IDLE, brake: true },
      dt,
    );
    const pull = input.rise > 0 || vehicle.speed > takeoff * 1.25;
    if (vehicle.driven && vehicle.speed >= takeoff && pull && !hit) {
      vehicle.grounded = false;
      vehicle.pitch = Math.max(vehicle.pitch, 0.12);
      vehicle.y += PROBE * 2;
    }
    return hit;
  }
  vehicle.grounded = false;
  // The throttle holds its speed in the air: forward speeds up, back slows down, and climbing
  // costs speed as diving gains it.
  const throttle = vehicle.driven ? input.throttle : -0.5;
  if (throttle > 0) vehicle.speed += spec.acceleration * throttle * dt;
  else if (throttle < 0) vehicle.speed -= spec.braking * 0.5 * -throttle * dt;
  vehicle.speed -= Math.sin(vehicle.pitch) * GRAVITY * 0.25 * dt;
  vehicle.speed = clamp(vehicle.speed, 0, spec.maxSpeed);
  const lift = clamp((vehicle.speed - stall * 0.6) / (stall * 0.4), 0, 1);
  // Pulls up or dives with the input and levels out by itself; too slow, its nose drops. Near
  // the ground with the throttle open it climbs away, and coming down it flares to land gently.
  const height = vehicle.y - groundAt(world, vehicle.x, vehicle.z, vehicle.y + EPSILON);
  let target = vehicle.driven ? input.rise * 0.45 : -0.25;
  if (vehicle.driven && !input.rise && input.throttle > 0 && height < 6) target = 0.12;
  if (height < 3) target = Math.max(target, -0.08);
  target = target * lift - (1 - lift) * 0.3;
  vehicle.pitch = ease(vehicle.pitch, target, 2.2, dt);
  vehicle.steer = ease(vehicle.steer, vehicle.driven ? input.steer : 0, 3, dt);
  vehicle.roll = ease(vehicle.roll, -vehicle.steer * spec.lean, 2.5, dt);
  vehicle.yaw += -vehicle.steer * spec.turnRate * (0.5 + 0.5 * lift) * dt;
  const sink = (1 - lift) * 8;
  vehicle.velocityY = vehicle.speed * Math.sin(vehicle.pitch) - sink;
  const horizontal = vehicle.speed * Math.cos(vehicle.pitch);
  const forward = forwardOf(vehicle.yaw);
  const stopped = fly(
    world,
    spec,
    vehicle,
    forward.x * horizontal * dt,
    forward.z * horizontal * dt,
    vehicle.velocityY * dt,
  );
  if (stopped.x || stopped.z) {
    // Flew into something: it stops and drops.
    vehicle.speed = 0;
    vehicle.pitch = Math.min(vehicle.pitch, 0);
  }
  if (stopped.up) vehicle.pitch = Math.min(vehicle.pitch, 0);
  if (stopped.down) {
    // Touches down; a hard landing loses most of its speed.
    vehicle.grounded = true;
    vehicle.velocityY = 0;
    if (vehicle.pitch < -0.2) vehicle.speed *= 0.4;
    vehicle.pitch = 0;
  }
  return stopped.x || stopped.z;
}

/** The height of the water at a point of the scene, or null on dry land. */
export const waterAt = (world: WalkWorld, x: number, z: number) => world.water?.(x, z) ?? null;

/** Lower than this over the water a hull slides over it: ripples and weeds, not quays. */
const FREEBOARD = 0.15;
/** How fast the sideways part of a boat's way dies: the lower, the more it slides through turns. */
const KEEL = 2.4;
/** How hard sand stops a hull that runs onto it, and how fast one left dry can be worked off it. */
const SAND = 45;
const CRAWL = 3;

/** What stands over the water where a boat would be, but for the pieces in `ignore`. */
const hullHits = (
  world: WalkWorld,
  spec: VehicleSpec,
  vehicle: Vehicle,
  x: number,
  z: number,
  yaw: number,
  ignore: ReadonlySet<WalkBox> = NONE,
) => bodyHits(world, spec, x, z, yaw, vehicle.y + FREEBOARD, ignore);

/** Whether a boat has room to float at a spot: water under its middle, and nothing in its way. */
export function floatsAt(world: WalkWorld, vehicle: Vehicle, x: number, z: number) {
  const spec = VEHICLES[vehicle.kind];
  return waterAt(world, x, z) !== null && !hullHits(world, spec, vehicle, x, z, vehicle.yaw).size;
}

/**
 * Moves a boat, sliding along whatever is in the way. What stands over the water stops it; a beach,
 * which does not, lets its bow run up as far as its middle. What it is stuck in already lets it out.
 */
function sail(world: WalkWorld, spec: VehicleSpec, vehicle: Vehicle, dx: number, dz: number) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / SUBSTEP));
  const [mx, mz] = [dx / steps, dz / steps];
  let hit = false;
  for (let i = 0; i < steps; i++) {
    const afloat = waterAt(world, vehicle.x, vehicle.z) !== null;
    let stuck: ReadonlySet<WalkBox> = NONE;
    let walled = false;
    const go = () => {
      for (const [sx, sz] of [
        [mx, mz],
        [mx, 0],
        [0, mz],
      ] as const) {
        if (!sx && !sz) continue;
        const [x, z] = [vehicle.x + sx, vehicle.z + sz];
        if (afloat && waterAt(world, x, z) === null) continue;
        if (hullHits(world, spec, vehicle, x, z, vehicle.yaw, stuck).size) {
          walled = true;
          continue;
        }
        vehicle.x = x;
        vehicle.z = z;
        return true;
      }
      return false;
    };
    let moved = go();
    if (!moved && walled) {
      stuck = hullHits(world, spec, vehicle, vehicle.x, vehicle.z, vehicle.yaw);
      moved = stuck.size > 0 && go();
    }
    hit ||= walled;
    if (!moved) break;
  }
  return hit;
}

/** Turns a boat, edging away from a quay its stern would swing into. */
function swing(world: WalkWorld, spec: VehicleSpec, vehicle: Vehicle, yaw: number) {
  const stuck = hullHits(world, spec, vehicle, vehicle.x, vehicle.z, vehicle.yaw);
  for (const [dx, dz] of [
    [0, 0],
    [0.3, 0],
    [-0.3, 0],
    [0, 0.3],
    [0, -0.3],
  ] as const) {
    const [x, z] = [vehicle.x + dx, vehicle.z + dz];
    if (dx || dz ? waterAt(world, x, z) === null : false) continue;
    if (hullHits(world, spec, vehicle, x, z, yaw, stuck).size) continue;
    Object.assign(vehicle, { x, z, yaw });
    return;
  }
}

/**
 * A boat: it floats at the water's height, slides a little through its turns, rides up on its stern
 * with the throttle open and leans into the bend. Dry land it cannot cross at all.
 */
function stepBoat(
  world: WalkWorld,
  spec: VehicleSpec,
  vehicle: Vehicle,
  input: DriveInput,
  dt: number,
) {
  vehicle.grounded = true;
  vehicle.velocityY = 0;
  vehicle.speed = accelerate(spec, vehicle, input, dt);
  vehicle.steer = ease(vehicle.steer, input.steer, 5, dt);
  const yaw = vehicle.yaw + turning(spec, vehicle) * dt;
  if (Math.abs(yaw - vehicle.yaw) > 1e-6) swing(world, spec, vehicle, yaw);
  const forward = forwardOf(vehicle.yaw);

  // Sand under the end that leads takes the way off it, and lifts it; the other way is always open.
  const way = Math.sign(vehicle.speed);
  const lead = way * (spec.length / 2 - 1);
  const aground =
    way !== 0 &&
    waterAt(world, vehicle.x + forward.x * lead, vehicle.z + forward.z * lead) === null;
  if (aground) vehicle.speed = approach(vehicle.speed, 0, SAND * dt);
  const level = waterAt(world, vehicle.x, vehicle.z);
  if (level === null) vehicle.speed = clamp(vehicle.speed, -CRAWL, CRAWL);
  else vehicle.y = level;

  // The way it carries sideways after a turn wears off; what is left drifts it wide.
  const across =
    (vehicle.velocityX * forward.z - vehicle.velocityZ * forward.x) * Math.exp(-KEEL * dt);
  const side = aground || Math.abs(across) < 0.05 ? 0 : across;
  vehicle.velocityX = forward.x * vehicle.speed + forward.z * side;
  vehicle.velocityZ = forward.z * vehicle.speed - forward.x * side;
  const [x, z] = [vehicle.x, vehicle.z];
  const blocked = sail(world, spec, vehicle, vehicle.velocityX * dt, vehicle.velocityZ * dt);
  let hit = false;
  if (blocked && dt > 0) {
    // What is left of its way is what went along the wall. Head on it bounces off.
    const [vx, vz] = [(vehicle.x - x) / dt, (vehicle.z - z) / dt];
    const kept = vx * forward.x + vz * forward.z;
    const lost = Math.hypot(vehicle.velocityX - vx, vehicle.velocityZ - vz);
    hit = lost > 2.5;
    if (Math.abs(kept) < Math.abs(vehicle.speed) * 0.4)
      vehicle.speed = hit ? -vehicle.speed * 0.25 : 0;
    else vehicle.speed = ease(vehicle.speed, kept, 6, dt);
    vehicle.velocityX = vx;
    vehicle.velocityZ = vz;
  }

  const fast = clamp(vehicle.speed / spec.maxSpeed, -0.3, 1);
  // Up on its stern as it gathers way, and flatter again once it planes.
  const climb = 0.13 * Math.sin(Math.PI * Math.min(1, fast * 1.15) * 0.75);
  const push = vehicle.driven && !aground ? Math.max(0, input.throttle) * 0.04 : 0;
  vehicle.pitch = ease(vehicle.pitch, climb + push + (aground ? way * 0.06 : 0), 3, dt);
  vehicle.roll = ease(vehicle.roll, -vehicle.steer * spec.lean * Math.max(0, fast), 4, dt);
  const current = world.current?.(vehicle.x, vehicle.z);
  if (current) sail(world, spec, vehicle, current[0] * dt, current[1] * dt);
  return hit;
}

/**
 * Advances a vehicle by `delta` seconds of input, gravity and collisions. Returns whether it hit
 * something, for a bump.
 */
export function stepVehicle(world: WalkWorld, vehicle: Vehicle, input: DriveInput, delta: number) {
  if (!settleVehicle(world, vehicle)) return false;
  const dt = Math.min(delta, 1 / 20);
  const spec = specOf(vehicle);
  if (vehicle.rail) {
    const { path, spec: rail, train } = vehicle.rail;
    train.driven = vehicle.driven;
    const hit = stepRail(path, rail, train, input, dt);
    followRails(vehicle);
    vehicle.engine = approach(vehicle.engine, vehicle.driven ? 1 : 0, dt / 0.6);
    return hit;
  }
  // Someone at the controls: the player, or a pilot of its own.
  const wished = vehicle.driven || vehicle.pilot ? input : IDLE;
  const limp = vehicle.shed?.limp;
  // A wheel short it pulls to that side, the more so the faster it goes.
  const given = limp
    ? { ...wished, steer: clamp(wished.steer + limp.side * LIMP.pull, -1, 1) }
    : wished;
  let hit: boolean;
  if (spec.handling === 'helicopter') hit = stepHelicopter(world, spec, vehicle, given, dt);
  else if (spec.handling === 'airplane') hit = stepAirplane(world, spec, vehicle, given, dt);
  else if (spec.handling === 'boat') {
    hit = stepBoat(world, spec, vehicle, given, dt);
    vehicle.engine = approach(vehicle.engine, vehicle.driven ? 1 : 0, dt / 0.6);
    // What hands a swimmer back to the shore leaves a boat alone.
    return hit;
  } else {
    hit = stepGround(world, spec, vehicle, given, dt);
    vehicle.engine = approach(vehicle.engine, vehicle.driven ? 1 : 0, dt / 0.6);
  }
  // The world's drift carries it too: on its wheels round anything in the way, in the air freely.
  // An aircraft is clear of the water in the air, and on the deck of a ship.
  const sea = waterAt(world, vehicle.x, vehicle.z) ?? Infinity;
  const aloft = isAircraft(vehicle.kind) && (!vehicle.grounded || vehicle.y > sea + 0.5);
  const drift = world.drift?.(vehicle.x, vehicle.z, aloft);
  if (drift) {
    if (spec.handling === 'ground') drive(world, spec, vehicle, drift[0] * dt, drift[1] * dt);
    else {
      vehicle.x += drift[0] * dt;
      vehicle.z += drift[1] * dt;
    }
  }
  const limit = world.limit;
  vehicle.x = clamp(vehicle.x, -limit, limit);
  vehicle.z = clamp(vehicle.z, -limit, limit);
  if (spec.handling !== 'helicopter')
    vehicle.wheelTurn += (vehicle.speed * dt) / WHEEL_RADIUS[vehicle.kind];
  return hit;
}

/** Puts a train's locomotive where its rails have it: its position, heading and speed. */
function followRails(vehicle: Vehicle) {
  const ride = vehicle.rail;
  if (!ride) return;
  const [front] = carPoses(ride.path, ride.spec, ride.train);
  if (!front) return;
  vehicle.x = front.x;
  vehicle.y = front.y;
  vehicle.z = front.z;
  vehicle.yaw = front.yaw;
  vehicle.speed = ride.train.speed;
  vehicle.wheelTurn = ride.train.wheelTurn;
  vehicle.velocityY = 0;
}

/** A wagon's width in studs, and the height of its floor and of its walls above the track's top. */
const WAGON_WIDTH = 6;
/** The floor reaches out to a platform's edge, a stud past the car's side, so there is no gap to fall in. */
const WAGON_FLOOR_WIDTH = 9.4;
const WAGON_FLOOR = 4.4;
const WAGON_WALL = 6.4;

/** The wheels' radius in studs, for how fast they turn. */
const WHEEL_RADIUS: Readonly<Record<VehicleKind, number>> = {
  bike: 1.06,
  motorcycle: 1.33,
  car: 0.9,
  racecar: 1.5,
  // Its big rear wheels: the front ones are geared to these (see `Moving.gear`).
  tractor: 2.7,
  supercar: 1.5,
  ambulance: 1.5,
  helicopter: 1,
  airplane: 0.9,
  airliner: 1.2,
  train: 1.2,
  metro: 1.2,
  speedboat: 1,
  jetski: 1,
};

/** Whether a vehicle is standing still on the ground, so getting out leaves it where it is. */
export function isAtRest(vehicle: Vehicle) {
  const drifts = isBoat(vehicle.kind) && Math.hypot(vehicle.velocityX, vehicle.velocityZ) > 0.2;
  return (
    vehicle.grounded &&
    !drifts &&
    Math.abs(vehicle.speed) < 0.2 &&
    Math.abs(vehicle.velocityY) < 0.2
  );
}

/**
 * The boxes a parked vehicle fills, which the walker bumps into and can stand on: its body up to
 * its deck.
 */
export function parkedBoxes(vehicle: Vehicle): WalkBox[] {
  const spec = VEHICLES[vehicle.kind];
  if (vehicle.rail) {
    // The locomotive and tender are solid right up to their tops. A wagon is a floor with walls
    // round it and a doorway in each side, so a minifigure can step in from either platform.
    const { path, spec: rail, train } = vehicle.rail;
    return carPoses(path, rail, train).flatMap((car, index) => {
      const length = rail.lengths[index] ?? spec.length;
      if (rail.kinds[index] !== 'wagon')
        return bodyBoxes(
          { ...spec, length },
          car.x,
          car.z,
          car.yaw,
          car.y + 0.2,
          car.y + (index === 0 ? spec.height : spec.height - 1.6),
        );
      const floor = bodyBoxes(
        { ...spec, length, width: WAGON_FLOOR_WIDTH },
        car.x,
        car.z,
        car.yaw,
        car.y + 0.2,
        car.y + WAGON_FLOOR,
      );
      const walls: WalkBox[] = [];
      for (let along = 0; along < length; along++)
        for (let across = 0; across < WAGON_WIDTH; across++) {
          const edge =
            along === 0 || along === length - 1 || across === 0 || across === WAGON_WIDTH - 1;
          // The doorways: two studs, a third of the way along, in both sides.
          const doorway =
            (across === 0 || across === WAGON_WIDTH - 1) && (along === 3 || along === 4);
          if (!edge || doorway) continue;
          const at = local(
            car.x,
            car.z,
            car.yaw,
            across + 0.5 - WAGON_WIDTH / 2,
            along + 0.5 - length / 2,
          );
          walls.push({
            minX: at.x - 0.46,
            maxX: at.x + 0.46,
            minY: car.y + WAGON_FLOOR,
            maxY: car.y + WAGON_WALL,
            minZ: at.z - 0.46,
            maxZ: at.z + 0.46,
          });
        }
      return [...floor, ...walls];
    });
  }
  return bodyBoxes(spec, vehicle.x, vehicle.z, vehicle.yaw, vehicle.y + 0.2, vehicle.y + spec.deck);
}

/**
 * How far a point is from the vehicle's body, in studs along the ground (0 inside it): how close
 * the walker is to getting in.
 */
export function distanceTo(vehicle: Vehicle, x: number, z: number): number {
  // Any of a metro train's cars will do: they are all the same from the platform.
  if (vehicle.kind === 'metro' && vehicle.rail) {
    const { path, spec: rail, train } = vehicle.rail;
    // From a step back from the platform's edge, too.
    const nearest = Math.min(
      ...carPoses(path, rail, train).map((car) =>
        distanceTo({ ...vehicle, ...car, rail: undefined }, x, z),
      ),
    );
    return Math.max(0, nearest - 2);
  }
  const spec = VEHICLES[vehicle.kind];
  const dx = x - vehicle.x;
  const dz = z - vehicle.z;
  const forward = forwardOf(vehicle.yaw);
  const along = dx * forward.x + dz * forward.z;
  const across = dx * forward.z - dz * forward.x;
  const outAlong = Math.max(0, Math.abs(along) - spec.length / 2);
  const outAcross = Math.max(0, Math.abs(across) - spec.width / 2);
  return Math.hypot(outAlong, outAcross);
}

/**
 * The places to set the minifigure down when it gets out, best first: beside the driver's seat,
 * then the other side, behind, in front or on top. A train has only its two sides, at a few
 * distances, since the cars before and behind it are in the way.
 */
export function exitSpots(vehicle: Vehicle): { x: number; z: number }[] {
  const spec = VEHICLES[vehicle.kind];
  const side = spec.width / 2 + 1;
  const end = spec.length / 2 + 1;
  const spots: (readonly [number, number])[] = vehicle.rail
    ? [-side, side, -side - 1.5, side + 1.5, -side - 3, side + 3].map(
        (right) => [right, 0] as const,
      )
    : [
        [-side, 0],
        [side, 0],
        [0, -end],
        [0, end],
        [-side - 1.5, 0],
        [side + 1.5, 0],
      ];
  return spots.map(([right, forward]) => local(vehicle.x, vehicle.z, vehicle.yaw, right, forward));
}

/** How far from a boat's side a quay is still in reach of whoever gets out, and how high over the water. */
const ASHORE = { reach: 3.5, rise: 2.6 } as const;

/** The nearest dry spot beside a boat to step out onto: a quay, a jetty or a beach. Null at sea. */
function ashore(world: WalkWorld, vehicle: Vehicle) {
  const { length, width } = VEHICLES[vehicle.kind];
  const { x, y, z, yaw } = vehicle;
  let best: { x: number; y: number; z: number; far: number } | null = null;
  for (let out = 1; out <= ASHORE.reach; out += 0.5) {
    const side = width / 2 + out;
    const end = length / 2 + out;
    const spots: (readonly [number, number])[] = [];
    for (const along of [0, 2, -2, 4, -4])
      if (Math.abs(along) < length / 2) spots.push([-side, along], [side, along]);
    spots.push([0, end], [0, -end]);
    for (const [right, ahead] of spots) {
      const at = local(x, z, yaw, right, ahead);
      const height = world.standingHeight(at.x, at.z, y);
      if (height - y > ASHORE.rise) continue;
      // Over the water it is dry only with something to stand on.
      if (height - y < 0.3 && waterAt(world, at.x, at.z) !== null) continue;
      const far = out + Math.abs(ahead) * 0.01;
      if (!best || far < best.far) best = { ...at, y: height, far };
    }
    if (best) break;
  }
  return best;
}

/**
 * Where the minifigure stands once it has got out: a spot beside the vehicle where it fits, at the
 * height it stands there, or the vehicle's own middle when nothing fits. A train allows a platform's
 * step, and of its two sides takes the higher, which is the platform's.
 */
export function exitPlace(world: WalkWorld, vehicle: Vehicle, airborne: boolean) {
  const dry = isBoat(vehicle.kind) ? ashore(world, vehicle) : null;
  if (dry) return { x: dry.x, y: dry.y, z: dry.z, found: true };
  const reach = vehicle.rail ? 5 : 1.4;
  const heightAt = (x: number, z: number) =>
    airborne ? vehicle.y : world.standingHeight(x, z, vehicle.y);
  const fits = (x: number, z: number) => {
    const y = heightAt(x, z);
    return y - vehicle.y < reach && world.blocking(x, y, z).length === 0;
  };
  let spot = exitSpot(vehicle, fits);
  if (vehicle.rail) {
    let best = -Infinity;
    for (const candidate of exitSpots(vehicle)) {
      if (!fits(candidate.x, candidate.z)) continue;
      const y = heightAt(candidate.x, candidate.z);
      if (y > best) [spot, best] = [candidate, y];
    }
  }
  const x = spot?.x ?? vehicle.x;
  const z = spot?.z ?? vehicle.z;
  return { x, z, y: heightAt(x, z), found: spot !== null };
}

/**
 * Where to set the minifigure down when it gets out: the first of `exitSpots` that fits, or none.
 */
export function exitSpot(vehicle: Vehicle, fits: (x: number, z: number) => boolean) {
  for (const spot of exitSpots(vehicle)) if (fits(spot.x, spot.z)) return spot;
  return null;
}
