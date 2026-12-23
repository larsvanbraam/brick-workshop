import { fbm } from '@brick-workshop/game/world/noise.ts';
import type { Biome, Column } from '@brick-workshop/game/world/terrain.ts';
import { archUnder } from '../roads/arches.ts';
import { drawnCoast } from './coast.ts';
import {
  AIRPORT,
  CITY_LAYER,
  HARBOUR,
  HELIPAD,
  HUB,
  METRO_STOPS,
  PAVEMENT,
  ROAD_WIDTH,
  SQUARES,
  STAIRS,
  STADIUM,
  byTheBeach,
  districtOf,
} from './map.ts';
import type { Square } from './map.ts';
import { castleGround } from '../places/castle.ts';
import { AIRFIELD, ROUNDS, STANDS, offAirfield } from '../places/airside.ts';
import { onRun } from '../roads/ramps.ts';
import { wildGround } from '../places/wild.ts';
import { nearestRoad } from '../roads/roads.ts';
import { estateGround } from '../places/estate.ts';
import { copse, farmGround } from '../places/farm.ts';
import { cutting, isUnder, underGround } from '../metro/under.ts';
import { signalPaint } from '../roads/signals.ts';

/** Brickami's ground, column by column, from the drawn map. */

const SEA = 3;
const VERGE = 8;

const smoothstep = (edge0: number, edge1: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

const inside = (box: Square, x: number, z: number) =>
  x >= box.x0 && x < box.x1 && z >= box.z0 && z < box.z1;

/** Studs inland from the coast: negative out at sea. */
export function inland(seed: number, x: number, z: number) {
  const wobble = (fbm(seed + 11, x, z, 44, 3) - 0.5) * 14 + (fbm(seed + 13, x, z, 11, 2) - 0.5) * 6;
  const land = drawnCoast(x, z) + wobble;
  // The marina's round basin, and its channel out to the bay. Only here: the far shore is land.
  if (Math.abs(x - HUB.x) > 90 || Math.abs(z - HUB.z) > 90) return land;
  const basin = Math.hypot(x - HUB.x, z - HUB.z) - HARBOUR.radius;
  const channel = x < HUB.x ? Math.abs(z - HUB.z) - HARBOUR.channel : Infinity;
  return Math.min(land, basin, channel);
}

function pickPaint(square: Square, x: number, z: number): number {
  const edge = x === square.x0 || x === square.x1 - 1 || z === square.z0 || z === square.z1 - 1;
  if (square === HELIPAD) {
    const [dx, dz] = [
      Math.abs(x + 0.5 - (square.x0 + square.x1) / 2),
      Math.abs(z + 0.5 - (square.z0 + square.z1) / 2),
    ];
    // A big H.
    if ((dx > 3 && dx < 5 && dz < 6) || (dz < 1 && dx <= 3)) return 15;
  }
  return edge ? 14 : 72;
}

/** Layers down the metro's stairs are at a stud of their square: 0 beside them. */
export function stairsDown(square: Square, x: number, z: number) {
  const across = Math.abs(x + 0.5 - (square.x0 + square.x1) / 2);
  const along = square.z0 + STAIRS.front - z;
  if (across > STAIRS.half || along <= 0 || along > STAIRS.deep) return 0;
  return Math.min(CITY_LAYER - 1, Math.ceil(along / 2.5));
}

type Box = Omit<Square, 'lawn'>;
interface Ground {
  biome: Biome;
  paint?: number;
}

/** A helicopter's own square, with an H on it. */
function padGround(pad: Box, x: number, z: number): Ground {
  const [dx, dz] = [
    Math.abs(x + 0.5 - (pad.x0 + pad.x1) / 2),
    Math.abs(z + 0.5 - (pad.z0 + pad.z1) / 2),
  ];
  const letter = (dx > 3 && dx < 5 && dz < 6) || (dz < 1 && dx <= 3);
  return { biome: 'pavement', paint: letter ? 15 : dx > 10 || dz > 10 ? 14 : 72 };
}

/** The apron's lines: one to each stand, one to follow to the runways, and the tugs' own lanes. */
function apronPaint(x: number, z: number) {
  const taxi = AIRPORT.apron.z1 - 12;
  if (z === taxi) return 14;
  if (z > 1972 && z < taxi && STANDS.some((stand) => x === stand + 14)) return 14;
  for (const { x0, z0, x1, z1 } of ROUNDS) {
    const edge = Math.min(x - x0, x1 - x, z - z0, z1 - z);
    if (Math.abs(edge) === 4) {
      const along = edge === x - x0 || edge === x1 - x ? z : x;
      return Math.floor(along / 3) % 2 ? 15 : 71;
    }
  }
  return 71;
}

/** The airport's tarmac: runways with their bars and dashes, yellow-lined taxiways, the apron. */
function airportGround(x: number, z: number): Ground | null {
  for (const runway of AIRPORT.runways as readonly Box[]) {
    if (!inside(runway, x, z)) continue;
    const middle = Math.floor((runway.z0 + runway.z1) / 2);
    const end = Math.min(x - runway.x0, runway.x1 - 1 - x);
    const marked =
      z === runway.z0 ||
      z === runway.z1 - 1 ||
      (end > 3 && end < 16 && (z - runway.z0) % 4 > 1) ||
      (z === middle && end > 24 && Math.floor(x / 10) % 2 === 0);
    return marked ? { biome: 'road', paint: 15 } : { biome: 'road' };
  }
  for (const taxiway of AIRPORT.taxiways as readonly Box[])
    if (inside(taxiway, x, z))
      return x === Math.floor((taxiway.x0 + taxiway.x1) / 2)
        ? { biome: 'road', paint: 14 }
        : { biome: 'road' };
  if (!inside(AIRPORT.apron, x, z)) return null;
  for (const pad of AIRPORT.helipads) if (inside(pad, x, z)) return padGround(pad, x, z);
  return { biome: 'pavement', paint: apronPaint(x, z) };
}

/** Rows of parking bays, with a lane between each pair. */
function parking(x: number, z: number): Ground {
  const row = ((z % 34) + 34) % 34;
  const bay = row < 11 || row > 22;
  return { biome: 'pavement', paint: bay && ((x % 8) + 8) % 8 === 0 ? 15 : 72 };
}

/** The Studium's ground: a striped pitch with its lines, and tiled squares before the main gates. */
function stadiumGround(x: number, z: number): Ground {
  const [dx, dz] = [Math.abs(x + 0.5 - STADIUM.x), Math.abs(z + 0.5 - STADIUM.z)];
  const { halfWidth: w, halfLength: l, margin, bowl } = STADIUM;
  if (dx < w && dz < l) {
    const circle = Math.abs(Math.hypot(dx, dz) - 9) < 0.6;
    const area =
      (Math.abs(dx - 15.5) < 0.6 && dz > l - 16) || (Math.abs(dz - l + 15.5) < 0.6 && dx < 16);
    const edge = dx > w - 1 || dz > l - 1 || dz < 0.6;
    if (circle || area || edge) return { biome: 'field', paint: 15 };
    return { biome: 'field', paint: Math.floor((z - STADIUM.z + 200) / 8) % 2 ? 2 : 10 };
  }
  // A red track round it, and red ways in through the gates.
  if (dx < w + margin && dz < l + margin) return { biome: 'pavement', paint: 320 };
  const end = dz - l - margin - bowl;
  if (dx < 5 || (dz < 5 && end < 0)) return { biome: 'pavement', paint: 320 };
  if (end < 2) return { biome: 'pavement', paint: 72 };
  // Cars park to the south, either side of the way in.
  if (z > STADIUM.z && end > 8 && dx > 22) return parking(x, z);
  const tile = (Math.floor(dx / 4) + Math.floor(end / 4)) % 2;
  return { biome: 'pavement', paint: tile ? 19 : 71 };
}

/** A column of Brickami. */
export function brickamiColumn(seed: number, x: number, z: number): Column {
  const climate = { warmth: 0.7, moisture: 0.4 };
  if (isUnder(z)) return { ...underGround(x, z), water: 0, ...climate };
  const near = nearestRoad(x, z);
  const off = near ? near.distance - ROAD_WIDTH / 2 : Infinity;
  const raw = inland(seed, x, z);
  // A bridge stands in the water: its own strip is kept, but for its arches, and the sea runs up to it.
  const arch = near?.road.bridge && off < 4 && raw < -2 ? archUnder(near) : null;
  const coast = off < (arch ? PAVEMENT : 4) ? Math.max(raw, 5) : raw;
  if (coast < 0) {
    const height = coast > -8 ? 2 : coast > -26 ? 1 : 0;
    return { height, water: SEA, biome: 'sea', ...climate };
  }

  const district = districtOf(x, z);
  const wild = district === 'wild';
  const built = district !== 'shore' && !wild;
  // The wide beach lies along the far shore; elsewhere the city runs close to the water.
  const beach = byTheBeach(x, z) ? 46 : district === 'estate' ? 9 : built ? 5 : 12;
  let height: number = CITY_LAYER;
  let biome: Biome = 'meadow';
  let paint: number | undefined;
  // The city's own edges are quays, not sand.
  const quay = ['heights', 'docks', 'clutchworks', 'shops'].includes(district);
  if (coast < beach && !quay) {
    height = coast < beach * 0.4 ? SEA : Math.min(height, SEA + 1);
    biome = 'beach';
  } else if (district === 'docks') biome = 'pavement';
  // Offices keep a green courtyard behind them; shops keep their car park there.
  else if (district === 'heights') biome = off < 28 ? 'pavement' : 'meadow';
  else if (district === 'airport') biome = 'yard';
  else if (district === 'stadium') ({ biome, paint } = stadiumGround(x, z));
  else if (district === 'shops')
    ({ biome, paint } = off < 20 ? { biome: 'pavement' } : parking(x, z));
  else if (district === 'clutchworks') biome = off < 26 ? 'pavement' : 'yard';
  else if (district === 'suburb') biome = off < 22 ? 'yard' : 'meadow';
  else if (district === 'farm') biome = copse(seed, x, z) ? 'meadow' : 'yard';
  else if (district === 'estate') biome = off < 5 ? 'yard' : 'meadow';
  else if (district === 'deco') biome = off < 24 ? 'pavement' : 'yard';
  let water = 0;
  if (wild && coast >= beach) {
    ({ height, water, biome } = wildGround(seed, x, z, coast));
    const cut = cutting(x, z, height);
    if (cut !== height) [height, water, biome] = [cut, 0, 'rock'];
    const castle = castleGround(x, z, height);
    if (castle) ({ height, water, biome = biome, paint } = castle);
    // Level round the airstrip, for whoever misses it.
    if (near?.road.runway) {
      height = Math.round(CITY_LAYER + (height - CITY_LAYER) * smoothstep(13, 23, off));
      if (off < 16) [biome, water] = ['meadow', 0];
    }
    const outside = offAirfield(x, z);
    if (outside < 14) {
      height = Math.round(CITY_LAYER + (height - CITY_LAYER) * smoothstep(2, 14, outside));
      if (outside < 3) [biome, water] = ['meadow', 0];
      // A yellow line along the runway, to stop at.
      if (!outside) [biome, paint] = ['pavement', z === AIRFIELD.z0 + 4 ? 14 : 71];
    }
  }
  if (district === 'swamp' && coast >= beach) {
    // The Evergreebles: pools and creeks through marsh, dry beside the roads.
    const wet = fbm(seed + 23, x, z, 26, 3);
    biome = 'marsh';
    if (off > VERGE + 1 && (wet > 0.56 || Math.abs(wet - 0.42) < 0.018)) {
      height = CITY_LAYER - 1;
      water = CITY_LAYER;
      biome = 'river';
    }
  }

  const tarmac = district === 'airport' && coast > 4 ? airportGround(x, z) : null;
  if (tarmac) {
    height = CITY_LAYER;
    ({ biome, paint } = tarmac);
  }

  // Nothing grows where cars take off and land.
  if ((biome === 'meadow' || biome === 'forest') && onRun(x, z)) biome = 'field';

  let made: ReturnType<typeof farmGround> = null;
  if (district === 'estate' && coast > beach) made = estateGround(x, z);
  if (district === 'farm' && coast > beach) made = farmGround(seed, x, z, off, coast);
  if (made) {
    ({ biome, paint } = made);
    height = CITY_LAYER + (made.up ?? 0) - (made.sunk ?? 0);
    water = made.sunk ? CITY_LAYER : 0;
  }

  const square = SQUARES.find((each) => inside(each, x, z));
  if (square && off >= 0) {
    water = 0;
    height = CITY_LAYER;
    biome = square.lawn ? 'yard' : 'pavement';
    paint = pickPaint(square, x, z);
    if (METRO_STOPS.some((stop) => stop.square === square)) {
      const down = stairsDown(square, x, z);
      if (down) [height, paint] = [CITY_LAYER - down, 71];
    }
  }

  if (near) {
    const layer = Math.round(near.layer);
    if (off < 0) {
      water = 0;
      height = layer;
      biome = 'road';
      paint = undefined;
      const dash = near.road.runway ? 8 : 4;
      if (Math.abs(near.across) < 0.5 && Math.floor(near.along / dash) % 2 === 0) paint = 15;
      const marked = signalPaint(x, z);
      if (marked) paint = marked.paint;
    } else if ((near.road.street || near.road.bridge) && off < PAVEMENT) {
      height = layer;
      biome = 'pavement';
      paint = off < 1 ? 71 : 19;
    } else if (off < VERGE && !near.road.bridge && !square && !made && !water) {
      height = Math.round(layer + (height - layer) * smoothstep(1, VERGE, off));
      if (off < 2 && biome !== 'pavement') biome = 'yard';
      if (biome === 'yard') paint = undefined;
    }
  }
  if (biome === 'beach' && height > SEA + 1) biome = 'meadow';
  return {
    height: Math.max(1, height),
    water,
    biome,
    ...climate,
    ...(arch ? { arch } : {}),
    ...(paint === undefined ? {} : { paint }),
  };
}
