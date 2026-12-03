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

export type SegmentKind = 'wall' | 'wallrun' | 'stairs';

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
  const kinds: SegmentKind[] =
    depth === 1 ? ['wall'] : depth === 2 ? ['wall', 'wallrun'] : ['wall', 'wallrun', 'stairs'];
  const segments: Segment[] = [];
  let last: SegmentKind | null = null;
  for (let i = 0; i < count; i++) {
    // No kind twice in a row while there's another to pick.
    const options = kinds.filter((kind) => kind !== last);
    const kind = pick(options.length ? options : kinds);
    last = kind;
    if (kind === 'wall') segments.push(wall(pick(hard ? [7, 8, 9] : [5, 6, 7]), pick([2, 3, 4])));
    else if (kind === 'wallrun')
      segments.push(wallrun(pick(hard ? [14, 16] : [12, 14]), pick(['west', 'east'] as const)));
    else segments.push(stairs(hard ? pick([2, 3]) : 2, rand() < 0.5));
  }
  return segments;
}

const INTROS: Record<SegmentKind, string> = {
  wall: 'Walk up the orange wall and over it.',
  wallrun: 'Too far to jump: run along the studded wall instead.',
  stairs: 'Bracket up the strips, then hop onto the top.',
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
