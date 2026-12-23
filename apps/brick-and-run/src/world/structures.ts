import { getWorldBounds } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import { buildHouse, turnPieces } from '@brick-workshop/game/world/houses.ts';
import type { Piece } from '@brick-workshop/game/world/houses.ts';
import { hash2, random } from '@brick-workshop/game/world/noise.ts';
import type { Structure } from '@brick-workshop/game/world/terrain.ts';
import {
  blockHeight,
  buildBlock,
  buildContainers,
  buildKiln,
  buildLamp,
  buildPalm,
  buildSignal,
} from './buildings.ts';
import type { BlockPlan, Rooftop } from './buildings.ts';
import { brickamiColumn, inland } from './column.ts';
import { buildAirliner } from '@brick-workshop/vehicles/airliner-model';
import { JETTIES } from './boats.ts';
import { CASTLE, CORNER, GATE, KEEP_AT, MOAT } from './castle.ts';
import { drawnCoast, spot } from './coast.ts';
import { DEALER, FLAG, SHOWROOM, SHOWROOM_AT, buildFlag, buildShowroom } from './dealer.ts';
import {
  awning,
  bungalow,
  cabin,
  diner,
  lookout,
  pumps,
  stilts,
  townhouse,
  turret,
  villa,
} from './homes.ts';
import type { Coat, Design as Drawn } from './homes.ts';
import {
  balconyHotel,
  courtHotel,
  powerhouse,
  roundedHotel,
  sawtooth,
  silo,
  tanks,
} from './works.ts';
import {
  chopper,
  cones,
  crates,
  freighter,
  fuelPump,
  hut,
  jet,
  jetBridge,
  propPlane,
  shed,
  stairTruck,
  tanker,
  trailer,
  tug,
  windsock,
} from './hangar.ts';
import { AIRFIELD, STANDS, STAND_Z } from './airside.ts';
import { HOSPITAL, STATION, buildHospital, buildStation } from './civic.ts';
import { TOWERS } from './towers.ts';
import { ICONS, buildGlass, glassHeight } from './icons.ts';
import {
  BOWL,
  EDGE,
  ROOF,
  SECTION,
  TURRET,
  TURRET_TOP,
  banner,
  beacon,
  booth,
  corner,
  dugout,
  floods,
  portal,
  scoreboard,
  stand,
  turretTower,
} from './arena.ts';
import { SHIP, buildCrane, buildGoal, buildShip, buildTower } from './landmarks.ts';
import {
  AIRPORT,
  CITY_LAYER,
  ICON_SPOTS,
  PAVEMENT,
  ROADS,
  ROAD_WIDTH,
  HOSPITALS,
  HOUSE_YARDS,
  METRO_STOPS,
  STAIRS,
  SHOP_YARDS,
  STATIONS,
  SQUARES,
  STADIUM,
  VEHICLE_SPAWNS,
  districtOf,
  fanPlace,
} from './map.ts';
import type { District, Square } from './map.ts';
import { JOBS, LOST_BRICKS } from '../play/jobs.ts';
import { STORY } from '../play/story.ts';
import { STASH } from '../play/stash.ts';
import { TURFS, standsOf } from '../play/gangs.ts';
import { CLEARINGS } from './wild.ts';
import {
  fountain,
  gardenHouse,
  gatepost,
  hedge,
  jetty,
  manorHall,
  manorTower,
  manorWing,
  maze,
  net,
  parasol,
  yacht,
} from './manor.ts';
import {
  cornerTower,
  curtain,
  drawbridge,
  gatehouse,
  greatHall,
  keep,
  wallStairs,
  well,
} from './keep.ts';
import { ESTATE, estateGround } from './estate.ts';
import { FARM, MILL, cropAt } from './farm.ts';
import {
  bale,
  barn,
  farmSign,
  farmhouse,
  grainSilo,
  haycart,
  mill,
  rails,
  scarecrow,
  tractorShed,
} from './farmyard.ts';
import { metroEntrance, metroStructures, railBridge } from './metro.ts';
import { RAMPS, RAMP_SIZE, footprintOf, quartersOf, stuntRamp } from './ramps.ts';
import { nearestRoad } from './roads.ts';
import { POSTS } from './signals.ts';

/**
 * What stands in Brickami: buildings along both sides of every street, each district with its own
 * kind, containers on the docks' quays and lampposts on the pavements.
 */

interface Placed {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  color: number;
  block?: boolean;
  /** Plates up to its foot, off the city's level: a bridge's towers. */
  foot?: number;
  build: () => readonly Piece[];
}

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

const pick = <T>(next: () => number, list: readonly T[]): T =>
  list[Math.floor(next() * list.length)]!;

const overlaps = (a: Placed, b: Placed, gap: number) =>
  a.x < b.x + b.width + gap &&
  b.x < a.x + a.width + gap &&
  a.z < b.z + b.depth + gap &&
  b.z < a.z + a.depth + gap;

/** Where someone waits with a job, or something lies to be found: nothing is built on top of them. */
const KEPT_CLEAR = [...JOBS, ...STORY]
  .map((job): { x: number; z: number } => job.giver)
  .concat(
    LOST_BRICKS,
    STASH,
    TURFS.flatMap(standsOf),
    STORY.flatMap(({ steps }) => steps.filter(({ kind }) => kind === 'hold')),
  );

/** Placed footprints by cell, so a new one only checks those near it. */
class Lots {
  readonly all: Placed[] = [];
  private readonly cells = new Map<string, Placed[]>();

  private *cellsOf(lot: Placed, gap = 0) {
    for (let z = Math.floor((lot.z - gap) / 32); z <= (lot.z + lot.depth + gap) / 32; z++)
      for (let x = Math.floor((lot.x - gap) / 32); x <= (lot.x + lot.width + gap) / 32; x++)
        yield `${x},${z}`;
  }

  clear(lot: Placed, gap: number) {
    for (const { x, z } of KEPT_CLEAR)
      if (x > lot.x - 2 && x < lot.x + lot.width + 2 && z > lot.z - 2 && z < lot.z + lot.depth + 2)
        return false;
    for (const key of this.cellsOf(lot, gap))
      for (const other of this.cells.get(key) ?? []) if (overlaps(lot, other, gap)) return false;
    return true;
  }

  add(lot: Placed) {
    this.all.push(lot);
    for (const key of this.cellsOf(lot)) {
      const list = this.cells.get(key);
      if (list) list.push(lot);
      else this.cells.set(key, [lot]);
    }
  }
}

/** Whether a footprint stands on level city ground, off the roads, pavements and squares. */
function fits(seed: number, lot: Placed) {
  for (const square of SQUARES)
    if (
      lot.x < square.x1 + 2 &&
      square.x0 - 2 < lot.x + lot.width &&
      lot.z < square.z1 + 2 &&
      square.z0 - 2 < lot.z + lot.depth
    )
      return false;
  const [x0, z0, x1, z1] = [lot.x - 1, lot.z - 1, lot.x + lot.width, lot.z + lot.depth];
  // The roads first, round its edge: cheap, and what rules most spots out.
  const paved = (x: number, z: number) =>
    (nearestRoad(x, z)?.distance ?? Infinity) < ROAD_WIDTH / 2 + PAVEMENT;
  for (let x = x0; x <= x1; x++) if (paved(x, z0) || paved(x, z1)) return false;
  for (let z = z0; z <= z1; z++) if (paved(x0, z) || paved(x1, z)) return false;
  // The ground changes slowly: every other stud, and the far edges, tell.
  for (let z = z0; z <= z1; z = z === z1 ? z + 1 : Math.min(z + 2, z1))
    for (let x = x0; x <= x1; x = x === x1 ? x + 1 : Math.min(x + 2, x1)) {
      const column = brickamiColumn(seed, x, z);
      if (column.water || column.height !== CITY_LAYER || column.biome === 'beach') return false;
    }
  return true;
}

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
function streetFronts(seed: number, lots: Lots) {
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

/** The sea's surface, in brick layers. */
const SEA_LAYER = 3;
const CONTAINERS = [4, 1, 2, 14, 320, 272, 25, 71] as const;

/** Stacks of containers on the docks' open ground, in rows with lanes between. */
function containerYard(seed: number, lots: Lots) {
  // Blocks of five by three, with lanes for lorries between them.
  for (let row = 0, z = 1660; z < 2380; row++, z += row % 3 ? 15 : 26)
    for (let column = 0, x = 1030; x < 2030; column++, x += column % 5 ? 7 : 18) {
      if (districtOf(x + 3, z + 7) !== 'docks' || hash2(seed + 47, x, z) > 0.8) continue;
      const tall = 1 + Math.floor(hash2(seed + 48, x, z) * 3);
      const colors = Array.from(
        { length: tall },
        (_, i) => CONTAINERS[Math.floor(hash2(seed + 49 + i, x, z) * CONTAINERS.length)]!,
      );
      const lot: Placed = {
        id: `c${x}-${z}`,
        x,
        z,
        width: 6,
        depth: 14,
        height: tall * 13,
        color: colors.at(-1)!,
        build: () => buildContainers(colors),
      };
      const near = nearestRoad(x + 3, z + 7);
      if ((!near || near.distance > 20) && lots.clear(lot, 1) && fits(seed, lot)) lots.add(lot);
    }
}

/** One of the one-off builds, turned by quarters, its corner at (x, z). */
function landmark(
  id: string,
  { x, z }: { x: number; z: number },
  size: { width: number; depth: number; height: number },
  color: number,
  build: () => readonly Piece[],
  { quarters = 0, foot }: { quarters?: number; foot?: number } = {},
): Placed {
  const turned = quarters % 2 === 1;
  return {
    id,
    x: Math.round(x),
    z: Math.round(z),
    width: turned ? size.depth : size.width,
    depth: turned ? size.width : size.depth,
    height: size.height,
    color,
    ...(foot === undefined ? {} : { foot }),
    build: () => turnPieces(build(), quarters, size.width, size.depth),
  };
}

/** The near corner of something `width` wide whose left edge, on the map, is at a spot. */
const fromRight = ({ x, z }: { x: number; z: number }, width: number) => ({ x: x - width, z });

/** The Studium: the bowl round the pitch, what stands on its roof and what stands before its gates. */
function stadium(lots: Lots) {
  const { x, z, halfWidth, halfLength, margin } = STADIUM;
  const [w, l] = [halfWidth + margin, halfLength + margin];
  const ground = CITY_LAYER * 3;
  const count = { stand: 0, light: 0 };
  /**
   * Puts something on a side of the bowl: 0 south, 1 east, 2 north and 3 west, `along` it from its
   * middle and `out` from its front row, facing the street unless it is `turned` to the pitch.
   */
  const put = (
    { color, build, ...size }: Drawn,
    side: number,
    along: number,
    out: number,
    { up = 0, turned = false, light = false } = {},
  ) => {
    const { width, depth } = size;
    const at = [
      { x: x + along, z: z + l + out },
      { x: x + w + out, z: z - along - width },
      { x: x - along - width, z: z - l - out - depth },
      { x: x - w - out - depth, z: z + along },
    ][side]!;
    const kind = light ? 'light' : 'stand';
    lots.add(
      landmark(`${kind}${count[kind]++}`, at, size, color, build, {
        quarters: side + (turned ? 2 : 0),
        foot: ground + up,
      }),
    );
  };
  const [azure, orange, gold] = [
    { lower: 1, upper: 322, crown: 322 },
    { lower: 4, upper: 25, crown: 322 },
    { lower: 14, upper: 14, crown: 322 },
  ];
  for (const side of [0, 1, 2, 3]) {
    const end = side % 2 === 0;
    const seats = side === 3 || side === 2 ? azure : orange;
    // A gate in the middle of every side, and what is left either side of it.
    const rest = end ? 18 : SECTION;
    put(stand(gold, true), side, -18, 0);
    for (const along of [-18 - rest, 18]) {
      put(stand(seats, false, rest), side, along, 0);
      put(floods(), side, along + rest / 2 - 6, 3, { up: EDGE, light: true });
    }
    if (!end) continue;
    put(portal(322), side, -20, BOWL);
    put(scoreboard(), side, -17, 10, { up: ROOF, turned: true });
    for (const along of [-30, 24]) put(booth(322), side, along, BOWL + 3);
    [-52, -42, -32, -22, 16, 26, 36, 46].forEach((along, i) =>
      put(banner(i % 2 ? 25 : 322), side, along, BOWL + 11),
    );
    const goal = { width: 8, depth: 1, height: 15 };
    const line = side ? z - halfLength : z + halfLength - 1;
    lots.add(landmark(`goal${side}`, { x: x - 4, z: line }, goal, 15, buildGoal));
  }
  // The corners, clockwise from the south-east, each with its tower.
  [orange, orange, azure, azure].forEach((seats, quarters) => {
    const [east, south] = [quarters < 2, quarters === 0 || quarters === 3];
    const spot = (from: number, size: number) => ({
      x: east ? x + w + from : x - w - from - size,
      z: south ? z + l + from : z - l - from - size,
    });
    const add = (id: string, { color, build, ...size }: Drawn, from: number, up = 0) =>
      lots.add(
        landmark(id, spot(from, size.width), size, color, build, { quarters, foot: ground + up }),
      );
    add(`stand${count.stand++}`, corner(seats), 0);
    add(`stand${count.stand++}`, turretTower(322), TURRET.at);
    add(`light${count.light++}`, beacon(), TURRET.at, TURRET_TOP);
  });
  for (const along of [-21, 9]) put(dugout(along > 0 ? 25 : 322), 3, along, -4, { turned: true });
}

/** The airport: the terminal along its forecourt, the tower, hangars and planes on their stands. */
function airport(seed: number, lots: Lots) {
  const terminal: BlockPlan = {
    width: 24,
    depth: 14,
    storeys: 2,
    ground: 15,
    wall: 15,
    shade: 151,
    trim: 25,
    frame: 71,
    glass: 43,
    accent: 1,
    rooftop: 'vents',
  };
  const hall = { width: 24, depth: 14, height: blockHeight(2) + 4 };
  const front = spot(1257, 1511);
  for (let i = 0; i < 9; i++)
    lots.add(
      landmark(
        `terminal${i}`,
        { x: front.x + (i - 4.5) * 24, z: front.z },
        hall,
        15,
        () =>
          buildBlock({ ...terminal, rooftop: i === 4 ? 'sign' : 'vents' }, random(seed + 70 + i)),
        { quarters: 2 },
      ),
    );
  lots.add(
    landmark(
      'control',
      fromRight(spot(1345, 1512), 8),
      { width: 8, depth: 8, height: 77 },
      15,
      buildTower,
    ),
  );
  const hangar: BlockPlan = { ...terminal, wall: 71, ground: 72, bays: true, rooftop: 'none' };
  for (let i = 0; i < 3; i++)
    lots.add(
      landmark(
        `hangar${i}`,
        fromRight(spot(1086, 1536 + i * 26), 14),
        hall,
        71,
        () => buildBlock(hangar, random(seed + 80 + i)),
        { quarters: 3 },
      ),
    );
  // The outer two of the row stay at their stands; those between can be flown (see `map.ts`).
  let index = 0;
  const put = ({ color, build, ...size }: Drawn, x: number, z: number, quarters = 0) =>
    lots.add(landmark(`apron${index++}`, { x, z }, size, color, build, { quarters }));
  for (const [i, color] of [
    [0, 2],
    [4, 5],
  ] as const) {
    const x = STANDS[i]!;
    const size = { width: 28, depth: 31, height: 27 };
    lots.add(landmark(`airliner${i}`, { x, z: STAND_Z }, size, 15, () => buildAirliner(color)));
    // From the terminal to its door on one side, and steps up to it on the other.
    put(jetBridge(), x + 8, front.z + terminal.depth + 1);
    put(stairTruck(), x + 16, STAND_Z + 6, 3);
    for (const tip of [-1, 23]) put(cones(2), x + tip, STAND_Z + 33);
  }
  // The west side: helicopters, and what the better off fly in.
  const [left, , right] = AIRPORT.helipads;
  put(chopper(1, 15), left!.x0 + 3, left!.z0 + 1);
  put(chopper(4, 15), right!.x0 + 3, right!.z0 + 1);
  [272, 25, 322].forEach((stripe, i) => put(jet(stripe), 294 + i * 26, 1982));
  for (const [i, color, trim] of [
    [0, 4, 15],
    [1, 2, 14],
    [2, 15, 5],
    [3, 25, 1],
  ] as const)
    put(propPlane(color, trim), 288 + i * 22, 2016 + (i % 2) * 6);
  // The east side: freight.
  put(freighter(25), 638, 1990);
  put(crates([4, 1, 14, 2]), 640, 1956);
  put(crates([272, 25, 320]), 640, 1964);
  put(crates([5, 27, 15, 1]), 664, 1956);
  put(crates([14, 4]), 670, 1964);
  put(tanker(), 526, STAND_Z + 8);
  put(tanker(), 686, 2042, 1);
  put(tug(25), 627, 1958);
  put(trailer(2), 627, 1950);
  put(trailer(5), 632, 1950);
  for (const x of [330, 470, 640]) put(windsock(), x, 2168);
}

/** Snap Field: two sheds, somebody's hut, a pump and two planes with nowhere to be. */
function snapField(lots: Lots) {
  const { x0, x1, z0, z1 } = AIRFIELD;
  let index = 0;
  const put = ({ color, build, ...size }: Drawn, x: number, z: number, quarters = 0) =>
    lots.add(landmark(`airfield${index++}`, { x, z }, size, color, build, { quarters }));
  // Everything looks out at the runway.
  put(shed(320), x0 + 4, z1 - 19, 2);
  put(shed(2), x0 + 32, z1 - 19, 2);
  put(hut(), x0 + 62, z1 - 11, 2);
  put(fuelPump(), x0 + 80, z1 - 8, 2);
  put(propPlane(4, 15), x0 + 60, z0 + 6);
  put(propPlane(27, 14), x1 - 21, z0 + 6);
  put(crates([70, 2]), x0 + 88, z1 - 14);
  put(windsock(), x0 + 1, z0 + 6);
}

/** The harbour: a container ship alongside the quay, and a row of gantry cranes. */
function harbour(seed: number, lots: Lots) {
  const quay = spot(664, 1545);
  // The shore wanders: the first berth off it with water under all of the ship.
  for (let out = 6; out < 60; out += 2) {
    const [x, z] = [Math.round(quay.x - out - SHIP.width), Math.round(quay.z)];
    let afloat = true;
    for (let dz = -2; dz < SHIP.length + 2 && afloat; dz++)
      for (let dx = -2; dx < SHIP.width + 2 && afloat; dx += 3)
        afloat = brickamiColumn(seed, x + dx, z + dz).water > 0;
    if (!afloat) continue;
    const size = { width: SHIP.width, depth: SHIP.length, height: 53 };
    const build = () => buildShip(CONTAINERS);
    lots.add(landmark('ship', { x, z }, size, 320, build, { foot: SEA_LAYER * 3 }));
    break;
  }
  for (let i = 0; i < 4; i++)
    for (let back = 0; back < 40; back += 2) {
      const size = { width: 23, depth: 14, height: 53 };
      const corner = { x: quay.x + 14 + back - size.width, z: quay.z - 6 + i * 24 };
      const crane = landmark(`crane${i}`, corner, size, 14, buildCrane, { quarters: 2 });
      // Its legs stand on the quay; the boom may reach over the water.
      if (!fits(seed, { ...crane, x: crane.x + 13, width: 10 }) || !lots.clear(crane, 0)) continue;
      lots.add(crane);
      break;
    }
}

/** Whether something here would stand between a traffic light and whoever drives up to it. */
const hidesSignal = (x: number, z: number) =>
  POSTS.some(({ x: px, z: pz, approach: { dx, dz } }) => {
    const along = (x - px) * dx + (z - pz) * dz;
    const across = (x - px) * dz - (z - pz) * dx;
    return along > -2 && along < 14 && Math.abs(across) < 4;
  });

/** Traffic lights, before anything else is built: nothing may stand in front of them. */
function trafficLights(lots: Lots) {
  for (const { id, x, z } of POSTS)
    lots.add({
      id,
      x: x - 0.5,
      z: z - 0.5,
      width: 1,
      depth: 1,
      height: 27,
      color: 0,
      block: false,
      build: buildSignal,
    });
}

/**
 * The one-off buildings, each on the first free lot out from where the map wants it, facing its
 * street. They go in before the rows of ordinary ones, which close up round them.
 */
function icons(seed: number, lots: Lots) {
  for (const { id, size, color, build } of [...TOWERS, ...ICONS]) {
    const at = ICON_SPOTS[id];
    let placed = false;
    for (let out = 14; out < 90 && !placed; out += 2)
      for (let turn = 0; turn < 32 && !placed; turn++) {
        const angle = (turn / 32) * Math.PI * 2;
        const centre = { x: at.x + Math.cos(angle) * out, z: at.z + Math.sin(angle) * out };
        const road = nearestRoad(Math.floor(centre.x), Math.floor(centre.z));
        // Which way the street lies, by which way its distance falls: from further off in the middle
        // of a block, where the biggest go.
        const step = road ? 4 : 24;
        const nearer = (dx: number, dz: number) =>
          nearestRoad(Math.floor(centre.x + dx), Math.floor(centre.z + dz))?.distance ?? 99;
        const ways = [nearer(0, step), nearer(step, 0), nearer(0, -step), nearer(-step, 0)];
        if (Math.min(...ways) === 99) continue;
        const quarters = ways.indexOf(Math.min(...ways));
        const turned = quarters % 2 === 1;
        const [w, d] = turned ? [size.depth, size.width] : [size.width, size.depth];
        const lot = landmark(id, { x: centre.x - w / 2, z: centre.z - d / 2 }, size, color, build, {
          quarters,
        });
        if (!lots.clear(lot, 2) || !fits(seed, lot)) continue;
        lots.add(lot);
        placed = true;
      }
  }
}

/** Lampposts on the pavements, on alternate sides. */
function lamps(seed: number, lots: Lots) {
  let index = 0;
  for (const road of ROADS) {
    if (!road.street) continue;
    for (let leg = 0; leg + 1 < road.points.length; leg++) {
      const [ax, az] = road.points[leg]!;
      const [bx, bz] = road.points[leg + 1]!;
      const length = Math.hypot(bx - ax, bz - az);
      const [dx, dz] = [(bx - ax) / length, (bz - az) / length];
      for (let along = 10; along < length - 8; along += 17) {
        const side = index % 2 ? 1 : -1;
        const out = ROAD_WIDTH / 2 + 1.6;
        const x = Math.round(ax + dx * along - dz * side * out - 1);
        const z = Math.round(az + dz * along + dx * side * out - 1);
        const lamp: Placed = {
          id: `lamp${index}`,
          x,
          z,
          width: 2,
          depth: 2,
          height: 24,
          color: 0,
          block: false,
          build: buildLamp,
        };
        const paved = [0, 1].every((i) =>
          [0, 1].every((j) => {
            const column = brickamiColumn(seed, x + i, z + j);
            return column.biome === 'pavement' && column.height === CITY_LAYER;
          }),
        );
        const parked = VEHICLE_SPAWNS.some((spawn) => Math.hypot(spawn.x - x, spawn.z - z) < 9);
        if (paved && !parked && !hidesSignal(x + 1, z + 1) && lots.clear(lamp, 0)) lots.add(lamp);
        index++;
      }
    }
  }
}

/** Jetties to board a boat from. Nothing knocks these down: they are how one gets home. */
function moorings(lots: Lots) {
  JETTIES.forEach(({ x, z, length }, i) => {
    const { color, build, ...size } = jetty(length);
    lots.add(landmark(`mooring${i}`, { x, z }, size, color, build, { foot: SEA_LAYER * 3 }));
  });
}

/** Towers along the bridges, a pair every other piece, with a light on top. */
function bridgeTowers(lots: Lots) {
  let index = 0;
  for (const road of ROADS) {
    if (!road.bridge) continue;
    for (let i = 1; i + 1 < road.points.length; i++) {
      const [x, z, layer] = road.points[i]!;
      const [px, pz] = road.points[i - 1]!;
      const length = Math.hypot(x - px, z - pz);
      const out = ROAD_WIDTH / 2 + 1.6;
      for (const side of [1, -1]) {
        const courses = 8 + layer;
        lots.add({
          id: `tower${index++}`,
          x: Math.round(x - ((z - pz) / length) * out * side - 1),
          z: Math.round(z + ((x - px) / length) * out * side - 1),
          width: 2,
          depth: 2,
          foot: layer * 3,
          height: courses * 3 + 3,
          color: 322,
          block: false,
          build: () => [
            ...Array.from({ length: courses }, (_, course) => ({
              partId: '3003',
              color: course % 4 === 3 ? 15 : 322,
              x: 0,
              y: course * 3,
              z: 0,
              rotation: 0 as const,
            })),
            { partId: '3941', color: 46, x: 0, y: courses * 3, z: 0, rotation: 0 },
          ],
        });
      }
    }
  }
}

/** Palms: along the pavements of the sunny side, between the lampposts, and loose on the beaches. */
function palms(seed: number, lots: Lots) {
  let index = 0;
  const plant = (x: number, z: number, onBeach: boolean) => {
    const ground = brickamiColumn(seed, x + 2, z + 2);
    if (ground.water || ground.height !== CITY_LAYER) return;
    if (onBeach !== (ground.biome === 'beach')) return;
    const courses = 7 + Math.floor(hash2(seed + 61, x, z) * 4);
    const palm: Placed = {
      id: `palm${index++}`,
      x,
      z,
      width: 5,
      depth: 5,
      height: courses * 3 + 6,
      color: 2,
      block: false,
      build: () => buildPalm(courses),
    };
    // Leaves may hang over a pavement, not over the tarmac or into a wall.
    const road = nearestRoad(x + 2, z + 2);
    if (road && road.distance < ROAD_WIDTH / 2 + 2) return;
    if (VEHICLE_SPAWNS.some((spawn) => Math.hypot(spawn.x - x - 2, spawn.z - z - 2) < 9)) return;
    if (estateGround(x + 2, z + 2)) return;
    if (!hidesSignal(x + 2.5, z + 2.5) && lots.clear(palm, 0)) lots.add(palm);
  };
  for (const road of ROADS) {
    if (!road.street) continue;
    for (let leg = 0; leg + 1 < road.points.length; leg++) {
      const [ax, az] = road.points[leg]!;
      const [bx, bz] = road.points[leg + 1]!;
      const length = Math.hypot(bx - ax, bz - az);
      const [dx, dz] = [(bx - ax) / length, (bz - az) / length];
      for (let along = 8; along < length - 6; along += 16)
        for (const side of [1, -1]) {
          const x = ax + dx * along;
          const z = az + dz * along;
          const district = districtOf(x, z);
          const share =
            district === 'farm'
              ? 0
              : district === 'deco' || district === 'estate'
                ? 0.85
                : district === 'suburb'
                  ? 0.35
                  : 0.15;
          if (hash2(seed + 63, Math.round(x), Math.round(z) + side) > share) continue;
          const out = ROAD_WIDTH / 2 + 3;
          plant(
            Math.round(x - dz * side * out - 2.5),
            Math.round(z + dx * side * out - 2.5),
            false,
          );
        }
    }
  }
  for (let z = 40; z < 2400; z += 17)
    for (let x = 100; x < 2040; x += 17)
      if (hash2(seed + 65, x, z) < 0.3)
        plant(
          x + Math.floor(hash2(seed + 66, x, z) * 9),
          z + Math.floor(hash2(seed + 67, x, z) * 9),
          true,
        );
}

/** What little is built in the woods: cabins in their clearings, and a lookout on the summit. */
function backwoods(lots: Lots) {
  Object.entries(CLEARINGS).forEach(([name, { x, z, layer }], i) => {
    const { color, build, ...size } = name === 'summit' ? lookout() : cabin();
    const at = { x: x - size.width / 2, z: z - size.depth / 2 };
    lots.add(landmark(`wild${i}`, at, size, color, build, { foot: layer * 3 }));
  });
}

/** Loop Key: Bricksby Manor, facing the road, and everything in its grounds. */
function estate(seed: number, lots: Lots) {
  const { middle, court, house, pool, court2, walk } = ESTATE;
  let index = 0;
  const put = (
    { color, build, ...size }: Drawn,
    x: number,
    z: number,
    options: { quarters?: number; foot?: number } = {},
  ) => lots.add(landmark(`estate${index++}`, { x, z }, size, color, build, options));
  const mirrored = (drawn: Drawn, out: number, z: number, quarters = 0) => {
    const width = quarters % 2 ? drawn.depth : drawn.width;
    put(drawn, middle - out - width, z, { quarters });
    put(drawn, middle + out, z, { quarters });
  };
  // Turned to face the road, so the backs line up along the terrace.
  put(manorHall(), middle - 14, house.z1 - 24, { quarters: 2 });
  mirrored(manorWing(), 14, house.z1 - 16, 2);
  mirrored(manorTower(), 38, house.z1 - 20, 2);
  put(fountain(), court.x - 7, court.z - 7);
  mirrored(gatepost(), 8, 1408);
  mirrored(hedge(24), 13, 1409);
  mirrored(hedge(24), 38, 1409);
  for (const z of [pool.z0 - 1, pool.z0 + 11]) mirrored(parasol(), 26, z);
  put(maze(ESTATE.maze.size), ESTATE.maze.x, ESTATE.maze.z);
  put(net(), (court2.x0 + court2.x1) / 2 - 9, Math.floor((court2.z0 + court2.z1) / 2));
  put(gardenHouse(), 1086, 1300);
  const palm = (x: number, z: number, courses: number) =>
    lots.add({
      id: `palm${9000 + index++}`,
      x,
      z,
      width: 5,
      depth: 5,
      height: courses * 3 + 6,
      color: 2,
      block: false,
      build: () => buildPalm(courses),
    });
  for (const side of [-1, 1]) {
    for (const [out, z] of [
      [13, 1414],
      [28, 1420],
      [32, 1448],
      [50, 1500],
      [50, 1528],
    ] as const)
      palm(middle + side * out - 2, z, 8 + (z % 3));
  }
  // The jetty starts where the beach ends, and the yacht lies across its end.
  const { z0 } = walk;
  const land = (x: number) =>
    [0, 5].every((dz) => brickamiColumn(seed, x, z0 + dz).height >= CITY_LAYER);
  let shore = 900;
  while (!land(shore) && shore < 1000) shore++;
  const length = 42;
  const foot = SEA_LAYER * 3;
  put(jetty(length), shore - length, z0, { foot });
  put(yacht(), shore - length - 13, z0 - 24, { foot });
}

/** Rows of what does not grow tall, by colour, on a square of the farm's fields. */
function cropRows(seed: number, x0: number, z0: number, size: number, taken: readonly Placed[]) {
  const pieces: Piece[] = [];
  const grows = (x: number, z: number) => {
    for (const lot of taken)
      if (x >= lot.x && x < lot.x + lot.width && z >= lot.z && z < lot.z + lot.depth) return null;
    if (districtOf(x, z) !== 'farm') return null;
    const off = (nearestRoad(x, z)?.distance ?? Infinity) - ROAD_WIDTH / 2;
    const crop = cropAt(x, z, off, inland(seed, x, z));
    return crop === 'tulips' || crop === 'cabbages' ? crop : null;
  };
  for (let x = 0; x < size; x += 4)
    for (let z = 0; z < size; z += 4) {
      const [wx, wz] = [x0 + x, z0 + z];
      const crop = grows(wx, wz);
      const whole = [0, 1, 2, 3].every((dz) =>
        [0, 1].every((dx) => grows(wx + dx, wz + dz) === crop),
      );
      if (!crop || !whole) continue;
      const colors = crop === 'tulips' ? TULIPS : CABBAGES;
      const color = colors[Math.floor(wx / 4) % colors.length]!;
      const last = pieces.at(-1);
      // Two in a row make one longer plate.
      if (last && last.x === x && last.z === z - 4 && last.partId === '3020') last.partId = '3034';
      else pieces.push({ partId: '3020', color, x, y: 0, z, rotation: 0 });
    }
  return pieces;
}
const TULIPS = [4, 4, 14, 14, 5, 5, 15, 25, 25] as const;
const CABBAGES = [2, 10, 2, 288] as const;

/** The Stud Farm: its yard, its fences, the mill on its hill and what stands in the fields. */
function farm(seed: number, lots: Lots) {
  let index = 0;
  const put = (
    { color, build, ...size }: Drawn,
    x: number,
    z: number,
    options: { quarters?: number; foot?: number; id?: string } = {},
  ) => {
    const lot = landmark(options.id ?? `farm${index++}`, { x, z }, size, color, build, options);
    lots.add(lot);
    return lot;
  };
  // The barn's doors look at the road, and through it at the pond.
  put(barn(), 1686, 727, { quarters: 1 });
  put(grainSilo(10, 22), 1700, 714);
  put(grainSilo(8, 15), 1689, 716);
  put(farmhouse(), 1722, 760, { quarters: 2 });
  put(tractorShed(), 1722, 713);
  put(farmSign(), 1750, 719, { quarters: 1 });
  put(haycart(), 1708, 757, { quarters: 1 });
  put(mill(), MILL.x - 7, MILL.z - 7, {
    quarters: 2,
    foot: (CITY_LAYER + MILL.rise) * 3,
    id: 'mill0',
  });
  for (const [x, z] of [
    [1724, 660],
    [1738, 664],
    [1754, 670],
    [1727, 676],
    [1722, 692],
    [1745, 697],
  ] as const)
    // prettier-ignore
    put(bale(), x, z);
  const inFields = [
    put(scarecrow(), 1804, 676, { quarters: 1 }),
    put(scarecrow(), 1822, 912, { quarters: 1 }),
    put(scarecrow(), 1826, 1050, { quarters: 3 }),
  ];
  /** A fence round a pasture in eights, but for a gate standing open, on one of its sides. */
  const fence = (
    { x0, z0, x1, z1 }: { x0: number; z0: number; x1: number; z1: number },
    gate: { side: 'north' | 'west'; at: number },
  ) => {
    const side = (x: number, z: number, length: number, along: 'x' | 'z', gap?: number) => {
      const spans = gap === undefined ? [[0, length]] : [[0, gap], [gap + 8, length]]; // prettier-ignore
      for (const [start, end] of spans as [number, number][])
        for (let from = start; from < end; from += 24) {
          const drawn = rails(Math.min(24, end - from));
          if (along === 'x') put(drawn, x + from, z);
          else put(drawn, x, z + from, { quarters: 1 });
        }
    };
    side(x0, z0 - 1, x1 - x0, 'x', gate.side === 'north' ? gate.at : undefined);
    side(x0, z1, x1 - x0, 'x');
    side(x0, z0, z1 - z0, 'z');
    side(x1 - 1, z0, z1 - z0, 'z', gate.side === 'west' ? gate.at : undefined);
  };
  fence(FARM.cows, { side: 'north', at: 32 });
  fence(FARM.sheep, { side: 'west', at: 16 });
  // Lampposts, for coming home by.
  for (const [i, [x, z]] of (
    [
      [1752, 734],
      [1720, 757],
      [1745, 727],
    ] as const
  ).entries())
    // prettier-ignore
    lots.add({
      id: `lamp${9000 + i}`,
      x,
      z,
      width: 2,
      depth: 2,
      height: 24,
      color: 0,
      block: false,
      build: buildLamp,
    });
  const size = 24;
  for (let z = 648; z < 1116; z += size)
    for (let x = 1760; x < 1900; x += size) {
      const pieces = cropRows(seed, x, z, size, inFields);
      if (!pieces.length) continue;
      lots.add({
        id: `farm${index++}`,
        x,
        z,
        width: size,
        depth: size,
        height: 1,
        color: pieces[0]!.color,
        block: false,
        build: () => pieces,
      });
    }
}

/** The stations and the hospitals, each at the back of its square with its front to the forecourt. */
function civic(lots: Lots) {
  STATIONS.forEach((yard, i) =>
    lots.add(landmark(`hq${i}`, { x: yard.x0 + 2, z: yard.z0 + 1 }, STATION, 25, buildStation)),
  );
  HOSPITALS.forEach((yard, i) =>
    lots.add(
      landmark(`hospital${i}`, { x: yard.x0 + 2, z: yard.z0 + 1 }, HOSPITAL, 15, buildHospital),
    ),
  );
  const put = (id: string, yard: Square, { color, build, ...size }: Drawn) =>
    lots.add(landmark(id, { x: yard.x0 + 2, z: yard.z0 + 1 }, size, color, build));
  const armory: Coat = { wall: 72, second: 0, trim: 0, roof: 0, accent: 25 };
  SHOP_YARDS.forEach((yard, i) => put(`shop${i}`, yard, awning(armory, 14)));
  const homes = [
    bungalow({ wall: 84, second: 70, trim: 15, roof: 70, accent: 2 }),
    townhouse({ wall: 320, second: 72, trim: 19, roof: 72, accent: 4 }, 3),
    villa({ wall: 15, second: 323, trim: 71, roof: 71, accent: 29 }),
  ];
  METRO_STOPS.forEach(({ square, color }, i) => {
    const { color: seen, build, ...size } = metroEntrance(color);
    const at = { x: square.x0 + 4, z: square.z0 + STAIRS.front - STAIRS.deep - 2 };
    lots.add(landmark(`metro${i}`, at, size, seen, build));
  });
  HOUSE_YARDS.forEach((yard, i) => put(`home${i}`, yard, homes[i]!));
}

/** Castle Clutchalot: its walls and towers, the gate to the north, and what stands in the courtyard. */
function castle(lots: Lots) {
  const { x0, z0, size, layer } = CASTLE;
  let index = 0;
  /** At studs in from the outside of the walls' north corner. */
  const put = (
    { color, build, ...lot }: Drawn,
    x: number,
    z: number,
    quarters = 0,
    foot: number = layer,
  ) =>
    lots.add(
      landmark(`castle${index++}`, { x: x0 + x, z: z0 + z }, lot, color, build, {
        quarters,
        foot: foot * 3,
      }),
    );
  const [near, far] = [-CORNER.out, size + CORNER.out - CORNER.size];
  put(cornerTower(), near, near);
  put(cornerTower(), near, far, 1);
  put(cornerTower(), far, far, 2);
  put(cornerTower(), far, near, 3);
  const from = near + CORNER.size;
  const between = far - from;
  put(curtain(between), from, size - 4);
  put(curtain(between), size - 4, from, 1);
  put(curtain(between), 0, from, 3);
  const gate = (size - GATE.width) / 2;
  for (const x of [from, gate + GATE.width]) put(curtain(gate - from), x, 0, 2);
  put(gatehouse(), gate, -GATE.out, 2);
  put(drawbridge(), size / 2 - 5, -MOAT.width, 0, MOAT.bed);
  put(wallStairs(), size - 7, 14, 1);
  put(greatHall(), 5, 14, 1);
  put(keep(), KEEP_AT.x, KEEP_AT.z, 2);
  put(well(), 37, 17);
}

/** Vroom & Board: the showroom at the back of its lot, and two flags by the way in. */
function dealer(lots: Lots) {
  lots.add(landmark('showroom0', SHOWROOM_AT, SHOWROOM, 15, buildShowroom, { quarters: 2 }));
  [4, 272].forEach((color, i) => {
    const at = { x: DEALER.x0 + (i ? 32 : 14), z: DEALER.z0 + 1 };
    lots.add(landmark(`flag${i}`, at, FLAG, color, () => buildFlag(color)));
  });
}

const cache = new Map<number, readonly Structure[]>();

/** Every structure in the city, worked out once per seed. */
export function brickamiStructures(seed: number): readonly Structure[] {
  const known = cache.get(seed);
  if (known) return known;
  const lots = new Lots();
  civic(lots);
  dealer(lots);
  backwoods(lots);
  castle(lots);
  estate(seed, lots);
  moorings(lots);
  farm(seed, lots);
  // The metro's bridge: nothing else is built under it, or where it goes in.
  const bridge = railBridge((x, z) => {
    const { height, water } = brickamiColumn(seed, x, z);
    return Math.max(height, water) * 3;
  });
  for (const { id, bounds } of bridge)
    lots.add({
      id,
      x: bounds.x0,
      z: bounds.z0,
      width: bounds.x1 - bounds.x0,
      depth: bounds.z1 - bounds.z0,
      height: 0,
      color: 0,
      build: () => [],
    });
  trafficLights(lots);
  stadium(lots);
  airport(seed, lots);
  snapField(lots);
  icons(seed, lots);
  streetFronts(seed, lots);
  harbour(seed, lots);
  containerYard(seed, lots);
  lamps(seed, lots);
  palms(seed, lots);
  bridgeTowers(lots);
  // Where nothing else came to stand.
  for (const ramp of RAMPS)
    lots.add(
      landmark(ramp.id, footprintOf(ramp), RAMP_SIZE, 14, stuntRamp, {
        quarters: quartersOf(ramp),
      }),
    );
  const reserved = new Set(bridge.map(({ id }) => id));
  const built = lots.all.filter(({ id }) => !reserved.has(id));
  const structures = built.map((lot): Structure => {
    const foot = lot.foot ?? CITY_LAYER * 3;
    let pieces: Brick[] | null = null;
    return {
      id: lot.id,
      anchor: { x: lot.x, z: lot.z },
      bounds: {
        x0: lot.x,
        z0: lot.z,
        x1: lot.x + lot.width,
        z1: lot.z + lot.depth,
        bottom: foot,
        top: foot + lot.height,
      },
      color: lot.color,
      ...(lot.block === false ? { block: false } : {}),
      pieces: () =>
        (pieces ??= lot.build().map((piece, index) => ({
          ...piece,
          id: `${lot.id}-${index}`,
          x: piece.x + lot.x,
          y: piece.y + foot,
          z: piece.z + lot.z,
        }))),
    };
  });
  structures.push(...metroStructures(), ...bridge);
  cache.set(seed, structures);
  return structures;
}

const grids = new Map<number, Map<string, Structure[]>>();
const GRID = 64;

export function brickamiStructuresIn(
  seed: number,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
): readonly Structure[] {
  let grid = grids.get(seed);
  if (!grid) {
    grid = new Map();
    for (const structure of brickamiStructures(seed)) {
      const { bounds } = structure;
      for (let z = Math.floor(bounds.z0 / GRID); z <= Math.floor((bounds.z1 - 1) / GRID); z++)
        for (let x = Math.floor(bounds.x0 / GRID); x <= Math.floor((bounds.x1 - 1) / GRID); x++) {
          const key = `${x},${z}`;
          const list = grid.get(key);
          if (list) list.push(structure);
          else grid.set(key, [structure]);
        }
    }
    grids.set(seed, grid);
  }
  const found = new Set<Structure>();
  for (let z = Math.floor(z0 / GRID); z <= Math.floor((z1 - 1) / GRID); z++)
    for (let x = Math.floor(x0 / GRID); x <= Math.floor((x1 - 1) / GRID); x++)
      for (const structure of grid.get(`${x},${z}`) ?? []) {
        const { bounds } = structure;
        if (bounds.x0 < x1 && bounds.x1 > x0 && bounds.z0 < z1 && bounds.z1 > z0)
          found.add(structure);
      }
  return [...found];
}

/** How tall the tallest piece of a structure stands, in plates. */
export const structureTop = (structure: Structure) =>
  Math.max(...structure.pieces().map((piece) => getWorldBounds(piece).maxY));
