import { random } from '@brick-workshop/game/world/noise.ts';
import { buildAirliner } from '@brick-workshop/vehicles/airliner-model';
import { AIRFIELD, STANDS, STAND_Z } from '../places/airside.ts';
import { blockHeight, buildBlock } from '../builds/buildings.ts';
import type { BlockPlan } from '../builds/buildings.ts';
import { spot } from '../map/coast.ts';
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
} from '../builds/hangar.ts';
import type { Design as Drawn } from '../builds/homes.ts';
import { buildTower } from '../builds/landmarks.ts';
import { Lots, landmark, fromRight } from './lots.ts';
import { AIRPORT } from '../map/map.ts';

/** The airport, and the airstrip in the woods. */

/** The airport: the terminal along its forecourt, the tower, hangars and planes on their stands. */
export function airport(seed: number, lots: Lots) {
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
  // The outer two of the row stay at their stands; those between can be flown (see `map/map.ts`).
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
export function snapField(lots: Lots) {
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
