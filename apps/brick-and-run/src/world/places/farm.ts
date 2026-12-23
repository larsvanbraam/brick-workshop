import { fbm } from '@brick-workshop/game/world/noise.ts';
import type { Biome } from '@brick-workshop/game/world/terrain.ts';
import type { Pasture } from '@brick-workshop/game/animals.ts';
import { spot } from '../map/coast.ts';

/**
 * The Stud Farm, along Gator Trail where the swamp was drained: a yard, two pastures, a mill on the
 * only hill for miles and fields in rows. In world studs, x running west. What stands on it is in
 * `builds/farmyard.ts`.
 */

interface Plot {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}
const plot = (x0: number, z0: number, x1: number, z1: number): Plot => ({ x0, z0, x1, z1 });

/** The mill's middle, the level top of its hill and its foot, and the layers it is raised by. */
export const MILL = { x: 1767, z: 892, top: 10, foot: 19, rise: 4 } as const;

export const FARM = {
  yard: plot(1682, 712, 1750, 774),
  /** From Wedge Link to the yard. */
  lane: plot(1748, 737, 1776, 745),
  pond: { x: 1671, z: 746, rx: 8, rz: 12 },
  cows: plot(1672, 782, 1728, 830),
  sheep: plot(1780, 930, 1796, 970),
} as const;

/** Inside the fences, a step from the rails. */
const grass = ({ x0, z0, x1, z1 }: Plot, herds: Pasture['herds']): Pasture => ({
  ...plot(x0 + 1, z0 + 1, x1 - 1, z1 - 1),
  herds,
});
export const PASTURES: readonly Pasture[] = [
  grass(FARM.cows, [['cow', 5]]),
  grass(FARM.sheep, [['lamb', 6]]),
];

type Crop = 'wheat' | 'stubble' | 'tulips' | 'cabbages';
/** Fields run up to the verges and the shore, so the roads cut their edges for them. */
const FIELDS: readonly (Plot & { crop: Crop })[] = [
  { crop: 'wheat', ...plot(1668, 652, 1714, 706) },
  { crop: 'stubble', ...plot(1716, 652, 1776, 706) },
  // West of Gator Trail, down to the shore.
  { crop: 'cabbages', ...plot(1782, 655, 1830, 702) },
  { crop: 'wheat', ...plot(1770, 706, 1830, 752) },
  { crop: 'tulips', ...plot(1762, 756, 1830, 808) },
  { crop: 'cabbages', ...plot(1785, 858, 1860, 895) },
  { crop: 'cabbages', ...plot(1800, 895, 1860, 930) },
  { crop: 'wheat', ...plot(1822, 940, 1900, 985) },
  { crop: 'wheat', ...plot(1832, 985, 1900, 1040) },
  // Between the trail and the backs of the houses.
  { crop: 'tulips', ...plot(1780, 984, 1842, 1110) },
];

const within = ({ x0, z0, x1, z1 }: Plot, x: number, z: number) =>
  x >= x0 && x < x1 && z >= z0 && z < z1;

const HUB = spot(612, 900);
/** How far from the marina the last gardens of Coral Gaps reach. */
const GARDENS = 522;

/** What grows at a stud, `off` studs from the road's edge and `coast` from the shore. */
export function cropAt(x: number, z: number, off: number, coast: number): Crop | null {
  if (off < 9 || coast < 9) return null;
  const field = FIELDS.find((each) => within(each, x, z));
  if (!field || Math.hypot(x - HUB.x, z - HUB.z) < GARDENS) return null;
  return field.crop;
}

interface Ground {
  biome: Biome;
  paint?: number;
  /** Layers of ground there is less of, and filled with water. */
  sunk?: number;
  /** Layers it stands higher. */
  up?: number;
}

/** LDraw colours: ripe wheat, straw, and earth driven hard. */
const [GOLD, AMBER, STRAW, EARTH, MUD] = [191, 84, 19, 28, 70];
/** Studs from one pair of wheel tracks through the wheat to the next. */
const TRAMLINES = 16;

/** The farm's made ground at a stud, or null where it is just grass. */
export function farmGround(
  seed: number,
  x: number,
  z: number,
  off: number,
  coast: number,
): Ground | null {
  const up = Math.hypot(x + 0.5 - MILL.x, z + 0.5 - MILL.z);
  if (up < MILL.foot) {
    const share = Math.min(1, (MILL.foot - up) / (MILL.foot - MILL.top));
    return { biome: 'yard', up: Math.round(MILL.rise * share) };
  }
  const { pond } = FARM;
  const ragged = (fbm(seed + 101, x, z, 7, 2) - 0.5) * 0.4;
  const wet = Math.hypot((x + 0.5 - pond.x) / pond.rx, (z + 0.5 - pond.z) / pond.rz) + ragged;
  if (wet < 1) return { biome: 'river', sunk: 1 };
  const edge = Math.min(x - FARM.yard.x0, FARM.yard.x1 - x, z - FARM.yard.z0, FARM.yard.z1 - z);
  if (within(FARM.lane, x, z) || edge > ragged * 14 + 2) {
    // Trodden hard, with mud where the wheels go.
    return { biome: 'field', paint: fbm(seed + 103, x, z, 9, 2) > 0.6 ? MUD : EARTH };
  }
  const crop = cropAt(x, z, off, coast);
  // Ripe wheat stands a brick tall, flattened to straw where the tractor went through it.
  if (crop === 'wheat') {
    if (x % TRAMLINES < 2) return { biome: 'field', paint: STRAW, up: 1 };
    return { biome: 'field', paint: Math.floor(x / 2) % 2 ? GOLD : AMBER, up: 1 };
  }
  if (crop === 'stubble') return { biome: 'field', paint: Math.floor(x / 2) % 2 ? STRAW : EARTH };
  return crop ? { biome: 'field' } : null;
}

/** Whether a stud of the farm's grass is left to grow wild: a copse here and there. */
export function copse(seed: number, x: number, z: number) {
  // Not among the buildings and the cows.
  if (x < 1760 && z > 704 && z < 836) return false;
  return fbm(seed + 107, x, z, 30, 2) > 0.56;
}
