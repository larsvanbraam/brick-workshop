import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';
import { MODELS, dressed, modelParts } from './models';
import { PART_BOXES } from './part-boxes';
import { LOSES_WHEEL, STAGES, adrift, comeOff, comesApart, planOf, shedding } from './shed';
import { VEHICLES, parkVehicle, specOf } from './vehicle';
import type { VehicleKind } from './vehicle';

const KINDS = (Object.keys(VEHICLES) as VehicleKind[]).filter(comesApart);
const car = (kind: VehicleKind = 'car', yaw = 0) => {
  const vehicle = parkVehicle('a', kind, 100, 50, yaw);
  vehicle.y = 0;
  return vehicle;
};

describe('coming apart', () => {
  it('knows how big every piece is', () => {
    for (const kind of KINDS)
      for (const part of modelParts(MODELS[kind]))
        expect(PART_BOXES, `${kind}: ${part}`).toHaveProperty(part);
  });

  // The library is not in the repository, so this only runs where it has been fetched.
  const library = join(import.meta.dirname, '../../../data/ldraw');
  it.skipIf(!existsSync(library))('has the sizes the library has', () => {
    type Point = [number, number, number];
    const cache = new Map<string, Point[]>();
    const points = (name: string): Point[] => {
      const known = cache.get(name);
      if (known) return known;
      const out: Point[] = [];
      cache.set(name, out);
      const file = ['parts', 'p', 'p/48']
        .map((folder) => join(library, folder, name.toLowerCase().replaceAll('\\', '/')))
        .find((path) => existsSync(path))!;
      for (const line of readFileSync(file, 'utf8').split('\n')) {
        const words = line.trim().split(/\s+/);
        if (words[0] === '1') {
          const child = words.slice(14).join(' ');
          if (/(^|[\\/])stu/i.test(child)) continue;
          const [x, y, z, ...m] = words.slice(2, 14).map(Number) as number[];
          for (const [u, v, w] of points(child))
            out.push([
              m[0]! * u + m[1]! * v + m[2]! * w + x!,
              m[3]! * u + m[4]! * v + m[5]! * w + y!,
              m[6]! * u + m[7]! * v + m[8]! * w + z!,
            ]);
        } else if (words[0] === '3' || words[0] === '4') {
          const n = words.slice(2).map(Number);
          for (let i = 0; i + 2 < n.length; i += 3) out.push([n[i]!, n[i + 1]!, n[i + 2]!]);
        }
      }
      return out;
    };
    for (const [part, box] of Object.entries(PART_BOXES)) {
      const all = points(`${part}.dat`);
      const ends = [Math.min, Math.max].flatMap((pick) =>
        ([0, 1, 2] as const).map((axis) =>
          all.reduce((end, point) => pick(end, point[axis]), all[0]![axis]),
        ),
      );
      ends.forEach((end, i) => expect(Math.abs(end - box[i]!), part).toBeLessThanOrEqual(0.51));
    }
  });

  it('never leaves a piece in the air, whatever is hit and from where', () => {
    for (const kind of KINDS)
      for (let side = 0; side < 8; side++) {
        const vehicle = car(kind, 0.7);
        const angle = (side / 8) * Math.PI * 2;
        const at = { x: vehicle.x + Math.cos(angle) * 5, z: vehicle.z + Math.sin(angle) * 5 };
        const { over } = planOf(vehicle);
        for (const { worn } of STAGES) {
          vehicle.shed = shedding(vehicle, worn, at) ?? vehicle.shed;
          for (const index of vehicle.shed!.pieces)
            for (const above of over[index]!) expect(vehicle.shed!.pieces, kind).toContain(above);
          expect(adrift(vehicle, vehicle.shed!.pieces), kind).toEqual([]);
        }
      }
  });

  it('holds together while it is whole, whatever hangs from its roof', () => {
    // But for the ambulance's roof between its window and its box, which is the first thing to go.
    for (const kind of KINDS)
      expect(adrift(car(kind), new Set()), kind).toHaveLength(kind === 'ambulance' ? 2 : 0);
  });

  it('gets down to little more than its floor, a step at a time', () => {
    for (const kind of ['car', 'racecar', 'supercar', 'ambulance', 'tractor'] as const) {
      const vehicle = car(kind);
      const { spare } = planOf(vehicle);
      expect(shedding(vehicle, STAGES[0].worn - 0.01, vehicle)).toBeNull();
      let last = 0;
      for (const { worn, off } of STAGES) {
        vehicle.shed = shedding(vehicle, worn, { x: vehicle.x, z: vehicle.z - 5 })!;
        const { size } = vehicle.shed.pieces;
        expect(size, kind).toBeGreaterThan(last);
        // Now and then something that hung from them goes too.
        expect(size, kind).toBeGreaterThanOrEqual(Math.round(spare.length * off));
        expect(size, kind).toBeLessThan(spare.length * off + 8);
        // Nothing more until the next step.
        expect(shedding(vehicle, worn + 0.01, vehicle)).toBeNull();
        last = size;
      }
      const { body } = MODELS[kind];
      body.forEach(({ part }, index) => {
        if (part === '4079' || part === '3829c01')
          expect(vehicle.shed!.pieces, kind).not.toContain(index);
      });
    }
  });

  it('loses the end that was hit first, whichever way it stands', () => {
    for (const yaw of [0, 1.1, Math.PI, -2]) {
      for (const front of [true, false]) {
        const vehicle = car('car', yaw);
        const way = front ? -5 : 5;
        const at = { x: vehicle.x + Math.sin(yaw) * way, z: vehicle.z + Math.cos(yaw) * way };
        const shed = shedding(vehicle, STAGES[0].worn, at)!;
        const { body } = MODELS.car;
        for (const index of shed.pieces)
          expect(Math.sign(body[index]!.at[2]), `${yaw} ${front}`).toBe(front ? -1 : 1);
        // And they start out from there.
        for (const { at: from } of comeOff(vehicle, undefined, shed).pieces)
          expect(Math.hypot(from.x - at.x, from.z - at.z)).toBeLessThan(4.5);
      }
    }
  });

  it('loses the wheel nearest the knock, once, and goes slower on three', () => {
    const vehicle = car('car');
    // Its right front corner: it faces -z.
    const at = { x: vehicle.x + 2, z: vehicle.z - 4 };
    vehicle.shed = shedding(vehicle, LOSES_WHEEL, at)!;
    expect(vehicle.shed.limp).toEqual({ side: 1, end: 1 });
    expect(vehicle.shed.wheels.size).toBe(1);
    const [wheel] = comeOff(vehicle, undefined, vehicle.shed).wheels;
    expect(wheel!.at.x).toBeGreaterThan(vehicle.x);
    expect(wheel!.at.z).toBeLessThan(vehicle.z);
    expect(specOf(vehicle).maxSpeed).toBeLessThan(VEHICLES.car.maxSpeed);
    expect(shedding(vehicle, 0.95, vehicle)).toBeNull();
    // Two wheels less one is no way to travel.
    expect(shedding(car('motorcycle'), 0.95, at)!.wheels.size).toBe(0);
  });

  it('scatters every piece there is, each once, by the time it is all apart', () => {
    for (const kind of KINDS) {
      const vehicle = car(kind);
      let count = 0;
      let before = vehicle.shed;
      for (const worn of [0.3, 0.6, 0.9]) {
        const now = shedding(vehicle, worn, vehicle);
        if (!now) continue;
        count += comeOff(vehicle, before, now).pieces.length;
        before = vehicle.shed = now;
      }
      count += comeOff(vehicle, before, null).pieces.length;
      // A town car's base is one piece on it, and nine off it.
      expect(count, kind).toBe(MODELS[kind].body.length + (kind === 'car' ? 8 : 0));
    }
  });

  it('never throws a slab the size of a car', () => {
    for (const kind of ['car', 'supercar', 'ambulance', 'tractor'] as const)
      for (const { size } of comeOff(car(kind), undefined, null).pieces)
        expect(size.x * size.y * size.z, kind).toBeLessThan(20);
  });

  it('takes the lights off a patrol car before the windscreen under them', () => {
    const vehicle = { ...car(), beacon: true };
    const { body, beacons } = dressed(vehicle);
    const screen = body.findIndex(({ part }) => part === '3823');
    const { over } = planOf(vehicle);
    expect(over[screen]).toEqual(beacons!.map((_, index) => body.length + index));
  });

  it('leaves what flies and what runs on rails in one piece', () => {
    for (const kind of ['helicopter', 'airplane', 'train', 'metro'] as const)
      expect(shedding(car(kind), 0.9, { x: 0, z: 0 })).toBeNull();
  });
});
