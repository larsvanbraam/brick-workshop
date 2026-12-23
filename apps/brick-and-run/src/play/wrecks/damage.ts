/**
 * How much of a beating each vehicle has taken. It loses pieces on the way (see `shed.ts` in
 * brick-vehicles) and smokes when there is little left. Knocks take it apart in the end. Shots and blasts
 * set it on fire: a few seconds later it goes up, hurting whatever stands near, which may burn and go up
 * in its turn.
 */

/** The last warning. */
export const SMOKES = 0.8;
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
  private readonly apart = new Set<string>();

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
    this.apart.delete(id);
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

  /** Knocks a vehicle. With nothing left to hold it together it comes apart, unless it burns already. */
  knock(id: string, amount: number) {
    const wear = this.wear.get(id) ?? { hurt: 0, fuse: null };
    wear.hurt = Math.min(1, wear.hurt + amount);
    this.wear.set(id, wear);
    if (wear.hurt >= 1 && wear.fuse === null) this.apart.add(id);
  }

  /** Names the vehicles that have come apart since the last time. */
  fallen(): string[] {
    const ids = [...this.apart];
    this.apart.clear();
    return ids;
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
