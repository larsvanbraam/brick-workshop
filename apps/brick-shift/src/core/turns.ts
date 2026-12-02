import { axisOf, nearestDir, signOf, vectorOf } from './dirs.ts';
import type { Axis, Dir, Vec3 } from './dirs.ts';

/**
 * Quarter-turn rotations as exact integer 3x3 matrices (row-major), so panels, turntables and
 * gravity changes move boxes and positions without rounding drift.
 */
export type Turn = readonly number[];

export const IDENTITY: Turn = [1, 0, 0, 0, 1, 0, 0, 0, 1];

export function turnVector(turn: Turn, v: readonly number[]): Vec3 {
  return [
    turn[0] * v[0] + turn[1] * v[1] + turn[2] * v[2],
    turn[3] * v[0] + turn[4] * v[1] + turn[5] * v[2],
    turn[6] * v[0] + turn[7] * v[1] + turn[8] * v[2],
  ];
}

export function turnDir(turn: Turn, dir: Dir): Dir {
  return nearestDir(turnVector(turn, vectorOf(dir)));
}

export function compose(a: Turn, b: Turn): Turn {
  // a after b.
  const out: number[] = [];
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 3; col++)
      out.push(a[row * 3] * b[col] + a[row * 3 + 1] * b[3 + col] + a[row * 3 + 2] * b[6 + col]);
  return out;
}

export function inverse(turn: Turn): Turn {
  // Rotations are orthogonal: the inverse is the transpose.
  return [turn[0], turn[3], turn[6], turn[1], turn[4], turn[7], turn[2], turn[5], turn[8]];
}

/** A quarter turn about `axis`, `quarters` times, counter-clockwise looking down the axis. */
export function aboutAxis(axis: Axis, quarters: number): Turn {
  const q = ((quarters % 4) + 4) % 4;
  const c = [1, 0, -1, 0][q];
  const s = [0, 1, 0, -1][q];
  if (axis === 0) return [1, 0, 0, 0, c, -s, 0, s, c];
  if (axis === 1) return [c, 0, s, 0, 1, 0, -s, 0, c];
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}

/**
 * The smallest turn carrying `from` onto `to`: a quarter turn about their cross product, or for
 * opposite directions a half turn about `pivot` (an axis across both).
 */
export function turnBetween(from: Dir, to: Dir, pivot?: Axis): Turn {
  if (from === to) return IDENTITY;
  const a = axisOf(from);
  const b = axisOf(to);
  if (a === b) {
    const axis = pivot !== undefined && pivot !== a ? pivot : (((a + 1) % 3) as Axis);
    return aboutAxis(axis, 2);
  }
  const f = vectorOf(from);
  const t = vectorOf(to);
  const cross: Vec3 = [
    f[1] * t[2] - f[2] * t[1],
    f[2] * t[0] - f[0] * t[2],
    f[0] * t[1] - f[1] * t[0],
  ];
  const axisDir = nearestDir(cross);
  return aboutAxis(axisOf(axisDir), signOf(axisDir));
}

/** A turn that stands a panel's local +Y on `up`, its local +X on `right` (across `up`). */
export function frameTurn(up: Dir, right?: Dir): Turn {
  const base = turnBetween(2, up, 2 === up || up === 3 ? 0 : undefined);
  if (right === undefined) return base;
  const currentRight = turnDir(base, 0);
  if (currentRight === right) return base;
  // Spin about the up axis until local +X lands on `right`.
  for (let q = 1; q < 4; q++) {
    const spun = compose(aboutAxis(axisOf(up), q), base);
    if (turnDir(spun, 0) === right) return spun;
  }
  throw new Error(`right ${right} must lie across up ${up}`);
}
