import type { Spot } from '@brick-workshop/game/frame.ts';
import { JUNCTIONS, distancesTo, towards } from './roads.ts';

/** The way from one spot in the city to another along its roads, for the line on the map. */

/** A piece of road between two junctions, and where on it a spot lies. */
interface On extends Spot {
  a: number;
  b: number;
  off: number;
}

const PIECES = JUNCTIONS.flatMap(({ id, next }) =>
  next.filter((to) => to > id).map((to) => [id, to] as const),
);

/** The point of the network nearest a spot. */
function onto({ x, z }: Spot): On {
  let best: On = { a: 0, b: 0, x, z, off: Infinity };
  for (const [a, b] of PIECES) {
    const [from, to] = [JUNCTIONS[a]!, JUNCTIONS[b]!];
    const [dx, dz] = [to.x - from.x, to.z - from.z];
    const t = ((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz || 1);
    const at = Math.max(0, Math.min(1, t));
    const [px, pz] = [from.x + dx * at, from.z + dz * at];
    const off = Math.hypot(x - px, z - pz);
    if (off < best.off) best = { a, b, x: px, z: pz, off };
  }
  return best;
}

const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
/** Nearer than this it is quicker to look up from the map. */
const NEAR = 40;

export function routeTo(from: Spot, to: Spot): Spot[] | null {
  if (far(from, to) < NEAR) return null;
  const [start, end] = [onto(from), onto(to)];
  // On the same piece of road there are no corners to go round.
  if (start.a === end.a && start.b === end.b) return [from, start, end, to].map(plain);
  let best = Infinity;
  let [first, last] = [start.a, end.a];
  for (const goal of [end.a, end.b]) {
    const away = distancesTo(goal);
    for (const out of [start.a, start.b]) {
      const studs = far(start, JUNCTIONS[out]!) + away[out]! + far(JUNCTIONS[goal]!, end);
      if (studs < best) [best, first, last] = [studs, out, goal];
    }
  }
  if (best === Infinity) return null;
  const corners = [first];
  while (corners.at(-1) !== last && corners.length <= JUNCTIONS.length)
    corners.push(towards(corners.at(-1)!, last));
  return [from, start, ...corners.map((id) => JUNCTIONS[id]!), end, to].map(plain);
}
const plain = ({ x, z }: Spot): Spot => ({ x, z });
