/**
 * The six directions gravity can point, as indices: +X, -X, +Y, -Y, +Z, -Z. Every surface in a
 * chamber is axis-aligned, so an entity's local up is always one of these; only its drawn
 * orientation blends between them.
 */
export type Dir = 0 | 1 | 2 | 3 | 4 | 5;
export type Axis = 0 | 1 | 2;
export type Vec3 = [number, number, number];

export const DIRS: readonly Dir[] = [0, 1, 2, 3, 4, 5];
export const PX: Dir = 0;
export const NX: Dir = 1;
export const PY: Dir = 2;
export const NY: Dir = 3;
export const PZ: Dir = 4;
export const NZ: Dir = 5;

export const axisOf = (dir: Dir): Axis => (dir >> 1) as Axis;
export const signOf = (dir: Dir): 1 | -1 => (dir & 1 ? -1 : 1);
export const opposite = (dir: Dir): Dir => (dir ^ 1) as Dir;
export const dirOf = (axis: Axis, sign: number): Dir => (axis * 2 + (sign < 0 ? 1 : 0)) as Dir;
export const bit = (dir: Dir) => 1 << dir;

export function vectorOf(dir: Dir): Vec3 {
  const out: Vec3 = [0, 0, 0];
  out[axisOf(dir)] = signOf(dir);
  return out;
}

/** The direction closest to `v`, optionally only among those across `exclude`'s axis. */
export function nearestDir(v: readonly number[], excludeAxis?: Axis): Dir {
  let best: Dir = PY;
  let bestValue = -Infinity;
  for (const dir of DIRS) {
    if (axisOf(dir) === excludeAxis) continue;
    const value = v[axisOf(dir)] * signOf(dir);
    if (value > bestValue) {
      bestValue = value;
      best = dir;
    }
  }
  return best;
}

export const DIR_NAMES = ['+X', '-X', '+Y', '-Y', '+Z', '-Z'] as const;
export type DirName = (typeof DIR_NAMES)[number];
export const dirByName = (name: DirName) => DIR_NAMES.indexOf(name) as Dir;

/** The two axes across `axis`. */
export function across(axis: Axis): [Axis, Axis] {
  return axis === 0 ? [1, 2] : axis === 1 ? [0, 2] : [0, 1];
}

export const dot = (a: readonly number[], b: readonly number[]) =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const length = (a: readonly number[]) => Math.hypot(a[0], a[1], a[2]);
