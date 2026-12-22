import type { Biome } from '@brick-workshop/game/world/terrain.ts';

/**
 * Loop Key, a private island: Bricksby Manor and its forecourt south of the one road across, a pool,
 * a lawn and a jetty behind it, and gardens to the north. In world studs; the manor's front looks
 * north, at the road.
 */

/** The line the whole estate is laid out on, from the gate to the lawn. */
const MIDDLE = 1048;
const COURT = { x: MIDDLE, z: 1443, radius: 23 } as const;

interface Plot {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}
const about = (half: number, z0: number, z1: number): Plot => ({
  x0: MIDDLE - half,
  z0,
  x1: MIDDLE + half,
  z1,
});

export const ESTATE = {
  middle: MIDDLE,
  court: COURT,
  /** Between the gateposts, from the road to the forecourt. */
  drive: about(6, 1398, 1424),
  /** In front of the manor, all along it: where its car stands. */
  front: about(56, 1460, 1472),
  /** The manor's own ground. */
  house: about(52, 1472, 1496),
  terrace: about(46, 1496, 1536),
  pool: about(20, 1510, 1528),
  lawn: about(50, 1540, 1592),
  /** Mown grass, where nothing grows that was not put there. */
  grounds: { x0: 940, z0: 1404, x1: 1160, z1: 1592 },
  helipad: { x0: 1094, z0: 1428, x1: 1116, z1: 1450 },
  court2: { x0: 1088, z0: 1236, x1: 1112, z1: 1284 },
  maze: { x: 984, z: 1290, size: 34 },
  /** From the lawn to the jetty, and the row the jetty runs out on. */
  walk: { x0: 950, z0: 1558, x1: 998, z1: 1564 },
} as const;

const within = ({ x0, z0, x1, z1 }: Plot, x: number, z: number) =>
  x >= x0 && x < x1 && z >= z0 && z < z1;
const edge = ({ x0, z0, x1, z1 }: Plot, x: number, z: number) =>
  Math.min(x - x0, x1 - 1 - x, z - z0, z1 - 1 - z);

interface Ground {
  biome: Biome;
  paint?: number;
  /** Layers of ground there is less of, and filled with water. */
  sunk?: number;
}
const TILES = 19;
const paved = (paint: number): Ground => ({ biome: 'pavement', paint });

/** The tennis court: lines on red, with green round it. */
function tennis(x: number, z: number): Ground {
  const plot = ESTATE.court2;
  const [dx, dz] = [
    Math.abs(x + 0.5 - (plot.x0 + plot.x1) / 2),
    Math.abs(z + 0.5 - (plot.z0 + plot.z1) / 2),
  ];
  if (dx > 9 || dz > 20) return paved(2);
  const line =
    dx > 8 ||
    dz > 19 ||
    (dx > 6 && dx < 7) ||
    (dx < 6 && dz > 10 && dz < 11) ||
    (dx < 1 && dz < 10);
  return paved(line ? 15 : 320);
}

/** The estate's made ground at a stud, or null where it is just grass. */
export function estateGround(x: number, z: number): Ground | null {
  const { pool, helipad, court2, lawn } = ESTATE;
  if (within(pool, x, z)) return { biome: 'river', sunk: 2 };
  // A white rim to the pool, and chequered tiles round it.
  if (within(ESTATE.terrace, x, z)) {
    if (edge(pool, x, z) >= -1) return paved(15);
    return paved((Math.floor(x / 4) + Math.floor(z / 4)) % 2 ? TILES : 15);
  }
  if (within(helipad, x, z)) {
    const [dx, dz] = [Math.abs(x + 0.5 - 1105), Math.abs(z + 0.5 - 1439)];
    if ((dx > 3 && dx < 5 && dz < 6) || (dz < 1 && dx <= 3)) return paved(15);
    return paved(edge(helipad, x, z) ? 72 : 14);
  }
  if (within(court2, x, z)) return tennis(x, z);
  if (within(lawn, x, z))
    return { biome: 'field', paint: Math.floor((x - lawn.x0) / 10) % 2 ? 2 : 10 };
  const round = Math.hypot(x + 0.5 - COURT.x, z + 0.5 - COURT.z);
  if (round < COURT.radius) return paved(round > COURT.radius - 1.5 ? 15 : TILES);
  if (
    within(ESTATE.drive, x, z) ||
    within(ESTATE.front, x, z) ||
    within(ESTATE.house, x, z) ||
    within(ESTATE.walk, x, z)
  )
    return paved(TILES);
  if (within(ESTATE.grounds, x, z)) return { biome: 'field', paint: 2 };
  return null;
}
