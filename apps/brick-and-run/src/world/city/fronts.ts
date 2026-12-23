import { buildHouse, turnPieces } from '@brick-workshop/game/world/houses.ts';
import { hash2, random } from '@brick-workshop/game/world/noise.ts';
import { blockHeight, buildBlock, buildKiln } from '../builds/buildings.ts';
import type { BlockPlan, Rooftop } from '../builds/buildings.ts';
import { drawnCoast } from '../map/coast.ts';
import {
  awning,
  bungalow,
  diner,
  pumps,
  stilts,
  townhouse,
  turret,
  villa,
} from '../builds/homes.ts';
import type { Coat, Design as Drawn } from '../builds/homes.ts';
import { buildGlass, glassHeight } from '../builds/icons.ts';
import { pick, Lots, fits } from './lots.ts';
import type { Placed } from './lots.ts';
import { PAVEMENT, ROADS, ROAD_WIDTH, districtOf, fanPlace } from '../map/map.ts';
import type { District } from '../map/map.ts';
import {
  balconyHotel,
  courtHotel,
  powerhouse,
  roundedHotel,
  sawtooth,
  silo,
  tanks,
} from '../builds/works.ts';

/** Buildings along both sides of every street, each district with its own kind. */

/** Each district's wall colours: ground floor, walls, their shade and the trim. */
const WALLS: Partial<Record<District, readonly (readonly [number, number, number, number])[]>> = {
  heights: [
    [72, 19, 28, 15],
    [272, 15, 151, 71],
    [308, 379, 15, 15],
    [71, 378, 15, 19],
    [0, 335, 19, 15],
    [72, 71, 151, 14],
  ],
  clutchworks: [
    [72, 320, 70, 19],
    [308, 70, 308, 19],
    [72, 84, 70, 15],
  ],
  docks: [
    [72, 71, 151, 14],
    [72, 379, 71, 15],
    [308, 320, 70, 71],
  ],
  shops: [
    [15, 226, 15, 4],
    [15, 13, 15, 5],
    [0, 15, 151, 25],
    [15, 323, 15, 1],
    [72, 14, 226, 0],
    [15, 27, 15, 2],
  ],
  // Deco pastels, each with a white trim.
  deco: [
    [15, 13, 15, 15],
    [15, 323, 15, 15],
    [15, 226, 15, 15],
    [323, 15, 13, 13],
    [15, 29, 13, 15],
    [15, 31, 15, 15],
    [226, 15, 226, 322],
  ],
  suburb: [
    [15, 19, 28, 71],
    [19, 28, 15, 15],
    [378, 15, 151, 15],
    [84, 19, 28, 15],
    [379, 15, 151, 15],
    [15, 335, 15, 15],
  ],
};

const ROOFS: readonly (readonly [number, number])[] = [
  [320, 4],
  [72, 71],
  [70, 308],
  [378, 330],
  [272, 72],
];

const ACCENTS = [4, 1, 25, 5, 2, 27] as const;

const ROOFTOPS: readonly Rooftop[] = ['tank', 'vents', 'sign', 'garden', 'none'];

/** Offices stand tallest round the marina and step down toward the suburbs. */
function officeStoreys({ x, z }: { x: number; z: number }, next: () => number) {
  const { radius } = fanPlace(x, z);
  const tallest = radius < 200 ? 9 : radius < 300 ? 6 : 4;
  return tallest - Math.floor(next() * 3);
}

/** Whether a spot is a short walk from the sea. */
const nearWater = ({ x, z }: { x: number; z: number }) => drawnCoast(x, z) < 70;

/** Studs left between neighbours: shops share walls, houses have side gardens. */
const GAPS: Partial<Record<District, number>> = { shops: 0, suburb: 5, heights: 3 };

/** The building a district puts on a lot, before it is turned to its street. */
function design(district: District, next: () => number, centre: { x: number; z: number }) {
  const palettes = WALLS[district];
  if (!palettes) return null;
  const [ground, wall, shade, trim] = pick(next, palettes);
  const block = (plan: Partial<BlockPlan> & Pick<BlockPlan, 'width' | 'depth' | 'storeys'>) => {
    const full: BlockPlan = {
      ground,
      wall,
      shade,
      trim,
      frame: wall === 15 || wall === 19 ? 72 : 15,
      glass: district === 'heights' ? 43 : 47,
      accent: pick(next, ACCENTS),
      rooftop: pick(next, ROOFTOPS),
      ...plan,
    };
    return {
      width: full.width,
      depth: full.depth,
      height: blockHeight(full.storeys) + 4,
      color: wall,
      build: (dice: () => number) => buildBlock(full, dice),
    };
  };
  /** One of the drawn homes and shops, in the district's colours. */
  const drawn = (kind: (coat: Coat) => Drawn) => {
    const [roof] = pick(next, ROOFS);
    return kind({
      wall,
      second: next() < 0.5 ? shade : ground,
      trim: trim === wall ? 71 : trim,
      roof,
      accent: pick(next, ACCENTS),
    });
  };
  if (district === 'heights' && next() < 0.38) {
    // Glass among the brick, and taller than it.
    const plan = {
      width: pick(next, [12, 14, 16]),
      depth: pick(next, [10, 12, 14]),
      storeys: Math.round(officeStoreys(centre, next) * 1.6) + 1,
      frame: pick(next, [72, 15, 0, 272, 71] as const),
      glass: pick(next, [43, 43, 41, 33] as const),
    };
    return {
      width: plan.width,
      depth: plan.depth,
      height: glassHeight(plan),
      color: plan.frame === 15 ? 43 : plan.frame,
      build: () => buildGlass(plan),
    };
  }
  if (district === 'heights')
    return block({
      width: pick(next, [10, 12, 14]),
      depth: pick(next, [8, 10, 12]),
      storeys: officeStoreys(centre, next),
    });
  // Shoulder to shoulder, of all sorts, now and then with a petrol station between them.
  if (district === 'shops') {
    const kind = next();
    if (kind < 0.34) return drawn((coat) => awning(coat, pick(next, [12, 14, 16])));
    if (kind < 0.5)
      return drawn((coat) => diner(coat, pick(next, ['cup', 'cake', 'stack'] as const)));
    if (kind < 0.62) return drawn(turret);
    if (kind < 0.67) return drawn(pumps);
    return block({
      width: pick(next, [10, 12, 14]),
      depth: 10,
      storeys: next() < 0.7 ? 1 : 2,
      rooftop: next() < 0.75 ? 'sign' : 'vents',
    });
  }
  if (district === 'deco') {
    const kind = next();
    if (kind < 0.24) return drawn((coat) => balconyHotel(coat, pick(next, [3, 4, 5, 6])));
    if (kind < 0.46) return drawn((coat) => roundedHotel(coat, pick(next, [2, 3, 3, 4])));
    if (kind < 0.62) return drawn(courtHotel);
    return block({
      width: pick(next, [12, 14, 16]),
      depth: pick(next, [8, 10, 12]),
      storeys: pick(next, [2, 3, 3, 4]),
      frame: 15,
      accent: pick(next, [29, 322, 25, 5] as const),
      rooftop: pick(next, ['fin', 'fin', 'garden', 'none'] as const),
    });
  }
  if (district === 'clutchworks') {
    const kind = next();
    if (kind < 0.2) return drawn((coat) => sawtooth(coat, pick(next, [3, 4])));
    if (kind < 0.32) return drawn(tanks);
    if (kind < 0.42) return drawn(powerhouse);
    if (kind < 0.54) return drawn(silo);
  }
  if (district === 'docks' || (district === 'clutchworks' && next() < 0.45))
    return block({
      width: pick(next, [16, 18, 24]),
      depth: pick(next, [12, 14]),
      storeys: district === 'docks' ? 1 : 2,
      bays: true,
      rooftop: pick(next, ['vents', 'sign', 'none'] as const),
    });
  if (district === 'clutchworks') {
    if (next() < 0.3) {
      const courses = 14 + Math.floor(next() * 8);
      return {
        width: 4,
        depth: 4,
        height: courses * 3 + 1,
        color: 320,
        build: () => buildKiln(courses),
      };
    }
    return block({
      width: pick(next, [10, 12]),
      depth: 10,
      storeys: pick(next, [2, 3, 4]),
      rooftop: pick(next, ['tank', 'vents', 'garden'] as const),
    });
  }
  // Mostly homes, with a shop on the odd corner.
  if (next() < 0.09) {
    const kind = next();
    if (kind < 0.3) return drawn((coat) => awning(coat, 12));
    if (kind < 0.5)
      return drawn((coat) => diner(coat, pick(next, ['cup', 'cake', 'stack'] as const)));
    if (kind < 0.65) return drawn(turret);
    if (kind < 0.8) return drawn(pumps);
    return block({
      width: pick(next, [10, 12]),
      depth: 8,
      storeys: pick(next, [1, 2, 2]),
      rooftop: pick(next, ['sign', 'garden', 'vents'] as const),
    });
  }
  // By the swamp and the sea they stand on legs; everywhere else it is every taste at once.
  const home = next();
  const wet = nearWater(centre);
  if (home < (wet ? 0.4 : 0.06)) return drawn(stilts);
  if (home < 0.55) {
    const taste = next();
    if (taste < 0.36) return drawn(bungalow);
    if (taste < 0.66) return drawn(villa);
    return drawn((coat) => townhouse(coat, next() < 0.4 ? 3 : 2));
  }
  const [roof, roofLight] = pick(next, ROOFS);
  const plan = {
    width: pick(next, [8, 10, 10, 12]),
    depth: pick(next, [6, 8]),
    storeys: next() < 0.55 ? (2 as const) : (1 as const),
    wall,
    wallShade: shade,
    upper: next() < 0.5 ? wall : 15,
    trim,
    roof,
    roofLight,
    frame: wall === 15 ? 72 : 15,
  };
  return {
    width: plan.width,
    depth: plan.depth,
    height: plan.storeys * 22 + (plan.depth / 2 + 1) * 3,
    color: roof,
    build: (dice: () => number) => buildHouse(plan, dice),
  };
}

type Design = NonNullable<ReturnType<typeof design>>;

/** A design standing on the map, its front turned by quarters to face its street. */
function place(
  id: string,
  seed: number,
  index: number,
  plan: Design,
  quarters: number,
  centre: { x: number; z: number },
): Placed {
  const turned = quarters % 2 === 1;
  const [width, depth] = turned ? [plan.depth, plan.width] : [plan.width, plan.depth];
  return {
    id,
    x: Math.round(centre.x - width / 2),
    z: Math.round(centre.z - depth / 2),
    width,
    depth,
    height: plan.height,
    color: plan.color,
    build: () =>
      turnPieces(
        plan.build(random(Math.floor(hash2(seed + 41, index, 5) * 1e9))),
        quarters,
        plan.width,
        plan.depth,
      ),
  };
}

/**
 * Buildings along both sides of the streets. Streets run at every angle and bricks do not, so each
 * building squares up to whichever compass direction is nearest its street, and stands as close to
 * the pavement as its corners allow.
 */
export function streetFronts(seed: number, lots: Lots) {
  let index = 0;
  for (const road of ROADS) {
    if (!road.street) continue;
    for (let leg = 0; leg + 1 < road.points.length; leg++) {
      const [ax, az] = road.points[leg]!;
      const [bx, bz] = road.points[leg + 1]!;
      const length = Math.hypot(bx - ax, bz - az);
      const [dx, dz] = [(bx - ax) / length, (bz - az) / length];
      for (const side of [1, -1]) {
        // Away from the road.
        const [nx, nz] = [-dz * side, dx * side];
        // The front, +z before turning, faces back at the road.
        const quarters = Math.abs(nx) > Math.abs(nz) ? (nx > 0 ? 3 : 1) : nz > 0 ? 2 : 0;
        for (let along = 6; along < length - 4;) {
          const [px, pz] = [ax + dx * along, az + dz * along];
          const next = random(
            Math.floor(hash2(seed + 43, Math.round(px), Math.round(pz) * 2 + side) * 1e9),
          );
          const centre = { x: px + nx * 18, z: pz + nz * 18 };
          const district = districtOf(centre.x, centre.z);
          const gap = GAPS[district] ?? 2;
          const plan = design(district, next, centre);
          let step = 4;
          if (plan) {
            const start = ROAD_WIDTH / 2 + PAVEMENT + 1 + plan.depth / 2;
            for (let out = start; out < start + 9; out += 1.5) {
              const lot = place(`b${index}`, seed, index, plan, quarters, {
                x: px + nx * out,
                z: pz + nz * out,
              });
              if (!lots.clear(lot, gap) || !fits(seed, lot)) continue;
              lots.add(lot);
              index++;
              step = plan.width + gap;
              break;
            }
          }
          along += step;
        }
      }
    }
  }
}
