import { axisOf, bit, signOf } from './dirs.ts';
import type { Axis, Dir, Vec3 } from './dirs.ts';

/**
 * What solid pieces a chamber holds, as axis-aligned boxes in scene units (a stud is 1, a plate
 * 0.4). Each knows which of its six faces carry studs: standing on one of those makes it the
 * ground gravity pulls toward. Studless faces only hold a body on a floor (anywhere else gravity
 * lets go and it falls to the world's down), and are slippery.
 */
export interface Solid {
  id: number;
  min: Vec3;
  max: Vec3;
  /** Bit `1 << dir` per face that carries studs. */
  studs: number;
  /** Who it belongs to: a panel, a pocket brick, a weighted cube, a door, a turntable. */
  owner: string;
  /** Off for an open door, a cube being carried, or a brick back in the pocket. */
  enabled: boolean;
  /**
   * Which set of switchable studs it belongs to: its studs grip only while its set is the one
   * switched on (`studsOn` holds them while they are off).
   */
  phase?: 'a' | 'b';
  studsOn?: number;
}

/** Ground grip on a studded face and on a smooth one: 90% less. */
export const STUD_GRIP = 1;
export const SMOOTH_GRIP = 0.1;

export interface Box {
  min: Vec3;
  max: Vec3;
}

export interface RayHit {
  solid: Solid;
  distance: number;
  /** The face hit, as its outward direction. */
  face: Dir;
  point: Vec3;
}

const EPSILON = 1e-6;

export function overlaps(a: Box, b: Box, margin = 0) {
  return (
    a.min[0] < b.max[0] - margin &&
    a.max[0] > b.min[0] + margin &&
    a.min[1] < b.max[1] - margin &&
    a.max[1] > b.min[1] + margin &&
    a.min[2] < b.max[2] - margin &&
    a.max[2] > b.min[2] + margin
  );
}

export const hasStuds = (solid: Solid, face: Dir) => (solid.studs & bit(face)) !== 0;

/** Where face `dir` of a box lies along its axis. */
export const facePlane = (box: Box, dir: Dir) =>
  signOf(dir) > 0 ? box.max[axisOf(dir)] : box.min[axisOf(dir)];

export class World {
  readonly solids: Solid[] = [];
  private nextId = 1;

  add(min: Vec3, max: Vec3, studs: number, owner: string): Solid {
    const solid: Solid = {
      id: this.nextId++,
      min: [Math.min(min[0], max[0]), Math.min(min[1], max[1]), Math.min(min[2], max[2])],
      max: [Math.max(min[0], max[0]), Math.max(min[1], max[1]), Math.max(min[2], max[2])],
      studs,
      owner,
      enabled: true,
    };
    this.solids.push(solid);
    return solid;
  }

  remove(solid: Solid) {
    const index = this.solids.indexOf(solid);
    if (index >= 0) this.solids.splice(index, 1);
  }

  /** The enabled solids `box` overlaps, less any `ignore` says to skip. */
  overlapping(box: Box, ignore?: (solid: Solid) => boolean, margin = 1e-4): Solid[] {
    const out: Solid[] = [];
    for (const solid of this.solids)
      if (solid.enabled && !ignore?.(solid) && overlaps(box, solid, margin)) out.push(solid);
    return out;
  }

  fits(box: Box, ignore?: (solid: Solid) => boolean) {
    return this.overlapping(box, ignore, 1e-3).length === 0;
  }

  /** The nearest enabled solid along a ray, within `reach`. */
  raycast(
    origin: readonly number[],
    direction: readonly number[],
    reach: number,
    ignore?: (solid: Solid) => boolean,
  ): RayHit | null {
    let best: RayHit | null = null;
    for (const solid of this.solids) {
      if (!solid.enabled || ignore?.(solid)) continue;
      const hit = rayBox(origin, direction, solid);
      if (hit && hit.distance <= reach && (!best || hit.distance < best.distance))
        best = { solid, ...hit };
    }
    return best;
  }
}

/** Where a ray enters a box (slab test), and through which face. */
export function rayBox(
  origin: readonly number[],
  direction: readonly number[],
  box: Box,
): { distance: number; face: Dir; point: Vec3 } | null {
  let near = -Infinity;
  let far = Infinity;
  let face: Dir = 2;
  for (let axis = 0; axis < 3; axis++) {
    const o = origin[axis];
    const d = direction[axis];
    if (Math.abs(d) < EPSILON) {
      if (o < box.min[axis] || o > box.max[axis]) return null;
      continue;
    }
    let t1 = (box.min[axis] - o) / d;
    let t2 = (box.max[axis] - o) / d;
    // Entering through the min face means travelling +, so the face points -.
    let enter = (axis * 2 + 1) as Dir;
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
      enter = (axis * 2) as Dir;
    }
    if (t1 > near) {
      near = t1;
      face = enter;
    }
    far = Math.min(far, t2);
    if (near > far) return null;
  }
  if (far < 0 || near < 0) return null;
  return {
    distance: near,
    face,
    point: [
      origin[0] + direction[0] * near,
      origin[1] + direction[1] * near,
      origin[2] + direction[2] * near,
    ],
  };
}

/** The gap between two boxes along `dir` from `a` (a's `dir` face to b's opposite face). */
export function gapAlong(a: Box, b: Box, dir: Dir) {
  const axis = axisOf(dir);
  return signOf(dir) > 0 ? b.min[axis] - a.max[axis] : a.min[axis] - b.max[axis];
}

/** Whether two boxes overlap across `axis` (on the other two axes). */
export function overlapAcross(a: Box, b: Box, axis: Axis, margin = 0) {
  for (let other = 0; other < 3; other++) {
    if (other === axis) continue;
    if (a.min[other] >= b.max[other] - margin || a.max[other] <= b.min[other] + margin)
      return false;
  }
  return true;
}
