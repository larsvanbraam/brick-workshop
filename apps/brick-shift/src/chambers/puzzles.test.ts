import { describe, expect, it } from 'vite-plus/test';
import { Vector3 } from 'three';
import { NX, NY, PX, PY, PZ } from '../core/dirs.ts';
import type { Dir, Vec3 } from '../core/dirs.ts';
import { buildChamber } from './builder.ts';
import { CHAMBERS } from './chambers.ts';
import { Game, NO_CONTROLS, frameQuaternion } from '../game/game.ts';
import type { Controls, GameEvent } from '../game/game.ts';

/**
 * The puzzle chambers (11 on), each played through on the controls, and the shortcut each one
 * is there to stop shown to fail.
 */

const DT = 1 / 60;
const chamber = (id: string) => new Game(buildChamber(CHAMBERS.find((spec) => spec.id === id)!));

function play(game: Game, controls: Partial<Controls>, seconds: number) {
  const events: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    game.update(DT, { ...NO_CONTROLS, ...controls });
    events.push(...game.events);
    game.events = [];
  }
  return events;
}

/** Puts the player somewhere, standing on `up` and facing `facing`, and lets it settle. */
function place(game: Game, pos: Vec3, up: Dir, facing: Dir) {
  game.player.pos = [...pos];
  game.player.up = up;
  game.player.vel = [0, 0, 0];
  game.frame.copy(frameQuaternion(up, facing));
  game.view.copy(game.frame);
  game.yaw = 0;
  game.pitch = 0;
  play(game, {}, 0.3);
}

/** Turns (by yaw, across the player's up) to look along a world direction. */
function face(game: Game, direction: Vec3) {
  const forward = new Vector3(0, 0, -1).applyQuaternion(game.frame);
  const up = new Vector3(0, 1, 0).applyQuaternion(game.frame);
  const want = new Vector3(...direction);
  game.yaw = Math.atan2(forward.clone().cross(want).dot(up), forward.dot(want));
}

/**
 * Steers toward a wanted world direction each frame with real controls until `done`, and says
 * whether it got there. Collects the events on the way into `events`, if given.
 */
function steer(
  game: Game,
  want: (p: Vec3) => Vec3,
  done: () => boolean,
  {
    seconds = 10,
    run = false,
    events,
  }: { seconds?: number; run?: boolean; events?: GameEvent[] } = {},
) {
  for (let i = 0; i < seconds / DT && !done(); i++) {
    const w = new Vector3(...want(game.player.pos));
    const look = game.lookQuaternion();
    const f = new Vector3(0, 0, -1).applyQuaternion(look).dot(w);
    const s = new Vector3(1, 0, 0).applyQuaternion(look).dot(w);
    const m = Math.max(Math.abs(f), Math.abs(s), 1e-9);
    const happened = play(game, { forward: f / m, strafe: s / m, run }, DT);
    events?.push(...happened);
  }
  return done();
}

/** Steers toward a point (across the player's up) until within `near` of it. */
function walkTo(game: Game, target: Vec3, near = 0.3, run = false) {
  const across = (p: Vec3) => {
    const d = new Vector3(...target).sub(new Vector3(...p));
    const up = game.up;
    return d.addScaledVector(up, -d.dot(up));
  };
  return steer(
    game,
    (p) => across(p).toArray() as Vec3,
    () => across(game.player.pos).length() < near,
    { run },
  );
}

/** Aims straight at a point and presses the place button: snaps a brick or drops the cube. */
function aimAndPress(game: Game, target: Vec3, control: 'place' | 'grab') {
  game.aimOrigin = game.eye();
  game.aimDirection = new Vector3(...target).sub(game.eye()).normalize();
  play(game, { [control]: true }, DT);
  game.aimOrigin = null;
  game.aimDirection = null;
}

/** Picks up a plain cube by aiming at its middle. */
function grab(game: Game, index = 0) {
  const cube = game.cubes[index];
  const s = cube.solid;
  aimAndPress(
    game,
    [(s.min[0] + s.max[0]) / 2, (s.min[1] + s.max[1]) / 2, (s.min[2] + s.max[2]) / 2],
    'grab',
  );
  expect(cube.carried).toBe(true);
}

/** Drops the carried cube straight ahead, looking level. */
function drop(game: Game) {
  game.pitch = 0;
  play(game, { place: true }, DT);
  play(game, {}, 0.6);
  expect(game.carried()).toBeUndefined();
}

const shattered = (events: GameEvent[]) =>
  events.some((event) => event.type === 'shatter' && event.player);

describe('puzzle chambers', () => {
  it('11: walking at the beams shatters you', () => {
    const game = chamber('11');
    expect(shattered(play(game, { forward: 1 }, 3))).toBe(true);
  });

  it('11: the cube on the shelf shades the corridor, and you walk through its shadow', () => {
    const game = chamber('11');
    play(game, {}, 0.3);
    walkTo(game, [-3, 0, -0.5]);
    grab(game);
    walkTo(game, [2.5, 0, -9.5]);
    face(game, [0, 0, -1]);
    drop(game);
    const cube = game.cubes[0];
    expect(cube.body.ground?.owner).toBe('chamber');
    expect(cube.body.pos[1]).toBeCloseTo(2.8, 3);
    expect(game.beamCells[0].every((cell) => cell.hit === cube.solid)).toBe(true);
    const events: GameEvent[] = [];
    walkTo(game, [-2, 0, -9.5]);
    steer(
      game,
      () => [0, 0, -1],
      () => game.complete,
      { events },
    );
    expect(shattered(events)).toBe(false);
    expect(game.complete).toBe(true);
  });

  it('12: the cube on the plate alone leaves the eye lit and the gate shut', () => {
    const game = chamber('12');
    game.cubes[0].body.pos = [0, 0.4, -12];
    play(game, {}, 1);
    expect(game.pressed.has('weight')).toBe(true);
    expect(game.pressed.has('eye')).toBe(true);
    expect(game.isDoorThere('gate')).toBe(true);
  });

  it('12: a bracket blinds the eye, the cube holds the plate, and the gate opens', () => {
    const game = chamber('12');
    play(game, {}, 0.3);
    expect(game.pressed.has('eye')).toBe(true);
    place(game, [0, 0, -2], PY, 5);
    aimAndPress(game, [0, 0, -5.4], 'place');
    expect(game.placed).toHaveLength(1);
    play(game, {}, DT);
    expect(game.pressed.has('eye')).toBe(false);
    walkTo(game, [3, 0, 1.5]);
    grab(game);
    // Round the west end of the bracket, where its shadow falls, to the plate.
    const events: GameEvent[] = [];
    walkTo(game, [-3, 0, -2]);
    steer(
      game,
      (p) => [0 - p[0], 0, -8 - p[2]],
      () => game.player.pos[2] < -7.7,
      { events },
    );
    face(game, [0, 0, -1]);
    drop(game);
    expect(game.pressed.has('weight')).toBe(true);
    expect(game.isDoorThere('gate')).toBe(false);
    walkTo(game, [-4, 0, -8]);
    steer(
      game,
      (p) => [(0 - p[0]) / 4, 0, -1],
      () => game.complete,
      { events },
    );
    expect(shattered(events)).toBe(false);
    expect(game.complete).toBe(true);
  });

  it('13: standing on the plate yourself, the west wall goes dark again as you step off', () => {
    const game = chamber('13');
    place(game, [3, 8.4, -13.5], PY, 5);
    expect(game.phaseB).toBe(true);
    face(game, [-1, 0, 0]);
    play(game, { forward: 1 }, 2);
    expect(game.phaseB).toBe(false);
    expect(game.player.up).toBe(PY);
  });

  it('13: the cube up the lit wall and onto the plate, then the west wall over the pit', () => {
    const game = chamber('13');
    play(game, {}, 0.3);
    walkTo(game, [3, 0, -1.5]);
    grab(game);
    // Up the front (set A, lit), over the top edge.
    expect(
      steer(
        game,
        () => [0, 0, -1],
        () => game.player.up === PZ,
      ),
    ).toBe(true);
    expect(
      steer(
        game,
        () => [0, 1, 0],
        () => game.player.up === PY,
      ),
    ).toBe(true);
    play(game, {}, 0.5);
    expect(game.player.pos[1]).toBeCloseTo(8, 2);
    walkTo(game, [0, 8, -13.5]);
    face(game, [1, 0, 0]);
    drop(game);
    expect(game.cubes[0].body.ground?.owner).toBe('plate:swap');
    expect(game.phaseB).toBe(true);
    // The front has gone dark behind you; the west wall is lit. Onto it and over the pit.
    expect(
      steer(
        game,
        () => [-1, 0, 0],
        () => game.player.up === PX,
      ),
    ).toBe(true);
    const events: GameEvent[] = [];
    steer(
      game,
      () => [0, 0, -1],
      () => game.player.up === PY && game.player.grounded,
      {
        events,
      },
    );
    expect(shattered(events)).toBe(false);
    expect(game.player.pos[2]).toBeLessThan(-32);
    steer(
      game,
      (p) => [0 - p[0], 0, -1],
      () => game.complete,
      { events },
    );
    expect(game.complete).toBe(true);
  });

  /** From the near button, across to the east wall, up to the high button, down and through. */
  function clockRoute(game: Game, events: GameEvent[]) {
    walkTo(game, [3.5, 0, -18], 0.5, true);
    steer(
      game,
      () => [1, 0, 0],
      () => game.player.up === NX,
      { run: true, events },
    );
    steer(
      game,
      (p) => [0, 8 - p[1], -25 - p[2]],
      () => game.player.ground?.owner === 'button:high',
      { run: true, events, seconds: 4 },
    );
    steer(
      game,
      () => [0, -1, 0],
      () => game.player.up === PY,
      { run: true, events, seconds: 3 },
    );
    steer(
      game,
      () => [0, 0, -1],
      () => game.complete || game.player.pos[2] < -27,
      {
        run: true,
        events,
        seconds: 3,
      },
    );
  }

  it('14: the two buttons are too far apart to run between in time', () => {
    const game = chamber('14');
    place(game, [-4, 0.4, 1], PY, 5);
    expect(game.pressed.has('near')).toBe(true);
    clockRoute(game, []);
    expect(game.player.pos[2]).toBeGreaterThan(-28.5);
    expect(game.isDoorThere('gate')).toBe(true);
    expect(game.complete).toBe(false);
  });

  it('14: the cube holds the near button, and the high one is a quick run', () => {
    const game = chamber('14');
    play(game, {}, 0.3);
    walkTo(game, [3, 0, -0.5]);
    grab(game);
    place(game, [-1, 0, 1], PY, 5);
    face(game, [-1, 0, 0]);
    drop(game);
    expect(game.cubes[0].body.ground?.owner).toBe('button:near');
    play(game, {}, 5);
    expect(game.pressed.has('near')).toBe(true);
    const events: GameEvent[] = [];
    clockRoute(game, events);
    steer(
      game,
      (p) => [0 - p[0], 0, -1],
      () => game.complete,
      { events },
    );
    expect(game.complete).toBe(true);
  });

  it('15: the magenta cube cannot be picked up', () => {
    const game = chamber('15');
    place(game, [4, 0, -4], PY, 5);
    const s = game.cubes[0].solid;
    aimAndPress(game, [(s.min[0] + s.max[0]) / 2, 1, (s.min[2] + s.max[2]) / 2], 'grab');
    expect(game.cubes[0].carried).toBe(false);
  });

  it('15: up the east wall first, the cube lands on the wrong side of the ridge', () => {
    const game = chamber('15');
    play(game, {}, 0.3);
    walkTo(game, [3, 0, -1]);
    steer(
      game,
      () => [1, 0, 0],
      () => game.player.up === NX,
    );
    steer(
      game,
      () => [0, 1, 0],
      () => game.player.up === NY,
    );
    play(game, {}, 1.5);
    const cube = game.cubes[0];
    expect(cube.body.up).toBe(NY);
    expect(cube.body.pos[0]).toBeGreaterThan(1);
    expect(game.pressed.has('lift')).toBe(false);
    expect(game.isDoorThere('gate')).toBe(true);
  });

  it('15: west wall, then the ceiling: the cube falls west, then up onto the plate', () => {
    const game = chamber('15');
    play(game, {}, 0.3);
    walkTo(game, [-3, 0, -1]);
    expect(
      steer(
        game,
        () => [-1, 0, 0],
        () => game.player.up === PX,
      ),
    ).toBe(true);
    play(game, {}, 1);
    const cube = game.cubes[0];
    expect(cube.body.up).toBe(PX);
    expect(cube.body.pos[0]).toBeCloseTo(-7, 2);
    expect(
      steer(
        game,
        () => [0, 1, 0],
        () => game.player.up === NY,
      ),
    ).toBe(true);
    play(game, {}, 1.6);
    expect(cube.body.ground?.owner).toBe('plate:lift');
    expect(game.isDoorThere('gate')).toBe(false);
    // Along the ceiling, round the cube and under the gate's top while the cube holds it open.
    walkTo(game, [-3, 14, -3]);
    const events: GameEvent[] = [];
    steer(
      game,
      (p) => [-3 - p[0], 0, -1],
      () => game.player.up === PY && game.player.grounded,
      {
        events,
      },
    );
    expect(game.player.pos[2]).toBeLessThan(-15);
    play(game, {}, 2);
    steer(
      game,
      (p) => [0 - p[0], 0, -1],
      () => game.complete,
      { events },
    );
    expect(shattered(events)).toBe(false);
    expect(game.complete).toBe(true);
  });
});
