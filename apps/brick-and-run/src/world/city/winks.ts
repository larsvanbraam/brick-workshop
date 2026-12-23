import { BILLBOARD, buildBillboard } from '../builds/billboard.ts';
import type { Design } from '../builds/homes.ts';
import {
  FACE,
  banana,
  door,
  duck,
  face,
  foot,
  henge,
  monster,
  saucer,
  scaffold,
  statue,
} from '../builds/winks.ts';
import { brickamiColumn } from '../map/column.ts';
import { spot } from '../map/coast.ts';
import { beachStreet, polar } from '../map/map.ts';
import { LAKE } from '../places/wild.ts';
import { FACES } from '../places/faces.ts';
import { WINKS } from '../places/winks.ts';
import { nearestRoad } from '../roads/roads.ts';
import { POSTS } from '../roads/signals.ts';
import { Lots, SEA_LAYER, fits, landmark } from './lots.ts';
import type { Placed } from './lots.ts';

/** Brickami's nonsense, and the advertising: each on the first free ground near where it is wanted. */

type Spot = { x: number; z: number };

/** Studs kept free round each of the odd things, and what the lots that do so are called: nothing is built there. */
const ROOM = 9;
export const KEPT = 'kept';

/** Tries spots further and further out until one will do. */
function outFrom(at: Spot, reach: number, use: (spot: Spot) => boolean) {
  for (let out = 0; out < reach; out += 3)
    for (let turn = 0; turn < (out ? 24 : 1); turn++) {
      const angle = (turn / 24) * Math.PI * 2;
      if (use({ x: at.x + Math.cos(angle) * out, z: at.z + Math.sin(angle) * out })) return true;
    }
  return false;
}

/** Which way the nearest street lies, in quarter turns: 0 is +z, 1 is +x and so on. */
function facing({ x, z }: Spot) {
  const from = (dx: number, dz: number) =>
    nearestRoad(Math.floor(x + dx), Math.floor(z + dz))?.distance ?? 99;
  const ways = [from(0, 6), from(6, 0), from(0, -6), from(-6, 0)];
  return ways.indexOf(Math.min(...ways));
}

/** The odd things, before the rows of houses that close up round them. */
export function winks(seed: number, lots: Lots) {
  const put = (
    id: string,
    at: Spot,
    { color, build, ...size }: Design,
    quarters: number,
    layer?: number,
  ) => {
    const turned = quarters % 2 === 1;
    const [w, d] = turned ? [size.depth, size.width] : [size.width, size.depth];
    const foot = layer === undefined ? {} : { foot: layer * 3 };
    return landmark(id, { x: at.x - w / 2, z: at.z - d / 2 }, size, color, build, {
      quarters,
      ...foot,
    });
  };
  // The mountain's faces look out over the road to the bay.
  for (let i = 0; i < 4; i++) {
    const z = FACES.z0 + 1 + (i + 0.5) * FACE.width;
    lots.add(put(`forehead${i}`, { x: FACES.x1 - FACE.depth / 2 - 2, z }, face(i), 3, FACES.layer));
    if (i === 3) lots.add(put('forehead4', { x: FACES.x0 + 1, z }, scaffold(), 3, FACES.layer));
  }
  lots.add(put('wink0', LAKE, monster(), 0, LAKE.level - 3));
  outFrom(WINKS.duck, 200, (at) => {
    const lot = put('wink1', at, duck(), 1, SEA_LAYER);
    for (let z = lot.z - 8; z < lot.z + lot.depth + 8; z += 3)
      for (let x = lot.x - 8; x < lot.x + lot.width + 8; x += 3)
        if (!brickamiColumn(seed, x, z).water || nearestRoad(x, z)) return false;
    if (!lots.clear(lot, 8)) return false;
    lots.add(lot);
    return true;
  });
  const ashore: readonly (readonly [keyof typeof WINKS, Design])[] = [
    ['henge', henge()],
    ['saucer', saucer()],
    ['foot', foot()],
    ['statue', statue()],
    ['banana', banana()],
    ['door', door()],
  ];
  ashore.forEach(([name, design], i) =>
    outFrom(WINKS[name], 160, (at) => {
      const lot = put(`wink${i + 2}`, at, design, facing(at));
      if (!lots.clear(lot, ROOM + 1) || !fits(seed, lot)) return false;
      lots.add(lot);
      // Room round it to walk about in, and to see it from.
      lots.add({
        ...lot,
        id: `${KEPT}${i}`,
        x: lot.x - ROOM,
        z: lot.z - ROOM,
        width: lot.width + ROOM * 2,
        depth: lot.depth + ROOM * 2,
        build: () => [],
      });
      return true;
    }),
  );
}

/** Where the billboards go: where people drive fast, wait long or have nothing better to look at. */
const HOARDINGS: readonly Spot[] = [
  polar(125, 170),
  polar(215, 150),
  polar(225, 205),
  polar(320, 122),
  polar(330, 176),
  polar(420, 146),
  polar(420, 222),
  spot(430, 1420),
  spot(300, 1590),
  spot(beachStreet(1, 310), 310),
  spot(beachStreet(2, 600), 610),
  spot(beachStreet(3, 780), 790),
  spot(beachStreet(1, 1000), 1010),
  spot(beachStreet(2, 1290), 1300),
  spot(beachStreet(1, 1410), 1420),
  spot(470, 420),
];

export interface Hoarding {
  id: string;
  /** The middle of its panel, and which way its front looks, in quarter turns. */
  x: number;
  z: number;
  quarters: number;
}

const hoardings = new Map<number, Hoarding[]>();
/** The billboards that found a place, once the city has been laid out. */
export const hoardingsOf = (seed: number): readonly Hoarding[] => hoardings.get(seed) ?? [];

export function billboards(seed: number, lots: Lots) {
  const found: Hoarding[] = [];
  const shown = Object.values(WINKS);
  HOARDINGS.forEach((near, i) =>
    outFrom(near, 70, (at) => {
      const road = nearestRoad(Math.floor(at.x), Math.floor(at.z));
      // Close enough to a street to be read from it, and not in front of its lights.
      if (
        !road ||
        road.distance > 20 ||
        shown.some(({ x, z }) => Math.hypot(x - at.x, z - at.z) < 44) ||
        POSTS.some((post) => Math.hypot(post.x - at.x, post.z - at.z) < 18)
      )
        return false;
      const quarters = facing(at);
      const [w, d] =
        quarters % 2 ? [BILLBOARD.depth, BILLBOARD.width] : [BILLBOARD.width, BILLBOARD.depth];
      const lot: Placed = {
        ...landmark(`ad${i}`, { x: at.x - w / 2, z: at.z - d / 2 }, BILLBOARD, 72, buildBillboard, {
          quarters,
        }),
        block: false,
      };
      if (!lots.clear(lot, 2) || !fits(seed, lot)) return false;
      lots.add(lot);
      const [fx, fz] = ([[0, 1], [1, 0], [0, -1], [-1, 0]] as const)[quarters]!; // prettier-ignore
      // The panel stands on the back half of its posts.
      found.push({ id: lot.id, x: lot.x + w / 2 - fx / 2, z: lot.z + d / 2 - fz / 2, quarters });
      return true;
    }),
  );
  hoardings.set(seed, found);
}
