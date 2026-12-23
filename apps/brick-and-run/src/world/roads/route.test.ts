import { describe, expect, it } from 'vite-plus/test';
import { lengthOf } from '@brick-workshop/game/map-route.ts';
import { JOBS } from '../../play/jobs/jobs.ts';
import { RACES } from '../../play/city/races.ts';
import { HOSPITALS, LANDMARKS, MAP_FILTERS, START, forecourt } from '../map/map.ts';
import { nearestRoad } from './roads.ts';
import { routeTo } from './route.ts';

describe('the way through the city', () => {
  it('keeps to the roads, from door to door', () => {
    const ends = [...JOBS.map(({ giver }) => giver), ...HOSPITALS.map(forecourt), RACES[2]!.start];
    for (const to of ends) {
      const line = routeTo(START, to);
      if (!line) continue;
      expect(line[0]).toEqual({ x: START.x, z: START.z });
      expect(line.at(-1)).toEqual({ x: to.x, z: to.z });
      const roads = line.slice(1, -1);
      for (let i = 0; i + 1 < roads.length; i++) {
        const [a, b] = [roads[i]!, roads[i + 1]!];
        const middle = nearestRoad((a.x + b.x) / 2, (a.z + b.z) / 2);
        expect(middle!.distance).toBeLessThan(2);
      }
      const straight = Math.hypot(to.x - START.x, to.z - START.z);
      expect(lengthOf(line)).toBeGreaterThanOrEqual(straight - 1);
      expect(lengthOf(line)).toBeLessThan(straight * 2.2 + 100);
    }
  });

  it('is not drawn for somewhere in plain sight', () => {
    expect(routeTo(START, { x: START.x + 20, z: START.z })).toBeNull();
  });

  it('is quick enough to be found while driving', () => {
    routeTo(START, { x: 400, z: 1700 });
    const from = performance.now();
    for (let i = 0; i < 50; i++) routeTo({ x: START.x + i, z: START.z }, { x: 400, z: 1700 });
    expect((performance.now() - from) / 50).toBeLessThan(4);
  });
});

it('every landmark can be hidden by one of the filters', () => {
  const ids = MAP_FILTERS.map(({ id }) => id);
  for (const { kind, name } of LANDMARKS) expect(ids, name).toContain(kind);
});
