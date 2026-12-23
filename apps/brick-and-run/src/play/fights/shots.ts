import type { Weapon } from './weapons.ts';

/** Whatever is in the air: studs, bananas, boomerangs, dynamite and rockets. */

export interface Vec {
  x: number;
  y: number;
  z: number;
}

export type Struck =
  | { kind: 'person'; at: Vec; /** By the head. */ high?: boolean }
  | { kind: 'vehicle'; id: string }
  /** A wall, or the ground. */
  | { kind: 'solid' };

export interface Shot {
  id: number;
  weapon: Weapon;
  at: Vec;
  velocity: Vec;
  flown: number;
  age: number;
  /** A boomerang on its way home, and whom it has hit on the way. */
  homing: boolean;
  met: Set<string>;
}

const GRAVITY = 26;
/** No shot moves further than this between checks, so none skips through a wall or a leg. */
const STEP = 0.5;
/** Seconds a boomerang goes out for. */
const OUT = 0.75;

const unit = ({ x, y, z }: Vec): Vec => {
  const length = Math.hypot(x, y, z) || 1;
  return { x: x / length, y: y / length, z: z / length };
};

export class Shots {
  readonly flying: Shot[] = [];
  private next = 0;
  private readonly dice: () => number;

  constructor(dice: () => number = Math.random) {
    this.dice = dice;
  }

  /** Lets fly from a hand toward a spot: every pellet of it, straying `most` radians at the most. */
  fire(weapon: Weapon, from: Vec, toward: Vec, most = weapon.stray ?? 0) {
    const way = unit({ x: toward.x - from.x, y: toward.y - from.y, z: toward.z - from.z });
    const speed = weapon.speed ?? 60;
    const stray = () => (this.dice() - 0.5) * 2 * most;
    for (let i = 0; i < (weapon.pellets ?? 1); i++) {
      const aim = unit({ x: way.x + stray(), y: way.y + stray(), z: way.z + stray() });
      // Thrown things go in an arc.
      const lob = weapon.kind === 'throw' && !weapon.returns ? speed * 0.22 : 0;
      this.flying.push({
        id: this.next++,
        weapon,
        at: { ...from },
        velocity: { x: aim.x * speed, y: aim.y * speed + lob, z: aim.z * speed },
        flown: 0,
        age: 0,
        homing: false,
        met: new Set(),
      });
    }
  }

  /**
   * Moves everything on. `strikes` says what is at a spot, `land` is told of every hit, with the way
   * the shot was going; `hand` is where a boomerang comes back to.
   */
  step(
    delta: number,
    hand: Vec,
    strikes: (at: Vec) => Struck | null,
    land: (shot: Shot, struck: Struck, way: Vec) => void,
  ) {
    for (let i = this.flying.length - 1; i >= 0; i--)
      if (this.advance(this.flying[i]!, delta, hand, strikes, land)) this.flying.splice(i, 1);
  }

  /** Says whether the shot is spent. */
  private advance(
    shot: Shot,
    delta: number,
    hand: Vec,
    strikes: (at: Vec) => Struck | null,
    land: (shot: Shot, struck: Struck, way: Vec) => void,
  ): boolean {
    const { weapon, at, velocity } = shot;
    shot.age += delta;
    if (weapon.returns && shot.age > OUT) shot.homing = true;
    if (shot.homing) {
      const back = { x: hand.x - at.x, y: hand.y - at.y, z: hand.z - at.z };
      if (Math.hypot(back.x, back.y, back.z) < 2 || shot.age > 6) return true;
      const way = unit(back);
      const speed = weapon.speed ?? 40;
      Object.assign(velocity, { x: way.x * speed, y: way.y * speed, z: way.z * speed });
    } else if (weapon.kind === 'throw' && !weapon.returns) velocity.y -= GRAVITY * delta;
    const distance = Math.hypot(velocity.x, velocity.y, velocity.z) * delta;
    const steps = Math.max(1, Math.ceil(distance / STEP));
    for (let i = 0; i < steps; i++) {
      at.x += (velocity.x * delta) / steps;
      at.y += (velocity.y * delta) / steps;
      at.z += (velocity.z * delta) / steps;
      shot.flown += distance / steps;
      const struck = strikes(at);
      if (struck) {
        if (!weapon.returns) {
          land(shot, struck, unit(velocity));
          return true;
        }
        // It hits each thing once, turns back from walls, and passes through them on its way home.
        const key =
          struck.kind === 'vehicle'
            ? struck.id
            : struck.kind === 'person'
              ? `${Math.round(struck.at.x)},${Math.round(struck.at.z)}`
              : 'solid';
        if (!shot.met.has(key)) {
          shot.met.add(key);
          land(shot, struck, unit(velocity));
        }
        if (struck.kind === 'solid' && !shot.homing) {
          shot.homing = true;
          return false;
        }
      }
      if (shot.flown > weapon.reach && !weapon.returns) {
        // A rocket that finds nothing still goes off.
        if (weapon.blast) land(shot, { kind: 'solid' }, unit(velocity));
        return true;
      }
    }
    return false;
  }
}
