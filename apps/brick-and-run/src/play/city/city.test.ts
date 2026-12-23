import { describe, expect, it, vi } from 'vite-plus/test';
import { validateAssembly } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import { random } from '@brick-workshop/game/world/noise.ts';
import { MINIFIG_PARTS } from '@brick-workshop/render/minifig-parts';
import { Terrain } from '@brick-workshop/game/world/terrain.ts';
import { BRICKAMI_SOURCE } from '../../world/source.ts';
import { brickamiColumn } from '../../world/map/column.ts';
import { CITY_PARTS } from '../../world/parts.ts';
import { RAMPS, RAMP_SIZE, RUN, footprintOf, stuntRamp } from '../../world/roads/ramps.ts';
import { JUNCTIONS, nearestJunction, nearestRoad, wayTo } from '../../world/roads/roads.ts';
import { brickamiStructuresIn, structureTop } from '../../world/city/structures.ts';
import { readCity } from './useTown.ts';
import { CREW, Corners, GANGS, PATIENCE, TURFS, memberId, standsOf } from './gangs.ts';
import { advance, begin } from '../jobs/jobs.ts';
import { COUNTDOWN, RACES, RaceRun, clock, paceFor, raceAt } from './races.ts';
import { nextPatrol, nextRescue } from './shifts.ts';
import { Stunts } from './stunts.ts';

const SEED = 7;
// The first test to ask lays out the whole city.
vi.setConfig({ testTimeout: 30_000 });

describe('stunt ramps', () => {
  const terrain = new Terrain(SEED, BRICKAMI_SOURCE);
  it('hold together', () => {
    const base: Brick[] = [];
    for (let x = 0; x < 16; x += 2)
      for (let z = 0; z < 16; z += 2)
        base.push({ id: `base${x}-${z}`, partId: '3022', color: 2, x, y: 0, z, rotation: 0 });
    const pieces = stuntRamp();
    const bricks = pieces.map((piece, i) => ({
      ...piece,
      id: `ramp${i}`,
      x: piece.x + 4,
      y: piece.y + 1,
      z: piece.z + 4,
    }));
    expect(validateAssembly({ name: 'ramp', bricks: [...base, ...bricks], buildArea: 16 })).toEqual(
      [],
    );
    for (const { partId } of pieces) expect(CITY_PARTS).toContain(partId);
  });

  it('have a level, open way up to them and somewhere to land', () => {
    for (const ramp of RAMPS) {
      const { x, z, dx, dz, name, id } = ramp;
      const ends = [-RUN.up, RUN.out].map((along) => [x + dx * along, z + dz * along] as const);
      const side = RAMP_SIZE.width / 2;
      const [x0, x1] = [Math.min(ends[0]![0], ends[1]![0]), Math.max(ends[0]![0], ends[1]![0])];
      const [z0, z1] = [Math.min(ends[0]![1], ends[1]![1]), Math.max(ends[0]![1], ends[1]![1])];
      const [ox, oz] = dx ? [0, side] : [side, 0];
      const there = brickamiStructuresIn(SEED, x0 - ox, z0 - oz, x1 + ox, z1 + oz);
      expect(
        there.map((structure) => structure.id),
        name,
      ).toEqual([id]);
      expect(terrain.treesIn(x0 - ox, z0 - oz, x1 + ox, z1 + oz), name).toEqual([]);
      const heights = new Set<number>();
      for (let along = -RUN.up; along <= RUN.out; along += 2)
        for (const s of [-side, 0, side]) {
          const at = brickamiColumn(
            SEED,
            Math.floor(x + dx * along + dz * s),
            Math.floor(z + dz * along + dx * s),
          );
          expect(at.water, name).toBeFalsy();
          heights.add(at.height);
        }
      expect(heights.size, name).toBe(1);
      // Traffic does not drive over it.
      const foot = footprintOf(ramp);
      const middle = nearestRoad(foot.x + foot.width / 2, foot.z + foot.depth / 2);
      expect(middle?.distance ?? 99, name).toBeGreaterThan(9);
    }
  });

  it('count a jump by how far it goes', () => {
    const [ramp] = RAMPS;
    const { x, z, dx, dz, need } = ramp!;
    const fly = (studs: number) => {
      const stunts = new Stunts();
      const at = (along: number, grounded: boolean) => ({
        x: x + dx * along,
        z: z + dz * along,
        grounded,
      });
      expect(stunts.step(at(8, true))).toBeNull();
      expect(stunts.step(at(11, false))).toBeNull();
      expect(stunts.step(at(11 + studs / 2, false))).toBeNull();
      return stunts.step(at(11 + studs, true));
    };
    expect(fly(need + 2)).toMatchObject({ good: true, studs: need + 2 });
    expect(fly(need - 4)?.good).toBe(false);
    expect(fly(3)).toBeNull();
  });
});

describe('races', () => {
  it('go from corner to corner, and start on a road', () => {
    for (const { by, start, gates, name, field, id } of RACES) {
      expect(raceAt(start.x, start.z)?.id).toBe(id);
      if (by !== 'wheels') continue;
      expect(nearestRoad(start.x, start.z)!.distance, name).toBeLessThan(5);
      expect(field).toHaveLength(3);
      let from = nearestJunction(start.x, start.z);
      for (const gate of gates) {
        const to = nearestJunction(gate.x, gate.z);
        const { x, z } = JUNCTIONS[to]!;
        // The others look for the corner itself: it has to be where the gate is.
        expect(Math.hypot(x - gate.x, z - gate.z), name).toBeLessThan(8);
        expect(wayTo(from, to).at(-1), name).toBe(to);
        from = to;
      }
    }
  });

  it('hang their rings clear of everything', () => {
    for (const { by, gates, start } of RACES) {
      if (by !== 'wings') continue;
      let last = { ...start, y: 14 };
      for (const gate of gates) {
        const to = { ...gate, y: gate.y! };
        const steps = Math.ceil(Math.hypot(to.x - last.x, to.z - last.z) / 6);
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          const [x, z] = [last.x + (to.x - last.x) * t, last.z + (to.z - last.z) * t];
          const y = last.y + (to.y - last.y) * t;
          const ground = brickamiColumn(SEED, Math.floor(x), Math.floor(z)).height * 1.2;
          expect(ground + 3, `ground at ${Math.round(x)},${Math.round(z)}`).toBeLessThan(y);
          for (const structure of brickamiStructuresIn(SEED, x - 5, z - 5, x + 5, z + 5))
            expect(
              structureTop(structure) * 0.4,
              `${structure.id} at ${Math.round(x)},${Math.round(z)}`,
            ).toBeLessThan(y);
        }
        last = to;
      }
    }
  });

  const race = RACES[0]!;
  const away = { ...race.start, next: 0, done: false };
  const go = (others = [away]) => {
    const run = new RaceRun(race);
    expect(run.step(COUNTDOWN - 0.1, race.start, others)).toBe('going');
    expect(run.step(0.2, race.start, others)).toBe('start');
    return run;
  };

  it('are won by whoever is through every gate first', () => {
    const run = go();
    race.gates.forEach((gate, i) => {
      const last = i === race.gates.length - 1;
      const news = run.step(5, gate, [away]);
      if (last) expect(news).toMatchObject({ place: 1, won: true, pay: race.pay });
      else expect(news).toBe('gate');
    });
  });

  it('know who is ahead, and pay less for coming second', () => {
    const home = { ...race.gates.at(-1)!, next: race.gates.length - 1, done: true };
    const run = go();
    run.step(1, race.start, [home]);
    expect(run.place).toBe(2);
    let news;
    for (const gate of race.gates) news = run.step(5, gate, [home]);
    expect(news).toMatchObject({ place: 2, won: false });
    expect((news as { pay: number }).pay).toBeLessThan(race.pay);
  });

  it('are over for whoever gets out, and close for whoever does not', () => {
    const run = go();
    expect(run.step(4, null, [away])).toBe('going');
    expect(run.step(7, null, [away])).toBe('left');
    expect(paceFor(20, 200)).toBeLessThan(20);
    expect(paceFor(20, -200)).toBeGreaterThan(20);
    expect(clock(83.46)).toBe('1:23.4');
  });
});

describe('shifts', () => {
  it('fetch patients from the kerb, more of them as it goes on, and take them to a hospital', () => {
    const dice = random(5);
    const here = { x: 1482, z: 1160 };
    expect(nextRescue(here, 0, dice).steps).toHaveLength(2);
    expect(nextRescue(here, 9, dice).steps).toHaveLength(4);
    for (let round = 0; round < 12; round++) {
      const { steps, pay } = nextRescue(here, round, dice);
      expect(pay).toBeGreaterThan(100);
      for (const { rider, x, z } of steps.slice(0, -1)) {
        expect(nearestRoad(x, z)!.distance).toBeLessThan(6);
        // On the pavement, off the road.
        expect(nearestRoad(rider!.x, rider!.z)!.distance).toBeGreaterThan(6.5);
        expect(MINIFIG_PARTS).toContain(rider!.outfit.head);
        expect(MINIFIG_PARTS).toContain(rider!.outfit.headgear!.part);
      }
    }
  });

  it('only take somebody aboard at a standstill', () => {
    const call = nextRescue({ x: 1482, z: 1160 }, 0, random(8));
    const { x, z } = call.steps[0]!;
    const at = { x, z, driving: true, heat: 0 };
    expect(advance(call, begin(call), { ...at, speed: 12 }, 0.1).outcome).toBe('going');
    expect(advance(call, begin(call), { ...at, speed: 0.5 }, 0.1).outcome).toBe('step');
  });

  it('send a patrol car after somebody a few streets off', () => {
    const dice = random(4);
    for (let round = 0; round < 8; round++) {
      const [step] = nextPatrol({ x: 1482, z: 1160 }, round, dice).steps;
      expect(step!.kind).toBe('stop');
      const away = Math.hypot(step!.car!.x - 1482, step!.car!.z - 1160);
      expect(away).toBeGreaterThan(40);
      expect(away).toBeLessThan(270);
      expect(step!.route!.length).toBeGreaterThan(3);
    }
  });
});

describe('gangs', () => {
  it('stand on open ground', () => {
    for (const turf of TURFS)
      for (const { x, z } of standsOf(turf)) {
        const column = brickamiColumn(SEED, Math.floor(x), Math.floor(z));
        expect(column.water, turf.name).toBeFalsy();
        expect(column.biome, turf.name).not.toBe('road');
        expect(
          brickamiStructuresIn(SEED, x - 1, z - 1, x + 1, z + 1).map(({ id }) => id),
          turf.name,
        ).toEqual([]);
      }
    for (const { outfits } of Object.values(GANGS))
      for (const { head, headgear } of outfits) {
        expect(MINIFIG_PARTS).toContain(head);
        expect(MINIFIG_PARTS).toContain(headgear!.part);
      }
  });

  it('warn first, then turn on whoever stays, and let go of whoever leaves', () => {
    const corners = new Corners();
    const [turf] = TURFS;
    expect(corners.step(0.1, null)).toBeNull();
    expect(corners.step(0.1, turf!)?.kind).toBe('warn');
    expect(corners.step(PATIENCE.seconds - 1, turf!)).toBeNull();
    expect(corners.step(2, turf!)?.kind).toBe('turn');
    expect(corners.cross).toBe(turf!.id);
    corners.step(0.1, { x: turf!.x + 100, z: turf!.z });
    expect(corners.cross).toBeNull();
  });

  it('lose their corner once all of them are apart, and it pays', () => {
    const corners = new Corners();
    const [turf] = TURFS;
    expect(corners.provoke(turf!.id)?.kind).toBe('turn');
    for (let i = 0; i < CREW; i++)
      expect(corners.knock(memberId(turf!.id, i))?.id).toBe(i === CREW - 1 ? turf!.id : undefined);
    expect(corners.held.has(turf!.id)).toBe(true);
    expect(corners.step(180, null)).toBeNull();
    expect(corners.step(0.1, turf!)).toMatchObject({ kind: 'pay', studs: 60 });
    expect(corners.step(0.1, turf!)).toBeNull();
    expect(new Corners(['turf0', 'nowhere']).held.size).toBe(1);
  });
});

describe('the save game', () => {
  it('keeps what was won, and makes nothing of nonsense', () => {
    const kept = {
      held: ['turf0'],
      won: ['ring'],
      best: { ring: 61.2 },
      jumps: { ramp3: 24 },
      rounds: { rescue: 4 },
    };
    expect(readCity(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
    const none = { held: [], won: [], best: {}, jumps: {}, rounds: {} };
    expect(readCity(undefined)).toEqual(none);
    expect(readCity({ held: 3, won: [1], best: { ring: 'fast' }, jumps: null })).toEqual(none);
  });
});
