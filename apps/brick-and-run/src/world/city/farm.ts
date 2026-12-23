import type { Piece } from '@brick-workshop/game/world/houses.ts';
import { buildLamp } from '../builds/buildings.ts';
import { inland } from '../map/column.ts';
import { FARM, MILL, cropAt } from '../places/farm.ts';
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
} from '../builds/farmyard.ts';
import type { Design as Drawn } from '../builds/homes.ts';
import { Lots, landmark } from './lots.ts';
import type { Placed } from './lots.ts';
import { CITY_LAYER, ROAD_WIDTH, districtOf } from '../map/map.ts';
import { nearestRoad } from '../roads/roads.ts';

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
export function farm(seed: number, lots: Lots) {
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
