/** Where train track sections end, and when two ends meet. */
import type { Brick } from './assembly.ts';
import { getLDrawTransform } from './geometry.ts';
import { radians } from './math.ts';
import { getPart } from './parts.ts';

/** One end of a track section: the middle of its end face, and the way it leads out. */
export interface TrackEnd {
  brickId: string;
  /** Studs, at the section's own height `y` (plates). */
  x: number;
  y: number;
  z: number;
  /** Degrees the rails lead out, from +x towards +z, in [0, 360). */
  angle: number;
}

const normaliseAngle = (angle: number) => ((angle % 360) + 360) % 360;

/** How far apart two angles are, in degrees, round the circle. */
export const angleApart = (a: number, b: number) => {
  const gap = Math.abs(normaliseAngle(a) - normaliseAngle(b));
  return Math.min(gap, 360 - gap);
};

/** The ends of a track section, wherever it lies and however it is turned; none for other parts. */
export function trackEnds(brick: Brick): TrackEnd[] {
  const ends = getPart(brick.partId).trackEnds;
  if (!ends) return [];
  const { x, z, matrix } = getLDrawTransform(brick);
  const round = (value: number, places = 1000) => Math.round(value * places) / places + 0;
  return ends.map((end) => {
    // The matrix turns the part's x and z: world x = m0 x + m2 z, world z = m6 x + m8 z.
    const lead = radians(end.angle);
    const [hx, hz] = [Math.cos(lead), Math.sin(lead)];
    return {
      brickId: brick.id,
      x: round((x + matrix[0] * end.x + matrix[2] * end.z) / 20),
      y: brick.y,
      z: round((z + matrix[6] * end.x + matrix[8] * end.z) / 20),
      angle: round(
        normaliseAngle(
          (Math.atan2(matrix[6] * hx + matrix[8] * hz, matrix[0] * hx + matrix[2] * hz) * 180) /
            Math.PI,
        ),
        100,
      ),
    };
  });
}

/** Ends this close (in studs) that lead opposite ways meet: a switch's branch is measured to a few LDU. */
export const TRACK_MEET = 0.3;

/** Opposite headings may differ by this many degrees. */
export const TRACK_IN_LINE = 1;

export const endsMeet = (a: TrackEnd, b: TrackEnd) =>
  a.brickId !== b.brickId &&
  a.y === b.y &&
  Math.hypot(a.x - b.x, a.z - b.z) <= TRACK_MEET &&
  angleApart(a.angle, b.angle + 180) <= TRACK_IN_LINE;
