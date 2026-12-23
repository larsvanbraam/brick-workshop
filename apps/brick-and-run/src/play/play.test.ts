import { describe, expect, it, vi } from 'vite-plus/test';
import { MINIFIG_PARTS } from '@brick-workshop/render/minifig-parts';
import { Terrain } from '@brick-workshop/game/world/terrain.ts';
import { parkVehicle } from '@brick-workshop/vehicles/vehicle';
import { WalkWorld } from '@brick-workshop/walk/walk';
import { BOATS } from '../world/places/boats.ts';
import { random } from '@brick-workshop/game/world/noise.ts';
import { brickamiColumn } from '../world/map/column.ts';
import { HUB, START } from '../world/map/map.ts';
import { SIGNALS, STOP_LINE, lightAt } from '../world/roads/signals.ts';
import { residentsOf, wanderRules } from '@brick-workshop/game/npcs.ts';
import { nearestRoad } from '../world/roads/roads.ts';
import { BRICKAMI_SOURCE } from '../world/source.ts';
import { brickamiStructures } from '../world/city/structures.ts';
import { COOL_SECONDS, SEPARATE_SECONDS, calm, cause, heatLevel, stepHeat } from './police/heat.ts';
import { STAGES } from '@brick-workshop/vehicles/shed';
import { Damage, FUSE, SMOKES, knockDamage } from './wrecks/damage.ts';
import { JOBS, LOST_BRICKS, advance, begin, nextFare, setsOffAlarm } from './jobs/jobs.ts';
import { Pilots } from './traffic/pilots.ts';

const SEED = 7;
// The first test to ask lays out the whole city.
vi.setConfig({ testTimeout: 30_000 });
const standable = (x: number, z: number) => {
  const column = brickamiColumn(SEED, Math.floor(x), Math.floor(z));
  const inside = brickamiStructures(SEED).find(
    ({ bounds }) =>
      x > bounds.x0 - 1 && x < bounds.x1 + 1 && z > bounds.z0 - 1 && z < bounds.z1 + 1,
  );
  return column.water ? 'water' : (inside?.id ?? 'open');
};

describe('jobs', () => {
  it('stands everyone and everything on open ground', () => {
    for (const job of JOBS) {
      expect(standable(job.giver.x, job.giver.z), job.giver.name).toBe('open');
      expect(MINIFIG_PARTS).toContain(job.giver.outfit.headgear!.part);
      for (const step of job.steps) {
        const road = nearestRoad(step.x, step.z);
        expect(road!.distance, `${job.id}: ${step.text}`).toBeLessThan(6);
      }
    }
    LOST_BRICKS.forEach(({ x, z }, index) =>
      expect(standable(x, z), `lost brick ${index}`).toBe('open'),
    );
  });

  it('goes step by step, on time, and only without heat where it says so', () => {
    const job = JOBS.find(({ id }) => id === 'clutch')!;
    let progress = begin(job);
    const [first, second] = job.steps;
    const at = { x: first!.x, z: first!.z, driving: true, heat: 0 };
    expect(setsOffAlarm(job.id, 0)).toBe(true);
    ({ progress } = advance(job, progress, at, 0.1));
    expect(progress.step).toBe(1);
    const back = { ...at, x: second!.x, z: second!.z };
    expect(advance(job, progress, { ...back, heat: 1 }, 0.1).outcome).toBe('going');
    expect(advance(job, progress, back, 0.1).outcome).toBe('done');
    const timed = JOBS.find(({ id }) => id === 'muffins')!;
    expect(advance(timed, begin(timed), { ...at, x: 0, z: 0 }, 76).outcome).toBe('late');
  });

  it('finds cab fares on the roads', () => {
    const dice = random(3);
    for (let i = 0; i < 30; i++) {
      const { steps, pay } = nextFare(START, dice);
      for (const { x, z } of steps) expect(nearestRoad(x, z)!.distance).toBeLessThan(6);
      expect(pay).toBeGreaterThan(50);
    }
  });
});

describe('heat', () => {
  it('rises with trouble, and cools out of sight', () => {
    let heat = cause(cause(calm(), 'borrow'), 'bump');
    expect(heatLevel(heat)).toBe(1);
    heat = stepHeat(heat, COOL_SECONDS + 1, { seen: true, caught: false }).heat;
    expect(heatLevel(heat)).toBe(1);
    heat = stepHeat(heat, COOL_SECONDS + 1, { seen: false, caught: false }).heat;
    expect(heatLevel(heat)).toBe(0);
  });

  it('separates whoever stands still too long', () => {
    const heat = cause(calm(), 'job');
    expect(stepHeat(heat, SEPARATE_SECONDS / 2, { seen: true, caught: true }).separated).toBe(
      false,
    );
    expect(stepHeat(heat, SEPARATE_SECONDS, { seen: true, caught: true }).separated).toBe(true);
  });
});

describe('damage', () => {
  it('takes about four hard knocks to set a car on fire, and a few seconds to go up', () => {
    const damage = new Damage();
    expect(knockDamage(4)).toBe(0);
    let knocks = 0;
    while (!damage.hurt('a', knockDamage(22))) knocks++;
    expect(knocks + 1).toBe(4);
    expect(damage.burning('a')).toBe(true);
    expect(damage.step(FUSE - 0.1)).toEqual([]);
    expect(damage.step(0.2)).toEqual(['a']);
    expect(damage.level('a')).toBe(0);
  });

  it('sets off what stands near, one after the other, and leaves what is far alone', () => {
    const damage = new Damage();
    const row = ['b', 'c', 'd', 'far'].map((id, i) => ({
      id,
      x: [12, 24, 36, 90][i]!,
      y: 0,
      z: 0,
    }));
    const order: string[] = [];
    damage.hurt('a', 1, 0.1);
    for (let t = 0; t < 4; t += 0.05)
      for (const id of damage.step(0.05)) {
        order.push(id);
        const at = row.find((each) => each.id === id) ?? { x: 0, y: 0, z: 0 };
        const left = row.filter((each) => !order.includes(each.id));
        damage.blast(at, left);
      }
    expect(order).toEqual(['a', 'b', 'c', 'd']);
    expect(damage.level('far')).toBe(0);
  });

  it('leaves what stood at a distance from one blast in bits, but not on fire', () => {
    const damage = new Damage();
    damage.blast({ x: 0, y: 0, z: 0 }, [{ id: 'b', x: 16, y: 0, z: 0 }]);
    expect(damage.level('b')).toBeGreaterThan(STAGES[1].worn);
    expect(damage.burning('b')).toBe(false);
  });

  it('comes apart from knocks, once, and never burns from them', () => {
    const damage = new Damage();
    for (let i = 0; i < 3; i++) damage.knock('a', knockDamage(22));
    expect(damage.level('a')).toBeGreaterThan(SMOKES);
    expect(damage.fallen()).toEqual([]);
    damage.knock('a', knockDamage(22));
    expect(damage.burning('a')).toBe(false);
    expect(damage.fallen()).toEqual(['a']);
    expect(damage.fallen()).toEqual([]);
  });

  it('burns on when knocked while it burns', () => {
    const damage = new Damage();
    damage.hurt('a', 1);
    damage.knock('a', 1);
    expect(damage.fallen()).toEqual([]);
    expect(damage.step(FUSE + 0.1)).toEqual(['a']);
  });
});

describe('pilots', () => {
  const FRAME = 128;
  const setup = (wanted: number) => {
    const vehicles = [
      ...Array.from({ length: 6 }, (_, i) => parkVehicle(`traffic${i}`, 'car', -900, -900, 0)),
      ...Array.from({ length: 3 }, (_, i) => parkVehicle(`separator${i}`, 'car', -900, -900, 0)),
    ];
    const pilots = new Pilots({
      vehicles,
      frame: FRAME,
      walk: new WalkWorld([], FRAME, Infinity),
      terrain: new Terrain(SEED, BRICKAMI_SOURCE),
      events: { onBump: () => {} },
      dice: random(5),
    });
    pilots.attach();
    pilots.wanted = wanted;
    const player = {
      x: START.x - FRAME / 2,
      y: 5,
      z: FRAME / 2 - START.z,
      speed: 0,
      vehicle: null,
    };
    const run = (seconds: number, each?: () => void) => {
      for (let t = 0; t < seconds; t += 1 / 30) {
        pilots.watch(player);
        for (const vehicle of vehicles) vehicle.pilot!(vehicle, 1 / 30);
        each?.();
      }
    };
    return { vehicles, pilots, run };
  };

  it('fills the streets with traffic that stays on them', () => {
    const { vehicles, run } = setup(0);
    let [seen, astray] = [0, 0];
    run(60, () => {
      for (const { settled, x, z } of vehicles) {
        if (!settled) continue;
        seen++;
        const road = nearestRoad(x + FRAME / 2, FRAME / 2 - z);
        if (!road || road.distance > 7) astray++;
      }
    });
    expect(seen).toBeGreaterThan(60 * 30 * 4);
    expect(astray / seen).toBeLessThan(0.02);
  });

  it('keeps people off the roads, but for the crossings', () => {
    const terrain = new Terrain(SEED, BRICKAMI_SOURCE);
    const [cx, cz] = [Math.floor(START.x / 32), Math.floor(START.z / 32)];
    const { canWalk } = wanderRules(terrain, FRAME, () => true);
    let people = 0;
    for (let ox = -3; ox <= 3; ox++)
      for (let oz = -3; oz <= 3; oz++)
        for (const { x, z } of residentsOf(terrain, cx + ox, cz + oz)) {
          people++;
          expect(terrain.column(Math.floor(x), Math.floor(z)).biome).not.toBe('road');
        }
    expect(people).toBeGreaterThan(15);
    // Off the kerb of Grand Stud Avenue, well away from any junction, and back onto it.
    const kerb = { x: HUB.x + 142 - FRAME / 2, z: FRAME / 2 - (HUB.z - 7.5) };
    const road = { x: kerb.x, z: FRAME / 2 - (HUB.z - 5.5) };
    expect(canWalk(kerb, road)).toBe(false);
    expect(canWalk(road, kerb)).toBe(true);
  });

  it('stops traffic at a red light and lets it go on green', () => {
    const signal = SIGNALS.find((each) => Math.abs(each.approaches[0]!.dx) > 0.9)!;
    const approach = signal.approaches[0]!;
    const { dx, dz } = approach;
    const [half, out] = [FRAME / 2, 40];
    const car = Object.assign(
      parkVehicle(
        'traffic0',
        'car',
        signal.x + dx * out - dz * 3.25 - half,
        half - (signal.z + dz * out + dx * 3.25),
        Math.atan2(dx, -dz),
        4.8,
      ),
      { settled: true, speed: 12 },
    );
    let red = 0;
    while (
      lightAt(signal, approach, red) !== 'red' ||
      lightAt(signal, approach, red - 0.1) === 'red'
    )
      red += 0.1;
    let clock = red;
    const pilots = new Pilots({
      vehicles: [car],
      frame: FRAME,
      walk: new WalkWorld([], FRAME, Infinity),
      terrain: new Terrain(SEED, BRICKAMI_SOURCE),
      events: { onBump: () => {} },
      dice: random(5),
      time: () => clock,
    });
    pilots.attach();
    pilots.drive(car.id, signal.id, out);
    const along = () => (car.x + half - signal.x) * dx + (half - car.z - signal.z) * dz;
    const player = { x: car.x + 40, y: 4.8, z: car.z + 40, speed: 0, vehicle: null };
    const run = (seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 30, clock += 1 / 30) {
        pilots.watch(player);
        car.pilot!(car, 1 / 30);
      }
    };
    run(10);
    // Its nose behind the line, and standing.
    expect(car.speed).toBeLessThan(0.1);
    expect(along() - 5.2).toBeGreaterThan(STOP_LINE - 1);
    expect(along() - 5.2).toBeLessThan(STOP_LINE + 6);
    run(9);
    expect(along()).toBeLessThan(STOP_LINE);
  });

  it('keeps boats on the water when they are hit, and brings back one blown up', () => {
    const terrain = new Terrain(SEED, BRICKAMI_SOURCE);
    const half = FRAME / 2;
    const walk = new WalkWorld([], FRAME, Infinity);
    walk.setBoxes('sea', [
      {
        minX: 1200 - half,
        maxX: 1420 - half,
        minY: 0,
        maxY: 3.6,
        minZ: half - 1260,
        maxZ: half - 1080,
      },
    ]);
    walk.water = (x, z) =>
      terrain.waterAt(Math.floor(x + half), Math.floor(half - z)) * 1.2 || null;
    const mooring = BOATS[0]!;
    const boat = parkVehicle('speedboat0', 'speedboat', mooring.x - half, half - mooring.z, 0);
    const pilots = new Pilots({
      vehicles: [boat],
      frame: FRAME,
      walk,
      terrain,
      events: { onBump: () => {} },
      dice: random(5),
    });
    pilots.attach();
    const run = (away: number, seconds: number) => {
      const player = { x: boat.x + away, y: 3.6, z: boat.z, speed: 0, vehicle: null };
      for (let t = 0; t < seconds; t += 1 / 30) {
        pilots.watch(player);
        boat.pilot!(boat, 1 / 30);
      }
    };
    run(10, 0.1);
    expect(boat.settled).toBe(true);
    expect(boat.y).toBeCloseTo(3.6);
    // Toward the quay, hard: it goes some way, and stays afloat.
    const from = boat.x;
    for (let blows = 0; blows < 6; blows++) {
      pilots.strike(boat.id, boat, { x: 30, z: 0 });
      run(10, 1.5);
      expect(walk.water(boat.x, boat.z)).toBeCloseTo(3.6);
      expect(boat.y).toBeCloseTo(3.6);
    }
    expect(boat.x).toBeGreaterThan(from + 4);
    pilots.wreck(boat);
    run(400, 9);
    expect(boat.settled).toBe(true);
    expect([boat.x, boat.z]).toEqual([mooring.x - half, half - mooring.z]);
  });

  it('stops traffic for something built across the road, and turns it round', () => {
    const { vehicles, pilots, run } = setup(0);
    run(2);
    const car = vehicles.find(({ id, settled }) => settled && id.startsWith('traffic'))!;
    const nose = 14;
    const at = {
      x: car.x - Math.sin(car.yaw) * nose + FRAME / 2,
      z: FRAME / 2 - (car.z - Math.cos(car.yaw) * nose),
    };
    const wall = { x0: at.x - 5, z0: at.z - 5, x1: at.x + 5, z1: at.z + 5 };
    pilots.built = [wall];
    let inside = 0;
    run(12, () => {
      const [x, z] = [car.x + FRAME / 2, FRAME / 2 - car.z];
      if (x > wall.x0 && x < wall.x1 && z > wall.z0 && z < wall.z1) inside++;
    });
    expect(inside).toBe(0);
    // Not waiting there for ever: off again, some way from it.
    expect(Math.hypot(car.x + FRAME / 2 - at.x, FRAME / 2 - car.z - at.z)).toBeGreaterThan(15);
  });

  it('knocks a car away and keeps going, whoever is parked behind it', () => {
    const cars = [0, -9, -18].map((z, i) => {
      const id = `parked${i}`;
      return Object.assign(parkVehicle(id, 'car', 0, z, Math.PI / 2, 4.8), { settled: true });
    });
    const mine = Object.assign(parkVehicle('mine', 'car', 0, 8.5, 0, 4.8), {
      settled: true,
      driven: true,
      speed: 20,
    });
    const bumps: boolean[] = [];
    const pilots = new Pilots({
      vehicles: cars,
      frame: FRAME,
      walk: new WalkWorld([], FRAME, Infinity),
      terrain: { column: () => ({ height: 4, water: 0 }) } as unknown as Terrain,
      events: { onBump: (_car, _at, _closing, _separator, fault) => bumps.push(fault) },
      dice: random(5),
    });
    pilots.attach();
    let after = 0;
    for (let t = 0; t < 0.8; t += 1 / 60) {
      mine.z -= mine.speed / 60;
      pilots.watch({ x: mine.x, y: 4.8, z: mine.z, speed: mine.speed, vehicle: mine });
      if (bumps.length && !after) after = mine.speed;
      if (bumps.length) for (const car of cars) car.pilot!(car, 1 / 60);
    }
    expect(bumps[0]).toBe(true);
    // Slowed, not stopped; the first car is off, and has shunted the next.
    expect(after).toBeGreaterThan(5);
    expect(after).toBeLessThan(15);
    expect(cars[0]!.z).toBeLessThan(-3);
    expect(bumps).toContain(false);
    expect(cars[1]!.z).toBeLessThan(-9.5);
  });

  it('throws cars away from a blast, and replaces a wreck once the player has gone', () => {
    const near = Object.assign(parkVehicle('near', 'car', 8, 0, 0, 4.8), { settled: true });
    const gone = Object.assign(parkVehicle('gone', 'car', 0, 0, 0, 4.8), { settled: true });
    const pilots = new Pilots({
      vehicles: [near, gone],
      frame: FRAME,
      walk: new WalkWorld([], FRAME, Infinity),
      terrain: { column: () => ({ height: 4, water: 0 }) } as unknown as Terrain,
      events: { onBump: () => {} },
      dice: random(5),
    });
    pilots.attach();
    const run = (x: number, seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 30) {
        pilots.watch({ x, y: 4.8, z: 0, speed: 0, vehicle: null });
        for (const car of [near, gone]) car.pilot!(car, 1 / 30);
      }
    };
    run(20, 0.1);
    pilots.wreck(gone);
    pilots.blast({ x: 0, y: 4.8, z: 0 }, 18);
    run(20, 10);
    expect(near.x).toBeGreaterThan(10);
    expect(gone.settled).toBe(false);
    expect(Number.isFinite(gone.y)).toBe(true);
    // Its replacement waits for the ground there to load.
    run(400, 2);
    expect(gone.y).toBeNaN();
  });

  it('blocks the road ahead of a player who drives off, and flies over them', () => {
    const ids = ['mine', 'blockade0', 'blockade1', 'skyhook'];
    const [mine, ...others] = ids.map((id) =>
      parkVehicle(id, id === 'skyhook' ? 'helicopter' : 'car', -900, -900, 0),
    );
    const pilots = new Pilots({
      vehicles: others,
      frame: FRAME,
      walk: new WalkWorld([], FRAME, Infinity),
      terrain: new Terrain(SEED, BRICKAMI_SOURCE),
      events: { onBump: () => {} },
      dice: random(5),
    });
    pilots.attach();
    pilots.roofs = () => 40;
    // West along Grand Stud Avenue.
    Object.assign(mine!, {
      x: START.x - FRAME / 2,
      z: FRAME / 2 - (HUB.z + 3),
      y: 4.8,
      yaw: -Math.PI / 2,
      driven: true,
      grounded: true,
      settled: true,
      speed: 20,
    });
    const run = (seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 30) {
        pilots.watch({ x: mine!.x, y: 4.8, z: mine!.z, speed: 20, vehicle: mine! }, 1 / 30);
        for (const other of others) other.pilot!(other, 1 / 30);
      }
    };
    pilots.wanted = 2;
    run(6);
    expect(others.some(({ settled }) => settled)).toBe(false);
    pilots.wanted = 4;
    run(8);
    const [left, right, above] = others;
    for (const car of [left!, right!]) {
      expect(car.settled).toBe(true);
      expect(car.x - mine!.x).toBeGreaterThan(60);
      expect(nearestRoad(car.x + FRAME / 2, FRAME / 2 - car.z)!.distance).toBeLessThan(7);
    }
    expect(Math.hypot(above!.x - mine!.x, above!.z - mine!.z)).toBeLessThan(30);
    expect(above!.y).toBeGreaterThan(45);
    pilots.wanted = 0;
    run(20);
    expect(above!.settled).toBe(false);
    pilots.callOff();
    expect(left!.settled).toBe(false);
  });

  it('sends the Separators to a player with heat', () => {
    const { pilots, run } = setup(3);
    let nearest = Infinity;
    run(30, () => {
      nearest = Math.min(nearest, pilots.separators()[0]?.distance ?? Infinity);
    });
    expect(pilots.separators()).toHaveLength(3);
    expect(nearest).toBeLessThan(35);
    pilots.callOff();
    expect(pilots.separators()).toHaveLength(0);
  });
});
