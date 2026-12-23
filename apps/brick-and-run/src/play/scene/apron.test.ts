import { describe, expect, it, vi } from 'vite-plus/test';
import { brickamiColumn } from '../../world/map/column.ts';
import { AIRPORT, VEHICLE_SPAWNS } from '../../world/map/map.ts';
import { brickamiStructures } from '../../world/city/structures.ts';
import { CARS, COUPLING, Flight, baggageTrains } from './apron.ts';
import type { Place } from './apron.ts';

// The first test to ask lays out the whole city.
vi.setConfig({ testTimeout: 30_000 });
const place = (): Place => ({ x: 0, z: 0, dx: 0, dz: 0 });

describe('the baggage tugs', () => {
  it('go round on the apron, clear of everything that stands there', () => {
    const lots = brickamiStructures(7).filter(({ id }) =>
      /^(apron|airliner|hangar|terminal|control|lamp|palm)/.test(id),
    );
    const parked = VEHICLE_SPAWNS.filter(({ kind }) => kind === 'airliner');
    for (const { track } of baggageTrains())
      for (let s = 0; s < track.length; s += 1) {
        const { x, z, dx, dz } = track.at(s, place());
        expect(Math.hypot(dx, dz)).toBeCloseTo(1);
        expect(brickamiColumn(7, Math.floor(x), Math.floor(z)).biome).toBe('pavement');
        const hit = lots.find(
          ({ bounds: b }) => x > b.x0 - 3 && x < b.x1 + 3 && z > b.z0 - 3 && z < b.z1 + 3,
        );
        expect(hit?.id, `at ${x},${z}`).toBeUndefined();
        // Wings and all: the airliners are 28 studs across and 31 long.
        for (const plane of parked)
          expect(Math.abs(plane.x - x) > 16 || Math.abs(plane.z - z) > 17, plane.id).toBe(true);
      }
  });

  it('stop for whoever stands in front of them, and then go on', () => {
    const [train] = baggageTrains();
    for (let i = 0; i < 120; i++) train!.step(1 / 30, []);
    expect(train!.speed).toBeGreaterThan(6);
    const { x, z } = train!.track.at(train!.distance + 14, place());
    const someone = [{ x, z, room: 4 }];
    for (let i = 0; i < 200; i++) train!.step(1 / 30, someone);
    expect(train!.speed).toBe(0);
    const at = train!.car(0, place());
    expect(Math.hypot(at.x - x, at.z - z)).toBeGreaterThan(4);
    for (let i = 0; i < 60; i++) train!.step(1 / 30, []);
    expect(train!.speed).toBeGreaterThan(5);
  });

  it('queue behind one another', () => {
    const trains = baggageTrains();
    const [first, second] = trains;
    const { x, z } = first!.track.at(first!.distance + 10, place());
    for (let i = 0; i < 3000; i++)
      trains.forEach((train) =>
        train.step(1 / 30, train === first ? [{ x, z, room: 4 }] : [], trains),
      );
    const { length } = first!.track;
    const gap = (first!.distance - second!.distance + length) % length;
    expect(second!.speed).toBe(0);
    expect(gap).toBeGreaterThan(CARS * COUPLING - 1);
  });
});

describe('the airliner nobody is on', () => {
  const fly = (things: { x: number; z: number; room: number }[] = [], seconds = 200) => {
    const flight = new Flight();
    const seen: (Place & { height: number; speed: number })[] = [];
    for (let t = 0; t < seconds; t += 1 / 30) {
      flight.step(1 / 30, things);
      if (flight.away > 0) {
        if (seen.length) break;
        continue;
      }
      const at = flight.track.at(flight.distance, place());
      seen.push({ ...at, height: flight.height, speed: flight.speed });
    }
    return { flight, seen };
  };

  it('lands, taxis round and takes off again, on the tarmac all the time it is down', () => {
    const { flight, seen } = fly();
    expect(flight.away).toBeGreaterThan(0);
    expect(seen[0]!.height).toBeGreaterThan(30);
    expect(seen.at(-1)!.height).toBeGreaterThan(60);
    const down = seen.filter(({ height }) => height === 0);
    expect(down.length).toBeGreaterThan(300);
    for (const { x, z } of down)
      expect(brickamiColumn(7, Math.floor(x), Math.floor(z)).biome, `${x},${z}`).toBe('road');
    // Never a jump from one frame to the next.
    for (let i = 1; i < seen.length; i++)
      expect(Math.abs(seen[i]!.height - seen[i - 1]!.height)).toBeLessThan(0.5);
    // Up before the runway ends.
    const off = seen.findIndex(({ height }, i) => i > 900 && height > 0);
    expect(seen[off]!.x).toBeLessThan(AIRPORT.runways[0]!.x1 - 100);
  });

  it('waits for the runway to be clear', () => {
    const { flight } = fly([{ x: 420, z: 2127, room: 9 }], 120);
    expect(flight.speed).toBe(0);
    expect(flight.away).toBeLessThanOrEqual(0);
  });
});
