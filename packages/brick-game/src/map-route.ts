import type { MapSpot } from './game.ts';

/** Following a route on the map: where on it the player is, and when it has to be worked out again. */

/** Studs off the line before another way is looked for, and studs from its end at which it stops. */
export const OFF_ROUTE = 30;
export const ARRIVED = 16;

/** The point of a line nearest a spot, how far off it is, and which corner comes after it. */
export function nearestOn(line: readonly MapSpot[], { x, z }: MapSpot) {
  let best = { x: line[0]!.x, z: line[0]!.z, off: Infinity, next: 1 };
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i]!, line[i + 1]!];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const t = Math.max(
      0,
      Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)),
    );
    const [px, pz] = [a.x + dx * t, a.z + dz * t];
    const off = Math.hypot(x - px, z - pz);
    if (off < best.off) best = { x: px, z: pz, off, next: i + 1 };
  }
  return best;
}

/** What is left of a line for somebody at a spot: from the nearest point of it to its end. */
export function remaining(line: readonly MapSpot[], at: MapSpot): MapSpot[] {
  const { x, z, next } = nearestOn(line, at);
  return [{ x, z }, ...line.slice(next)];
}

export const lengthOf = (line: readonly MapSpot[]) =>
  line.reduce(
    (sum, { x, z }, i) => (i ? sum + Math.hypot(x - line[i - 1]!.x, z - line[i - 1]!.z) : 0),
    0,
  );

/** Keeps the way to wherever the player is going, and only looks for another when they stray. */
export class Way {
  private line: readonly MapSpot[] | null = null;
  private to: MapSpot | null = null;
  private tried: MapSpot | null = null;
  private readonly find: (from: MapSpot, to: MapSpot) => readonly MapSpot[] | null;

  constructor(find: (from: MapSpot, to: MapSpot) => readonly MapSpot[] | null) {
    this.find = find;
  }

  /** What is left of the way to a spot, or null when there is none or nearly none. */
  update(at: MapSpot, to: MapSpot | null): readonly MapSpot[] | null {
    if (!to || Math.hypot(to.x - at.x, to.z - at.z) < ARRIVED) {
      this.line = this.to = this.tried = null;
      return null;
    }
    const moved = !this.to || Math.hypot(to.x - this.to.x, to.z - this.to.z) > 4;
    const strayed = this.line !== null && nearestOn(this.line, at).off > OFF_ROUTE;
    // Nor is one that was not found looked for again on the same spot.
    const elsewhere =
      !this.tried || Math.hypot(at.x - this.tried.x, at.z - this.tried.z) > OFF_ROUTE / 2;
    if (moved || (elsewhere && (strayed || !this.line))) {
      this.line = this.find(at, to);
      this.to = to;
      this.tried = { x: at.x, z: at.z };
    }
    return this.line && remaining(this.line, at);
  }
}
