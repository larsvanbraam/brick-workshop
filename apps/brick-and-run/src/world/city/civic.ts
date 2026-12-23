import { CELL, HOSPITAL, STATION, buildHospital, buildStation } from '../builds/civic.ts';
import { DEALER, FLAG, SHOWROOM, SHOWROOM_AT, buildFlag, buildShowroom } from '../builds/dealer.ts';
import { awning, bungalow, townhouse, villa } from '../builds/homes.ts';
import type { Coat, Design as Drawn } from '../builds/homes.ts';
import { Lots, landmark } from './lots.ts';
import {
  BANK_YARDS,
  HOSPITALS,
  HOUSE_YARDS,
  METRO_STOPS,
  STAIRS,
  SHOP_YARDS,
  STATIONS,
  TAILOR_YARDS,
} from '../map/map.ts';
import type { Square } from '../map/map.ts';
import { BANK, buildBank } from '../builds/bank.ts';
import { bankCorner } from '../places/safes.ts';
import { metroEntrance } from '../metro/metro.ts';

/** Stations, hospitals, shops, homes for sale and the car dealer: whatever has a square of its own. */

/** Where a station's building has its corner, and where in the world one wakes up in its cell. */
export const cornerOf = (yard: Square) => ({ x: yard.x0 + 2, z: yard.z0 + 1 });
export const cellOf = (yard: Square) => {
  const corner = cornerOf(yard);
  return { x: corner.x + CELL.x, z: corner.z + CELL.z };
};

/** The stations and the hospitals, each at the back of its square with its front to the forecourt. */
export function civic(lots: Lots) {
  STATIONS.forEach((yard, i) =>
    lots.add(landmark(`hq${i}`, cornerOf(yard), STATION, 25, buildStation)),
  );
  // And in the banks: over the vault, and over either counter.
  BANK_YARDS.forEach((yard, i) => {
    const corner = bankCorner(yard);
    [
      { x: 14, z: 5 },
      { x: 6, z: 15 },
      { x: 21, z: 15 },
    ].forEach((at, j) =>
      lots.add(
        landmark(
          `glim${2010 + i * 3 + j}`,
          { x: corner.x + at.x, z: corner.z + at.z },
          { width: 1, depth: 1, height: 27 },
          46,
          () => [{ partId: '3062b', color: 46, x: 0, y: 24, z: 0, rotation: 0 }],
        ),
      ),
    );
  });
  // The bulb in the cell, which is never off.
  STATIONS.forEach((yard, i) => {
    const at = cellOf(yard);
    lots.add(
      landmark(
        `glim${2000 + i}`,
        { x: at.x + 2, z: at.z },
        { width: 1, depth: 1, height: 21 },
        46,
        () => [{ partId: '3062b', color: 46, x: 0, y: 18, z: 0, rotation: 0 }],
      ),
    );
  });
  HOSPITALS.forEach((yard, i) =>
    lots.add(
      landmark(`hospital${i}`, { x: yard.x0 + 2, z: yard.z0 + 1 }, HOSPITAL, 15, buildHospital),
    ),
  );
  const put = (id: string, yard: Square, { color, build, ...size }: Drawn) =>
    lots.add(landmark(id, { x: yard.x0 + 2, z: yard.z0 + 1 }, size, color, build));
  const armory: Coat = { wall: 72, second: 0, trim: 0, roof: 0, accent: 25 };
  SHOP_YARDS.forEach((yard, i) => put(`shop${i}`, yard, awning(armory, 14)));
  BANK_YARDS.forEach((yard, i) =>
    lots.add(
      landmark(
        `shop${SHOP_YARDS.length + TAILOR_YARDS.length + i}`,
        bankCorner(yard),
        BANK,
        19,
        buildBank,
      ),
    ),
  );
  const tailor: Coat = { wall: 226, second: 15, trim: 15, roof: 5, accent: 5 };
  TAILOR_YARDS.forEach((yard, i) => put(`shop${SHOP_YARDS.length + i}`, yard, awning(tailor, 16)));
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

/** Vroom & Board: the showroom at the back of its lot, and two flags by the way in. */
export function dealer(lots: Lots) {
  lots.add(landmark('showroom0', SHOWROOM_AT, SHOWROOM, 15, buildShowroom, { quarters: 2 }));
  [4, 272].forEach((color, i) => {
    const at = { x: DEALER.x0 + (i ? 32 : 14), z: DEALER.z0 + 1 };
    lots.add(landmark(`flag${i}`, at, FLAG, color, () => buildFlag(color)));
  });
}
