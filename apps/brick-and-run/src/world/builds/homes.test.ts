import { describe, expect, it } from 'vite-plus/test';
import { getWorldBounds, validateAssembly } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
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
import type { Design } from './homes.ts';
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

import {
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

const SEATS = { lower: 1, upper: 322, crown: 25 };
const COAT = { wall: 15, second: 226, trim: 71, roof: 320, accent: 4 };
const DESIGNS: Record<string, Design> = {
  bungalow: bungalow(COAT),
  stilts: stilts(COAT),
  villa: villa(COAT),
  townhouse2: townhouse(COAT, 2),
  townhouse3: townhouse(COAT, 3),
  awning12: awning(COAT, 12),
  awning14: awning(COAT, 14),
  awning16: awning(COAT, 16),
  cup: diner(COAT, 'cup'),
  cake: diner(COAT, 'cake'),
  stack: diner(COAT, 'stack'),
  turret: turret(COAT),
  pumps: pumps(COAT),
  cabin: cabin(),
  lookout: lookout(),
  manorHall: manorHall(),
  manorWing: manorWing(),
  manorTower: manorTower(),
  fountain: fountain(),
  hedge: hedge(24),
  gatepost: gatepost(),
  parasol: parasol(),
  net: net(),
  gardenHouse: gardenHouse(),
  maze: maze(34),
  jetty: jetty(42),
  yacht: yacht(),
  barn: barn(),
  farmhouse: farmhouse(),
  silo10: grainSilo(10, 22),
  silo8: grainSilo(8, 15),
  tractorShed: tractorShed(),
  rails: rails(24),
  bale: bale(),
  haycart: haycart(),
  scarecrow: scarecrow(),
  farmSign: farmSign(),
  mill: mill(),
  balconies3: balconyHotel(COAT, 3),
  balconies6: balconyHotel(COAT, 6),
  rounded3: roundedHotel(COAT, 3),
  rounded5: roundedHotel(COAT, 5),
  court: courtHotel(COAT),
  sawtooth3: sawtooth(COAT, 3),
  sawtooth4: sawtooth(COAT, 4),
  tanks: tanks(COAT),
  powerhouse: powerhouse(COAT),
  silo: silo(COAT),
  corner: cornerTower(),
  curtain: curtain(36),
  drawbridge: drawbridge(),
  gatehouse: gatehouse(),
  greatHall: greatHall(),
  keep: keep(),
  wallStairs: wallStairs(),
  well: well(),
  stand: stand(SEATS),
  standGate: stand(SEATS, true),
  standShort: stand(SEATS, false, 18),
  standCorner: corner(SEATS),
  turretTower: turretTower(25),
  beacon: beacon(),
  floods: floods(),
  portal: portal(25),
  scoreboard: scoreboard(),
  dugout: dugout(1),
  booth: booth(1),
  banner: banner(1),
  propPlane: propPlane(14, 1),
  jet: jet(272),
  freighter: freighter(25),
  chopper: chopper(14, 0),
  tug: tug(),
  trailer: trailer(),
  tanker: tanker(),
  stairTruck: stairTruck(),
  crates: crates([4, 1, 14]),
  cones: cones(3),
  windsock: windsock(),
  jetBridge: jetBridge(),
  shed: shed(320),
  hut: hut(),
  fuelPump: fuelPump(),
};

const base: Brick[] = [];
for (let x = 0; x < 56; x += 2)
  for (let z = 0; z < 56; z += 2)
    base.push({ id: `base${x}-${z}`, partId: '3022', color: 2, x, y: 0, z, rotation: 0 });

describe('homes, shops, hotels and factories', () => {
  for (const [name, { width, depth, height, build }] of Object.entries(DESIGNS))
    it(`${name} stands up, and fills its lot`, () => {
      const pieces = build();
      const bricks = pieces.map((piece, index) => ({
        ...piece,
        id: `${name}${index}`,
        x: piece.x + 4,
        y: piece.y + 1,
        z: piece.z + 4,
      }));
      const wrong = validateAssembly({ name, bricks: [...base, ...bricks], buildArea: 56 }).map(
        ({ brickId, code }) => {
          const piece = pieces[Number(brickId?.slice(name.length))];
          return `${code} ${piece?.partId} ${piece?.x},${piece?.y},${piece?.z}`;
        },
      );
      expect(wrong.slice(0, 5)).toEqual([]);
      const bounds = pieces.map((piece) => getWorldBounds({ ...piece, id: '' }));
      expect(
        Math.min(...bounds.map((each) => Math.min(each.minX, each.minZ))),
      ).toBeGreaterThanOrEqual(0);
      expect(Math.max(...bounds.map((each) => each.maxX))).toBeLessThanOrEqual(width);
      expect(Math.max(...bounds.map((each) => each.maxZ))).toBeLessThanOrEqual(depth);
      expect(Math.max(...bounds.map((each) => each.maxY))).toBe(height);
    });
});
