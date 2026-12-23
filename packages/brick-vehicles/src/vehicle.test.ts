import { describe, expect, it } from 'vite-plus/test';
import type { Brick } from '@brick-workshop/engine';
import { WalkWorld } from '@brick-workshop/walk/walk';
import {
  IDLE,
  VEHICLES,
  distanceTo,
  exitSpot,
  isAtRest,
  parkVehicle,
  parkedBoxes,
  settleVehicle,
  stepVehicle,
} from './vehicle';
import type { DriveInput, Vehicle, VehicleKind } from './vehicle';

const AREA = 128;
let next = 0;
function brick(
  partId: string,
  x: number,
  y: number,
  z: number,
  rotation: Brick['rotation'] = 0,
): Brick {
  return { id: `b${next++}`, partId, color: 71, x, y, z, rotation };
}

/** A floor of 8 x 8 plates over the board, a plate thick, with extra pieces on top. */
function world(extra: Brick[] = []) {
  const floor: Brick[] = [];
  for (let x = 0; x < AREA; x += 8)
    for (let z = 0; z < AREA; z += 8) floor.push(brick('41539', x, 0, z));
  return new WalkWorld([...floor, ...extra], AREA, Infinity);
}

/** Scene z of a grid z on this board (the scene runs z the other way). */
const sceneZ = (z: number) => AREA / 2 - z;

function drive(on: WalkWorld, vehicle: Vehicle, input: Partial<DriveInput>, seconds: number) {
  for (let time = 0; time < seconds; time += 1 / 60)
    stepVehicle(on, vehicle, { ...IDLE, ...input }, 1 / 60);
  return vehicle;
}

function car(kind: VehicleKind = 'car', on = world(), x = 0, z = 0, yaw = 0) {
  const vehicle = parkVehicle('v', kind, x, z, yaw);
  settleVehicle(on, vehicle);
  vehicle.driven = true;
  return vehicle;
}

describe('a car along a wall', () => {
  it('loses its speed as quickly at any frame rate', () => {
    const left = [60, 120, 240].map((rate) => {
      const on = world();
      on.setBoxes('wall', [{ minX: 3, maxX: 8, minY: 0, maxY: 20, minZ: -60, maxZ: 60 }]);
      const scraping = car('car', on, 0, 40, -0.15);
      scraping.speed = 20;
      for (let frame = 0; frame < rate / 5; frame++)
        stepVehicle(on, scraping, { ...IDLE, throttle: 1 }, 1 / rate);
      return scraping.speed;
    });
    for (const speed of left) {
      expect(speed).toBeGreaterThan(0.5);
      expect(speed).toBeLessThan(1.5);
    }
  });
});

describe('a car under a roof', () => {
  it('waits for its floor to load, and then stands on that', () => {
    const on = new WalkWorld([], 128, Infinity);
    const roof = { minX: -20, maxX: 20, minY: 19, maxY: 20, minZ: -20, maxZ: 20 };
    on.setBoxes('roof', [roof]);
    const parked = parkVehicle('v', 'car', 0, 0, 0, 4.8);
    expect(settleVehicle(on, parked)).toBe(false);
    on.setBoxes('floor', [{ ...roof, minY: 0, maxY: 5.2 }]);
    expect(settleVehicle(on, parked)).toBe(true);
    expect(parked.y).toBe(5.2);
  });
});

describe('a slide', () => {
  const round = (brake: number, input: Partial<DriveInput> = {}) => {
    const on = new WalkWorld([], 512, Infinity);
    on.setBoxes('floor', [{ minX: -240, maxX: 240, minY: 0, maxY: 1, minZ: -240, maxZ: 240 }]);
    const car = parkVehicle('slider', 'car', 0, 0, 0);
    car.pace = 1.5;
    settleVehicle(on, car);
    car.driven = true;
    car.speed = 21;
    let widest = 0;
    for (let i = 0; i < 90; i++) {
      stepVehicle(on, car, { ...IDLE, throttle: 1, steer: 1, brake: i < brake, ...input }, 1 / 60);
      widest = Math.max(widest, Math.abs(car.slide ?? 0));
    }
    return { car, widest };
  };

  it('needs the handbrake and a turn, and brings the nose round quicker', () => {
    const gripped = round(0);
    expect(gripped.widest).toBe(0);
    const slid = round(40);
    expect(slid.widest).toBeGreaterThan(0.35);
    expect(slid.widest).toBeLessThan(1);
    expect(Math.abs(slid.car.yaw)).toBeGreaterThan(Math.abs(gripped.car.yaw) * 1.1);
    // It costs some speed, not all of it.
    expect(slid.car.speed).toBeLessThan(gripped.car.speed);
    expect(slid.car.speed).toBeGreaterThan(8);
  });

  it('ends once the tyres hold again', () => {
    const { car } = round(20);
    expect(Math.abs(car.slide ?? 0)).toBeLessThan(0.12);
  });

  it('is only a handbrake in a straight line', () => {
    const { car, widest } = round(90, { steer: 0, throttle: 0 });
    expect(widest).toBe(0);
    expect(car.speed).toBeLessThan(0.5);
  });
});

describe('a jump', () => {
  it('ends where it lands: the car does not bounce off again', () => {
    const on = new WalkWorld([], 128, Infinity);
    const steps = Array.from({ length: 5 }, (_, i) => ({
      minX: -4,
      maxX: 4,
      minY: 0,
      maxY: 1.2 * (i + 1),
      minZ: 38 - i * 2,
      maxZ: 40 - i * 2,
    }));
    on.setBoxes('ramp', [
      { minX: -60, maxX: 60, minY: -1, maxY: 0, minZ: -64, maxZ: 64 },
      ...steps,
    ]);
    const car = parkVehicle('jumper', 'racecar', 0, 52, 0);
    settleVehicle(on, car);
    car.driven = true;
    car.speed = 21;
    let flights = 0;
    for (let i = 0; i < 260 && car.z > -50; i++) {
      const was = car.grounded;
      stepVehicle(on, car, { ...IDLE, throttle: 1 }, 1 / 60);
      if (was && !car.grounded) flights++;
      if (!car.grounded && car.velocityY < -10) expect(car.pitch).toBeLessThan(0.3);
    }
    expect(car.z).toBeLessThan(0);
    expect(flights).toBe(1);
  });
});

describe('a ramp', () => {
  it('launches a car that takes it at speed, and not one that creeps up it', () => {
    const jump = (speed: number) => {
      const on = new WalkWorld([], 128, Infinity);
      on.setBoxes('ramp', [
        { minX: -40, maxX: 40, minY: 0, maxY: 1.2, minZ: -120, maxZ: 40 },
        ...[0, 1, 2, 3, 4].map((step) => ({
          minX: -3,
          maxX: 3,
          minY: 1.2,
          maxY: 1.2 + (step + 1) * 1.2,
          minZ: -22 - step * 2,
          maxZ: -20 - step * 2,
        })),
      ]);
      const vehicle = parkVehicle('v', 'car', 0, 0, 0);
      vehicle.driven = true;
      stepVehicle(on, vehicle, IDLE, 1 / 60);
      let top = 0;
      for (let i = 0; i < 400 && vehicle.z > -80; i++) {
        vehicle.speed = vehicle.grounded ? speed : vehicle.speed;
        stepVehicle(on, vehicle, { ...IDLE, throttle: 0.2 }, 1 / 60);
        top = Math.max(top, vehicle.y);
      }
      return top;
    };
    expect(jump(20)).toBeGreaterThan(8);
    expect(jump(5)).toBeLessThan(7.6);
  });
});

describe('vehicles', () => {
  it('waits for the ground before it settles on it', () => {
    const empty = new WalkWorld([], AREA, Infinity);
    const vehicle = parkVehicle('v', 'car', 0, 0, 0);
    expect(settleVehicle(empty, vehicle)).toBe(false);
    expect(vehicle.settled).toBe(false);
    const floor = world();
    expect(settleVehicle(floor, vehicle)).toBe(true);
    expect(vehicle.y).toBeCloseTo(0.4);
  });

  it('drives forward along its heading and rolls to a stop', () => {
    const floor = world();
    const vehicle = car('car', floor);
    drive(floor, vehicle, { throttle: 1 }, 2);
    expect(vehicle.z).toBeLessThan(-10);
    expect(Math.abs(vehicle.x)).toBeLessThan(0.01);
    expect(vehicle.speed).toBeGreaterThan(10);
    drive(floor, vehicle, {}, 8);
    expect(vehicle.speed).toBe(0);
    expect(isAtRest(vehicle)).toBe(true);
  });

  it('turns right when steered right, and only while moving', () => {
    const floor = world();
    const still = car('car', floor);
    drive(floor, still, { steer: 1 }, 1);
    expect(still.yaw).toBe(0);
    const moving = car('car', floor);
    drive(floor, moving, { throttle: 1, steer: 1 }, 1);
    // Positive yaw turns left, so a right turn lowers it and heads toward +x.
    expect(moving.yaw).toBeLessThan(-0.5);
    expect(moving.x).toBeGreaterThan(1);
  });

  it('is faster on its own: the race car outruns the car, the car the bike', () => {
    const floor = world();
    const top = (kind: VehicleKind) => drive(floor, car(kind, floor), { throttle: 1 }, 2.5).speed;
    expect(top('racecar')).toBeGreaterThan(top('car'));
    expect(top('car')).toBeGreaterThan(top('bike'));
    expect(top('bike')).toBeLessThanOrEqual(VEHICLES.bike.maxSpeed);
  });

  it('climbs two bricks and stops at a wall three bricks high', () => {
    // Forward at yaw 0 is scene -z, which is grid +z: a step two bricks high across the board at
    // grid z 40 to 50, and a wall three bricks high at grid z 70.
    const step: Brick[] = [];
    for (let x = 0; x < AREA; x += 4)
      for (let z = 40; z < 50; z += 2) for (const y of [1, 4]) step.push(brick('3001', x, y, z));
    const wall: Brick[] = [];
    for (let x = 0; x < AREA; x += 4)
      for (let y = 1; y < 10; y += 3) wall.push(brick('3010', x, y, 70, 90));
    const ground = world([...step, ...wall]);
    const vehicle = car('car', ground, 0, sceneZ(30));
    drive(ground, vehicle, { throttle: 1 }, 2.4);
    expect(vehicle.z).toBeLessThan(sceneZ(42));
    expect(vehicle.y).toBeCloseTo(0.4 + 2 * 1.2);
    drive(ground, vehicle, { throttle: 1 }, 5);
    // Off the step and stopped short of the wall, which starts at scene z sceneZ(71).
    expect(vehicle.y).toBeCloseTo(0.4);
    expect(vehicle.z - VEHICLES.car.length / 2).toBeGreaterThan(sceneZ(71) - 0.6);
    expect(Math.abs(vehicle.speed)).toBeLessThan(3);
  });

  it('climbs a brick it meets at an angle or between its wheels', () => {
    // A platform a brick high from grid z 72 on, met by the body's corner before any wheel.
    const platform: Brick[] = [];
    for (let x = 0; x < AREA; x += 4)
      for (let z = 72; z < 120; z += 2) platform.push(brick('3001', x, 1, z));
    const ground = world(platform);
    for (const kind of ['bike', 'motorcycle', 'car', 'racecar'] as const)
      for (const yaw of [0, 0.6, 0.9]) {
        const vehicle = drive(ground, car(kind, ground, 0, 0, yaw), { throttle: 1 }, 4);
        expect(vehicle.y, `${kind} at ${yaw}`).toBeCloseTo(0.4 + 1.2);
      }
  });

  it('drops off a ledge and lands', () => {
    const ledge: Brick[] = [];
    for (let x = 0; x < AREA; x += 4)
      for (let z = 64; z < 128; z += 2)
        for (let y = 1; y < 12; y += 3) ledge.push(brick('3001', x, y, z));
    const ground = world(ledge);
    // Facing grid -z, toward the ledge's edge at grid z 64.
    const vehicle = car('motorcycle', ground, 0, sceneZ(76), Math.PI);
    expect(vehicle.y).toBeCloseTo(0.4 + 4 * 1.2);
    drive(ground, vehicle, { throttle: 1 }, 3);
    expect(vehicle.z).toBeGreaterThan(sceneZ(60));
    expect(vehicle.y).toBeCloseTo(0.4);
    expect(vehicle.grounded).toBe(true);
  });

  it('lifts a helicopter once its rotor has wound up, and sets it down when left', () => {
    const floor = world();
    const heli = car('helicopter', floor);
    drive(floor, heli, { rise: 1 }, 0.5);
    expect(heli.y).toBeCloseTo(0.4);
    drive(floor, heli, { rise: 1 }, 3);
    expect(heli.y).toBeGreaterThan(10);
    drive(floor, heli, { throttle: 1 }, 2);
    expect(heli.z).toBeLessThan(-10);
    heli.driven = false;
    drive(floor, heli, {}, 20);
    expect(heli.grounded).toBe(true);
    expect(heli.y).toBeCloseTo(0.4);
  });

  it('tells the tide from a wind: an aircraft clear of the water is left alone by one', () => {
    const sea = world();
    sea.water = () => 0.4;
    sea.drift = (_x, _z, aloft) => (aloft ? null : [30, 0]);
    const heli = car('helicopter', sea);
    // Down on the water the tide has it.
    drive(sea, heli, {}, 0.5);
    expect(heli.x).toBeGreaterThan(10);
    drive(sea, heli, { rise: 1 }, 4);
    const { x } = heli;
    drive(sea, heli, { throttle: 1 }, 2);
    expect(heli.x).toBeCloseTo(x);
    expect(heli.z).toBeLessThan(-10);
  });

  it('takes off in an airplane once it is fast enough, and climbs', () => {
    const floor = world();
    const plane = car('airplane', floor, 0, 60);
    drive(floor, plane, { throttle: 1 }, 1);
    expect(plane.grounded).toBe(true);
    drive(floor, plane, { throttle: 1, rise: 1 }, 4);
    expect(plane.grounded).toBe(false);
    expect(plane.y).toBeGreaterThan(5);
    // Left alone it glides down and lands.
    plane.driven = false;
    drive(floor, plane, {}, 30);
    expect(plane.grounded).toBe(true);
  });

  it('drives out of a post it ended up stuck in, but not back into it', () => {
    // A post six bricks high right through the middle of the car, as if built through it.
    const post: Brick[] = [];
    for (let y = 1; y < 19; y += 3) post.push(brick('3005', 64, y, 64));
    const ground = world(post);
    const vehicle = parkVehicle('v', 'car', 0.5, -0.5, 0, 0.4);
    vehicle.settled = true;
    vehicle.driven = true;
    drive(ground, vehicle, { throttle: 1 }, 2);
    expect(vehicle.z).toBeLessThan(-10);
    expect(vehicle.y).toBeCloseTo(0.4);
    // Free of it now, reversing stops at the post instead of driving through it again.
    drive(ground, vehicle, { throttle: -1 }, 6);
    expect(vehicle.z + VEHICLES.car.length / 2).toBeLessThan(-0.5);
  });

  it('comes down on top of a post, and lifts out of one built through it', () => {
    const post: Brick[] = [];
    for (let y = 1; y < 7; y += 3) post.push(brick('3005', 64, y, 64));
    const ground = world(post);
    const landing = car('helicopter', ground, 0.5, -0.5);
    landing.y = 10;
    landing.grounded = false;
    landing.engine = 1;
    drive(ground, landing, { rise: -1 }, 3);
    expect(landing.y).toBeCloseTo(0.4 + 2 * 1.2);
    const heli = parkVehicle('v', 'helicopter', 0.5, -0.5, 0, 0.4);
    heli.settled = true;
    heli.driven = true;
    drive(ground, heli, { rise: 1 }, 3);
    expect(heli.y).toBeGreaterThan(8);
    drive(ground, heli, { throttle: 1 }, 2);
    expect(heli.z).toBeLessThan(-10);
  });

  it('backs an airplane away from a wall it ran into', () => {
    const wall: Brick[] = [];
    for (let x = 0; x < AREA; x += 4)
      for (let y = 1; y < 10; y += 3) wall.push(brick('3010', x, y, 80, 90));
    const ground = world(wall);
    const plane = car('airplane', ground, 0, sceneZ(64));
    drive(ground, plane, { throttle: 1 }, 4);
    expect(Math.abs(plane.speed)).toBeLessThan(1);
    const against = { z: plane.z, yaw: plane.yaw };
    drive(ground, plane, { throttle: -1, steer: 1 }, 3);
    expect(plane.z).toBeGreaterThan(against.z + 2);
    expect(plane.yaw).not.toBe(against.yaw);
  });

  it('fills boxes the walker stands on while parked, and finds room beside it to get out', () => {
    const floor = world();
    const vehicle = car('car', floor);
    const boxes = parkedBoxes(vehicle);
    expect(boxes.length).toBeGreaterThan(1);
    expect(Math.max(...boxes.map((box) => box.maxY))).toBeCloseTo(0.4 + VEHICLES.car.deck);
    expect(distanceTo(vehicle, 0, 0)).toBe(0);
    expect(distanceTo(vehicle, 5.7, 0)).toBeCloseTo(3);
    const spot = exitSpot(vehicle, (x) => x > 0);
    expect(spot?.x).toBeGreaterThan(VEHICLES.car.width / 2);
  });
});
