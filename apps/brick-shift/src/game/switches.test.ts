import { describe, expect, it } from 'vite-plus/test';
import { buildChamber } from '../chambers/builder.ts';
import type { ChamberBuilder, ChamberSpec } from '../chambers/builder.ts';
import { PX, PY } from '../core/dirs.ts';
import type { DirName } from '../core/dirs.ts';
import { Game, NO_CONTROLS, frameQuaternion } from './game.ts';
import type { Controls, GameEvent } from './game.ts';

const DT = 1 / 60;

function play(game: Game, controls: Partial<Controls>, seconds: number) {
  const events: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    game.update(DT, { ...NO_CONTROLS, ...controls });
    events.push(...game.events);
    game.events = [];
  }
  return events;
}

/** A plain room 12 × 12 × 24 along -Z, studded floor, and whatever `build` adds. */
function room(
  build: (c: ChamberBuilder) => void,
  { studded = ['+Y'], skip = [] }: { studded?: DirName[]; skip?: DirName[] } = {},
) {
  const spec: ChamberSpec = {
    id: 'test',
    title: 'Test',
    intro: '',
    spawn: { pos: [0, 0, 2], up: '+Y', facing: '-Z' },
    build(c) {
      c.room([-6, 0, -20], [6, 12, 4], { studded, skip });
      build(c);
    },
  };
  return new Game(buildChamber(spec));
}

/** Drops cube `index` at a point, resting. */
function setCube(game: Game, index: number, pos: [number, number, number]) {
  const cube = game.cubes[index];
  cube.body.pos = pos;
  cube.body.vel = [0, 0, 0];
  cube.body.grounded = false;
  play(game, {}, 0.5);
}

describe('beams', () => {
  // An emitter on the east wall at head height, firing west across the corridor at z -10.
  const emitter = (c: ChamberBuilder) => c.beam([5, 3, -11], [6, 5, -9], '-X');

  it('run to the far wall, two studs by two', () => {
    const game = room(emitter);
    play(game, {}, 0.1);
    const cells = game.beamCells[0];
    expect(cells).toHaveLength(4);
    for (const cell of cells) {
      expect(cell.min[0]).toBeCloseTo(-6);
      expect(cell.max[0]).toBeCloseTo(5);
      expect(cell.hit?.owner).toBe('chamber');
    }
  });

  it('catch the minifigure walking through them', () => {
    const game = room(emitter);
    const events = play(game, { forward: 1 }, 3);
    expect(events.some((event) => event.type === 'shatter' && event.player)).toBe(true);
  });

  it('are stopped by a cube, which casts a shadow to walk through', () => {
    const game = room((c) => {
      emitter(c);
      // A shelf 3 high along the east wall to stand the cube on, in the beams.
      c.slab([2, 0, -12], [5, 3, -8], '+Y', { material: 'brick' });
      c.cube([0, 0, -2]);
    });
    setCube(game, 0, [3.5, 3, -10]);
    const cells = game.beamCells[0];
    expect(cells.every((cell) => cell.hit?.owner === 'cube:0')).toBe(true);
    const events = play(game, { forward: 1 }, 3);
    expect(events.some((event) => event.type === 'shatter')).toBe(false);
    expect(game.player.pos[2]).toBeLessThan(-14);
  });

  it('light a receiver, which opens a door until a cube blocks the beam', () => {
    const game = room((c) => {
      c.beam([5, 0, -11], [6, 2, -9], '-X');
      c.receiver('eye', [-6, 0, -11], [-5, 2, -9], '+X');
      c.door('gate', ['eye'], () => c.slab([-6, 0, -16.4], [6, 12, -16], '+Z', {}));
      c.cube([0, 0, -2]);
    });
    play(game, {}, 0.1);
    expect(game.pressed.has('eye')).toBe(true);
    expect(game.isDoorThere('gate')).toBe(false);
    setCube(game, 0, [0, 0, -10]);
    expect(game.pressed.has('eye')).toBe(false);
    expect(game.isDoorThere('gate')).toBe(true);
  });
});

describe('timed buttons', () => {
  it('stay on for their seconds after you step off', () => {
    const game = room((c) => {
      c.button('go', [-1, 0, -3], [1, 0.4, -1], '+Y', 3);
      c.door('gate', ['go'], () => c.slab([-6, 0, -16.4], [6, 12, -16], '+Z', {}));
    });
    expect(game.isDoorThere('gate')).toBe(true);
    const events = play(game, { forward: 1 }, 0.6);
    expect(events).toContainEqual({ type: 'button', on: true });
    expect(game.isDoorThere('gate')).toBe(false);
    play(game, { forward: 1 }, 0.8);
    play(game, {}, 1);
    expect(game.pressed.has('go')).toBe(true);
    const later = play(game, {}, 2.5);
    expect(later).toContainEqual({ type: 'button', on: false });
    expect(game.isDoorThere('gate')).toBe(true);
  });
});

describe('switchable studs', () => {
  /** A west wall whose studs are set A, and a plate that switches to set B while held. */
  const phased = (c: ChamberBuilder) => {
    c.phase('a', () => c.slab([-6.4, 0, -20], [-6, 12, 4], '+X', {}));
    c.plate('swap', [2, 0, -4], [4, 0.4, -2], '+Y');
    c.phaseWith('swap');
    c.cube([3, 0, 6]);
  };

  it('hold you on set A until the switch turns set B on, then let go', () => {
    const game = room(phased, { skip: ['+X'] });
    // Stand on the west wall.
    game.player.pos = [-6, 4, -10];
    game.player.up = PX;
    game.frame.copy(frameQuaternion(PX, 5));
    play(game, {}, 0.3);
    expect(game.player.up).toBe(PX);
    expect(game.player.grounded).toBe(true);
    setCube(game, 0, [3, 0, -3]);
    expect(game.phaseB).toBe(true);
    play(game, {}, 1.5);
    expect(game.player.up).toBe(PY);
    expect(game.player.pos[1]).toBeCloseTo(0, 3);
  });

  it('are set A to begin with: B studs give no grip', () => {
    const game = room(
      (c) => {
        c.phase('b', () => c.slab([-6.4, 0, -20], [-6, 12, 4], '+X', {}));
      },
      { skip: ['+X'] },
    );
    const wall = game.chamber.world.solids.find((solid) => solid.phase === 'b')!;
    expect(wall.studs).toBe(0);
    expect(game.chamber.phases.b.length).toBeGreaterThan(0);
  });
});

describe('gravity cubes', () => {
  const studded: DirName[] = ['+X', '-X', '+Y', '-Y', '+Z', '-Z'];

  it('fall the way the minifigure stands, and back', () => {
    const game = room((c) => c.gravityCube([3, 0, -6]), { studded });
    play(game, {}, 0.3);
    const cube = game.cubes[0];
    expect(cube.body.up).toBe(PY);
    // Onto the west wall: the cube falls west too, and lands on the west wall.
    game.player.pos = [-6, 4, -2];
    game.player.up = PX;
    game.frame.copy(frameQuaternion(PX, 5));
    play(game, {}, 1.5);
    expect(game.player.up).toBe(PX);
    expect(cube.body.up).toBe(PX);
    expect(cube.body.grounded).toBe(true);
    expect(cube.body.pos[0]).toBeCloseTo(-6, 3);
    // Back on the floor, and the cube falls back down to it.
    game.respawn();
    play(game, {}, 1.5);
    expect(cube.body.up).toBe(PY);
    expect(cube.body.pos[1]).toBeCloseTo(0, 3);
  });

  it('keep their gravity on a smooth face, where a plain cube lets go', () => {
    const game = room(
      (c) => {
        c.gravityCube([3, 0, -6]);
        c.cube([-3, 0, -6]);
        // The west wall studded, the east wall smooth.
        c.slab([-6.4, 0, -20], [-6, 12, 4], '+X', {});
      },
      { skip: ['+X'] },
    );
    const [follower, plain] = game.cubes;
    // Stand on the west wall: the gravity cube falls west onto the studs. Then drop the plain
    // cube on the smooth east wall turned the same way: it lets go and falls to the floor.
    game.player.pos = [-6, 4, -2];
    game.player.up = PX;
    game.frame.copy(frameQuaternion(PX, 5));
    plain.body.up = 1;
    plain.body.pos = [6, 6, -6];
    play(game, {}, 1.5);
    expect(follower.body.up).toBe(PX);
    expect(follower.body.pos[0]).toBeCloseTo(-6, 3);
    expect(plain.body.up).toBe(PY);
    expect(plain.body.pos[1]).toBeCloseTo(0, 3);
  });
});
