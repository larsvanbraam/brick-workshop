import { AIRPORT } from '../../world/map/map.ts';
import { ROUNDS } from '../../world/places/airside.ts';

/**
 * What moves about the airport by itself: tugs pulling trailers round the apron, and an airliner that
 * lands, taxis round and takes off again. Scenery on tracks, in world studs: nothing here has any
 * physics, and none of it is stepped while the player is elsewhere.
 */

type Point = readonly [x: number, z: number];
export interface Place {
  x: number;
  z: number;
  /** Which way it points: a unit vector. */
  dx: number;
  dz: number;
}

/** Straight lines with round corners, followed by distance. */
export class Track {
  readonly length: number;
  private readonly closed: boolean;
  private readonly pieces: {
    from: number;
    length: number;
    at: (along: number, out: Place) => void;
  }[] = [];

  constructor(points: readonly Point[], radius: number, closed = false) {
    this.closed = closed;
    let total = 0;
    const push = (length: number, at: (along: number, out: Place) => void) => {
      this.pieces.push({ from: total, length, at });
      total += length;
    };
    const count = points.length;
    const way = (i: number) => {
      const [a, b] = [points[i % count]!, points[(i + 1) % count]!];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return { a, length, dx: (b[0] - a[0]) / length, dz: (b[1] - a[1]) / length };
    };
    const legs = closed ? count : count - 1;
    for (let i = 0; i < legs; i++) {
      const { a, length, dx, dz } = way(i);
      const [before, after] = [closed || i > 0, closed || i + 1 < legs];
      const start = before ? radius : 0;
      const straight = length - start - (after ? radius : 0);
      push(straight, (along, out) => {
        out.x = a[0] + dx * (start + along);
        out.z = a[1] + dz * (start + along);
        out.dx = dx;
        out.dz = dz;
      });
      if (!after) continue;
      // A quarter turn into the next leg.
      const next = way(i + 1);
      const [cx, cz] = [next.a[0] - dx * radius, next.a[1] - dz * radius];
      push((radius * Math.PI) / 2, (along, out) => {
        const [sin, cos] = [Math.sin(along / radius), Math.cos(along / radius)];
        out.x = cx + dx * radius * sin + next.dx * radius * (1 - cos);
        out.z = cz + dz * radius * sin + next.dz * radius * (1 - cos);
        out.dx = dx * cos + next.dx * sin;
        out.dz = dz * cos + next.dz * sin;
      });
    }
    this.length = total;
  }

  at(distance: number, out: Place): Place {
    const { length } = this;
    const s = this.closed
      ? ((distance % length) + length) % length
      : Math.max(0, Math.min(length, distance));
    let found = this.pieces[0]!;
    for (const piece of this.pieces) if (piece.from <= s) found = piece;
    found.at(s - found.from, out);
    return out;
  }
}

/** Something in the way: how far round its middle to keep clear. */
export interface Obstacle {
  x: number;
  z: number;
  room: number;
}

const ahead: Place = { x: 0, z: 0, dx: 0, dz: 0 };
/** Whether anything stands on the next `reach` studs of a track. */
function blocked(track: Track, from: number, reach: number, things: readonly Obstacle[]) {
  for (let s = from; s <= from + reach; s += 2) {
    track.at(s, ahead);
    for (const { x, z, room } of things)
      if (Math.hypot(ahead.x - x, ahead.z - z) < room) return true;
  }
  return false;
}

/** Studs from the middle of one car of a baggage train to the next, and how many it has. */
export const COUPLING = 7;
export const CARS = 3;
const TUG = { speed: 8, pull: 5, stop: 16 } as const;

/** A tug and its trailers, going round. */
export class BaggageTrain {
  speed = 0;
  readonly track: Track;
  distance: number;

  constructor(track: Track, distance: number) {
    this.track = track;
    this.distance = distance;
  }

  /** The place of a car: 0 is the tug. */
  car(index: number, out: Place) {
    return this.track.at(this.distance - index * COUPLING, out);
  }

  step(delta: number, things: readonly Obstacle[], others: readonly BaggageTrain[] = []) {
    const { length } = this.track;
    const queue = others.some((other) => {
      if (other === this || other.track !== this.track) return false;
      const tail = other.distance - (CARS - 1) * COUPLING;
      return (((tail - this.distance) % length) + length) % length < COUPLING + 5;
    });
    const stop = queue || blocked(this.track, this.distance + 3, 7, things);
    this.speed = stop
      ? Math.max(0, this.speed - TUG.stop * delta)
      : Math.min(TUG.speed, this.speed + TUG.pull * delta);
    this.distance = (this.distance + this.speed * delta) % length;
  }
}

export function baggageTrains(): BaggageTrain[] {
  const tracks = ROUNDS.map(
    ({ x0, z0, x1, z1 }, i) =>
      // The two rounds go opposite ways.
      new Track(
        i
          ? [[x0, z0], [x0, z1], [x1, z1], [x1, z0]]
          : [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], // prettier-ignore
        6,
        true,
      ),
  );
  const [big, small] = tracks as [Track, Track];
  return [
    new BaggageTrain(big, 30),
    new BaggageTrain(big, 30 + big.length / 2),
    new BaggageTrain(small, 20),
  ];
}

const middle = ({ z0, z1 }: { z0: number; z1: number }) => (z0 + z1) / 2;
const [NORTH, SOUTH] = AIRPORT.runways;
const LINK = AIRPORT.taxiways[2]!;
/** Where it comes from and goes to, out over the sea, and where its wheels come down. */
const FAR = 1040;
const TOUCHDOWN = 690;
const PLANE = {
  approach: 34,
  taxi: 9,
  brake: 6,
  thrust: 6,
  rotate: 21,
  climb: 40,
  hold: 5,
  /** Seconds until the next one. */
  gap: 40,
} as const;
const BEND = 14;

/** The airliner nobody is on: in from the bay on the south runway, round, and out on the north one. */
export class Flight {
  readonly track: Track;
  distance = 0;
  speed: number = PLANE.approach;
  /** Studs over the ground, and how far its nose is up, in radians. */
  height = 0;
  pitch = 0;
  /** Seconds until it is back; it is in sight at 0. */
  away = 6;
  private held = 0;
  private lifted = Infinity;
  private readonly touchdown = FAR - TOUCHDOWN;
  /** Where it waits for a clear runway. */
  private readonly line: number;

  constructor() {
    const x = (LINK.x0 + LINK.x1) / 2;
    const points: Point[] = [
      [FAR, middle(SOUTH)],
      [x, middle(SOUTH)],
      [x, middle(NORTH)],
      [FAR, middle(NORTH)],
    ];
    this.track = new Track(points, BEND);
    this.line = this.track.length - (FAR - x - BEND) + 6;
  }

  get flying() {
    return this.distance < this.touchdown || this.lifted < Infinity;
  }

  step(delta: number, things: readonly Obstacle[]) {
    if (this.away > 0) {
      this.away -= delta;
      if (this.away > 0) return;
      this.distance = this.held = 0;
      this.speed = PLANE.approach;
      this.lifted = Infinity;
    }
    const { distance, line, track } = this;
    const down = distance - this.touchdown;
    if (down < 0) this.speed = PLANE.approach;
    else if (distance < line) {
      // Off the brakes at a walking pace; round the taxiway it gives way like anyone.
      const clear = this.speed > PLANE.taxi + 1 || !blocked(track, distance + 16, 12, things);
      this.speed = clear
        ? Math.max(PLANE.taxi, this.speed - PLANE.brake * delta)
        : Math.max(0, this.speed - 14 * delta);
      if (clear && this.speed < PLANE.taxi) this.speed = PLANE.taxi;
    } else if (
      this.held < PLANE.hold ||
      (this.speed === 0 && blocked(track, distance + 16, 190, things))
    ) {
      this.speed = Math.max(0, this.speed - 9 * delta);
      if (!this.speed) this.held += delta;
    } else {
      this.speed = Math.min(PLANE.climb, this.speed + PLANE.thrust * delta);
      if (this.speed > PLANE.rotate && this.lifted === Infinity) this.lifted = distance;
    }
    this.distance += this.speed * delta;
    // A slope that eases into the ground, and one that eases off it.
    if (this.distance < this.touchdown) {
      const left = this.touchdown - this.distance;
      this.height = 0.13 * (Math.hypot(left, 40) - 40);
      this.pitch = 0.07 - (0.13 * left) / Math.hypot(left, 40);
    } else if (this.lifted < Infinity) {
      const gone = this.distance - this.lifted;
      this.height = 0.22 * (Math.hypot(gone, 40) - 40);
      this.pitch = Math.atan((0.22 * gone) / Math.hypot(gone, 40)) + Math.min(0.1, gone / 200);
    } else {
      this.height = 0;
      this.pitch = Math.max(0, this.pitch - 0.1 * delta);
    }
    if (this.distance >= track.length) this.away = PLANE.gap;
  }
}
