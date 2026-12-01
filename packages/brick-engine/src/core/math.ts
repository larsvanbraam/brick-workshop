/** Small numeric helpers the rest of the core shares; it imports nothing, so any module can load it first. */
import type { Point } from './geometry.ts';

export const radians = (degrees: number) => (degrees * Math.PI) / 180;

export const dot = (first: Point, second: Point) =>
  first[0] * second[0] + first[1] * second[1] + first[2] * second[2];

/** Slack for mounted pieces, whose 0.4 stud thickness doesn't add up exactly in floating point. */
export const EPSILON = 1e-6;
