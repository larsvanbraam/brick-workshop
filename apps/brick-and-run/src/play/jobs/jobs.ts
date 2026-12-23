import type { Spot } from '@brick-workshop/game/frame.ts';
import type { MinifigOutfit } from '@brick-workshop/walk/minifig';
import { spot } from '../../world/map/coast.ts';
import {
  CAB_PAINT,
  HUB,
  RINGS,
  START,
  beachCross,
  districtOf,
  northCross,
  polar,
  southCross,
} from '../../world/map/map.ts';
import { JUNCTIONS, laneSpot, roadLength } from '../../world/roads/roads.ts';

/**
 * Brickami's jobs: who gives them, what they ask, and the steps to do. Every step is somewhere to
 * be: perhaps in a vehicle, in time, bringing heat down on you, or having shaken it off first.
 */

export type { Spot };

export interface Step extends Spot {
  text: string;
  /** Seconds to get there. */
  seconds?: number;
  /** Must be driving; or on foot. */
  by?: 'wheels' | 'foot';
  /** Who or what it is about, for the sign over it. */
  sign?: string;
  /** Reaching it only counts without heat. */
  clean?: boolean;
  /**
   * More to it than getting there. `tail`: keep behind a car until it gets here, unseen. `stop`: wreck
   * a car that runs, by way of `route`. `guard`: see a car safely here. `hold`: stay here on foot.
   * `fight`: take apart everyone who guards it.
   */
  kind?: 'tail' | 'stop' | 'guard' | 'hold' | 'fight';
  /** The car it is about: where it waits, and what it looks like. */
  car?: Spot & { paint: number; kind?: 'car' | 'racecar' };
  /** Where a car that runs goes, round and round. */
  route?: readonly Spot[];
  /** Cars lying in wait for the one guarded: how far along its way each is, of 1. */
  ambush?: readonly number[];
  /** Seconds to hold it for. */
  hold?: number;
  /** Where its guards stand. */
  guards?: readonly Spot[];
  /** Only counts at a standstill: somebody has to get in. */
  halt?: boolean;
  /** Who gets in there, and where they wait. */
  rider?: Spot & { outfit: MinifigOutfit };
  /** What they say once they are in. */
  says?: string;
  /** What somebody says as it starts, by phone: who, and what. */
  call?: readonly [who: string, line: string];
}

export interface Giver extends Spot {
  name: string;
  outfit: MinifigOutfit;
  voice: 'high' | 'low';
}

export interface Job {
  id: string;
  name: string;
  icon: string;
  giver: Giver;
  ask: readonly string[];
  steps: readonly Step[];
  thanks: string;
  pay: number;
  /** The job that has to be done before this one is offered. */
  after?: string;
}

export interface Progress {
  id: string;
  step: number;
  /** Seconds left on the step, or null when it has no clock. */
  left: number | null;
  /** How far a tail is blown, or a hold is done: 0 to 1. */
  meter: number;
}

/** The car a step is about, as it is now. */
export interface Lead extends Spot {
  /** Its damage, 1 when it burns. */
  wear: number;
  /** It has got to where it was going. */
  arrived: boolean;
  /** Wrecked, or driven off by the player. */
  gone: boolean;
}

export const wears = (
  head: string,
  torso: number,
  legs: number,
  part: string,
  color: number,
): MinifigOutfit => ({
  head,
  skin: 14,
  torso,
  arms: torso,
  hips: legs,
  legs,
  headgear: { part, color },
});

/** A spot in the lane beside a ring road, a little past one of its corners. */
export const curb = (ring: number, degrees: number, side = 8): Spot => {
  const { x, z } = polar(RINGS[ring]! + side, degrees);
  return { x: Math.round(x) + 0.5, z: Math.round(z) + 0.5 };
};
/** The pavement corner of a crossing, a few studs off both streets. */
export const corner = ({ x, z }: Spot, dx = 9, dz = 9): Spot => ({
  x: Math.round(x + dx) + 0.5,
  z: Math.round(z + dz) + 0.5,
});
export const road = (ring: number, degrees: number): Spot => polar(RINGS[ring]!, degrees);

export const JOBS: readonly Job[] = [
  {
    id: 'muffins',
    name: 'Stud Muffins',
    icon: '🧁',
    giver: {
      name: 'Stud Muffin',
      x: HUB.x + 122.5,
      z: HUB.z - 8.5,
      voice: 'low',
      outfit: wears('3626bp03', 15, 71, '3901', 70),
    },
    ask: [
      'Welcome to Brickami! I bake muffins. They are one hundred percent plastic.',
      'Take this tray to Anne Tistud on Bricks Mortimer Boulevard. Borrow any car. Nobody locks them. Nobody has keys.',
    ],
    steps: [
      {
        ...road(2, 130),
        text: 'Drive the muffins to Bricks Mortimer Boulevard',
        by: 'wheels',
        seconds: 60,
      },
    ],
    thanks: 'Delivered while still rock hard. Perfect.',
    pay: 150,
  },
  {
    id: 'clutch',
    name: 'Clutch Decision',
    icon: '🔧',
    giver: {
      name: 'Al Bricktross',
      ...curb(1, 214),
      voice: 'low',
      outfit: wears('3626bp04', 272, 72, '3833', 14),
    },
    ask: [
      'I lent my cousin a 2 x 4 in 1998. He says he lost it. Nobody loses a 2 x 4.',
      'Fetch it from Windwall Works. It has an alarm on it, so the Brick Separators will have opinions.',
      'Shake them off before you come back. I just had the floor tiled.',
    ],
    steps: [
      { ...southCross(3, 2), text: 'Fetch the 2 x 4 from Windwall Works' },
      { ...road(1, 210), text: 'Bring it to Al, without the Separators', clean: true },
    ],
    thanks:
      'Look at that clutch power. They do not make them like this. They make them exactly like this.',
    pay: 400,
  },
  {
    id: 'oceandrive',
    name: 'Ocean Stud Dash',
    icon: '🏁',
    giver: {
      name: 'Tess Ellate',
      ...corner(beachCross(3, 3), 9, 9),
      voice: 'high',
      outfit: wears('3626bp08', 29, 15, '62696', 0),
    },
    ask: [
      'I have never lost a race on Ocean Stud Drive. I have also never started one.',
      'Down the beach front to the docks. If you are late, I was never here.',
    ],
    steps: [
      { ...beachCross(3, 6), text: 'Race down Ocean Stud Drive', by: 'wheels', seconds: 45 },
      { ...beachCross(3, 9), text: 'Keep going, past the hotels', by: 'wheels', seconds: 28 },
      { ...beachCross(3, 12), text: 'Mind the palms', by: 'wheels', seconds: 28 },
      { ...beachCross(0, 13), text: 'Inland, to the bay bridge', by: 'wheels', seconds: 45 },
    ],
    thanks: 'You drive like you are on rails. We sell those separately.',
    pay: 500,
  },
  {
    id: 'gators',
    name: 'See You Later',
    icon: '🐊',
    giver: {
      name: 'Ali Gator',
      ...corner(spot(158, 900), -12, 14),
      voice: 'high',
      outfit: wears('3626bp09', 2, 70, '3629', 70),
    },
    ask: [
      'My gator has one hinge and a lot of feelings. It wandered off into the Evergreebles.',
      'Its favourite snack was last seen at Snap Field. Bring it to me before it goes stale. It never goes stale.',
    ],
    steps: [
      { ...spot(385, 64), text: 'Find the snack at the end of the runway' },
      { ...spot(158, 900), text: 'Bring it back to Ali Gator', seconds: 150 },
    ],
    thanks: 'It opened its mouth! It is all it does, but still.',
    pay: 350,
  },
  {
    id: 'instructions',
    name: 'Missing Instructions',
    icon: '📘',
    giver: {
      name: 'Minnie Figg',
      ...curb(3, 176),
      voice: 'high',
      outfit: wears('3626bp02', 5, 0, '85974', 308),
    },
    ask: [
      'Somebody stole page 47. This whole tower is held up by confidence.',
      'It is on a container at the Dropped Brick Docks. The Separators are guarding it, for some reason.',
      'Then lie low on Loop Key. Whoever goes looking there ends up back where they started.',
    ],
    steps: [
      { ...southCross(3, 4), text: 'Get page 47 from the docks', by: 'wheels' },
      { ...spot(805, 940), text: 'Shake the Separators and hide out on Loop Key', clean: true },
      { ...road(3, 180), text: 'Take page 47 home to Minnie', by: 'wheels' },
    ],
    thanks: 'Page 47! ... It says "repeat 12 times". Oh no.',
    pay: 900,
  },
  {
    id: 'bridges',
    name: 'Bridge Too Four',
    icon: '🌉',
    giver: {
      name: 'Captain Snap',
      ...corner(northCross(4, 3), 9, 9),
      voice: 'low',
      outfit: wears('3626bp05', 1, 15, '3878', 0),
    },
    ask: [
      'Six bridges in this city and not one of them came with instructions.',
      'Test a few for me: North Key, down the Long Weight, out to the beach. I will hold my breath. I have no lungs.',
    ],
    steps: [
      { ...spot(805, 430), text: 'Over the bridge to North Key', by: 'wheels', seconds: 45 },
      { ...spot(805, 940), text: 'Down the Long Weight Causeway', by: 'wheels', seconds: 50 },
      { ...beachCross(0, 9), text: 'Cross to the beach side', by: 'wheels', seconds: 40 },
      { ...beachCross(3, 9), text: 'To Ocean Stud Drive', by: 'wheels', seconds: 40 },
    ],
    thanks: 'And they all held? Tell nobody. We will call it engineering.',
    pay: 700,
  },
];

export const giverId = (job: Job) => `job:${job.id}`;

/** How close counts as there. */
export const ARRIVE = 9;

export const begin = (job: Pick<Job, 'id' | 'steps'>): Progress => ({
  id: job.id,
  step: 0,
  left: job.steps[0]?.seconds ?? null,
  meter: 0,
});

/** Nearer than this a tail is seen, and further than this it is lost, in studs. */
export const TAIL = { near: 17, far: 78 } as const;
/** Seconds it takes to be seen, to lose them, and to be forgotten about again. */
const SEEN = 3.5;
const LOST = 7;
const FORGOTTEN = 6;

/** How a step is done, in a line under what it asks. */
export function howTo(step: Step, at: { driving: boolean; heat: number }): string {
  if (step.clean && at.heat > 0) return 'Get out of their sight, or have the car resprayed';
  switch (step.kind) {
    case 'tail':
      return at.driving
        ? 'Stay 25 to 65 studs behind: the sign says how far'
        : 'You will want a car';
    case 'stop':
      return at.driving
        ? 'Ram it from behind, again and again'
        : 'Shoot it, or get a car and ram it';
    case 'guard':
      return 'Stay near it, and ram the black cars before they do';
    case 'hold':
      return at.driving ? 'Get out of the car first' : 'Stand in the light until the bar is full';
    case 'fight':
      return 'Hit everybody in black until they fall apart';
    default:
      if (step.by === 'wheels' && !at.driving) return 'Any car will do. Stand by one to get in';
      if (step.by === 'foot' && at.driving) return 'Get out of the car first';
      if (step.halt) return 'Stop right beside them';
      return 'Follow the sign, or the purple line on the map';
  }
}

export type Outcome = 'going' | 'step' | 'done' | 'late' | 'seen' | 'lost' | 'wrecked';

export interface Whereabouts extends Spot {
  driving: boolean;
  heat: number;
  /** Studs a second. */
  speed?: number;
  /** The car the step is about, once there is one. */
  lead?: Lead | null;
  /** How many of the step's guards are in pieces. */
  beaten?: number;
}

/** A step `delta` seconds on: whether it is done or has gone wrong, and how far its meter is. */
function carryOn(step: Step, meter: number, at: Whereabouts, delta: number): [Outcome, number] {
  const near = Math.hypot(at.x - step.x, at.z - step.z) < ARRIVE;
  const { lead } = at;
  switch (step.kind) {
    case 'tail': {
      if (!lead) return ['going', meter];
      if (lead.gone) return ['seen', 1];
      const away = Math.hypot(at.x - lead.x, at.z - lead.z);
      const [close, far] = [away < TAIL.near, away > TAIL.far];
      const change = close ? 1 / SEEN : far ? 1 / LOST : -1 / FORGOTTEN;
      const next = Math.max(0, meter + change * delta);
      if (next >= 1) return [close ? 'seen' : 'lost', 1];
      return [lead.arrived && !far ? 'step' : 'going', next];
    }
    case 'stop':
      return [lead && (lead.gone || lead.wear >= 1) ? 'step' : 'going', lead?.wear ?? 0];
    case 'guard':
      if (!lead) return ['going', meter];
      if (lead.wear >= 1 || (lead.gone && !at.driving)) return ['wrecked', 1];
      return [lead.arrived ? 'step' : 'going', lead.wear];
    case 'hold': {
      const next =
        near && !at.driving ? meter + delta / step.hold! : Math.max(0, meter - delta / 8);
      return [next >= 1 ? 'step' : 'going', Math.min(1, next)];
    }
    case 'fight': {
      const beaten = at.beaten ?? 0;
      return [beaten >= step.guards!.length ? 'step' : 'going', beaten / step.guards!.length];
    }
    default: {
      const there =
        near &&
        (step.by === undefined || (step.by === 'wheels') === at.driving) &&
        !(step.clean && at.heat > 0) &&
        !(step.halt && Math.abs(at.speed ?? 0) > 3);
      return [there ? 'step' : 'going', 0];
    }
  }
}

/** A job `delta` seconds on, with where the player is and how. */
export function advance(
  job: Pick<Job, 'id' | 'steps'>,
  progress: Progress,
  at: Whereabouts,
  delta: number,
): { progress: Progress; outcome: Outcome } {
  const step = job.steps[progress.step]!;
  const left = progress.left === null ? null : progress.left - delta;
  if (left !== null && left <= 0) return { progress, outcome: 'late' };
  const [outcome, meter] = carryOn(step, progress.meter, at, delta);
  if (outcome !== 'step') return { progress: { ...progress, left, meter }, outcome };
  const next = progress.step + 1;
  if (next >= job.steps.length) return { progress, outcome: 'done' };
  return {
    progress: { ...progress, step: next, left: job.steps[next]!.seconds ?? null, meter: 0 },
    outcome: 'step',
  };
}

/** Steps whose arrival sets the Separators off, by job and step. */
const ALARMS: Record<string, readonly number[]> = {
  clutch: [0],
  instructions: [0],
  safe: [1],
};
export const setsOffAlarm = (id: string, step: number) => ALARMS[id]?.includes(step) ?? false;

/** What passengers say when they get into a Snappy Cab. */
const FARES = [
  'Take me somewhere with better clearance.',
  'I only turn at the waist. Mind the corners.',
  'I am late for a build.',
  'Can you drive smoothly? My hair is not attached.',
  'Follow that car! No? Then just drive.',
  'I lost a hand. It popped off. Hospital, please.',
] as const;

export interface Fare {
  steps: readonly [Step, Step];
  pay: number;
  line: string;
}

export const isCab = (vehicle: { paint?: number; kind: string; id: string } | null) =>
  vehicle?.kind === 'car' && vehicle.paint === CAB_PAINT && vehicle.id.startsWith('traffic');

/** Somewhere at the kerb of a road between two distances from a spot, and where to wait on its pavement. */
export function kerbside(
  near: number,
  far: number,
  from: Spot,
  dice: () => number,
): Spot & { stand: Spot } {
  // Nobody hails a cab up a mountain.
  const options = JUNCTIONS.filter(({ x, z }) => districtOf(x, z) !== 'wild')
    .flatMap(({ id, next }) =>
      next
        .filter((to) => roadLength(id, to) > 40)
        .map((to) => laneSpot(id, to, roadLength(id, to) / 2)),
    )
    .filter(({ x, z }) => {
      const away = Math.hypot(x - from.x, z - from.z);
      return away > near && away < far;
    });
  const { x, z, dx, dz } = options[Math.floor(dice() * options.length)] ?? {
    ...START,
    dx: 0,
    dz: 1,
  };
  // On to the pavement, on the lane's own side.
  return { x, z, stand: { x: x + dz * 5, z: z - dx * 5 } };
}

/**
 * The next cab fare: someone a few blocks from here, going somewhere further. The longer the run of
 * fares, the better they tip.
 */
export function nextFare(here: Spot, dice: () => number, run = 0, rider?: MinifigOutfit): Fare {
  const pickup = kerbside(35, 170, here, dice);
  const drop = kerbside(150, 520, pickup, dice);
  const distance = Math.hypot(drop.x - pickup.x, drop.z - pickup.z);
  const line = FARES[Math.floor(dice() * FARES.length)]!;
  return {
    steps: [
      {
        x: pickup.x,
        z: pickup.z,
        text: 'Pick up your passenger',
        sign: 'Passenger',
        by: 'wheels',
        halt: true,
        says: `“${line}”`,
        ...(rider ? { rider: { ...pickup.stand, outfit: rider } } : {}),
      },
      {
        x: drop.x,
        z: drop.z,
        text: 'Drive them where they want to go',
        by: 'wheels',
        seconds: Math.round(20 + distance / 9),
      },
    ],
    pay: Math.round(((30 + distance / 3) * (1 + Math.min(run, 10) * 0.1)) / 5) * 5,
    line,
  };
}

/** Bricks somebody left on the floor. Find them with your feet, as is tradition. */
export const LOST_BRICKS: readonly Spot[] = [
  ...[125, 170, 205, 245].map((degrees) => curb(1, degrees, 9)),
  ...[115, 155, 195, 235].map((degrees) => curb(3, degrees, -9)),
  ...[1, 2, 3].map((i) => corner(northCross(i, 4), -18, 9)),
  ...[1, 2, 3].map((i) => corner(southCross(i, i), -18, 9)),
  ...[1, 4, 8, 10, 11, 12].map((row, i) => corner(beachCross(i % 4, row), -18, 9)),
];
