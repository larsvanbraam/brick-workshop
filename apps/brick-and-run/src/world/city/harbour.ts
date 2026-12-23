import { hash2 } from '@brick-workshop/game/world/noise.ts';
import { JETTIES } from '../places/boats.ts';
import { buildContainers } from '../builds/buildings.ts';
import { spot } from '../map/coast.ts';
import { brickamiColumn } from '../map/column.ts';
import { SHIP, buildCrane, buildShip } from '../builds/landmarks.ts';
import { Lots, fits, landmark, SEA_LAYER } from './lots.ts';
import type { Placed } from './lots.ts';
import { jetty } from '../builds/manor.ts';
import { districtOf } from '../map/map.ts';
import { nearestRoad } from '../roads/roads.ts';

/** The docks: containers in rows, a ship at the quay under its cranes, and jetties for small boats. */

const CONTAINERS = [4, 1, 2, 14, 320, 272, 25, 71] as const;

/** Stacks of containers on the docks' open ground, in rows with lanes between. */
export function containerYard(seed: number, lots: Lots) {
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

/** The harbour: a container ship alongside the quay, and a row of gantry cranes. */
export function harbour(seed: number, lots: Lots) {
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

/** Jetties to board a boat from. Nothing knocks these down: they are how one gets home. */
export function moorings(lots: Lots) {
  JETTIES.forEach(({ x, z, length }, i) => {
    const { color, build, ...size } = jetty(length);
    lots.add(landmark(`mooring${i}`, { x, z }, size, color, build, { foot: SEA_LAYER * 3 }));
  });
}
