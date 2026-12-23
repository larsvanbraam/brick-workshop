import { describe, expect, it, vi } from 'vite-plus/test';
import { Vector3 } from 'three';
import { validateAssembly } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import { buildAirliner } from '@brick-workshop/vehicles/airliner-model';
import { VEHICLES, isBoat } from '@brick-workshop/vehicles/vehicle';
import { Terrain } from '@brick-workshop/game/world/terrain.ts';
import { findSpawn } from '@brick-workshop/game/world/generate.ts';
import {
  buildBlock,
  buildContainers,
  buildKiln,
  buildLamp,
  buildPalm,
  buildSignal,
} from '../builds/buildings.ts';
import { SHIP, buildCrane, buildGoal, buildShip, buildTower } from '../builds/landmarks.ts';
import { brickamiColumn } from '../map/column.ts';
import { VENUES } from '../../play/trade/trade.ts';
import { spot } from '../map/coast.ts';
import { CLEARINGS, LAKE, LAYERS, SUMMIT, SUMMIT_LAYER, SUMMIT_ROAD } from '../places/wild.ts';
import { ICONS } from '../builds/icons.ts';
import { TOWERS } from '../builds/towers.ts';
import { lampLevel, streetLights } from './lights.ts';
import {
  HOSPITALS,
  HOUSE_YARDS,
  SHOP_YARDS,
  TAILOR_YARDS,
  HUB,
  ICON_SPOTS,
  LANDMARKS,
  ROADS,
  STATIONS,
  forecourt,
  TRAFFIC_COUNT,
  VEHICLE_SPAWNS,
} from '../map/map.ts';
import { JUNCTIONS, distancesTo, laneSpot, nearestRoad, towards } from '../roads/roads.ts';
import { POSTS, SIGNALS, crossingAt, lightAt, lightsAhead } from '../roads/signals.ts';
import { BRICKAMI_SOURCE } from '../source.ts';
import { brickamiStructures } from './structures.ts';
import { MAP_BOUNDS, MAP_STEP, drawBrickami } from '../map/minimap.ts';

const SEED = 7;
// The first test to ask lays out the whole city.
vi.setConfig({ testTimeout: 30_000 });

describe('Brickami', () => {
  it('is a large city by the sea', () => {
    let land = 0;
    for (let z = MAP_BOUNDS.z0; z < MAP_BOUNDS.z1; z += 10)
      for (let x = MAP_BOUNDS.x0; x < MAP_BOUNDS.x1; x += 10) {
        const column = brickamiColumn(SEED, x, z);
        expect(column.height).toBeLessThanOrEqual(LAYERS);
        if (!column.water) land++;
      }
    // Many times Brick Island's ground, in studs.
    expect(land * 100).toBeGreaterThan(1_400_000);
    // The open sea, the bay between the shores, and the marina.
    for (const { x, z } of [
      { x: 20, z: 1200 },
      { x: 2150, z: 1200 },
      spot(680, 700),
      spot(850, 1500),
      HUB,
    ])
      expect(brickamiColumn(SEED, Math.floor(x), Math.floor(z)).water, `${x},${z}`).toBeGreaterThan(
        0,
      );
  });

  it('paves every road, and joins them all up', () => {
    for (const road of ROADS)
      for (const [x, z, layer] of road.points) {
        const column = brickamiColumn(SEED, Math.floor(x), Math.floor(z));
        expect(column.biome, `${road.name} at ${x},${z}`).toBe('road');
        expect(column.height, road.name).toBe(layer);
      }
    for (const distance of distancesTo(0)) expect(distance).toBeLessThan(Infinity);
    for (const { id, next } of JUNCTIONS) {
      expect(next.length, `junction ${id}`).toBeGreaterThan(1);
      if (id) expect(distancesTo(0)[towards(id, 0)]!).toBeLessThan(distancesTo(0)[id]!);
    }
  });

  it('keeps traffic to the right', () => {
    for (const { id, x, z, next } of JUNCTIONS) {
      const lane = laneSpot(id, next[0]!, 0);
      // As the driver sees it, in the scene: right is ahead crossed with up.
      const [ahead, up] = [new Vector3(lane.dx, 0, -lane.dz), new Vector3(0, 1, 0)];
      const aside = new Vector3(lane.x - x, 0, -(lane.z - z));
      expect(aside.dot(ahead.cross(up))).toBeGreaterThan(3);
    }
  });

  it('starts on dry ground and parks vehicles clear of buildings', () => {
    const spawn = findSpawn(new Terrain(SEED, BRICKAMI_SOURCE));
    expect(brickamiColumn(SEED, Math.floor(spawn.x), Math.floor(spawn.z)).water).toBe(0);
    const parked = VEHICLE_SPAWNS.filter(
      (vehicle) => vehicle.x > 0 && !vehicle.rail && !isBoat(vehicle.kind),
    );
    expect(VEHICLE_SPAWNS.length - parked.length).toBeGreaterThan(TRAFFIC_COUNT);
    // Boats are parked on the water (see `boats.test.ts`).
    for (const { id, kind, x, z } of parked) {
      const ground = kind === 'tractor' ? ['field'] : ['road', 'pavement'];
      expect(ground, id).toContain(brickamiColumn(SEED, Math.floor(x), Math.floor(z)).biome);
      for (const structure of brickamiStructures(SEED)) {
        // Those in the showroom are inside it on purpose (see `dealer.test.ts`).
        if (structure.id === 'showroom0') continue;
        const { x0, z0, x1, z1 } = structure.bounds;
        const gap = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
        expect(gap, `${id} and ${structure.id}`).toBeGreaterThan(VEHICLES[kind].width / 2 + 0.4);
      }
    }
  });

  it('leaves whatever is parked a way out to the street, straight ahead', () => {
    const ahead = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] } as const;
    const solid = brickamiStructures(SEED);
    for (const { id, kind, x, z, heading } of VEHICLE_SPAWNS) {
      // The farm has no street, and a showroom has a window in front.
      if (x < 0 || !['car', 'racecar', 'ambulance'].includes(kind) || id.startsWith('fancy'))
        continue;
      const [dx, dz] = ahead[heading];
      const half = VEHICLES[kind].width / 2 + 0.3;
      let out = 0;
      while (
        brickamiColumn(SEED, Math.floor(x + dx * out), Math.floor(z + dz * out)).biome !== 'road'
      )
        expect(++out, `${id} finds a street`).toBeLessThan(30);
      const reach = (at: number, d: number) =>
        [
          at + Math.min(0, d * out) - (d ? 0 : half),
          at + Math.max(0, d * out) + (d ? 0 : half),
        ] as const;
      const [[x0, x1], [z0, z1]] = [reach(x, dx), reach(z, dz)];
      const inTheWay = solid.filter(
        ({ bounds: b }) => b.x0 < x1 && b.x1 > x0 && b.z0 < z1 && b.z1 > z0,
      );
      expect(
        inTheWay.map((each) => each.id),
        `in the way of ${id}`,
      ).toEqual([]);
    }
  });

  it('leads somewhere at both ends of every bridge', () => {
    for (const road of ROADS.filter((each) => each.bridge))
      for (const end of [road.points[0]!, road.points.at(-1)!]) {
        const junction = JUNCTIONS.find(({ x, z }) => Math.hypot(x - end[0], z - end[1]) < 1)!;
        expect(junction.next.length, road.name).toBeGreaterThan(1);
      }
  });

  it('has its landmarks where they belong, clear of the roads', () => {
    const structures = brickamiStructures(SEED);
    const all = (name: string) => structures.filter(({ id }) => id.startsWith(name));
    expect(all('stand').length).toBeGreaterThan(30);
    expect(all('terminal')).toHaveLength(9);
    expect(all('airliner')).toHaveLength(2);
    expect(all('crane').length).toBeGreaterThan(2);
    expect(all('ship')).toHaveLength(1);
    expect(all('ship')[0]!.bounds.z1 - all('ship')[0]!.bounds.z0).toBe(SHIP.length);
    for (const name of [
      'stand',
      'light',
      'terminal',
      'control',
      'hangar',
      'airliner',
      'apron',
      'crane',
    ])
      for (const { id, bounds } of all(name))
        for (const x of [bounds.x0, bounds.x1])
          for (const z of [bounds.z0, bounds.z1])
            expect(nearestRoad(x, z)?.distance ?? 99, id).toBeGreaterThan(7);
  });

  it('never shows green both ways, and gives everyone a turn', () => {
    expect(SIGNALS.length).toBeGreaterThan(40);
    for (const signal of SIGNALS.slice(0, 12)) {
      const greens = [0, 0];
      for (let time = 0; time < 26; time += 0.25) {
        const going = new Set(
          signal.approaches
            .filter((approach) => lightAt(signal, approach, time) !== 'red')
            .map(({ phase }) => phase),
        );
        expect(going.size).toBeLessThan(2);
        for (const phase of going) greens[phase]!++;
      }
      expect(Math.min(...greens)).toBeGreaterThan(30);
    }
  });

  it('puts its traffic lights on the pavement, facing the lane they stop', () => {
    const standing = new Set(brickamiStructures(SEED).map(({ id }) => id));
    for (const { id, x, z, signal, approach } of POSTS) {
      expect(standing.has(id)).toBe(true);
      expect(nearestRoad(Math.floor(x), Math.floor(z))!.distance, id).toBeGreaterThan(6.5);
      const { dx, dz } = approach;
      // Someone in the right-hand lane, twenty studs out and driving in.
      const [cx, cz] = [signal.x + dx * 20 - dz * 3, signal.z + dz * 20 + dx * 3];
      const seen = lightsAhead(cx, cz, -dx, -dz, 3);
      expect(seen?.light, id).toBe(lightAt(signal, approach, 3));
      expect(Math.hypot(x - cx, z - cz), id).toBeLessThan(11);
      // And nothing for whoever drives away from it.
      expect(lightsAhead(cx, cz, dx, dz, 3), id).toBeNull();
    }
  });

  it('lets people cross only while the cars are stopped', () => {
    for (const signal of SIGNALS.slice(0, 20))
      for (const approach of signal.approaches)
        for (const time of [0, 6, 12, 18, 24]) {
          const [x, z] = [signal.x + approach.dx * 10, signal.z + approach.dz * 10];
          const red = lightAt(signal, approach, time) === 'red';
          expect(crossingAt(x, z, time)).toBe(red ? 'walk' : 'wait');
          expect(crossingAt(signal.x, signal.z, time)).toBeNull();
        }
  });

  it('has streets of different houses and shops, not one over and over', () => {
    const shapes = new Set(
      brickamiStructures(SEED)
        .filter(({ id }) => /^b\d/.test(id))
        .map(({ bounds: { x0, x1, z0, z1, top } }) =>
          [Math.min(x1 - x0, z1 - z0), Math.max(x1 - x0, z1 - z0), top].join(),
        ),
    );
    expect(shapes.size).toBeGreaterThan(80);
  });

  it('has its shops and houses for sale, each with a marker and a drive in the clear', () => {
    const structures = brickamiStructures(SEED);
    for (const { id, x, z, garage, below } of VENUES)
      for (const at of [{ x, z, room: 1.5 }, ...(garage ? [{ ...garage, room: 4 }] : [])]) {
        const column = brickamiColumn(SEED, Math.floor(at.x), Math.floor(at.z));
        expect([column.biome, column.height], id).toEqual(['pavement', below ? 7 : 4]);
        expect(nearestRoad(at.x, at.z)?.distance ?? 99, id).toBeGreaterThan(6.5 + at.room);
        for (const { id: other, bounds } of structures)
          // A platform has a roof, high over it.
          if (!/^(underroof|glim)/.test(other))
            expect(
              at.x > bounds.x0 - at.room &&
                at.x < bounds.x1 + at.room &&
                at.z > bounds.z0 - at.room &&
                at.z < bounds.z1 + at.room,
              `${id} and ${other}`,
            ).toBe(false);
      }
    for (const yard of [...SHOP_YARDS, ...TAILOR_YARDS, ...HOUSE_YARDS])
      for (const cx of [yard.x0, yard.x1 - 1])
        for (const cz of [yard.z0, yard.z1 - 1])
          expect(nearestRoad(cx, cz)?.distance ?? 99).toBeGreaterThan(6.5);
  });

  it('has a hospital and a station on both sides of the bay, with room to wake up outside', () => {
    const structures = brickamiStructures(SEED);
    for (const squares of [HOSPITALS, STATIONS]) {
      expect(new Set(squares.map((square) => forecourt(square).x > HUB.x - 200)).size).toBe(2);
      for (const square of squares) {
        const { x, z } = forecourt(square);
        const column = brickamiColumn(SEED, Math.floor(x), Math.floor(z));
        expect([column.biome, column.height]).toEqual(['pavement', 4]);
        for (const { id, bounds } of structures)
          expect(
            x > bounds.x0 - 2 && x < bounds.x1 + 2 && z > bounds.z0 - 2 && z < bounds.z1 + 2,
            id,
          ).toBe(false);
        // The whole square is off the road.
        for (const cx of [square.x0, square.x1 - 1])
          for (const cz of [square.z0, square.z1 - 1])
            expect(nearestRoad(cx, cz)?.distance ?? 99).toBeGreaterThan(6.5);
      }
    }
  });

  it('has its one-off buildings, each near where the map says', () => {
    const structures = brickamiStructures(SEED);
    for (const { id, name } of [...ICONS, ...TOWERS]) {
      const found = structures.filter((each) => each.id === id);
      expect(found, name).toHaveLength(1);
      const { x0, x1, z0, z1 } = found[0]!.bounds;
      const at = ICON_SPOTS[id];
      expect(Math.hypot((x0 + x1) / 2 - at.x, (z0 + z1) / 2 - at.z), name).toBeLessThan(90);
    }
  });

  it('has its towers where the map marks them', () => {
    for (const { id, name } of TOWERS) {
      const mark = LANDMARKS.find((each) => each.name.startsWith(name))!;
      const { x0, x1, z0, z1 } = brickamiStructures(SEED).find((each) => each.id === id)!.bounds;
      expect(mark.x > x0 && mark.x < x1 && mark.z > z0 && mark.z < z1, name).toBe(true);
    }
  });

  it('has a mountain in its woods, and a road a car can take to the top', () => {
    const at = (x: number, z: number) => brickamiColumn(SEED, Math.floor(x), Math.floor(z));
    expect(at(SUMMIT.x, SUMMIT.z)).toMatchObject({ height: SUMMIT_LAYER, biome: 'snow' });
    expect(at(LAKE.x, LAKE.z).water).toBe(LAKE.level);
    const biomes = new Map<string, number>();
    for (let y = 60; y < 440; y += 6)
      for (let x = 130; x < 680; x += 6) {
        const { x: wx, z } = spot(x, y);
        const { biome } = at(wx, z);
        biomes.set(biome, (biomes.get(biome) ?? 0) + 1);
      }
    expect(biomes.get('forest')).toBeGreaterThan(1500);
    expect(biomes.get('rock')).toBeGreaterThan(150);
    // Never more than a layer at a time, all the way up its middle.
    let last = at(SUMMIT_ROAD[0]![0], SUMMIT_ROAD[0]![1]).height;
    for (let i = 0; i + 1 < SUMMIT_ROAD.length; i++) {
      const [a, b] = [SUMMIT_ROAD[i]!, SUMMIT_ROAD[i + 1]!];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let along = 0; along < length; along++) {
        const t = along / length;
        const column = at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
        expect(column.biome).toBe('road');
        expect(Math.abs(column.height - last)).toBeLessThan(2);
        last = column.height;
      }
    }
    for (const { x, z, layer } of Object.values(CLEARINGS))
      for (const [dx, dz] of [
        [-7, -7],
        [7, 7],
      ])
        expect(at(x + dx!, z + dz!).height).toBe(layer);
  });

  it('lights its streets, from dusk to dawn', () => {
    const lights = streetLights(SEED);
    for (const kind of ['lamp', 'tower', 'flood'])
      expect(lights.filter((light) => light.kind === kind).length, kind).toBeGreaterThan(3);
    expect(lights.length).toBeGreaterThan(400);
    expect([0.5, 0.35, 0.8, 0, 0.2].map(lampLevel)).toEqual([0, 0, 1, 1, 1]);
  });

  it('fills its streets with buildings', () => {
    const buildings = brickamiStructures(SEED).filter((each) => each.block !== false);
    expect(buildings.length).toBeGreaterThan(1200);
  });

  it('builds buildings that stand up', () => {
    const base: Brick[] = [];
    for (let x = 0; x < 80; x += 2)
      for (let z = 0; z < 80; z += 2)
        base.push({ id: `base${x}-${z}`, partId: '3022', color: 2, x, y: 0, z, rotation: 0 });
    const plain = { ground: 72, wall: 19, shade: 28, trim: 15, frame: 15, glass: 47, accent: 4 };
    const builds = {
      tank: buildBlock({ ...plain, width: 10, depth: 8, storeys: 3, rooftop: 'tank' }, () => 0.5),
      sign: buildBlock({ ...plain, width: 12, depth: 10, storeys: 2, rooftop: 'sign' }, () => 0.5),
      vents: buildBlock(
        { ...plain, width: 14, depth: 12, storeys: 1, rooftop: 'vents' },
        () => 0.1,
      ),
      garden: buildBlock(
        { ...plain, width: 10, depth: 8, storeys: 1, rooftop: 'garden' },
        () => 0.5,
      ),
      bays: buildBlock(
        { ...plain, width: 24, depth: 14, storeys: 2, rooftop: 'none', bays: true },
        () => 0.5,
      ),
      fin: buildBlock({ ...plain, width: 14, depth: 8, storeys: 2, rooftop: 'fin' }, () => 0.5),
      kiln: buildKiln(18),
      palm: buildPalm(8),
      lamp: buildLamp(),
      signal: buildSignal(),
      goal: buildGoal(),
      control: buildTower(),
      airliner: buildAirliner(4),
      crane: buildCrane(),
      ship: buildShip([4, 1]),
      containers: buildContainers([4, 1, 14]),
    };
    for (const [name, pieces] of Object.entries(builds)) {
      const bricks = pieces.map((piece, index) => ({
        ...piece,
        id: `${name}${index}`,
        x: piece.x + 2,
        y: piece.y + 1,
        z: piece.z + 2,
      }));
      expect(
        validateAssembly({ name, bricks: [...base, ...bricks], buildArea: 80 }).slice(0, 4),
        name,
      ).toEqual([]);
    }
  });

  it('draws its map', () => {
    const size = (MAP_BOUNDS.x1 - MAP_BOUNDS.x0) * (MAP_BOUNDS.z1 - MAP_BOUNDS.z0);
    expect(drawBrickami(SEED)).toHaveLength((size / MAP_STEP ** 2) * 4);
  });
});
