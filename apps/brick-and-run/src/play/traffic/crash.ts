import { VEHICLES, forwardOf } from '@brick-workshop/vehicles/vehicle';
import type { Vehicle, VehicleKind } from '@brick-workshop/vehicles/vehicle';

/**
 * Cars running into each other: where two bodies touch, and how the knock shares out their speed.
 * Each body is a row of circles along its length, which is close enough for bumper cars.
 */

type Body = Pick<Vehicle, 'kind' | 'x' | 'z' | 'yaw'>;

/** How much a knock moves each kind: a car shoves a bike aside and barely notices. */
const MASS: Partial<Record<VehicleKind, number>> = {
  bike: 0.2,
  motorcycle: 0.35,
  helicopter: 1.5,
  tractor: 3,
  ambulance: 1.8,
  airliner: 5,
  speedboat: 1.3,
  jetski: 0.4,
};
export const massOf = ({ kind }: Pick<Vehicle, 'kind'>) => MASS[kind] ?? 1;

/** How much of the closing speed comes back as bounce. */
const BOUNCE = 0.25;

export interface Contact {
  /** From the first body toward the second, a unit vector. */
  nx: number;
  nz: number;
  /** How far they are into each other, in studs. */
  depth: number;
  /** Where they touch. */
  x: number;
  z: number;
}

function circles({ kind, x, z, yaw }: Body) {
  const { length, width } = VEHICLES[kind];
  const ahead = forwardOf(yaw);
  const end = length / 2 - width / 2;
  const count = Math.max(2, Math.ceil(length / width));
  return Array.from({ length: count }, (_, i) => {
    const along = end - (2 * end * i) / (count - 1);
    return { x: x + ahead.x * along, z: z + ahead.z * along, radius: width / 2 };
  });
}

/** Where two bodies are deepest into each other, or null when they are clear. */
export function touch(a: Body, b: Body): Contact | null {
  const reach = (VEHICLES[a.kind].length + VEHICLES[b.kind].length) / 2;
  if (Math.hypot(b.x - a.x, b.z - a.z) > reach) return null;
  let best: Contact | null = null;
  for (const p of circles(a))
    for (const q of circles(b)) {
      const [dx, dz] = [q.x - p.x, q.z - p.z];
      const distance = Math.hypot(dx, dz);
      const depth = p.radius + q.radius - distance;
      if (depth <= 0 || (best && depth <= best.depth)) continue;
      const [nx, nz] = distance > 1e-3 ? [dx / distance, dz / distance] : [1, 0];
      best = { nx, nz, depth, x: p.x + nx * p.radius, z: p.z + nz * p.radius };
    }
  return best;
}

export interface Motion {
  x: number;
  z: number;
}

/**
 * The knock along a contact: how fast the two were closing, and the push it gives (away from the
 * first body for the second, and the other way for the first), before their masses divide it.
 */
export function knock(contact: Contact, a: Motion, massA: number, b: Motion, massB: number) {
  const closing = (a.x - b.x) * contact.nx + (a.z - b.z) * contact.nz;
  const push = closing > 0 ? ((1 + BOUNCE) * closing) / (1 / massA + 1 / massB) : 0;
  return { closing, push };
}

/** How a push off-centre turns a body, in radians a second: positive to the left, as yaw is. */
export function spinFrom(body: Body, contact: Contact, push: number) {
  const [rx, rz] = [contact.x - body.x, contact.z - body.z];
  const turn = (rz * contact.nx - rx * contact.nz) * push * 0.05;
  return Math.max(-5, Math.min(5, turn));
}
