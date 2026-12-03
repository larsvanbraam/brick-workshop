import { describe, expect, it } from 'vite-plus/test';
import { NX, NY, PX, PY, bit } from './dirs.ts';
import type { Vec3 } from './dirs.ts';
import { createBody, stepBody } from './body.ts';
import type { Body, StepInput } from './body.ts';
import { World } from './world.ts';

const ALL = 0b111111;
const DT = 1 / 60;

/** A closed box of studded walls, `size` studs inside, its floor's top at y = 0. */
function room(size = 12, studs = ALL) {
  const world = new World();
  const t = 0.4;
  const h = size / 2;
  world.add([-h - t, -t, -h - t], [h + t, 0, h + t], studs & bit(PY), 'floor');
  world.add([-h - t, size, -h - t], [h + t, size + t, h + t], studs & bit(NY), 'ceiling');
  world.add([h, 0, -h], [h + t, size, h], studs & bit(NX), 'east');
  world.add([-h - t, 0, -h], [-h, size, h], studs & bit(PX), 'west');
  world.add([-h, 0, h], [h, size, h + t], studs & (1 << 5), 'south');
  world.add([-h, 0, -h - t], [h, size, -h], studs & (1 << 4), 'north');
  return world;
}

function run(body: Body, world: World, input: StepInput, seconds: number) {
  const turns = [];
  for (let i = 0; i < seconds / DT; i++) {
    const result = stepBody(body, world, input, DT);
    if (result.turned) turns.push(result.turned);
  }
  return turns;
}

const minifig = (pos: Vec3 = [0, 0, 0]) => createBody(pos, PY, 0.7, 4.8);

describe('gravity body', () => {
  it('stands on the floor', () => {
    const world = room();
    const body = minifig([0, 1, 0]);
    run(body, world, { move: [0, 0, 0], jump: false }, 1);
    expect(body.grounded).toBe(true);
    expect(body.pos[1]).toBeCloseTo(0, 2);
    expect(body.up).toBe(PY);
  });

  it('walks up a studded wall and onto the ceiling', () => {
    const world = room();
    const body = minifig();
    // Walk east: into the east wall, up it, and on into the ceiling.
    const turns = run(body, world, { move: [6, 0, 0], jump: false }, 2);
    expect(turns[0]).toMatchObject({ from: PY, to: NX, kind: 'corner' });
    expect(body.up).toBe(NX);
    expect(body.pos[0]).toBeCloseTo(6, 2);
    // Up the wall, the old east is now up: keep pushing the way that walks up it.
    run(body, world, { move: [0, 6, 0], jump: false }, 3);
    expect(body.up).toBe(NY);
    expect(body.pos[1]).toBeCloseTo(12, 2);
    expect(body.grounded).toBe(true);
  });

  it('keeps its gravity on a smooth wall', () => {
    const world = room(12, bit(PY));
    const body = minifig();
    run(body, world, { move: [6, 0, 0], jump: false }, 2);
    expect(body.up).toBe(PY);
    expect(body.pos[0]).toBeCloseTo(6 - 0.7, 2);
  });

  it('falls off a smooth wall: only studs hold it sideways', () => {
    const world = new World();
    world.add([-20, -1, -20], [20, 0, 20], bit(PY), 'floor');
    // A wall studded below z = 0 and smooth beyond.
    world.add([6, 0, 0], [7, 12, 10], 0, 'smooth');
    world.add([6, 0, -10], [7, 12, 0], bit(NX), 'studs');
    const body = createBody([6, 6, -3], NX, 0.7, 4.8);
    run(body, world, { move: [0, 0, 0], jump: false }, 0.3);
    expect(body.up).toBe(NX);
    // Walk along the wall onto the smooth part.
    const turns = run(body, world, { move: [0, 0, 5], jump: false }, 1);
    expect(turns.at(-1)).toMatchObject({ from: NX, to: PY, kind: 'release' });
    run(body, world, { move: [0, 0, 0], jump: false }, 2);
    expect(body.up).toBe(PY);
    expect(body.pos[1]).toBeCloseTo(0, 2);
  });

  it('slides on a smooth floor', () => {
    const world = new World();
    world.add([-20, -1, -20], [20, 0, 20], 0, 'ice');
    const body = minifig();
    run(body, world, { move: [6, 0, 0], jump: false }, 0.1);
    const slow = body.vel[0];
    const studded = new World();
    studded.add([-20, -1, -20], [20, 0, 20], bit(PY), 'floor');
    const other = minifig();
    run(other, studded, { move: [6, 0, 0], jump: false }, 0.1);
    expect(slow).toBeLessThan(other.vel[0] * 0.3);
  });

  it('wraps over a studded edge onto the face below', () => {
    const world = new World();
    // A block 6 high and wide, studded on top and on its +X side.
    world.add([-6, -6, -3], [0, 0, 3], bit(PY) | bit(PX), 'block');
    const body = minifig([-2, 0, 0]);
    run(body, world, { move: [0, 0, 0], jump: false }, 0.2);
    const turns = run(body, world, { move: [5, 0, 0], jump: false }, 1);
    expect(turns[0]).toMatchObject({ from: PY, to: PX, kind: 'edge' });
    expect(body.pos[0]).toBeCloseTo(0, 2);
    expect(body.grounded).toBe(true);
  });

  it('is caught by a studded wall it jumps at', () => {
    const world = new World();
    world.add([-20, -1, -20], [20, 0, 20], bit(PY), 'floor');
    world.add([2, 0.5, -4], [3, 12, 4], bit(NX), 'wall');
    const body = minifig([0, 0, 0]);
    run(body, world, { move: [0, 0, 0], jump: false }, 0.1);
    // Jump steeply at the wall's face from right up against it.
    body.vel = [8, 6, 0];
    body.grounded = false;
    const turns = run(body, world, { move: [0, 0, 0], jump: false }, 0.4);
    expect(turns[0]).toMatchObject({ to: NX, kind: 'capture' });
  });

  it('jumps about two bricks', () => {
    const world = room();
    const body = minifig();
    run(body, world, { move: [0, 0, 0], jump: false }, 0.2);
    let top = 0;
    stepBody(body, world, { move: [0, 0, 0], jump: true }, DT);
    for (let i = 0; i < 90; i++) {
      stepBody(body, world, { move: [0, 0, 0], jump: false }, DT);
      top = Math.max(top, body.pos[1]);
    }
    expect(top).toBeGreaterThan(2.45);
    expect(top).toBeLessThan(2.75);
  });
});
