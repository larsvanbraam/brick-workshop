import type { VehicleKind } from '@brick-workshop/vehicles/vehicle';
import { REGATTA } from '../../world/places/boats.ts';
import { spot } from '../../world/map/coast.ts';
import { beachCross, northCross, polar, southCross } from '../../world/map/map.ts';
import { SUMMIT } from '../../world/places/wild.ts';
import { JUNCTIONS, laneSpot, nearestJunction, towards } from '../../world/roads/roads.ts';
import { road } from '../jobs/jobs.ts';
import type { Spot } from '../jobs/jobs.ts';

/**
 * Races: against three others on the roads, or against the clock on the water and in the air. Whoever drives up to
 * a start and stays put is in one.
 */

export interface Gate extends Spot {
  /** How high it hangs, for aircraft, in scene units. */
  y?: number;
}

export interface Race {
  id: string;
  name: string;
  icon: string;
  by: 'wheels' | 'boat' | 'wings';
  /** Where to stand to enter. */
  start: Spot;
  gates: readonly Gate[];
  /** The others, front of the grid first, and how fast they go. */
  field: readonly { name: string; kind: VehicleKind; paint: number; pace: number }[];
  /** Against the clock: the seconds to beat. */
  par?: number;
  /** For coming first; second and third get a share. */
  pay: number;
  tip: string;
}

/** Studs into the first road that the player stands on the grid; the others are further along. */
export const GRID = { mine: 9, first: 25, gap: 15 } as const;

/** A race over the roads, by the corners it goes round. The first is where it starts. */
function onRoads(
  race: Omit<Race, 'start' | 'gates' | 'by' | 'field'> & {
    field: readonly (readonly [string, VehicleKind, number, number])[];
  },
  [from, ...gates]: readonly Spot[],
): Race {
  const start = nearestJunction(from!.x, from!.z);
  const first = nearestJunction(gates[0]!.x, gates[0]!.z);
  const { x, z } = laneSpot(start, towards(start, first), GRID.mine);
  return {
    ...race,
    by: 'wheels',
    start: { x, z },
    // The corners themselves, which is where the others go.
    gates: gates.map((gate) => {
      const corner = JUNCTIONS[nearestJunction(gate.x, gate.z)]!;
      return { x: corner.x, z: corner.z };
    }),
    field: race.field.map(([name, kind, paint, pace]) => ({ name, kind, paint, pace })),
  };
}

export const RACES: readonly Race[] = [
  onRoads(
    {
      id: 'ring',
      name: 'Ring Road Rage',
      icon: '🏁',
      pay: 400,
      tip: 'Any car will do',
      field: [
        ['Axl Rod', 'car', 25, 18.5],
        ['Mo Tile', 'car', 5, 18],
        ['Ella Vator', 'car', 27, 17.5],
      ],
    },
    [
      road(1, 120),
      road(1, 150),
      road(1, 180),
      road(1, 210),
      road(1, 240),
      road(2, 240),
      road(2, 210),
      road(2, 180),
      road(2, 150),
      road(2, 120),
      road(1, 120),
    ],
  ),
  onRoads(
    {
      id: 'works',
      name: 'Loose Bolt Rally',
      icon: '🏁',
      pay: 600,
      tip: 'All corners. Brakes help',
      field: [
        ['Rusty Hinge', 'car', 70, 19.5],
        ['Greta Gear', 'car', 2, 19],
        ['Axl Rod', 'car', 25, 18.5],
      ],
    },
    [
      southCross(0, 0),
      southCross(3, 0),
      southCross(3, 2),
      southCross(1, 2),
      southCross(1, 4),
      southCross(4, 4),
      southCross(4, 1),
      southCross(2, 1),
      southCross(2, 3),
      southCross(0, 3),
      southCross(0, 0),
    ],
  ),
  onRoads(
    {
      id: 'ocean',
      name: 'The Ocean Stud 500',
      icon: '🏁',
      pay: 900,
      tip: 'Long and straight: bring a race car',
      field: [
        ['Tess Ellate', 'racecar', 29, 25],
        ['Flash Gordon-Bricks', 'racecar', 14, 24.2],
        ['Mo Tile', 'racecar', 5, 23.4],
      ],
    },
    [
      beachCross(3, 2),
      beachCross(3, 5),
      beachCross(3, 8),
      beachCross(3, 11),
      beachCross(2, 11),
      beachCross(2, 8),
      beachCross(2, 5),
      beachCross(2, 2),
      beachCross(3, 2),
    ],
  ),
  onRoads(
    {
      id: 'summit',
      name: 'Peak Performance',
      icon: '🏁',
      pay: 900,
      tip: 'Up Mount Brickmore. There is no railing',
      field: [
        ['Cliff Hanger', 'car', 2, 20.5],
        ['Rocky Rhodes', 'car', 320, 20],
        ['Greta Gear', 'car', 4, 19.5],
      ],
    },
    [northCross(4, 3), spot(655, 200), SUMMIT],
  ),
  onRoads(
    {
      id: 'islands',
      name: 'The Whole Set',
      icon: '🏆',
      pay: 2500,
      tip: 'Every bridge, both shores. Bring a supercar',
      field: [
        ['Max Speed (no relation)', 'supercar', 0, 32],
        ['Tess Ellate', 'supercar', 29, 31],
        ['Axl Rod', 'supercar', 25, 30],
      ],
    },
    [
      northCross(4, 3),
      spot(805, 430),
      spot(850, 270),
      beachCross(0, 1),
      beachCross(3, 1),
      beachCross(3, 5),
      beachCross(3, 9),
      beachCross(0, 9),
      spot(866, 1080),
      spot(770, 1085),
      polar(190, 260),
      road(1, 220),
      road(1, 180),
      road(1, 140),
      road(4, 140),
      northCross(2, 4),
      northCross(4, 4),
      northCross(4, 3),
    ],
  ),
  {
    id: 'regatta',
    name: 'Regatta Nice Day',
    icon: '🚤',
    by: 'boat',
    start: REGATTA[0]!,
    gates: [...REGATTA.slice(1), REGATTA[0]!],
    field: [],
    par: 90,
    pay: 1000,
    tip: 'Round Loop Key by boat, against the clock',
  },
  {
    id: 'rings',
    name: 'Plane Sailing',
    icon: '🛩️',
    by: 'wings',
    start: { x: 1778, z: 125 },
    gates: [
      { x: 1560, z: 118, y: 20 },
      { x: 1380, z: 205, y: 34 },
      { x: 1190, z: 420, y: 46 },
      { x: 1010, z: 640, y: 48 },
      { x: 1060, z: 900, y: 44 },
      { x: 1270, z: 1165, y: 44 },
      { x: 1200, z: 900, y: 46 },
      { x: 1240, z: 560, y: 46 },
      { x: 1400, z: 260, y: 40 },
      { x: 1570, z: 122, y: 18 },
    ],
    field: [],
    par: 175,
    pay: 1200,
    tip: 'Through the rings, in the little plane',
  },
];

/** How near a gate counts as through it. */
const REACH = { wheels: 17, boat: 21, wings: 15 } as const;
/** Seconds on the grid before the start, and out of the seat before it is given up. */
export const COUNTDOWN = 3.6;
const WALKED_OFF = 10;
/** What second and third are worth, of first. */
const SHARES = [1, 0.4, 0.2, 0] as const;

export interface Runner extends Spot {
  /** The gate it is after, as an index, and whether it has been through them all. */
  next: number;
  done: boolean;
}

export interface Result {
  place: number;
  time: number;
  won: boolean;
  pay: number;
}

const legs = new WeakMap<Race, readonly number[]>();
/** Studs from the start to each gate, as the crow flies between them. */
function distances(race: Race) {
  let known = legs.get(race);
  if (!known) {
    let [sum, last] = [0, race.start];
    known = race.gates.map((gate) => {
      sum += Math.hypot(gate.x - last.x, gate.z - last.z);
      last = gate;
      return sum;
    });
    legs.set(race, known);
  }
  return known;
}

/** How far round somebody is, in studs. */
export function progressOf(race: Race, { x, z, next, done }: Runner) {
  const along = distances(race);
  const gate = race.gates[next];
  if (done || !gate) return along.at(-1)! + 1;
  return along[next]! - Math.hypot(gate.x - x, gate.z - z);
}

/** A rival's pace: a little slower when well ahead of the player, a little quicker when behind. */
export const paceFor = (pace: number, lead: number) =>
  pace * Math.max(0.84, Math.min(1.14, 1 - lead / 500));

export class RaceRun {
  readonly race: Race;
  /** Seconds to the start; below nothing, it is on. */
  count = COUNTDOWN;
  time = 0;
  next = 0;
  /** How many have finished already. */
  home = 0;
  place = 1;
  private away = 0;
  private readonly finished = new Set<number>();

  constructor(race: Race) {
    this.race = race;
  }

  get on() {
    return this.count <= 0;
  }

  /**
   * One frame on, with where the player is (`null` when they are out of their seat) and the others.
   * Says when a gate is passed, and when it is over.
   */
  step(
    delta: number,
    me: Gate | null,
    others: readonly Runner[],
  ): 'going' | 'start' | 'gate' | 'left' | Result {
    if (!this.on) {
      this.count -= delta;
      if (!me) return 'left';
      return this.on ? 'start' : 'going';
    }
    this.time += delta;
    this.away = me ? 0 : this.away + delta;
    if (this.away > WALKED_OFF) return 'left';
    others.forEach((other, i) => {
      if (other.done) this.finished.add(i);
    });
    if (!me) return 'going';
    const { race } = this;
    const mine = progressOf(race, { ...me, next: this.next, done: false });
    this.place =
      1 +
      others.filter((other, i) => this.finished.has(i) || progressOf(race, other) > mine).length;
    const gate = race.gates[this.next]!;
    const off = Math.hypot(gate.x - me.x, gate.z - me.z, race.by === 'wings' ? gate.y! - me.y! : 0);
    if (off > REACH[race.by]) return 'going';
    this.next++;
    if (this.next < race.gates.length) return 'gate';
    const place = race.par === undefined ? 1 + this.finished.size : this.time <= race.par ? 1 : 2;
    const pay = Math.round((race.pay * (SHARES[place - 1] ?? 0)) / 5) * 5;
    return { place, time: this.time, won: place === 1, pay };
  }
}

export const raceAt = (x: number, z: number) =>
  RACES.find(({ start }) => Math.hypot(start.x - x, start.z - z) < 6) ?? null;

export const ordinal = (place: number) => ['', '1st', '2nd', '3rd'][place] ?? `${place}th`;
export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}.${Math.floor((seconds % 1) * 10)}`;
