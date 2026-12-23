import { addRun } from '@brick-workshop/engine/examples/layout';
import type { Add } from './icons.ts';

/** Shapes no wall is good for: said a stud at a time, and laid in bricks. */

export interface Block {
  /** Studs along x and z, and brick courses up. */
  w: number;
  d: number;
  h: number;
}

/** The colour of a shape at a stud of a course, or null where there is nothing of it. */
export type Shape = (x: number, course: number, z: number) => number | null;

/** Bricks one stud wide there are, by length, the longest first. */
const LENGTHS = [8, 6, 4, 3, 2, 1] as const;

/**
 * Cuts a row into bricks that each have something under them, in as few as it takes. Null when some of
 * it would hang in the air whatever the cuts.
 */
function cut(held: readonly boolean[]): number[] | null {
  const best: (number[] | null)[] = [[]];
  for (let end = 1; end <= held.length; end++) {
    best[end] = null;
    for (const length of LENGTHS) {
      const before = length <= end ? best[end - length] : null;
      if (!before || !held.slice(end - length, end).some(Boolean)) continue;
      if (!best[end] || before.length + 1 < best[end]!.length) best[end] = [...before, length];
    }
  }
  return best[held.length]!;
}

/**
 * Lays a shape in bricks one stud wide, the other way round every course so that they hold each other.
 * What cannot be seen is left out, but for a pillar here and there to hold up what is over it. What
 * juts out is laid on whatever it juts out from, and what nothing can hold up is not there at all.
 */
export function sculpt(add: Add, { w, d, h }: Block, shape: Shape, y = 0) {
  const inside = (x: number, z: number) => x >= 0 && z >= 0 && x < w && z < d;
  const color = (x: number, c: number, z: number) =>
    inside(x, z) && c < h ? shape(x, Math.max(0, c), z) : null;
  const buried = (x: number, c: number, z: number) => {
    for (let dc = -1; dc <= 1; dc++)
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) if (color(x + dx, c + dc, z + dz) === null) return false;
    return true;
  };
  /** The studs of the course below that something stands on. */
  let below = new Set<number>(Array.from({ length: w * d }, (_, i) => i));
  for (let c = 0; c < h; c++) {
    const left = new Map<number, number>();
    for (let z = 0; z < d; z++)
      for (let x = 0; x < w; x++) {
        const is = color(x, c, z);
        if (is !== null && !(x % 5 > 1 && z % 5 > 1 && buried(x, c, z))) left.set(z * w + x, is);
      }
    const laid = new Set<number>();
    const lay = (x: number, z: number, along: 'x' | 'z', length: number, ink: number) => {
      addRun(add, 'brick', ink, along, x, y + c * 3, z, length);
      for (let i = 0; i < length; i++) {
        const cell = along === 'x' ? z * w + x + i : (z + i) * w + x;
        laid.add(cell);
        left.delete(cell);
      }
    };
    // First what juts out, each on the nearest stud that is held up.
    for (const [cell, ink] of [...left]) {
      if (!left.has(cell) || below.has(cell)) continue;
      const [x, z] = [cell % w, Math.floor(cell / w)];
      let arm: { dx: number; dz: number; length: number } | null = null;
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const)
        for (let i = 1; i < 6; i++) {
          const next = (z + dz * i) * w + x + dx * i;
          if (!inside(x + dx * i, z + dz * i) || left.get(next) !== ink) break;
          if (!below.has(next)) continue;
          if (i !== 4 && (!arm || i + 1 < arm.length)) arm = { dx, dz, length: i + 1 };
          break;
        }
      if (!arm) continue;
      const { dx, dz, length } = arm;
      const back = length - 1;
      lay(x + Math.min(0, dx * back), z + Math.min(0, dz * back), dx ? 'x' : 'z', length, ink);
    }
    const along = c % 2 ? 'z' : 'x';
    const [lines, reach] = along === 'x' ? [d, w] : [w, d];
    for (let line = 0; line < lines; line++)
      for (let from = 0; from < reach;) {
        const cell = (i: number) => (along === 'x' ? line * w + i : i * w + line);
        const ink = left.get(cell(from));
        let to = from + 1;
        while (to < reach && left.get(cell(to)) === ink) to++;
        if (ink !== undefined) {
          const held = Array.from({ length: to - from }, (_, i) => below.has(cell(from + i)));
          // Where it cannot all be held up, what can.
          const bricks = cut(held);
          let at = from;
          for (const length of bricks ?? held.map(() => 1)) {
            if (bricks || below.has(cell(at)))
              lay(along === 'x' ? at : line, along === 'x' ? line : at, along, length, ink);
            at += length;
          }
        }
        from = to;
      }
    below = laid;
  }
}

/** How far out from the middle of a ball a stud of a course is, 1 at its skin. */
export const ball =
  (x: number, y: number, z: number, rx: number, ry: number, rz: number) =>
  (px: number, course: number, pz: number) =>
    Math.hypot((px + 0.5 - x) / rx, ((course + 0.5) * 1.2 - y) / ry, (pz + 0.5 - z) / rz);
