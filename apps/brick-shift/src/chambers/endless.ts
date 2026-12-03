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

export type SegmentKind = 'wall' | 'wallrun' | 'stairs' | 'highrun' | 'leap' | 'climbrun' | 'carry';

/** Segments that ask for two moves together, one setting up the other. */
export const COMBOS: readonly SegmentKind[] = ['highrun', 'leap', 'climbrun', 'carry'];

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
  // wall run, by then easy, give way to combinations.
  const kinds: SegmentKind[] =
    depth === 1
      ? ['wall']
      : depth === 2
        ? ['wall', 'wallrun']
        : depth <= 4
          ? ['wall', 'wallrun', 'stairs']
          : depth <= 8
            ? ['wall', 'wallrun', 'stairs', ...COMBOS]
            : ['stairs', ...COMBOS];
  const side = () => pick(['west', 'east'] as const);
  const segments: Segment[] = [];
  let last: SegmentKind | null = null;
  for (let i = 0; i < count; i++) {
    // No kind twice in a row while there's another to pick.
    const options = kinds.filter((kind) => kind !== last);
    const kind = pick(options.length ? options : kinds);
    last = kind;
    if (kind === 'wall') segments.push(wall(pick(hard ? [7, 8, 9] : [5, 6, 7]), pick([2, 3, 4])));
    else if (kind === 'wallrun') segments.push(wallrun(pick(hard ? [14, 16] : [12, 14]), side()));
    else if (kind === 'stairs') segments.push(stairs(hard ? pick([2, 3]) : 2, rand() < 0.5));
    else if (kind === 'highrun') segments.push(highrun(pick([12, 14, 16]), side()));
    else if (kind === 'leap') segments.push(leap(pick([14, 16])));
    else if (kind === 'carry') segments.push(carry(pick([6, 7, 8])));
    else segments.push(climbrun(pick([20, 22]), side(), rand() < 0.5));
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
