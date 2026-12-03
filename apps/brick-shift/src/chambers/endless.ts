import { PALETTE } from './builder.ts';
import type { ChamberBuilder, ChamberSpec } from './builder.ts';
import type { Vec3 } from '../core/dirs.ts';

/**
 * The endless run: rooms generated from a seed, one after another, each harder than the last.
 *
 * A room is a corridor along -Z, 12 studs wide and 14 high, made of segments laid end to end.
 * Every segment is a small hand-made puzzle with a few knobs (a wall's height, a pit's length,
 * how many strips to bracket up) and keeps one contract: you come in standing on the floor at
 * its +Z end and leave standing on the floor at its -Z end. So any chain of them can be
 * played through, and `endless.test.ts` plays each kind through at its hardest settings.
 *
 * What keeps a segment honest: the side walls and ceiling are smooth (nothing to walk round a
 * puzzle on) except where a segment studs them on purpose, every barrier spans the corridor
 * wall to wall, and nothing a puzzle asks you to cross can be jumped.
 */

export const CORRIDOR = Object.freeze({
  /** Half the corridor's width. */
  half: 6,
  /** The ceiling's height over the floor: a minifigure (4.8) stands on a 9 stud wall under it. */
  height: 14,
  /** How deep pits go; their floor is red beams. */
  pit: 6,
  /** Floor before the first segment, where you start. */
  start: 6,
  /** Floor after the last, where the exit is. */
  end: 7,
});

const { half: W, height: H, pit: P } = CORRIDOR;

const box = (min: Vec3, max: Vec3) => ({ min, max });

/** What a segment adds to the room besides its own pieces. */
interface Context {
  /** Studded patches on the west (-X) and east (+X) walls. */
  west: { min: Vec3; max: Vec3 }[];
  east: { min: Vec3; max: Vec3 }[];
}

export interface Segment {
  kind: SegmentKind;
  /** Its length along -Z. */
  length: number;
  /** Brackets it needs from the pocket. */
  brackets: number;
  /** Builds it from z = `z0` (its +Z end) to `z0 - length`. */
  build(c: ChamberBuilder, z0: number, context: Context): void;
}

export type SegmentKind =
  | 'wall'
  | 'wallrun'
  | 'stairs'
  | 'highrun'
  | 'leap'
  | 'climbrun'
  | 'carry'
  | 'shadow'
  | 'swap'
  | 'follow'
  | 'race';

/** Segments that ask for two moves together, one setting up the other. */
export const COMBOS: readonly SegmentKind[] = ['highrun', 'leap', 'climbrun', 'carry'];

/**
 * Segments built round a device (beams, switchable studs, a gravity cube, a timed button), in the
 * order the run brings them in: one a room from room 3 (`DEBUTS`).
 */
export const PUZZLES: readonly SegmentKind[] = ['shadow', 'swap', 'follow', 'race'];

/** The room each puzzle first turns up in, where it comes first. */
export const DEBUTS: Readonly<Record<number, SegmentKind>> = {
  3: 'shadow',
  4: 'swap',
  5: 'follow',
  6: 'race',
};

/** Solid floor from `z0` back to `z1` (z1 < z0), filled down to the pits' depth. */
function floor(c: ChamberBuilder, z0: number, z1: number) {
  if (z0 > z1) c.slab([-W, -P - 0.4, z1], [W, 0, z0], '+Y', { material: 'brick' });
}

/**
 * A wall across the corridor, studded on its front, top and back: walk into it, up it, over it
 * and down the far side. `height` from 5 (too high to jump) to 9 (still room to stand on top).
 */
export function wall(height: number, depth: number): Segment {
  const before = 6;
  const after = 6;
  return {
    kind: 'wall',
    length: before + depth + after,
    brackets: 0,
    build(c, z0) {
      const front = z0 - before;
      const back = front - depth;
      floor(c, z0, back);
      c.slab([-W, 0, back], [W, height, front], '+Y', {
        material: 'brick',
        color: PALETTE.accent,
        sideStuds: ['+Z', '-Z'],
      });
      floor(c, back, back - after);
    },
  };
}

/**
 * A pit of red beams too long to jump, with a stretch of studs on one side wall: walk onto the
 * wall, along it over the pit, and off its far end, where the smooth wall lets you fall back
 * to the floor. `span` 12 or more: a running jump carries about 9 studs.
 */
export function wallrun(span: number, side: 'west' | 'east'): Segment {
  const before = 5;
  const after = 6;
  return {
    kind: 'wallrun',
    length: before + span + after,
    brackets: 0,
    build(c, z0, context) {
      const near = z0 - before;
      const far = near - span;
      floor(c, z0, near);
      floor(c, far, far - after);
      c.laser([-W, -P, far], [W, -P + 0.8, near]);
      // The studs start on the floor before the pit, so you can walk onto the wall, and stop
      // two studs past it, so you drop onto floor.
      const x = side === 'west' ? -W : W;
      context[side].push(box([x - 1, -P, far - 2], [x + 1, H, near + 3]));
    },
  };
}

/**
 * A smooth block too tall to climb, with stud strips inlaid in its face, each 2 higher and a
 * step across from the last: snap a bracket on each and climb them, then hop onto the top and
 * walk down the studded back. `strips` 2 or 3 (the block is 2 higher than the top strip).
 */
export function stairs(strips: number, flip: boolean): Segment {
  const before = 6;
  const depth = 3;
  const after = 6;
  const height = strips * 2 + 2;
  return {
    kind: 'stairs',
    length: before + depth + after,
    brackets: strips,
    build(c, z0) {
      const front = z0 - before;
      const back = front - depth;
      floor(c, z0, back);
      c.slab([-W, 0, back], [W, height, front], '+Y', { material: 'brick', sideStuds: ['-Z'] });
      // The face is a plate's depth proud of the block, standing on the floor before it.
      const patches = [];
      for (let i = 0; i < strips; i++) {
        const x = -5 + i * 3;
        const [x0, x1] = flip ? [-x - 2, -x] : [x, x + 2];
        patches.push(box([x0, 2 * i + 1, front - 1], [x1, 2 * i + 2, front + 1]));
      }
      c.panel([-W, 0, front], [W, height, front + 0.4], '+Z', patches);
      floor(c, back, back - after);
    },
  };
}

/**
 * Brackets and a wall run together: the side wall's studs over the pit start 7 up. A jump at a
 * wall holds only if it leaves your middle on its studs: from the floor your middle gets to 5,
 * from a bracket 2 up about 6, from one 4 up about 8. So bracket up the two strips on the side
 * wall below the studs, jump at them from the top bracket, and run the wall as before.
 */
export function highrun(span: number, side: 'west' | 'east'): Segment {
  const before = 8;
  const after = 6;
  const from = 7;
  return {
    kind: 'highrun',
    length: before + span + after,
    brackets: 2,
    build(c, z0, context) {
      const near = z0 - before;
      const far = near - span;
      floor(c, z0, near);
      floor(c, far, far - after);
      c.laser([-W, -P, far], [W, -P + 0.8, near]);
      const x = side === 'west' ? -W : W;
      // Two strips for brackets stepping up towards the pit, and the studs above them, on over
      // the pit.
      context[side].push(box([x - 1, 1, near + 3], [x + 1, 2, near + 5]));
      context[side].push(box([x - 1, 3, near], [x + 1, 4, near + 2]));
      context[side].push(box([x - 1, from, far - 2], [x + 1, H, near + 3]));
    },
  };
}

/**
 * A wall run and a leap: the west wall's studs stop short over the pit, where a pillar of studs
 * stands 8 out in the beams. Jump off the wall at it (a wall jump carries about 8.9), climb its
 * face, cross its top and walk down its back to the floor.
 */
export function leap(span: number): Segment {
  const before = 5;
  const after = 6;
  const pillar = 6;
  const top = 8;
  return {
    kind: 'leap',
    length: before + span + after,
    brackets: 0,
    build(c, z0, context) {
      const near = z0 - before;
      const far = near - span;
      floor(c, z0, near);
      floor(c, far, far - after);
      c.laser([-W, -P, far], [W, -P + 0.8, near]);
      // The pillar stands at the far end of the pit, its back to the floor beyond.
      c.slab([2, -P, far], [W, top, far + pillar], '+Y', {
        material: 'brick',
        color: PALETTE.accent,
        sideStuds: ['-X', '-Z'],
      });
      // The wall's studs run from the floor before the pit to halfway along the pillar: past
      // that, a fall lands in the beams.
      context.west.push(box([-W - 1, -P, far + pillar / 2], [-W + 1, H, near + 3]));
    },
  };
}

/**
 * Stairs into a wall run: bracket up a block whose back drops into a long pit, then walk off its
 * top onto the side wall, whose studs start level with it, and run the wall over the beams. The
 * pit is long enough that a running jump off the top doesn't clear it.
 */
export function climbrun(span: number, side: 'west' | 'east', flip: boolean): Segment {
  const before = 6;
  const depth = 3;
  const after = 6;
  const strips = 3;
  const height = strips * 2 + 2;
  return {
    kind: 'climbrun',
    length: before + depth + span + after,
    brackets: strips,
    build(c, z0, context) {
      const front = z0 - before;
      const back = front - depth;
      const far = back - span;
      floor(c, z0, back);
      c.slab([-W, 0, back], [W, height, front], '+Y', { material: 'brick' });
      const patches = [];
      for (let i = 0; i < strips; i++) {
        const x = -5 + i * 3;
        const [x0, x1] = flip ? [-x - 2, -x] : [x, x + 2];
        patches.push(box([x0, 2 * i + 1, front - 1], [x1, 2 * i + 2, front + 1]));
      }
      c.panel([-W, 0, front], [W, height, front + 0.4], '+Z', patches);
      c.laser([-W, -P, far], [W, -P + 0.8, back]);
      floor(c, far, far - after);
      const x = side === 'west' ? -W : W;
      context[side].push(box([x - 1, height, far - 2], [x + 1, H, front]));
    },
  };
}

/**
 * A cube carried over a wall: a gate shuts the corridor beyond the wall, and opens only while
 * the plate before it is held down. Standing on the plate yourself holds it, but the gate is too
 * far to reach before it shuts again; the cube, waiting on this side of the wall, has to come
 * up and over and be dropped on the plate.
 */
export function carry(height: number): Segment {
  const before = 9;
  const depth = 2;
  // From the wall's back to the plate, the plate's 4 deep, and on to the gate.
  const toPlate = 4;
  const plate = 4;
  const toGate = 6;
  const after = 4;
  return {
    kind: 'carry',
    length: before + depth + toPlate + plate + toGate + after,
    brackets: 0,
    build(c, z0) {
      const front = z0 - before;
      const back = front - depth;
      const plateNear = back - toPlate;
      const plateFar = plateNear - plate;
      const gate = plateFar - toGate;
      const id = `carry${-z0}`;
      floor(c, z0, back);
      c.slab([-W, 0, back], [W, height, front], '+Y', {
        material: 'brick',
        color: PALETTE.accent,
        sideStuds: ['+Z', '-Z'],
      });
      floor(c, back, plateNear);
      c.slab([-W, -P - 0.4, plateFar], [W, -0.4, plateNear], '+Y', { material: 'brick' });
      // Wide, so a cube carried along either side of the corridor still lands on it.
      c.plate(id, [-4, -0.4, plateFar], [4, 0, plateNear], '+Y');
      c.slab([-W, -0.4, plateFar], [-4, 0, plateNear], '+Y', {});
      c.slab([4, -0.4, plateFar], [W, 0, plateNear], '+Y', {});
      floor(c, plateFar, gate - after);
      c.door(id, [id], () => {
        // Smooth, so it can't be walked up.
        c.slab([-W, 0, gate], [W, H, gate + 0.4], '+Z', {
          color: PALETTE.accent,
          material: 'plate',
          finish: 'smooth',
        });
      });
      c.cube([3, 0, z0 - 3]);
    },
  };
}

/** Which way x points for a side: -1 west, +1 east. */
const signOfSide = (side: 'west' | 'east') => (side === 'west' ? -1 : 1);
const otherSide = (side: 'west' | 'east') => (side === 'west' ? 'east' : 'west');

/**
 * Beams and a shadow: an emitter on a side wall fires two rows of beams across the corridor at
 * head height, too high to walk under and too low to jump over, and below it stands a shelf too
 * high to jump onto, its top level with the lower row. A cube set on the shelf stops the beams
 * there and shades the whole corridor beyond it: walk through in its shadow (or carry the cube
 * through held up against the beams, as a shield). `high` lifts the shelf from 2.8 to 4, so the
 * cube has to be dropped looking up; with two `bands`, the second fires from the other wall, and
 * the cube has to be taken off the first shelf, from beyond its beams, and brought on.
 */
export function shadow(high: boolean, bands: 1 | 2, side: 'west' | 'east'): Segment {
  const before = 8;
  const between = 8;
  const after = 7;
  // Whole plates: 7 or 10.
  const height = high ? 4 : 2.8;
  const length = before + between * (bands - 1) + after;
  return {
    kind: 'shadow',
    length,
    brackets: 0,
    build(c, z0) {
      floor(c, z0, z0 - length);
      for (let i = 0; i < bands; i++) {
        const s = signOfSide(i % 2 ? otherSide(side) : side);
        // The beams cross the corridor one stud deep, from `band` - 1 to `band`.
        const band = z0 - before - between * i;
        const [x0, x1] = s > 0 ? [2, W] : [-W, -2];
        // Smooth on top, so no bracket snaps on to stand in the beams instead of the cube; it
        // reaches a stud past the beams on the far side, so the cube can sit anywhere on it.
        c.slab([x0, 0, band - 2], [x1, height, band], '+Y', {
          material: 'brick',
          finish: 'smooth',
          color: PALETTE.accent,
        });
        const [e0, e1] = s > 0 ? [W - 1, W] : [-W, -W + 1];
        c.beam([e0, height, band - 1], [e1, height + 2, band], s > 0 ? '-X' : '+X');
      }
      c.cube([-signOfSide(side) * 3, 0, z0 - 3]);
    },
  };
}

/**
 * Two timed buttons and a gate that opens while both are on: one spans the floor at the start and
 * holds for a moment, the other is high on a side wall near the gate and holds for long; the way
 * to it goes up a column of studs by the first and along a band high on the wall. Pressed in the
 * order you come to them, the first runs out on the way round; press the far one first, then
 * drop to the floor, run back to the near one and on to the gate. `toGate`, from the near button
 * to the gate, 14 or more.
 */
export function race(toGate: number, side: 'west' | 'east'): Segment {
  const before = 2;
  const button = 2;
  const after = 5;
  return {
    kind: 'race',
    length: before + button + toGate + after,
    brackets: 0,
    build(c, z0, context) {
      const near = z0 - before;
      const far = near - button;
      const gate = far - toGate;
      const id = `race${-z0}`;
      const seconds = raceSeconds(toGate);
      floor(c, z0, near);
      c.slab([-W, -P - 0.4, far], [W, -0.4, near], '+Y', { material: 'brick' });
      c.button(`${id}a`, [-W, -0.4, far], [W, 0, near], '+Y', seconds.near);
      floor(c, far, gate - after);
      // The way up to the high button: a column of studs by the near button, then a band along
      // the wall 9 up (no jumping at it), the button standing a plate proud of it near the gate.
      // Off the band's foot you fall to the floor.
      const s = signOfSide(side);
      const x = s * W;
      context[side].push(box([x - 1, 0, far - 4], [x + 1, 12, far - 1]));
      context[side].push(box([x - 1, 9, gate + 3], [x + 1, 12, far - 1]));
      c.button(
        `${id}b`,
        [s > 0 ? W - 0.4 : -W, 9, gate + 4],
        [s > 0 ? W : -W + 0.4, 11, gate + 6],
        s > 0 ? '-X' : '+X',
        seconds.high,
      );
      c.door(id, [`${id}a`, `${id}b`], () => {
        c.slab([-W, 0, gate], [W, H, gate + 0.4], '+Z', {
          color: PALETTE.accent,
          material: 'plate',
          finish: 'smooth',
        });
      });
    },
  };
}

/**
 * How long a race's buttons hold: the near one long enough to walk straight to the gate, and
 * well short of going by the high one; the high one long enough to come down, walk back to the
 * near one and on to the gate (`endless-puzzles.test.ts` times each way).
 */
export const raceSeconds = (toGate: number) => ({
  near: 0.4 + toGate / 6,
  high: 1.5 + toGate / 3,
});

/**
 * Switchable studs and a wait: a pit of beams with a studded run on one side wall in three
 * parts, too long to jump between. The near part (set B) is dark until you step on the timed
 * button before the pit; the far part (set A) is lit until then, and goes dark while the button
 * runs. In between, a patch that always grips. Press the button, run the near part to the patch
 * before the time is up, wait there for the swap back, and walk the far part. `reach` and `rest`
 * are the near and far parts' lengths over the pit, 11 or more: a running jump along the wall
 * carries about 9.
 */
export function swap(reach: number, rest: number, side: 'west' | 'east'): Segment {
  const before = 4;
  const button = 2;
  const run = 3;
  const patch = 3;
  const after = 6;
  return {
    kind: 'swap',
    length: before + button + run + reach + patch + rest + after,
    brackets: 0,
    build(c, z0) {
      const buttonNear = z0 - before;
      const buttonFar = buttonNear - button;
      const near = buttonFar - run;
      const patchNear = near - reach;
      const patchFar = patchNear - patch;
      const far = patchFar - rest;
      const id = `swap${-z0}`;
      floor(c, z0, buttonNear);
      c.slab([-W, -P - 0.4, buttonFar], [W, -0.4, buttonNear], '+Y', { material: 'brick' });
      c.button(id, [-W, -0.4, buttonFar], [W, 0, buttonNear], '+Y', swapSeconds(reach));
      floor(c, buttonFar, near);
      c.laser([-W, -P, far], [W, -P + 0.8, near]);
      floor(c, far, far - after);
      // The run stands a plate proud of the wall, from the floor up: the near part from the
      // button, the far part on two studs past the pit, as a wall run's do.
      const s = signOfSide(side);
      const [x0, x1] = s > 0 ? [W - 0.4, W] : [-W, -W + 0.4];
      const face = s > 0 ? '-X' : '+X';
      c.phase('b', () => c.slab([x0, 0, patchNear], [x1, H, buttonFar], face, {}));
      c.slab([x0, 0, patchFar], [x1, H, patchNear], face, {});
      c.phase('a', () => c.slab([x0, 0, far - 2], [x1, H, patchFar], face, {}));
      c.phaseWith(id);
    },
  };
}

/** How long a swap's button holds: walking the near part to the patch and a second to spare. */
export const swapSeconds = (reach: number) => 4.4 + (reach - 11) * 0.25;

/**
 * A gravity cube, steered: it lies in a trench across the floor, flush with it, and can't be
 * lifted, but falls whichever way you stand. The plate that opens the gate is on the ceiling over
 * the trench, on one side. Walk up the studded side wall and the cube falls to that side; walk
 * onto the ceiling and it falls up. With `far` the plate is on the other side, and the cube has
 * to be moved across the ceiling: step off it onto the patch of studs high on the other wall
 * (too high to reach from the floor) and back. Then cross under the gate on the ceiling: back on
 * the floor, or on a wall, the cube drops off the plate and the gate shuts. The trench keeps the
 * cube from sliding along the corridor whatever you stand on elsewhere in the room.
 */
export function follow(far: boolean, side: 'west' | 'east'): Segment {
  const climb = 6;
  const toTrench = 2;
  const trench = 2;
  const toGate = 4;
  const down = 7;
  const length = climb + toTrench + trench + toGate + down;
  return {
    kind: 'follow',
    length,
    brackets: 0,
    build(c, z0, context) {
      const trenchNear = z0 - climb - toTrench;
      const trenchFar = trenchNear - trench;
      const gate = trenchFar - toGate;
      const end = z0 - length;
      const id = `follow${-z0}`;
      floor(c, z0, trenchNear);
      c.slab([-W, -P - 0.4, trenchFar], [W, -2, trenchNear], '+Y', { material: 'brick' });
      floor(c, trenchFar, end);
      const s = signOfSide(side);
      const x = s * W;
      // Up the side wall to the ceiling before the trench, and down it again past the gate.
      context[side].push(box([x - 1, 0, z0 - climb], [x + 1, H, z0 - 1]));
      context[side].push(box([x - 1, 0, end + 1], [x + 1, H, gate - 1]));
      // The plate fills half the ceiling over the trench.
      const plateSide = far ? -s : s;
      const [p0, p1] = plateSide > 0 ? [0, W] : [-W, 0];
      const ceiling = (min: Vec3, max: Vec3) => c.slab(min, max, '-Y', {});
      ceiling([-W, H - 0.4, trenchNear], [W, H, z0 - 1]);
      ceiling(plateSide > 0 ? [-W, H - 0.4, trenchFar] : [0, H - 0.4, trenchFar], [
        plateSide > 0 ? 0 : W,
        H,
        trenchNear,
      ]);
      c.plate(id, [p0, H - 0.4, trenchFar], [p1, H, trenchNear], '-Y');
      ceiling([-W, H - 0.4, end + 3], [W, H, trenchFar]);
      if (far) {
        // High on the plate's wall, beside the trench, reached only from the ceiling.
        const xp = plateSide * W;
        context[otherSide(side)].push(
          box([xp - 1, 8, trenchNear + 1], [xp + 1, H, trenchNear + 5]),
        );
      }
      // The gate stops short of the ceiling's studs: nothing passes the gap over it.
      c.door(id, [id], () => {
        c.slab([-W, 0, gate], [W, H - 1, gate + 0.4], '+Z', {
          color: PALETTE.accent,
          material: 'plate',
          finish: 'smooth',
        });
      });
      c.gravityCube([0, -2, trenchFar + 1]);
    },
  };
}

/** A small seeded generator (mulberry32): the same seed always builds the same rooms. */
export function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The segments of room `depth` (1 up) of the run with `seed`. More of them the deeper you go
 * (one, then two from room 3, three from room 5, four from room 7), and harder settings.
 */
export function roomSegments(seed: number, depth: number): Segment[] {
  const rand = random(Math.imul(seed, 0x9e3779b1) ^ depth);
  const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
  const count = Math.min(4, 1 + Math.floor((depth - 1) / 2));
  const hard = depth >= 5;
  // New moves one at a time, then moves together from room 5; from room 9 the plain wall and
  // wall run, by then easy, give way to combinations. The puzzles come in one a room from room 3
  // (each leading the room it first turns up in) and stay in the mix.
  const puzzles = PUZZLES.filter((kind) =>
    Object.entries(DEBUTS).some(([room, debut]) => debut === kind && Number(room) <= depth),
  );
  const kinds: SegmentKind[] =
    depth === 1
      ? ['wall']
      : depth === 2
        ? ['wall', 'wallrun']
        : depth <= 4
          ? ['wall', 'wallrun', 'stairs', ...puzzles]
          : depth <= 8
            ? ['wall', 'wallrun', 'stairs', ...COMBOS, ...puzzles]
            : ['stairs', ...COMBOS, ...puzzles];
  const side = () => pick(['west', 'east'] as const);
  const segments: Segment[] = [];
  let last: SegmentKind | null = null;
  for (let i = 0; i < count; i++) {
    // No kind twice in a row while there's another to pick, and one swap a room at most: the
    // switchable studs answer to one set of switches per room.
    const options = kinds.filter(
      (kind) => kind !== last && !(kind === 'swap' && segments.some((s) => s.kind === 'swap')),
    );
    const kind = i === 0 && DEBUTS[depth] ? DEBUTS[depth] : pick(options.length ? options : kinds);
    last = kind;
    if (kind === 'wall') segments.push(wall(pick(hard ? [7, 8, 9] : [5, 6, 7]), pick([2, 3, 4])));
    else if (kind === 'wallrun') segments.push(wallrun(pick(hard ? [14, 16] : [12, 14]), side()));
    else if (kind === 'stairs') segments.push(stairs(hard ? pick([2, 3]) : 2, rand() < 0.5));
    else if (kind === 'highrun') segments.push(highrun(pick([12, 14, 16]), side()));
    else if (kind === 'leap') segments.push(leap(pick([14, 16])));
    else if (kind === 'carry') segments.push(carry(pick([6, 7, 8])));
    else if (kind === 'climbrun') segments.push(climbrun(pick([20, 22]), side(), rand() < 0.5));
    else if (kind === 'shadow')
      segments.push(
        shadow(depth >= 6 && rand() < 0.5, depth >= 8 ? pick([1, 2] as const) : 1, side()),
      );
    else if (kind === 'swap')
      segments.push(swap(pick(hard ? [12, 13] : [11, 12]), pick(hard ? [12, 13] : [11]), side()));
    else if (kind === 'follow') segments.push(follow(depth >= 8 && rand() < 0.5, side()));
    else segments.push(race(pick(depth >= 8 ? [16, 18] : [14, 16]), side()));
  }
  return segments;
}

const INTROS: Record<SegmentKind, string> = {
  wall: 'Walk up the orange wall and over it.',
  wallrun: 'Too far to jump: run along the studded wall instead.',
  stairs: 'Bracket up the strips, then hop onto the top.',
  highrun: 'The wall studs start high: bracket up the strips below them and jump.',
  leap: 'Run the west wall and leap off it to the pillar.',
  climbrun: 'Bracket up the block, then walk off its top onto the wall.',
  carry:
    'Right-click the cube, carry it over the wall and drop it on the green plate to open the gate.',
  shadow:
    'The black box fires beams that stop at the first brick in their way. Set the cube on the shelf in the beams and walk through in its shadow.',
  swap: 'Dark studs give no grip. The lime button swaps which studs are lit, but only for a while.',
  follow:
    'The magenta cube falls whichever way you stand. Get it onto the green plate on the ceiling and keep it there while you pass the gate.',
  race: 'Lime buttons stay on for a while after you step off. The gate opens while both are on.',
};

const PREFIX = 'endless-';

/** Room `depth` of the endless run with `seed`, as a chamber to play. */
export function endlessRoom(seed: number, depth: number): ChamberSpec {
  return roomSpec(`${PREFIX}${depth}`, `Room ${depth}`, roomSegments(seed, depth));
}

/** Which room of the run a chamber is, or 0 for a chamber that isn't one. */
export const roomDepth = (spec: ChamberSpec) =>
  spec.id.startsWith(PREFIX) ? Number(spec.id.slice(PREFIX.length)) : 0;

/** A chamber's name in menus and the HUD: "Room 3", "Chamber 04 · Cornerstone". */
export const chamberName = (spec: ChamberSpec) =>
  roomDepth(spec) || spec.id === 'sandbox' ? spec.title : `Chamber ${spec.id} · ${spec.title}`;

/** A room from the given segments, for the run and for the tests. */
export function roomSpec(id: string, title: string, segments: readonly Segment[]): ChamberSpec {
  const length = CORRIDOR.start + segments.reduce((sum, s) => sum + s.length, 0) + CORRIDOR.end;
  const top = 4;
  const bottom = top - length;
  const brackets = Math.max(0, ...segments.map((segment) => segment.brackets));
  const kinds = [...new Set(segments.map((segment) => segment.kind))];
  const recall = segments.filter((segment) => segment.brackets > 0).length > 1;
  return {
    id,
    title,
    intro: [...kinds.map((kind) => INTROS[kind]), recall ? 'Press R to recall your brackets.' : '']
      .filter(Boolean)
      .join(' '),
    spawn: { pos: [0, 0, 1], up: '+Y', facing: '-Z' },
    pocket: { bracket: brackets },
    build(c) {
      c.room([-W, -P, bottom], [W, H, top], {
        studded: [],
        skip: ['+Y', '+X', '-X'],
      });
      const context: Context = { west: [], east: [] };
      let z = top;
      floor(c, z, z - CORRIDOR.start);
      z -= CORRIDOR.start;
      for (const segment of segments) {
        segment.build(c, z, context);
        z -= segment.length;
      }
      floor(c, z, bottom);
      c.panel([-W - 0.4, -P, bottom], [-W, H, top], '+X', context.west);
      c.panel([W, -P, bottom], [W + 0.4, H, top], '-X', context.east);
      // The exit spans the corridor: however the last puzzle leaves you, walk on to it.
      c.exit([-W + 1, 0, bottom], [W - 1, 3, bottom + 0.8]);
    },
  };
}
