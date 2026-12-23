/**
 * Brickami's map: a warm coastal city on two shores of a bay, with two islands between them. On the
 * mainland, avenues fan out from a round marina, with a mountain in its woods to the north and the works
 * and docks to the south; the west is a farm, and south of that a swamp. Across the bay lies the beach side, its streets
 * bending with the shore. Miami is the inspiration for the mood; the roads, bridges and districts
 * are Brickami's own. Everything is in world studs, x running west and z running south on the map, and heights
 * in brick layers (the sea's surface is layer 3).
 */

import type { Landmark, MapFilter, VehicleSpawn } from '@brick-workshop/game/game.ts';
import type { MinifigOutfit } from '@brick-workshop/walk/minifig';
import { BOATS, JETTIES } from '../places/boats.ts';
import { CASTLE_MIDDLE } from '../places/castle.ts';
import { DEALER, FANCY_CARS } from '../builds/dealer.ts';
import { ESTATE } from '../places/estate.ts';
import { FARM, MILL } from '../places/farm.ts';
import { METRO_TRAIN } from '@brick-workshop/vehicles/metro-model';
import { RAILS, STOPS, metroLine } from '../metro/under.ts';
import { FOREST_ROAD, SUMMIT, SUMMIT_ROAD } from '../places/wild.ts';
import { WINKS } from '../places/winks.ts';
import { BEACH_SIDE, shoresAt, sketch, spot } from './coast.ts';

/** A point on a road, with the road's height there in brick layers. */
export type RoadPoint = readonly [x: number, z: number, layer: number];

export interface Road {
  name: string;
  points: readonly RoadPoint[];
  /** A city street: pavements either side and lampposts, instead of a grass verge. */
  street?: boolean;
  /** Over water: kerbs either side, and towers instead of buildings. */
  bridge?: boolean;
  /** Ground only aircraft use: traffic keeps off it. */
  runway?: boolean;
}

/** Studs across a road: two lanes for a car 5.4 studs wide, and a middle stud for the line. */
export const ROAD_WIDTH = 13;
/** Studs either side of a street that are pavement. */
export const PAVEMENT = 3;
/** The city's ground, in brick layers. */
export const CITY_LAYER = 4;

/** The marina, on the mainland's bay shore: the middle of the fan. */
export const HUB = spot(612, 900);
/** The ring boulevards' distances from it. */
export const RINGS = [95, 190, 290, 390, 480] as const;
const RIM = RINGS[4];
/** Where the fan starts and ends, in degrees from east, turning through north to the west. */
export const FAN = { from: 100, to: 260 } as const;
/** Its round basin, and half the width of the channel out to the bay. */
export const HARBOUR = { radius: 74, channel: 34 } as const;

/** A spot on the fan, by its distance from the hub and its bearing in degrees. */
export function polar(radius: number, degrees: number): { x: number; z: number } {
  const angle = (degrees * Math.PI) / 180;
  return { x: HUB.x - Math.cos(angle) * radius, z: HUB.z - Math.sin(angle) * radius };
}

/** Where a spot lies on the fan: the other way round, 0 to 360 degrees. */
export function fanPlace(x: number, z: number) {
  const dx = HUB.x - x;
  const dz = HUB.z - z;
  const degrees = (Math.atan2(dz, dx) * 180) / Math.PI;
  return { radius: Math.hypot(dx, dz), degrees: (degrees + 360) % 360 };
}

type Spot = { x: number; z: number };
const flat = ({ x, z }: Spot): RoadPoint => [x, z, CITY_LAYER];
const at = (radius: number, degrees: number) => flat(polar(radius, degrees));

const street = (name: string, spots: readonly Spot[]): Road => ({
  name,
  street: true,
  points: spots.map(flat),
});

const ring = (name: string, radius: number): Road => ({
  name,
  street: true,
  points: Array.from({ length: 17 }, (_, i) => at(radius, FAN.from + i * 10)),
});

const avenue = (name: string, degrees: number, from: number): Road => ({
  name,
  street: true,
  points: RINGS.filter((radius) => radius >= from).map((radius) => at(radius, degrees)),
});

/** A bridge from one road to another, rising to its middle, in pieces short enough for traffic. */
function bridge(name: string, from: Spot, to: Spot): Road {
  const pieces = Math.max(4, Math.round(Math.hypot(to.x - from.x, to.z - from.z) / 55));
  return {
    name,
    bridge: true,
    points: Array.from({ length: pieces + 1 }, (_, i): RoadPoint => {
      const t = i / pieces;
      const layer = CITY_LAYER + Math.min(4, 2 * Math.min(i, pieces - i));
      return [from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t, layer];
    }),
  };
}

/** A block of streets that cross at `cross(column, row)`. */
function grid(
  columns: readonly string[],
  rows: readonly string[],
  cross: (column: number, row: number) => Spot,
): Road[] {
  return [
    ...columns.map((name, c) =>
      street(
        name,
        rows.map((_, r) => cross(c, r)),
      ),
    ),
    ...rows.map((name, r) =>
      street(
        name,
        columns.map((_, c) => cross(c, r)),
      ),
    ),
  ];
}

/** The corners along the woods, and where the northern bridge lands: leaning a little with the coast. */
const NORTH = { xs: [230, 330, 430, 530, 612], ys: [115, 200, 290, 375, 455] } as const;
export const northCross = (column: number, row: number) =>
  spot(NORTH.xs[column]! + (2 - row) * 5, NORTH.ys[row]! + (column - 2) * 4);

/** The works and the docks, the mainland's south. */
const SOUTH = { xs: [170, 270, 370, 470, 575], ys: [1345, 1440, 1545, 1650, 1750] } as const;
export const southCross = (column: number, row: number) =>
  spot(SOUTH.xs[column]! - (row - 2) * 6, SOUTH.ys[row]! + (column - 2) * 5);

/** The beach side: four streets bending with its shores, the last one along the beach. */
export const BEACH_ROWS = [
  185, 270, 360, 450, 550, 650, 750, 850, 950, 1050, 1150, 1250, 1350, 1450,
] as const;
/** Where a street of the beach side runs at a height on the sketch: 0 the bay's, 3 the beach's. */
export function beachStreet(column: number, y: number) {
  const [west, east] = shoresAt(BEACH_SIDE, y);
  const [first, last] = [west + 40, east - 78];
  return first + ((last - first) * column) / 3;
}
export const beachCross = (column: number, row: number) =>
  spot(beachStreet(column, BEACH_ROWS[row]!), BEACH_ROWS[row]!);

/** The cross street the stadium stands across. */
const STADIUM_ROW = 6;

const BEACH_STREETS = [
  'Bayside Brick Road', 'Middle Stud Way', 'Tile High Avenue', 'Ocean Stud Drive',
] as const; // prettier-ignore
const CROSS_STREETS = [
  'Snap Street', 'Greeble Street', 'Jumper Plate Street', 'Cheese Slope Lane',
  'Two-by-Four Street', 'Odd Piece Street', 'Spare Part Street', 'Hinge Street',
  'Bracket Street', 'Technical Difficulties Way', 'Clip Street', 'Bar Street', 'Tow Ball Lane',
  'Axle Street',
] as const; // prettier-ignore

/** The islands' own roads. */
const NORTH_KEY = [spot(850, 270), spot(824, 345), spot(805, 430), spot(785, 508)];
const SOUTH_KEY = [
  spot(805, 940), spot(808, 1005), spot(818, 1082.5), spot(770, 1085), spot(866, 1080),
] as const; // prettier-ignore

/** Every road. Roads that meet share a point, which is how traffic finds its way. */
export const ROADS: readonly Road[] = [
  ring('Inner Tube', RINGS[0]),
  ring('Lower Clutch Road', RINGS[1]),
  ring('Bricks Mortimer Boulevard', RINGS[2]),
  ring('Coral Gaps Way', RINGS[3]),
  ring('Outer Rim', RIM),
  avenue('North Quay', 100, RINGS[0]),
  avenue('Flat Tile Avenue', 140, RINGS[0]),
  avenue('Grand Stud Avenue', 180, RINGS[0]),
  avenue('Corner Piece Avenue', 220, RINGS[0]),
  avenue('South Quay', 260, RINGS[0]),
  avenue('Studs Not On Top Street', 120, RINGS[1]),
  avenue('Illegal Technique Street', 160, RINGS[1]),
  avenue('Half Plate Street', 200, RINGS[1]),
  avenue('Offset Avenue', 240, RINGS[1]),
  ...[110, 130, 150, 170, 190, 210, 230, 250].map((degrees, index) =>
    avenue(`Plate ${index + 1} Street`, degrees, RINGS[3]),
  ),

  // Where the city stops: the last street before the woods, the road round the mountain and up it.
  street(
    'Last Stop Lane',
    [0, 1, 2, 3, 4].map((column) => northCross(column, 4)),
  ),
  street('Baywatch Brick Road', [northCross(4, 4), northCross(4, 3)]),
  {
    name: 'Needle Loop',
    points: [northCross(4, 3), ...FOREST_ROAD, northCross(0, 4)].map(flat),
  },
  { name: 'Brickmore Climb', points: SUMMIT_ROAD },
  street('Wedge Link', [northCross(0, 4), polar(RIM, 150)]),
  street('Arch Link', [northCross(1, 4), polar(RIM, 130)]),
  street('Cone Link', [northCross(2, 4), polar(RIM, 120)]),
  street('Dish Link', [northCross(3, 4), polar(RIM, 100)]),
  ...grid(
    ['Rust Belt', 'Gear Street', 'Piston Street', 'Pulley Street', 'Container Quay'],
    ['Loose Bolt Lane', 'Pin Lane', 'Bushing Lane', 'Crane Lane', 'Dropped Brick Drive'],
    southCross,
  ),
  street('Gear Link', [polar(RIM, 210), southCross(1, 0)]),
  street('Piston Link', [polar(RIM, 230), southCross(2, 0)]),
  street('Pulley Link', [polar(RIM, 240), southCross(3, 0)]),
  street('Quay Link', [polar(RIM, 260), southCross(4, 0)]),
  {
    name: 'Gator Trail',
    points: [
      northCross(0, 4), spot(250, 610), spot(200, 730), spot(158, 900), spot(145, 1070),
      spot(150, 1210), spot(182, 1290), southCross(0, 0),
    ].map(flat), // prettier-ignore
  },
  { name: 'Gator Cut', points: [flat(polar(RIM, 180)), flat(spot(158, 900))] },

  // Bracket Street stops for the stadium, which takes the two blocks either side of it.
  ...grid(BEACH_STREETS, CROSS_STREETS, beachCross).flatMap((road) =>
    road.name === CROSS_STREETS[STADIUM_ROW]
      ? [
          { ...road, points: road.points.slice(0, 2) },
          { ...road, points: road.points.slice(2) },
        ]
      : [road],
  ),
  street('Departures Loop', [
    beachCross(1, 13),
    spot(beachStreet(1, 1450), 1500),
    spot(beachStreet(2, 1450), 1500),
    beachCross(2, 13),
  ]),

  street('North Key Road', NORTH_KEY),
  street('Lookout Loop', [
    NORTH_KEY[0]!,
    spot(864, 208),
    spot(893, 172),
    spot(898, 222),
    NORTH_KEY[0]!,
  ]),
  // Through Bricksby's grounds, since the bridges were there before the money was.
  street('Loop Key Road', SOUTH_KEY.slice(0, 3)),
  street('Loop Key Cut', [SOUTH_KEY[3], SOUTH_KEY[2], SOUTH_KEY[4]]),

  bridge('Bridge Too Four', northCross(4, 3), NORTH_KEY[2]!),
  bridge('Snap-On Bridge', NORTH_KEY[0]!, beachCross(0, 1)),
  bridge('Long Weight Causeway', NORTH_KEY[3]!, SOUTH_KEY[0]),
  bridge('Clutch Power Bridge', polar(RINGS[1], 260), SOUTH_KEY[3]),
  bridge('Tension Bridge', SOUTH_KEY[4], beachCross(0, 9)),
  bridge('The Overhang', southCross(4, 1), beachCross(0, 13)),
  {
    name: 'Runway',
    runway: true,
    points: [flat(spot(225, 68)), flat(spot(395, 64))],
  },
];

export type District =
  | 'heights'
  | 'clutchworks'
  | 'suburb'
  | 'deco'
  | 'park'
  | 'docks'
  | 'swamp'
  | 'farm'
  | 'wild'
  | 'shops'
  | 'estate'
  | 'stadium'
  | 'airport'
  | 'shore';

/** What part of the city a stud is in. */
export function districtOf(x: number, z: number): District {
  const { x: sx, y } = sketch(x, z);
  if (sx > 950) {
    if (y < BEACH_ROWS[0] - 60) return 'shore';
    if (y > 1456) return 'airport';
    const column = (sx - beachStreet(0, y)) / (beachStreet(1, y) - beachStreet(0, y));
    if (column > 2.45) return 'deco';
    if (column > 1 && column < 2) {
      if (y > 650 && y < 850) return 'stadium';
      if (y > 850 && y < 950) return 'park';
    }
    if (y > 355 && y < 650) return 'shops';
    return 'suburb';
  }
  if (sx > 718) return y > 700 ? 'estate' : 'deco';
  const { radius, degrees } = fanPlace(x, z);
  if (radius < RIM + 24) {
    if (radius < RINGS[3]) return 'heights';
    return degrees > 215 ? 'clutchworks' : 'suburb';
  }
  if (y < 442) return 'wild';
  if (y < 480) return 'suburb';
  if (y > 1320) {
    if (y > 1645 || sx > 575) return 'docks';
    return sx < 270 ? 'suburb' : 'clutchworks';
  }
  // The swamp's north has been drained, for the farm.
  if (sx < 330) return y < 864 ? 'farm' : 'swamp';
  return 'suburb';
}

/** A box on the sketch, in world studs. */
const box = (x0: number, y0: number, x1: number, y1: number) => {
  const [from, to] = [spot(x0, y0), spot(x1, y1)];
  return {
    x0: Math.round(to.x),
    z0: Math.round(from.z),
    x1: Math.round(from.x),
    z1: Math.round(to.z),
  };
};

/** Loose Connection International: two runways, the taxiways to them and the apron. */
export const AIRPORT = {
  runways: [box(1075, 1660, 1425, 1680), box(1075, 1726, 1425, 1746)],
  taxiways: [box(1090, 1630, 1101, 1726), box(1250, 1630, 1261, 1726), box(1398, 1630, 1409, 1726)],
  apron: box(1080, 1526, 1430, 1632),
  /** On the west of the apron, a helicopter to each but the middle one's, which can be flown. */
  helipads: [292, 318, 344].map((x) => ({ x0: x, z0: 1952, x1: x + 22, z1: 1974 })),
} as const;

/** The Studium: the pitch, its margin, and the bowl round it (see `builds/arena.ts`). */
export const STADIUM = (() => {
  const { x, z } = spot((beachStreet(1, 750) + beachStreet(2, 750)) / 2, 750);
  // A stud over, which is as much room as the streets either side leave it.
  const [cx, cz] = [Math.round(x) + 1, Math.round(z)];
  return { x: cx, z: cz, halfWidth: 32, halfLength: 50, margin: 4, bowl: 24 } as const;
})();

/** Whether a stud is by the long beach, on the bay's far side. */
export const byTheBeach = (x: number, z: number) => {
  const { x: sx, y } = sketch(x, z);
  return sx > 1250 && y > 60;
};
/** Open squares kept clear of buildings: paved, or a lawn. */
export interface Square {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  lawn?: boolean;
}

const squareAt = ({ x, z }: Spot, w: number, d: number, lawn = false): Square => {
  const [x0, z0] = [Math.round(x - w / 2), Math.round(z - d / 2)];
  return { x0, z0, x1: x0 + w, z1: z0 + d, ...(lawn ? { lawn } : {}) };
};

/** A square with its side on the pavement of a street that runs up and down the map. */
const beside = (street: Spot, side: 1 | -1, w: number, d: number) =>
  squareAt({ x: street.x + side * (ROAD_WIDTH / 2 + PAVEMENT + 1 + w / 2), z: street.z }, w, d);

/** The Separators' yard, where the separated are put back together. */
export const SEPARATOR_YARD = squareAt(polar(142, 160), 30, 26);
/** Their stations, one on each side of the bay: whoever is caught wakes up outside the nearest. */
export const STATIONS: readonly Square[] = [
  SEPARATOR_YARD,
  beside(spot(beachStreet(1, 1000), 1000), 1, 30, 26),
];
/** The hospitals, one on each side too, for whoever falls to pieces altogether. */
export const HOSPITALS: readonly Square[] = [
  squareAt(polar(256, 190), 32, 28),
  beside(spot(beachStreet(2, 1100), 1100), 1, 32, 28),
];
const between = (a: Spot, b: Spot): Spot => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
/** The weapon shops, one on each side of the bay. */
export const SHOP_YARDS: readonly Square[] = [
  squareAt(polar(256, 170), 22, 26),
  beside(spot(beachStreet(1, 800), 800), 1, 22, 26),
];
/** Stud & Savings, one on each side of the bay. */
export const BANK_YARDS: readonly Square[] = [
  squareAt(polar(330, 195), 34, 32),
  squareAt(spot(beachStreet(0.5, 340), 340), 34, 32),
];
/** The clothes shops, one on each side of the bay. */
export const TAILOR_YARDS: readonly Square[] = [
  squareAt(polar(256, 210), 22, 26),
  beside(spot(beachStreet(1, 400), 400), 1, 22, 26),
];
/** Houses to buy, from a shoebox up: each with room beside it for a car. */
export const HOUSE_YARDS: readonly Square[] = [
  beside(between(northCross(2, 4), polar(RIM, 120)), 1, 38, 28),
  squareAt(polar(344, 210), 34, 26),
  beside(spot(beachStreet(3, 1200), 1200), 1, 34, 26),
];
/** The way down to the metro: stairs four studs wide in the middle of a square, going north. */
export const STAIRS = { half: 2, front: 14, deep: 10 } as const;
/** The Brickami Metro's stops, in the order its trains call at them (see `metro/under.ts`). */
export const METRO_STOPS: readonly { name: string; color: number; square: Square }[] = [
  { name: 'Snapped-On Marina', color: 1, square: squareAt({ x: 1384, z: 1277 }, 16, 20) },
  { name: 'Coral Gaps', color: 25, square: squareAt({ x: 1699, z: 965 }, 16, 20) },
  { name: 'Last Stop Lane', color: 2, square: squareAt({ x: 1620, z: 628 }, 16, 20) },
  { name: 'Clearance Sale Mile', color: 5, square: squareAt({ x: 542, z: 546 }, 16, 20) },
  { name: 'The Studium', color: 14, square: squareAt({ x: 486, z: 803 }, 16, 20) },
  { name: 'Stud Beach', color: 322, square: squareAt({ x: 432, z: 1290 }, 16, 20) },
  {
    name: 'Loose Connection International',
    color: 27,
    square: squareAt({ x: 591, z: 1790 }, 16, 20),
  },
  { name: 'Dropped Brick Docks', color: 4, square: squareAt({ x: 1580, z: 2168 }, 16, 20) },
];
/** The paint shop: drive onto its forecourt for a new colour. */
export const PAINT_SHOPS: readonly { name: string; square: Square }[] = [
  { name: "Spray It Don't Say It", square: squareAt(polar(240, 150), 24, 22) },
  { name: "Spray It Don't Say It (Works)", square: squareAt(spot(414, 1597), 24, 22) },
  {
    name: "Spray It Don't Say It (Beach)",
    square: squareAt(spot(beachStreet(1.5, 1200), 1200), 24, 22),
  },
];
export const HELIPAD = squareAt(polar(142, 200), 22, 22);
export const SQUARES: readonly Square[] = [
  ...STATIONS,
  ...HOSPITALS,
  ...SHOP_YARDS,
  ...TAILOR_YARDS,
  ...BANK_YARDS,
  ...HOUSE_YARDS,
  ...PAINT_SHOPS.map((shop) => shop.square),
  HELIPAD,
  ...METRO_STOPS.map((stop) => stop.square),
  DEALER,
];

export const middleOf = (square: Square) => ({
  x: (square.x0 + square.x1) / 2,
  z: (square.z0 + square.z1) / 2,
});

/** In front of a building at the back of its square: where someone sent there wakes up. */
export const forecourt = (square: Square) => ({ x: middleOf(square).x, z: square.z1 - 6 });
/** Whichever of these squares is nearest a spot. */
export const nearestSquare = (squares: readonly Square[], at: Spot): Square =>
  squares.reduce((best, each) => {
    const far = (square: Square) => {
      const { x, z } = middleOf(square);
      return Math.hypot(x - at.x, z - at.z);
    };
    return far(each) < far(best) ? each : best;
  });

/** Where a new game starts: on Grand Stud Avenue, by the marina, with a long straight ahead. */
export const START = { x: HUB.x + 117, z: HUB.z - 9 } as const;

const PLACES: readonly Landmark[] = [
  { name: 'Snapped-On Marina', ...polar(20, 180), icon: '⚓' },
  { name: 'Hull of a Deal (boats)', x: JETTIES[0].x + 10, z: JETTIES[0].z + 3, icon: '🚤' },
  { name: 'Brickell Heights', ...polar(330, 175), icon: '🏙️' },
  { name: 'Coral Gaps', ...polar(435, 130), icon: '🏠' },
  { name: 'Mount Brickmore', ...SUMMIT, icon: '🏔️' },
  { name: 'The Plastic Pines', ...spot(215, 285), icon: '🌲' },
  { name: 'Castle Clutchalot (sword sold separately)', ...CASTLE_MIDDLE, icon: '🏰' },
  { name: 'Loch Click', ...spot(555, 135), icon: '🎣' },
  { name: 'Snap Field', ...spot(310, 66), icon: '🛩️' },
  { name: 'Windwall Works', ...spot(420, 1490), icon: '🏭' },
  { name: 'Little Havabrick', ...spot(215, 1490), icon: '☕' },
  { name: 'Dropped Brick Docks', ...spot(420, 1790), icon: '📦' },
  { name: 'The Evergreebles', ...spot(190, 1000), icon: '🐊' },
  { name: 'The Stud Farm', x: FARM.yard.x1 - 10, z: 741, icon: '🚜' },
  { name: 'Run of the Mill', x: MILL.x, z: MILL.z, icon: '🌾' },
  { name: 'Mount Stepsore (one brick high)', ...spot(240, 780), icon: '⛰️' },
  { name: 'North Key', ...spot(850, 270), icon: '🏝️' },
  { name: 'Loop Key', ...spot(842, 960), icon: '🏝️' },
  { name: 'Bricksby Manor', x: ESTATE.middle, z: 1484, icon: '🏰' },
  { name: 'The Rail Deal', x: 1130, z: RAILS.z, icon: '🌉' },
  { name: 'The Big Brick', ...spot(beachStreet(1, 500), 500), icon: '🧱' },
  { name: 'The Missing Piece', ...polar(RINGS[2], 168), icon: '🕳️' },
  { name: 'Vroom & Board (no deposit, no returns)', ...middleOf(DEALER), icon: '🏎️' },
  { name: 'Loose Fit Tower', ...polar(RINGS[3], 188), icon: '🏗️' },
  { name: 'Hotel Step Right Up', ...spot(beachStreet(3, 1000), 1000), icon: '🏨' },
  { name: 'The Moving Bricktures', ...spot(beachStreet(1, 600), 600), icon: '🎬' },
  { name: 'Clutch & Spire', x: 1467, z: 976, icon: '🏙️' },
  { name: 'The Spare Pair', x: 1442, z: 1335, icon: '🏢' },
  { name: 'Lost on Level Three (parking)', x: 1611, z: 1015, icon: '🅿️' },
  { name: 'Macaroni’s', x: 517, z: 634, icon: '🛍️' },
  { name: 'Tile Flies (right twice a day)', x: 1815, z: 1915, icon: '🕒' },
  { name: 'The Big Cheese', x: 383, z: 1420, icon: '🧀' },
  { name: 'The Studium', x: STADIUM.x, z: STADIUM.z, icon: '🏟️' },
  { name: 'Clearance Sale Mile', ...spot(beachStreet(2, 400), 400), icon: '🛍️' },
  { name: 'Loose Connection International', ...spot(1257, 1580), icon: '✈️' },
  { name: 'Stud Beach', ...spot(1520, 960), icon: '🏖️' },
  { name: 'Coconut Groove', ...spot(beachStreet(1.5, 900), 900), icon: '🌳' },
  ...Object.values(WINKS).map(({ name, x, z, icon }) => ({ name, x, z, icon })),
  ...BANK_YARDS.map((yard) => ({ name: 'Stud & Savings', ...middleOf(yard), icon: '🏦' })),
  ...STATIONS.map((yard) => ({ name: 'Separation Station', ...middleOf(yard), icon: '🚓' })),
  ...HOSPITALS.map((yard) => ({ name: 'Reassembly General', ...middleOf(yard), icon: '🏥' })),
  ...METRO_STOPS.map((stop) => ({
    name: `Metro: ${stop.name}`,
    ...middleOf(stop.square),
    icon: '🚇',
  })),
  ...PAINT_SHOPS.map((shop) => ({ name: shop.name, ...middleOf(shop.square), icon: '🎨' })),
];

/** What a pin on the map is for, by its icon: everything else is a sight. */
const KINDS: Readonly<Record<string, string>> = {
  '🚇': 'metro',
  '🚓': 'help',
  '🏥': 'help',
  '🎨': 'shops',
  '🏦': 'shops',
};
export const LANDMARKS: readonly Landmark[] = PLACES.map((place) => ({
  ...place,
  kind: KINDS[place.icon] ?? 'sights',
}));

/** What can be hidden from the map. */
export const MAP_FILTERS: readonly MapFilter[] = [
  { id: 'jobs', name: 'Jobs', icon: '⭐' },
  { id: 'races', name: 'Races', icon: '🏁' },
  { id: 'jumps', name: 'Jumps', icon: '📐' },
  { id: 'gangs', name: 'Gangs', icon: '🧩' },
  { id: 'shops', name: 'Shops and homes', icon: '🔨' },
  { id: 'metro', name: 'Metro', icon: '🚇' },
  { id: 'help', name: 'Hospitals and stations', icon: '🏥' },
  { id: 'sights', name: 'Sights', icon: '🏙️' },
];

/** Where the one-off buildings go, as near as there is room (see `builds/icons.ts`), by their ID. */
export const ICON_SPOTS = {
  icon0: spot(beachStreet(1, 500), 500),
  icon1: polar(RINGS[2], 168),
  icon2: polar(RINGS[3], 188),
  icon3: spot(beachStreet(3, 1000), 1000),
  icon4: polar(RINGS[1], 212),
  icon5: spot(beachStreet(1, 600), 600),
  icon6: polar(240, 128),
  icon7: polar(RINGS[1], 232),
  icon8: polar(340, 158),
  icon9: spot(beachStreet(2, 450), 450),
  icon10: spot(215, 1500),
  icon11: spot(beachStreet(2, 1100), 1100),
} as const;

/**
 * The parked vehicles, waiting to be borrowed without asking. Headings are the world's, where east
 * is +x: the left of the map.
 */
const PARKED: readonly VehicleSpawn[] = [
  { id: 'starter', kind: 'car', x: HUB.x + 128, z: HUB.z - 3, heading: 'east', paint: 4 },
  { id: 'motorcycle', kind: 'motorcycle', x: HUB.x + 142, z: HUB.z + 8, heading: 'east' },
  { id: 'bike', kind: 'bike', x: HUB.x + 152, z: HUB.z + 8, heading: 'east' },
  { id: 'racecar', kind: 'racecar', ...southCross(2, 4), heading: 'west' },
  { id: 'helicopter', kind: 'helicopter', ...middleOf(HELIPAD), heading: 'south' },
  { id: 'helicopter2', kind: 'helicopter', x: 1105, z: 1439, heading: 'south' },
  {
    id: 'metro',
    kind: 'metro',
    x: STOPS[0]!.x,
    z: STOPS[0]!.z,
    heading: 'east',
    rail: {
      path: metroLine().path,
      spec: METRO_TRAIN,
      distance: STOPS[0]!.distance + METRO_TRAIN.length / 2,
    },
  },
  // Three of the airliners at the terminal, facing out toward the runways.
  ...[4, 272, 25].map((paint, i): VehicleSpawn => {
    const { x, z } = spot(1160 + (i + 1) * 42, 1550);
    return { id: `airliner${i}`, kind: 'airliner', x: x - 14, z: z + 16, heading: 'south', paint };
  }),
  // One in the yard, and one left in the stubble at going-home time.
  { id: 'tractor', kind: 'tractor', x: 1736, z: 734, heading: 'east' },
  { id: 'tractor2', kind: 'tractor', x: 1742, z: 682, heading: 'south', paint: 1 },
  {
    id: 'helicopter3',
    kind: 'helicopter',
    ...middleOf(AIRPORT.helipads[1]!),
    heading: 'south',
  },
  // At the start of Snap Field's runway, with all of it ahead.
  { id: 'airplane2', kind: 'airplane', x: 1778, z: 125, heading: 'west' },
  { id: 'airplane', kind: 'airplane', ...spot(1090, 1670), heading: 'west' },
  ...FANCY_CARS,
  // One outside each hospital, with its nose to the street: that is east of the first, west of the second.
  ...HOSPITALS.map((yard, i): VehicleSpawn => ({
    id: `ambulance${i}`,
    kind: 'ambulance',
    x: i ? yard.x0 + 4 : yard.x1 - 4,
    z: yard.z0 + 18,
    heading: i ? 'west' : 'east',
  })),
  ...BOATS,
];

/** Traffic's colours. The yellow ones are Snappy Cabs, which take fares. */
const TRAFFIC_PAINTS = [323, 14, 5, 15, 14, 378, 1, 14, 226] as const;
export const CAB_PAINT = 14;
/** The Brick Separators' orange. */
export const SEPARATOR_PAINT = 25;
export const TRAFFIC_COUNT = TRAFFIC_PAINTS.length;
export const SEPARATOR_COUNT = 4;
export const BLOCKADE_COUNT = 2;
/** The car a job is about, and up to three after it. */
export const ACTOR_COUNT = 4;

const HEADGEAR = ['3901', '62696', '92081', '3625', '86035', '40233', '85974'] as const;
const FACES = ['3626cp01', '3626bp02', '3626bp04', '3626bp08', '3626bp05'] as const;
const SHIRTS = [1, 4, 15, 29, 2, 25, 322] as const;

/** Whoever is at the wheel of a car in traffic. */
const motorist = (index: number): MinifigOutfit => {
  const torso = SHIRTS[(index * 3) % SHIRTS.length]!;
  return {
    head: FACES[index % FACES.length]!,
    skin: 14,
    torso,
    arms: torso,
    hips: 72,
    legs: 72,
    headgear: { part: HEADGEAR[index % HEADGEAR.length]!, color: [70, 0, 308, 19][index % 4]! },
  };
};
/** A Brick Separator, in the orange of the trade. */
export const SEPARATOR: MinifigOutfit = {
  head: '3626bp04',
  skin: 14,
  torso: 25,
  arms: 25,
  hips: 0,
  legs: 0,
  headgear: { part: '3624', color: 0 },
};

/** One of Max Clearance's people: all in black, and none of them the same way up twice. */
export const HENCHMAN: MinifigOutfit = {
  head: '3626bp05',
  skin: 14,
  torso: 0,
  arms: 0,
  hips: 72,
  legs: 0,
  headgear: { part: '3624', color: 0 },
};

/** Traffic and patrol cars wait off the map until their pilots put them on a road. */
export const VEHICLE_SPAWNS: readonly VehicleSpawn[] = [
  ...PARKED,
  ...TRAFFIC_PAINTS.map((paint, index): VehicleSpawn => ({
    id: `traffic${index}`,
    kind: index % 6 === 5 ? 'motorcycle' : 'car',
    x: -500 - index * 20,
    z: -500,
    heading: 'north',
    paint,
    occupant: motorist(index),
  })),
  // The cars in the player's garages, off the map until there is one (see `trade.ts`).
  ...[...HOUSE_YARDS, ESTATE].map((_, index): VehicleSpawn => ({
    id: `kept${index}`,
    kind: 'car',
    x: -700 - index * 20,
    z: -580,
    heading: 'south',
    paint: 15,
  })),
  // Whoever a job is about: the car it follows, and those lying in wait (see `story.ts`).
  ...Array.from({ length: ACTOR_COUNT }, (_, index): VehicleSpawn => ({
    id: `actor${index}`,
    kind: 'car',
    x: -900 - index * 20,
    z: -580,
    heading: 'north',
    paint: 0,
    occupant: index ? HENCHMAN : motorist(6),
  })),
  // A roadblock's two cars, and the helicopter: only out when the Separators mean it.
  ...Array.from({ length: BLOCKADE_COUNT }, (_, index): VehicleSpawn => ({
    id: `blockade${index}`,
    kind: 'car',
    x: -900 - index * 20,
    z: -620,
    heading: 'north',
    paint: SEPARATOR_PAINT,
    beacon: true,
  })),
  { id: 'skyhook', kind: 'helicopter', x: -960, z: -620, heading: 'north' },
  ...Array.from({ length: SEPARATOR_COUNT }, (_, index): VehicleSpawn => ({
    id: `separator${index}`,
    kind: 'car',
    x: -500 - index * 20,
    z: -540,
    heading: 'north',
    paint: SEPARATOR_PAINT,
    beacon: true,
    occupant: SEPARATOR,
  })),
];
