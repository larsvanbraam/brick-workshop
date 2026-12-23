import { hash2 } from '@brick-workshop/game/world/noise.ts';
import { buildLamp, buildPalm, buildSignal } from '../builds/buildings.ts';
import { brickamiColumn } from '../map/column.ts';
import { estateGround } from '../places/estate.ts';
import { ICONS } from '../builds/icons.ts';
import { Lots, fits, landmark } from './lots.ts';
import type { Placed } from './lots.ts';
import {
  CITY_LAYER,
  ICON_SPOTS,
  ROADS,
  ROAD_WIDTH,
  VEHICLE_SPAWNS,
  districtOf,
} from '../map/map.ts';
import { nearestRoad } from '../roads/roads.ts';
import { POSTS } from '../roads/signals.ts';
import { TOWERS } from '../builds/towers.ts';

/** What stands along the streets besides buildings: lights, lampposts, palms and bridge towers. */

/** Whether something here would stand between a traffic light and whoever drives up to it. */
const hidesSignal = (x: number, z: number) =>
  POSTS.some(({ x: px, z: pz, approach: { dx, dz } }) => {
    const along = (x - px) * dx + (z - pz) * dz;
    const across = (x - px) * dz - (z - pz) * dx;
    return along > -2 && along < 14 && Math.abs(across) < 4;
  });

/** Traffic lights, before anything else is built: nothing may stand in front of them. */
export function trafficLights(lots: Lots) {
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
export function icons(seed: number, lots: Lots) {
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
export function lamps(seed: number, lots: Lots) {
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

/** Towers along the bridges, a pair every other piece, with a light on top. */
export function bridgeTowers(lots: Lots) {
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
export function palms(seed: number, lots: Lots) {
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
