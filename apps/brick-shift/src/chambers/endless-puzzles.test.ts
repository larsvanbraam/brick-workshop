import { describe, expect, it } from 'vite-plus/test';
import { Vector3 } from 'three';
import { NX, NY, PX, PY } from '../core/dirs.ts';
import type { Dir, Vec3 } from '../core/dirs.ts';
import { buildChamber } from './builder.ts';
import {
  follow,
  race,
  raceSeconds,
  roomSpec,
  shadow,
  swap,
  swapSeconds,
  wall,
  wallrun,
} from './endless.ts';
import type { Segment } from './endless.ts';
import { Game, NO_CONTROLS } from '../game/game.ts';
import type { Controls } from '../game/game.ts';

/**
 * The endless run's device puzzles (beams, switchable studs, a gravity cube, a timed button),
 * each played through on the controls alone at its hardest settings, and the shortcut you'd try
 * first shown to fail. Helpers as in `endless.test.ts`.
 */

const DT = 1 / 60;

/** Plays for `seconds`; says whether the minifigure was caught by beams on the way. */
function play(game: Game, controls: Partial<Controls>, seconds: number) {
  let caught = false;
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    game.update(DT, { ...NO_CONTROLS, ...controls });
    caught ||= game.events.some((event) => event.type === 'shatter' && event.player);
    game.events = [];
  }
  return caught;
}

/** Plays until `done` or `seconds` run out; says whether it got there. */
function playUntil(
  game: Game,
  controls: Partial<Controls> | (() => Partial<Controls>),
  seconds: number,
  done: () => boolean,
): boolean {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    if (done()) return true;
    const input = typeof controls === 'function' ? controls() : controls;
    game.update(DT, { ...NO_CONTROLS, ...input });
    if (game.events.some((event) => event.type === 'shatter' && event.player)) caughtBy.add(game);
    game.events = [];
  }
  return done();
}

/** Games whose minifigure was caught by beams or lasers in `playUntil`. */
const caughtBy = new WeakSet<Game>();

/** Turns to look along a world direction (across the player's up). */
function face(game: Game, direction: Vec3) {
  const forward = new Vector3(0, 0, -1).applyQuaternion(game.frame);
  const want = new Vector3(...direction);
  const up = new Vector3(0, 1, 0).applyQuaternion(game.frame);
  game.yaw = Math.atan2(forward.clone().cross(want).dot(up), forward.dot(want));
}

/** Looks at a point (with the player standing on +Y). */
function aimAt(game: Game, target: Vec3) {
  const d = new Vector3(...target).sub(game.eye());
  face(game, [d.x, 0, d.z]);
  game.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
}

/** Walks (or runs) across the floor to a point, steering at it every frame. */
function walkTo(game: Game, x: number, z: number, run = false, seconds = 6) {
  const ok = playUntil(
    game,
    () => {
      const [px, , pz] = game.player.pos;
      face(game, [x - px, 0, z - pz]);
      return { forward: Math.min(1, Math.hypot(x - px, z - pz) / 0.6), run };
    },
    seconds,
    () => Math.hypot(game.player.pos[0] - x, game.player.pos[2] - z) < 0.15,
  );
  // Settle.
  game.player.vel = [0, game.player.vel[1], 0];
  play(game, {}, 0.2);
  return ok;
}

/** Walks along a direction (across the player's up) until `done`. */
function walk(game: Game, direction: Vec3, seconds: number, done: () => boolean, run = false) {
  return playUntil(
    game,
    () => {
      face(game, direction);
      return { forward: 1, run };
    },
    seconds,
    done,
  );
}

const at = (game: Game) =>
  `at ${game.player.pos.map((v) => v.toFixed(2))} up ${game.player.up} t ${game.time.toFixed(2)}`;

const single = (segment: Segment) => new Game(buildChamber(roomSpec('test', 'Test', [segment])));

/** Where a lone segment starts: it comes after the start floor, from z = 4. */
const START = 4 - 6;
const onFloorPast = (game: Game, z: number) =>
  game.player.up === PY &&
  game.player.grounded &&
  game.player.pos[2] < z &&
  Math.abs(game.player.pos[1]) < 0.5;

/** Picks up the cube in front of the player, looking at its middle. */
function grab(game: Game, index: number) {
  const cube = game.cubes[index];
  const box = cube.solid;
  aimAt(game, [0, 1, 2].map((i) => (box.min[i] + box.max[i]) / 2) as Vec3);
  play(game, { grab: true }, DT);
  expect(cube.carried, `grab cube ${index} ${at(game)}`).toBe(true);
  game.pitch = 0;
}

/**
 * Drops the carried cube so it comes down with its middle over `centre` [x, z] and its bottom a
 * little over `top`: from where the player stands, looks at the point the cube is held at.
 */
function dropAt(game: Game, centre: [number, number], top: number) {
  const eye = game.eye();
  const horizontal = Math.hypot(centre[0] - eye.x, centre[1] - eye.z);
  const rise = Math.sqrt(Math.max(0, 9 - horizontal * horizontal));
  aimAt(game, [centre[0], eye.y + rise, centre[1]]);
  // Where it will be held: its bottom is a cube's height under that point.
  expect(eye.y + rise - 2, `the cube clears the top ${at(game)}`).toBeGreaterThan(top);
  play(game, {}, DT);
  play(game, { place: true }, DT);
  expect(game.carried(), `dropped ${at(game)}`).toBeUndefined();
  game.pitch = 0;
  play(game, {}, 1);
}

describe('endless puzzles: shadow', () => {
  it('shadow high, two bands: the cube on each shelf in turn, through both in its shadow', () => {
    const segment = shadow(true, 2, 'east');
    const game = single(segment);
    const cube = game.cubes[0];
    const band = START - 8;
    const band2 = band - 8;
    expect(walkTo(game, -3, START - 0.8), at(game)).toBe(true);
    grab(game, 0);
    // Beside the first shelf, short of the beams, and the cube up onto it.
    expect(walkTo(game, 3.5, band + 1.5), at(game)).toBe(true);
    dropAt(game, [3.5, band - 0.5], 4);
    expect(cube.body.ground?.owner, `cube ${cube.body.pos.map((v) => v.toFixed(2))}`).toBe(
      'chamber',
    );
    expect(game.beamCells[0].every((cell) => cell.hit?.owner === 'cube:0')).toBe(true);
    // Through, take it back off the shelf from beyond the beams, and on to the second.
    expect(walkTo(game, 0.5, band - 2.5), at(game)).toBe(true);
    grab(game, 0);
    expect(walkTo(game, -3.5, band2 + 1.5), at(game)).toBe(true);
    dropAt(game, [-3.5, band2 - 0.5], 4);
    expect(game.beamCells[1].every((cell) => cell.hit?.owner === 'cube:0')).toBe(true);
    expect(walkTo(game, 0, START - segment.length + 1), at(game)).toBe(true);
    expect(caughtBy.has(game)).toBe(false);
    expect(onFloorPast(game, START - segment.length + 2)).toBe(true);
  });

  it('shadow low: dropped from the floor looking ahead, the cube lands on the shelf', () => {
    const segment = shadow(false, 1, 'west');
    const game = single(segment);
    const band = START - 8;
    expect(walkTo(game, 3, START - 0.8), at(game)).toBe(true);
    grab(game, 0);
    expect(walkTo(game, -3.5, band + 1.5), at(game)).toBe(true);
    dropAt(game, [-3.5, band - 0.5], 2.8);
    expect(game.beamCells[0].every((cell) => cell.hit?.owner === 'cube:0')).toBe(true);
    expect(walkTo(game, 0, START - segment.length + 1), at(game)).toBe(true);
    expect(caughtBy.has(game)).toBe(false);
  });

  it('shadow: walking or jumping through the beams catches you', () => {
    for (const jump of [false, true]) {
      const game = single(shadow(false, 1, 'east'));
      const band = START - 8;
      expect(walkTo(game, 0, band + 2), at(game)).toBe(true);
      face(game, [0, 0, -1]);
      if (jump) play(game, { forward: 1, run: true, jump: true }, DT);
      expect(play(game, { forward: 1, run: true }, 1.5), `jump ${jump}`).toBe(true);
    }
  });

  it('shadow: the cube on the floor in the beams shades nothing you need', () => {
    const game = single(shadow(false, 1, 'east'));
    const band = START - 8;
    expect(walkTo(game, -3, START - 0.8), at(game)).toBe(true);
    grab(game, 0);
    expect(walkTo(game, 0, band + 3.5), at(game)).toBe(true);
    face(game, [0, 0, -1]);
    play(game, { place: true }, DT);
    play(game, {}, 1);
    expect(game.cubes[0].body.ground?.owner).toBe('chamber');
    expect(game.cubes[0].body.pos[1]).toBeCloseTo(0, 1);
    // Walk through beside it.
    expect(walkTo(game, -3.5, band + 2), at(game)).toBe(true);
    face(game, [0, 0, -1]);
    expect(play(game, { forward: 1 }, 1.5)).toBe(true);
  });
});

/** Up the race's column of studs and along the band to the high button. */
function climbToHigh(game: Game, gate: number, side: 'west' | 'east', run: boolean) {
  const far = START - 4;
  const s = side === 'east' ? 1 : -1;
  expect(walkTo(game, s * 4.6, far - 2.5, run), at(game)).toBe(true);
  expect(
    walk(game, [s, 0, 0], 2, () => game.player.up === (s > 0 ? NX : PX), run),
    at(game),
  ).toBe(true);
  expect(
    walk(game, [0, 1, 0], 4, () => game.player.pos[1] > 10.3, run),
    at(game),
  ).toBe(true);
  expect(
    walk(game, [0, 0, -1], 4, () => game.player.pos[2] < gate + 5.2, run),
    at(game),
  ).toBe(true);
}

describe('endless puzzles: race', () => {
  for (const [toGate, side] of [
    [18, 'east'],
    [14, 'west'],
  ] as const)
    it(`race ${toGate} ${side}: the high button first, back to the near one, through the gate`, () => {
      const segment = race(toGate, side);
      const game = single(segment);
      const id = `race${-START}`;
      const gate = START - 4 - toGate;
      climbToHigh(game, gate, side, false);
      expect(game.pressed.has(`${id}b`), at(game)).toBe(true);
      // Off the band's foot to the floor, back over the near button and on to the gate, walking.
      expect(
        walk(game, [0, -1, 0], 4, () => game.player.up === PY),
        at(game),
      ).toBe(true);
      expect(walkTo(game, 0, START - 3.5, false, 8), at(game)).toBe(true);
      expect(game.pressed.has(`${id}a`)).toBe(true);
      expect(
        walk(game, [0, 0, -1], 8, () => game.player.pos[2] < gate + 1),
        at(game),
      ).toBe(true);
      expect(game.isDoorThere(id), 'the gate is open').toBe(false);
      expect(walk(game, [0, 0, -1], 3, () => onFloorPast(game, START - segment.length + 1))).toBe(
        true,
      );
      expect(caughtBy.has(game)).toBe(false);
    });

  it('race: in the order you come to them, the near button runs out on the way round', () => {
    const toGate = 18;
    const game = single(race(toGate, 'east'));
    const id = `race${-START}`;
    const gate = START - 4 - toGate;
    // Over the near button and running all the way.
    expect(walkTo(game, 0, START - 3), at(game)).toBe(true);
    climbToHigh(game, gate, 'east', true);
    expect(game.pressed.has(`${id}b`)).toBe(true);
    // Not even a fall straight down from here beats it: about 0.9 s to the floor.
    expect(game.buttonLeft.get(`${id}a`), at(game)).toBeLessThan(0.5);
    expect(
      walk(game, [0, -1, 0], 4, () => game.player.up === PY, true),
      at(game),
    ).toBe(true);
    walk(game, [0, 0, -1], 3, () => game.player.pos[2] < gate + 1, true);
    expect(game.isDoorThere(id)).toBe(true);
    expect(game.player.pos[2]).toBeGreaterThan(gate);
  });

  it('race: the near button alone, straight to the gate, does not open it', () => {
    const toGate = 14;
    const game = single(race(toGate, 'east'));
    const id = `race${-START}`;
    expect(walkTo(game, 0, START - 3), at(game)).toBe(true);
    const near = raceSeconds(toGate).near;
    // A walk straight there takes most of the near button's time, and the gate stays shut.
    walk(game, [0, 0, -1], near, () => false);
    expect(game.pressed.has(`${id}a`)).toBe(true);
    expect(game.isDoorThere(id)).toBe(true);
    expect(game.player.pos[2]).toBeGreaterThan(START - 4 - toGate);
  });
});

describe('endless puzzles: swap', () => {
  /** On the button, then onto the near part of the run on `side` and along it to the patch. */
  function toPatch(game: Game, reach: number, side: 'west' | 'east', run = false) {
    const s = side === 'east' ? 1 : -1;
    const near = START - 4 - 2 - 3;
    expect(walkTo(game, s * 3.5, START - 5), at(game)).toBe(true);
    expect(game.phaseB, 'the button lights the near part').toBe(true);
    expect(walkTo(game, s * 4.2, near + 1.5, run), at(game)).toBe(true);
    expect(
      walk(game, [s, 0, 0], 2, () => game.player.up === (s > 0 ? NX : PX), run),
      at(game),
    ).toBe(true);
    const patch = near - reach;
    expect(
      walk(game, [0, 0.3, -1], 6, () => game.player.pos[2] < patch - 1.5, run),
      at(game),
    ).toBe(true);
    game.player.vel = [0, 0, 0];
    play(game, {}, 0.2);
    return patch;
  }

  for (const [reach, rest, side] of [
    [13, 13, 'west'],
    [11, 11, 'east'],
  ] as const)
    it(`swap ${reach}/${rest} ${side}: press, run the near part, wait on the patch, walk the far part`, () => {
      const segment = swap(reach, rest, side);
      const game = single(segment);
      toPatch(game, reach, side);
      expect(game.phaseB, `still lit when you get there ${at(game)}`).toBe(true);
      expect(game.player.up).not.toBe(PY);
      // Wait for the swap back, then on along the far part.
      expect(
        playUntil(game, {}, swapSeconds(reach), () => !game.phaseB),
        at(game),
      ).toBe(true);
      play(game, {}, 0.3);
      expect(game.player.up, 'held on the patch through the swap').not.toBe(PY);
      expect(
        walk(game, [0, 0, -1], 8, () => onFloorPast(game, START - segment.length + 6)),
        at(game),
      ).toBe(true);
      expect(caughtBy.has(game)).toBe(false);
    });

  it('swap: once the button has run out, the near part gives no grip', () => {
    const game = single(swap(11, 11, 'west'));
    const near = START - 4 - 2 - 3;
    expect(walkTo(game, -3.5, START - 5), at(game)).toBe(true);
    play(game, {}, 0.5);
    expect(walkTo(game, -4.2, near + 1.5), at(game)).toBe(true);
    play(game, {}, swapSeconds(11));
    expect(game.phaseB).toBe(false);
    walk(game, [-1, 0, 0], 1.5, () => false);
    expect(game.player.up).toBe(PY);
  });

  for (const jump of [false, true])
    it(`swap: ${jump ? 'a running jump' : 'a step'} onto the far part before the swap back drops you in the beams`, () => {
      const game = single(swap(11, 11, 'west'));
      toPatch(game, 11, 'west', true);
      expect(game.phaseB).toBe(true);
      face(game, [0, 0, -1]);
      if (jump) play(game, { forward: 1, run: true, jump: true }, DT);
      expect(play(game, { forward: 1, run: true }, 3), at(game)).toBe(true);
    });
});

describe('endless puzzles: follow', () => {
  const trenchNear = START - 8;
  const gate = trenchNear - 2 - 4;
  const wallUp = (side: 'west' | 'east'): Dir => (side === 'west' ? PX : NX);
  const sign = (side: 'west' | 'east') => (side === 'west' ? -1 : 1);

  /** Up the side wall by the start and onto the ceiling. */
  function toCeiling(game: Game, side: 'west' | 'east') {
    expect(walkTo(game, sign(side) * 4.5, START - 3), at(game)).toBe(true);
    expect(
      walk(game, [sign(side), 0, 0], 2, () => game.player.up === wallUp(side)),
      at(game),
    ).toBe(true);
    expect(
      walk(game, [0, 1, 0], 4, () => game.player.up === NY),
      at(game),
    ).toBe(true);
    play(game, {}, 1.2);
  }

  /** Along the ceiling past the gate, keeping to the half away from the plate (and the cube). */
  function underGate(game: Game, plateSide: number) {
    expect(
      walk(game, [-plateSide, 0, 0], 3, () => game.player.pos[0] * plateSide < -2),
      at(game),
    ).toBe(true);
    expect(
      walk(game, [0, 0, -1], 4, () => game.player.pos[2] < gate - 3),
      at(game),
    ).toBe(true);
  }

  /** From the ceiling, down the side wall to the floor. */
  function down(game: Game, side: 'west' | 'east') {
    expect(
      walk(game, [sign(side), 0, 0], 3, () => game.player.up === wallUp(side)),
      at(game),
    ).toBe(true);
    expect(
      walk(game, [0, -1, 0], 4, () => game.player.up === PY),
      at(game),
    ).toBe(true);
  }

  it('follow near: the cube falls to the wall, up onto the plate; cross under the gate upside down', () => {
    const segment = follow(false, 'east');
    const game = single(segment);
    const id = `follow${-START}`;
    const cube = game.cubes[0];
    expect(game.isDoorThere(id)).toBe(true);
    toCeiling(game, 'east');
    expect(cube.body.ground?.owner, `cube ${cube.body.pos.map((v) => v.toFixed(2))}`).toBe(
      `plate:${id}`,
    );
    expect(game.isDoorThere(id)).toBe(false);
    underGate(game, 1);
    down(game, 'east');
    expect(game.isDoorThere(id), 'shut behind you').toBe(true);
    expect(walk(game, [0, 0, -1], 3, () => onFloorPast(game, START - segment.length + 1))).toBe(
      true,
    );
  });

  for (const side of ['west', 'east'] as const)
    it(`follow far ${side}: across the ceiling by a step onto the other wall, then under the gate`, () => {
      const segment = follow(true, side);
      const game = single(segment);
      const id = `follow${-START}`;
      const cube = game.cubes[0];
      toCeiling(game, side);
      // The cube is up on the ceiling on the wrong side: not on the plate.
      expect(cube.body.up).toBe(NY);
      expect(game.isDoorThere(id)).toBe(true);
      // Beside the trench, onto the other wall's high studs, and back onto the ceiling.
      expect(
        walk(game, [0, 0, -1], 3, () => game.player.pos[2] < trenchNear + 3),
        at(game),
      ).toBe(true);
      expect(
        walk(
          game,
          [-sign(side), 0, 0],
          3,
          () => game.player.up === wallUp(side === 'west' ? 'east' : 'west'),
        ),
        at(game),
      ).toBe(true);
      play(game, {}, 1);
      expect(
        walk(game, [0, 1, 0], 3, () => game.player.up === NY),
        at(game),
      ).toBe(true);
      play(game, {}, 0.5);
      expect(cube.body.ground?.owner, `cube ${cube.body.pos.map((v) => v.toFixed(2))}`).toBe(
        `plate:${id}`,
      );
      expect(game.isDoorThere(id)).toBe(false);
      underGate(game, -sign(side));
      down(game, side);
      expect(walk(game, [0, 0, -1], 3, () => onFloorPast(game, START - segment.length + 1))).toBe(
        true,
      );
    });

  it('follow: come down with the cube on the plate and the gate shuts before you get there', () => {
    const game = single(follow(false, 'west'));
    const id = `follow${-START}`;
    toCeiling(game, 'west');
    expect(game.isDoorThere(id)).toBe(false);
    down(game, 'west');
    play(game, {}, 1);
    expect(game.isDoorThere(id)).toBe(true);
    expect(walkTo(game, 0, gate - 2)).toBe(false);
    expect(game.player.pos[2]).toBeGreaterThan(gate);
  });

  it('follow: the high studs on the far wall can not be jumped at from the floor', () => {
    const game = single(follow(true, 'west'));
    expect(walkTo(game, 4.5, trenchNear + 3), at(game)).toBe(true);
    face(game, [1, 0, 0]);
    play(game, { forward: 1, jump: true }, DT);
    play(game, { forward: 1 }, 1.5);
    expect(game.player.up).toBe(PY);
  });

  it('follow: the trench keeps the cube under the plate, whatever you stand on before it', () => {
    const segments = [wall(9, 2), wallrun(14, 'west'), follow(true, 'east')];
    const game = new Game(buildChamber(roomSpec('chain', 'Chain', segments)));
    const z0 = START - segments[0].length - segments[1].length;
    const cube = game.cubes[0];
    // Over the wall (its front turns you +Z, its back -Z) and along the west wall over the pit.
    expect(
      walk(game, [0, 0, -1], 15, () => onFloorPast(game, START - segments[0].length + 1)),
      at(game),
    ).toBe(true);
    const near = START - segments[0].length - 5;
    expect(walkTo(game, -4.5, near + 1.5), at(game)).toBe(true);
    expect(
      walk(game, [-1, 0, 0], 3, () => game.player.up === PX),
      at(game),
    ).toBe(true);
    expect(
      walk(game, [0, 0, -1], 10, () => onFloorPast(game, z0 + 1)),
      at(game),
    ).toBe(true);
    play(game, {}, 1.5);
    const trenchFar = z0 - 10;
    expect(cube.solid.min[2]).toBeCloseTo(trenchFar, 2);
    expect(cube.solid.max[1]).toBeCloseTo(0, 2);
  });
});
