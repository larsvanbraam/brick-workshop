import { fbm } from '@brick-workshop/game/world/noise.ts';
import type { Biome } from '@brick-workshop/game/world/terrain.ts';
import { sketch, spot } from '../map/coast.ts';
import { FACES } from './faces.ts';

/**
 * The north of the mainland, where the city stops: Mount Brickmore, the Plastic Pines round its foot,
 * a lake, and a road that winds up to the summit.
 */

/** The ground at the mountain's foot, and how much higher its top is, in brick layers. */
const FOOT = 4;
const RISE = 56;
export const SUMMIT_LAYER = FOOT + RISE;
/** Brick layers in the tallest column there is. */
export const LAYERS = SUMMIT_LAYER + 6;

/** The mountain's middle and its reach, on the sketch. */
const PEAK = { x: 400, y: 275, rx: 225, ry: 165 } as const;
export const SUMMIT = spot(PEAK.x, PEAK.y);

/** The ground the mountain takes up, in world studs. */
export const MOUNTAIN = (() => {
  const [a, b] = [
    spot(PEAK.x - PEAK.rx, PEAK.y - PEAK.ry),
    spot(PEAK.x + PEAK.rx, PEAK.y + PEAK.ry),
  ];
  return {
    x0: Math.min(a.x, b.x),
    x1: Math.max(a.x, b.x),
    z0: Math.min(a.z, b.z),
    z1: Math.max(a.z, b.z),
  } as const;
})();

/** How far out on the mountain a spot is: 0 at the summit, 1 at its foot. */
function outward(x: number, z: number) {
  const at = sketch(x, z);
  return Math.hypot((at.x - PEAK.x) / PEAK.rx, (at.y - PEAK.y) / PEAK.ry);
}
const slope = (q: number) => (q >= 1 ? 0 : (1 - q * q) ** 2);
/** The mountain's smooth height at a spot, in layers: what the road follows. */
export const mountainLayer = (x: number, z: number) =>
  FOOT + Math.round(RISE * slope(outward(x, z)));

const onMountain = (degrees: number, q: number) => {
  const angle = (degrees * Math.PI) / 180;
  return spot(PEAK.x + Math.cos(angle) * q * PEAK.rx, PEAK.y + Math.sin(angle) * q * PEAK.ry);
};

type Point = readonly [x: number, z: number, layer: number];
const climb = (degrees: number, q: number): Point => {
  const { x, z } = onMountain(degrees, q);
  return [x, z, mountainLayer(x, z)];
};

/** Where the summit road leaves the road round the mountain. */
export const TRAILHEAD = spot(655, 200);

/** Up from the trailhead, twice round the mountain, to a loop round the summit. */
export const SUMMIT_ROAD: readonly Point[] = (() => {
  const points: Point[] = [[TRAILHEAD.x, TRAILHEAD.z, FOOT], climb(2, 0.97)];
  const [from, to] = [26, 746];
  const last = 0.16;
  for (let degrees = from; degrees < to;) {
    const q = 0.86 + ((last - 0.86) * (degrees - from)) / (to - from);
    points.push(climb(degrees, q));
    // About thirty studs to a stretch, however tight the turn.
    degrees += Math.max(14, Math.min(44, 7.5 / q));
  }
  const start = climb(to, last);
  // Level with the loop before it gets there, so the two meet without a step between them.
  const [x, z] = points.pop()!;
  points.push([x, z, start[2]]);
  points.push(start);
  for (let i = 1; i < 6; i++) points.push(climb(to + i * 60, last));
  points.push(start);
  return points;
})();

/** The road round the mountain's foot, from the bridge to where the swamp begins. */
export const FOREST_ROAD = [
  spot(640, 290), TRAILHEAD, spot(625, 110), spot(540, 70), spot(440, 100), spot(330, 105),
  spot(230, 115), spot(160, 160), spot(150, 250), spot(178, 335), spot(235, 410),
]; // prettier-ignore

/** Loch Click, between the mountain and the northern shore. */
export const LAKE = { ...spot(555, 135), rx: 44, rz: 31, level: 5 } as const;

/** Level ground for the cabins and the lookout: its middle, how far it reaches and its layer. */
export const CLEARINGS = {
  lake: { ...spot(598, 158), radius: 13, layer: 5 },
  west: { ...spot(196, 200), radius: 13, layer: 5 },
  south: { ...spot(330, 428), radius: 13, layer: 5 },
  summit: { ...SUMMIT, radius: 14, layer: SUMMIT_LAYER },
} as const;

const smoothstep = (edge0: number, edge1: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/** The ground of the wild north, before any road is cut through it. */
export function wildGround(
  seed: number,
  x: number,
  z: number,
  coast: number,
): { height: number; water: number; biome: Biome } {
  const share = slope(outward(x, z));
  // Hillocks in the woods, and ridges down the mountain's flanks, but none at its top or its foot.
  const roll = fbm(seed + 71, x, z, 46, 3) * 5 * smoothstep(14, 60, coast);
  const ridge = 1 - Math.abs(fbm(seed + 73, x, z, 58, 3) - 0.5) * 2;
  const flank = Math.sqrt(share) * (1 - share) * 4;
  let level = FOOT + Math.max(roll * (1 - share), 0) + RISE * share + (ridge - 0.72) * 13 * flank;
  // Crags: here and there the higher slopes go up in steps too tall to climb.
  const crag = fbm(seed + 79, x, z, 30, 2);
  if (level > 20 && level < 50 && crag > 0.54) level = Math.round(level / 5) * 5;
  let height = Math.max(FOOT, Math.round(level));
  let water = 0;

  const lake =
    Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) +
    (fbm(seed + 83, x, z, 11, 2) - 0.5) * 0.3;
  if (lake < 1) {
    height = lake < 0.6 ? LAKE.level - 3 : LAKE.level - 1;
    water = LAKE.level;
  } else if (lake < 1.5)
    height = Math.max(LAKE.level, Math.round(LAKE.level + (height - LAKE.level) * (lake - 1) * 2));

  for (const { x: cx, z: cz, radius, layer } of Object.values(CLEARINGS)) {
    const away = Math.hypot(x - cx, z - cz);
    if (away > radius + 12) continue;
    height = Math.round(layer + (height - layer) * smoothstep(radius, radius + 12, away));
    if (away < radius) water = 0;
  }

  // The mountain's faces stand on a ledge, against a cliff.
  if (z >= FACES.z0 && z < FACES.z1 && x >= FACES.x0 && x < FACES.back)
    height = x < FACES.x1 ? FACES.layer : Math.max(height, FACES.rim);

  if (water) return { height, water, biome: 'river' };
  const ragged = height + (fbm(seed + 89, x, z, 16, 2) - 0.5) * 9;
  if (ragged > 47) return { height, water, biome: 'snow' };
  if (ragged > 31) return { height, water, biome: 'rock' };
  const glade = fbm(seed + 97, x, z, 38, 2) > 0.6;
  return { height, water, biome: glade ? 'meadow' : 'forest' };
}
