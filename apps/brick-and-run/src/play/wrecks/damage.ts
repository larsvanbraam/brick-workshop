/**
 * How much of a beating each vehicle has taken. Halfway it smokes; at the end it burns, and a few
 * seconds later it goes up, hurting whatever stands near, which may burn and go up in its turn.
 */

export const SMOKES = 0.5;
/** Seconds between catching fire and going up: time to get out. */
export const FUSE = 3.5;
/** How far a blast is felt, in studs. */
export const BLAST = 22;
/** The damage a blast does at its heart: the next car in a row of parked ones catches fire. */
const FORCE = 2.4;
/** Knocks slower than this only scratch the paint. */
const SCRATCH = 5;

interface Wear {
  hurt: number;
  /** Seconds left before it goes up, once it burns. */
  fuse: number | null;
}

export interface Place {
  x: number;
  y: number;
  z: number;
}

/** What a knock at a closing speed costs a car: about four hard ones finish it. */
export const knockDamage = (closing: number) => Math.max(0, closing - SCRATCH) / 62;

export class Damage {
  private readonly wear = new Map<string, Wear>();

  /** From 0, good as new, to 1, on fire. */
  level(id: string) {
    return this.wear.get(id)?.hurt ?? 0;
  }

  burning(id: string) {
    return this.wear.get(id)?.fuse != null;
  }

  /** Good as new: repaired, or another car altogether. */
  mend(id: string) {
    this.wear.delete(id);
  }

  /** Hurts a vehicle. Says whether this is what set it on fire. */
  hurt(id: string, amount: number, fuse = FUSE) {
    const wear = this.wear.get(id) ?? { hurt: 0, fuse: null };
    wear.hurt = Math.min(1, wear.hurt + amount);
    this.wear.set(id, wear);
    if (wear.hurt < 1) return false;
    const caught = wear.fuse === null;
    // One already burning may be hurried along, never given longer.
    wear.fuse = Math.min(wear.fuse ?? Infinity, fuse);
    return caught;
  }

  /**
   * A blast: hurts everything near by how near it is. What it sets alight goes up soon after, the
   * nearest first, so a row of cars goes one after the other.
   */
  blast(at: Place, others: readonly (Place & { id: string })[]) {
    for (const { id, x, y, z } of others) {
      const away = Math.hypot(x - at.x, y - at.y, z - at.z);
      if (away < BLAST) this.hurt(id, FORCE * (1 - away / BLAST), 0.35 + away * 0.05);
    }
  }

  /** Burns the fuses down by `delta` seconds, and names the vehicles that go up now. */
  step(delta: number): string[] {
    const due: string[] = [];
    for (const [id, wear] of this.wear) {
      if (wear.fuse === null) continue;
      wear.fuse -= delta;
      if (wear.fuse > 0) continue;
      due.push(id);
      this.wear.delete(id);
    }
    return due;
  }
}
