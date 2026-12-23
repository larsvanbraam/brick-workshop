import { describe, expect, it, vi } from 'vite-plus/test';
import { getWorldBounds, validateAssembly } from '@brick-workshop/engine';
import { METRO_TRAIN } from '@brick-workshop/vehicles/metro-model';
import { parkTrain } from '@brick-workshop/vehicles/rail';
import { parkVehicle } from '@brick-workshop/vehicles/vehicle';
import { WalkWorld } from '@brick-workshop/walk/walk';
import {
  Conductor,
  landing,
  middleOfTrain,
  nextStop,
  platform,
  street,
  studsTo,
  throughStairs,
  waitingAt,
} from '../../play/metro/metro.ts';
import { VENUES, offersAt } from '../../play/trade/trade.ts';
import { brickamiColumn } from '../map/column.ts';
import { METRO_STOPS, SQUARES, STAIRS } from '../map/map.ts';
import { metroEntrance } from './metro.ts';
import { locate } from '../map/minimap.ts';
import { nearestRoad } from '../roads/roads.ts';
import { brickamiStructures } from '../city/structures.ts';
import {
  BACK,
  DECK,
  EXIT,
  PLATFORM,
  RAILS,
  STOPS,
  alongLine,
  isUnder,
  metroLine,
} from './under.ts';

const SEED = 7;
vi.setConfig({ testTimeout: 30_000 });
const column = (x: number, z: number) => brickamiColumn(SEED, Math.floor(x), Math.floor(z));

describe('the metro line', () => {
  const { path } = metroLine();

  it('is a loop that passes every stop', () => {
    expect(path.closed).toBe(true);
    expect(METRO_STOPS).toHaveLength(STOPS.length);
    for (const stop of STOPS) {
      const at = path.pointAt(stop.distance);
      expect(Math.hypot(at.x - stop.x, at.z - stop.z)).toBeLessThan(1);
      expect(alongLine(stop.x, stop.z)).toBeCloseTo(stop.distance, 0);
    }
  });

  it('runs on a level bed all the way, with room for the train', () => {
    for (let along = 0; along < path.length; along += 3) {
      const { x, z, angle } = path.pointAt(along);
      if (!isUnder(z)) continue;
      const turn = (angle * Math.PI) / 180;
      for (const side of [-3.5, 0, 3.5])
        expect(column(x - Math.sin(turn) * side, z + Math.cos(turn) * side).height).toBe(2);
      // Rock or a platform either side of it, so nothing of the world outside shows.
      for (const side of [-9.5, 9.5])
        expect(column(x - Math.sin(turn) * side, z + Math.cos(turn) * side).height).toBeGreaterThan(
          2,
        );
    }
  });

  it('has a roof over all of it', () => {
    const roofs = brickamiStructures(SEED).filter(({ id }) => /^under(roof|bend|exit)/.test(id));
    const covered = (x: number, z: number) =>
      roofs.some(({ bounds: b }) => x >= b.x0 && x < b.x1 && z >= b.z0 && z < b.z1);
    for (let along = 0; along < path.length; along += 5) {
      const { x, z, angle } = path.pointAt(along);
      if (!isUnder(z)) continue;
      const turn = (angle * Math.PI) / 180;
      for (const side of [-4.5, 0, 4.5])
        expect(covered(x - Math.sin(turn) * side, z + Math.cos(turn) * side), `${along}`).toBe(
          true,
        );
    }
    STOPS.forEach((stop, index) => {
      for (const dx of [-34, 0, 34])
        expect(covered(stop.x + dx, stop.z + stop.out * 17)).toBe(true);
      expect(covered(stop.x, stop.z + stop.out * 26), `exit ${index}`).toBe(true);
    });
  });

  it('shows riders on the map where the city is over them', () => {
    STOPS.forEach((stop, i) => {
      const { square } = METRO_STOPS[i]!;
      const at = locate(stop.x, stop.z);
      expect(at.x).toBeCloseTo((square.x0 + square.x1) / 2, 0);
    });
    expect(locate(500, 900)).toEqual({ x: 500, z: 900 });
  });

  it('takes riders over the map without a jump, and no faster than its corner can show', () => {
    const at = (along: number) => {
      const { x, z } = path.pointAt(along);
      return { ...locate(x, z), under: isUnder(z) };
    };
    let last = at(0);
    for (let along = 1; along <= path.length; along++) {
      const now = at(along);
      const gone = Math.hypot(now.x - last.x, now.z - last.z);
      // Of the corner map's width, by the stud: some four studs a stud, on a map four times as wide.
      if (now.under === last.under)
        expect(gone / (now.span ?? 220), `${along}`).toBeLessThan(0.008);
      else expect(gone, `${along}`).toBeLessThan(12);
      last = now;
    }
  });
});

describe('the metro bridge', () => {
  const { path } = metroLine();
  const open: { x: number; z: number }[] = [];
  for (let along = 0; along < path.length; along += 2) {
    const at = path.pointAt(along);
    if (!isUnder(at.z)) open.push(at);
  }

  it('carries the line over the bay, between two stops', () => {
    expect(open.length * 2).toBeGreaterThan(550);
    const wet = open.filter(({ x, z }) => column(x, z).water > 0);
    expect(wet.length * 2).toBeGreaterThan(200);
    expect(studsTo(STOPS[2]!.distance, 3)).toBeCloseTo(224 + 624, 0);
  });

  it('has a deck or rock under all of it, and nothing in the way of the train', () => {
    const near = brickamiStructures(SEED).filter(
      ({ id, bounds: b }) =>
        !id.startsWith('rail-open') && b.z0 < RAILS.z + 12 && b.z1 > RAILS.z - 12,
    );
    const pieces = near.flatMap((structure) =>
      structure.pieces().map((piece) => ({ id: piece.id, ...getWorldBounds(piece) })),
    );
    for (const { x } of open) {
      const ground = column(x, RAILS.z).height;
      const held =
        ground === DECK ||
        pieces.some(
          (b) =>
            b.minX <= x &&
            b.maxX >= x &&
            b.minZ < RAILS.z &&
            b.maxZ > RAILS.z &&
            b.maxY === DECK * 3,
        );
      expect(held, `${x}`).toBe(true);
      expect(ground, `${x}`).toBeLessThanOrEqual(DECK);
    }
    const from = Math.min(...open.map(({ x }) => x));
    const to = Math.max(...open.map(({ x }) => x));
    const hits = pieces.filter(
      (b) =>
        b.maxX > from + 1 &&
        b.minX < to &&
        b.maxZ > RAILS.z - 4 &&
        b.minZ < RAILS.z + 4 &&
        b.minY < DECK * 3 + 30 &&
        b.maxY > DECK * 3 + 1,
    );
    expect(hits.slice(0, 4)).toEqual([]);
  });

  it('leaves the roads under it clear', () => {
    for (const { id, bounds } of brickamiStructures(SEED))
      if (id.startsWith('rail-pier'))
        for (const x of [bounds.x0, bounds.x1])
          for (const z of [bounds.z0, bounds.z1])
            expect(nearestRoad(x, z)?.distance ?? 99, id).toBeGreaterThan(9);
  });
});

describe('the metro stops', () => {
  it('has stairs in the street, clear of everything else', () => {
    const structures = brickamiStructures(SEED);
    METRO_STOPS.forEach(({ name, square }, i) => {
      for (const x of [square.x0, square.x1 - 1])
        for (const z of [square.z0, square.z1 - 1]) {
          expect(nearestRoad(x, z)?.distance ?? 99, name).toBeGreaterThan(6.5);
          expect(column(x, z).height, name).toBe(4);
        }
      for (const other of SQUARES)
        if (other !== square)
          expect(
            other.x0 < square.x1 &&
              square.x0 < other.x1 &&
              other.z0 < square.z1 &&
              square.z0 < other.z1,
            name,
          ).toBe(false);
      for (const { id, bounds } of structures)
        if (id !== `metro${i}`)
          expect(
            bounds.x0 < square.x1 &&
              square.x0 < bounds.x1 &&
              bounds.z0 < square.z1 &&
              square.z0 < bounds.z1,
            `${name} and ${id}`,
          ).toBe(false);
      // Down a step at a time, to where they lead on.
      const { x } = street(square);
      let last = 4;
      for (let z = square.z0 + STAIRS.front; z >= square.z0 + STAIRS.front - STAIRS.deep; z--) {
        expect(last - column(x, z).height).toBeLessThan(2);
        last = column(x, z).height;
      }
      expect(last).toBe(1);
      expect(throughStairs({ x, z: square.z0 + STAIRS.front - 7 })).toEqual({
        stop: i,
        to: 'platform',
      });
      expect(throughStairs(street(square))).toBeNull();
    });
  });

  it('comes out on a platform, with a way back up', () => {
    STOPS.forEach((stop, i) => {
      const at = platform(i);
      expect(isUnder(at.z)).toBe(true);
      expect(column(at.x, at.z).height).toBe(PLATFORM);
      expect(waitingAt(at)).toBe(i);
      expect(throughStairs(at)).toBeNull();
      expect(throughStairs({ x: stop.x, z: stop.z + stop.out * 31.5 })).toEqual({
        stop: i,
        to: 'street',
      });
    });
  });

  it('puts one down on the other stairs, clear of going straight back', () => {
    STOPS.forEach((stop, i) => {
      for (const to of ['street', 'platform'] as const) {
        const { x, z, layer, yaw } = landing(i, to);
        expect(column(x, z).height, `${to} ${i}`).toBe(layer);
        expect(throughStairs({ x, z })).toBeNull();
        // Looking the way out of them: to the street, or to the track.
        const ahead = { x, z: z + Math.cos(yaw) * 6 };
        expect(throughStairs(ahead)).toBeNull();
        if (to === 'platform')
          expect(Math.abs(ahead.z - stop.z)).toBeLessThan(Math.abs(z - stop.z));
        else expect(column(ahead.x, ahead.z).height).toBe(4);
      }
      // A step at a time all the way up, with room to stand under its roof.
      const roof = brickamiStructures(SEED).find(({ id }) => id === `underexit${i}`)!.bounds.bottom;
      const pieces = brickamiStructures(SEED)
        .filter(({ id }) => new RegExp(`^under(roof|exit|shaft|sign|wall)${i}(s|$)`).test(id))
        .flatMap((structure) => structure.pieces().map((piece) => getWorldBounds(piece)));
      for (let u = BACK - 3; u < BACK + EXIT.deep - 2; u += 0.25) {
        const z = stop.z + stop.out * u;
        const foot = 3 * Math.max(column(stop.x, z - 0.7).height, column(stop.x, z + 0.7).height);
        const hit = pieces.some(
          (b) =>
            b.minX < stop.x + 0.7 &&
            b.maxX > stop.x - 0.7 &&
            b.minZ < z + 0.7 &&
            b.maxZ > z - 0.7 &&
            b.minY < foot + 12 &&
            b.maxY > foot,
        );
        expect(hit, `stop ${i}, ${u} studs out`).toBe(false);
      }
      let last = PLATFORM;
      for (let u = BACK; u < BACK + EXIT.deep; u++) {
        const { height } = column(stop.x, stop.z + stop.out * u + (stop.out < 0 ? -0.5 : 0.5));
        expect(height - last).toBeLessThan(2);
        expect((roof - height * 3) * 0.4).toBeGreaterThan(5);
        last = height;
      }
    });
  });

  it('sells tickets to every other stop', () => {
    const purse = {
      studs: 10,
      carried: new Map(),
      armor: 0,
      owned: new Set<string>(),
      tills: new Map(),
    };
    const offers = offersAt(
      VENUES.find(({ id }) => id === 'metro2')!,
      purse,
    );
    expect(offers).toHaveLength(METRO_STOPS.length);
    expect(offers[0]).toMatchObject({ id: 'down', free: true, price: 0 });
    expect(offers[1]!.id).toBe('ride3');
    expect(offers.every(({ no }) => !no)).toBe(true);
    expect(
      offersAt(
        VENUES.find(({ id }) => id === 'under2')!,
        { ...purse, studs: 0 },
      )[1]!.no,
    ).toBeTruthy();
  });

  it('stands up', () => {
    const { build, width, depth, height } = metroEntrance(1);
    const base = Array.from({ length: 100 }, (_, i) => ({
      id: `base${i}`,
      partId: '3022',
      color: 2,
      x: (i % 10) * 2,
      y: 0,
      z: Math.floor(i / 10) * 2,
      rotation: 0 as const,
    }));
    const bricks = build().map((piece, i) => ({
      ...piece,
      id: `m${i}`,
      x: piece.x + 2,
      y: piece.y + 1,
      z: piece.z + 2,
    }));
    expect(
      validateAssembly({ name: 'metro', bricks: [...base, ...bricks], buildArea: 20 }).slice(0, 4),
    ).toEqual([]);
    const bounds = bricks.map((brick) => getWorldBounds(brick));
    expect(Math.max(...bounds.map(({ maxX }) => maxX)) - 2).toBe(width);
    expect(Math.max(...bounds.map(({ maxZ }) => maxZ)) - 2).toBe(depth);
    expect(Math.max(...bounds.map(({ maxY }) => maxY)) - 1).toBe(height);
  });
});

describe('the train', () => {
  it('comes when it is called, and stops at the platform', () => {
    const train = Object.assign(parkVehicle('metro', 'metro', 0, 0, 0), {
      rail: { path: metroLine().path, spec: METRO_TRAIN, train: parkTrain(140) },
    });
    const walk = new WalkWorld([], 128, Infinity);
    const conductor = new Conductor(train);
    for (const stop of [0, 5, 6, 2]) {
      conductor.call(stop);
      let seconds = 0;
      for (; seconds < 30; seconds += 1 / 60) conductor.step(walk, 1 / 60);
      expect(Math.abs(studsTo(middleOfTrain(train), stop)), `stop ${stop}`).toBeLessThan(1);
      expect(Math.abs(train.speed)).toBeLessThan(0.1);
      expect(nextStop(middleOfTrain(train)).index).toBe((stop + 1) % STOPS.length);
    }
  });
});
