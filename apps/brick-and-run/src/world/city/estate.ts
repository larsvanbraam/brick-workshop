import { buildPalm } from '../builds/buildings.ts';
import { brickamiColumn } from '../map/column.ts';
import { ESTATE } from '../places/estate.ts';
import type { Design as Drawn } from '../builds/homes.ts';
import { Lots, landmark, SEA_LAYER } from './lots.ts';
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
} from '../builds/manor.ts';
import { CITY_LAYER } from '../map/map.ts';

/** Loop Key: Bricksby Manor, facing the road, and everything in its grounds. */
export function estate(seed: number, lots: Lots) {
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
