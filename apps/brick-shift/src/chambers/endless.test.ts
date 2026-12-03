import { describe, expect, it } from 'vite-plus/test';
import { Vector3 } from 'three';
import { PX, PY } from '../core/dirs.ts';
import type { Dir, Vec3 } from '../core/dirs.ts';
import { buildChamber } from './builder.ts';
import { endlessRoom, roomSegments, roomSpec, stairs, wall, wallrun } from './endless.ts';
import type { Segment } from './endless.ts';
import { Game, NO_CONTROLS, frameQuaternion } from '../game/game.ts';
import type { Controls } from '../game/game.ts';

const DT = 1 / 60;

function play(game: Game, controls: Partial<Controls>, seconds: number) {
  for (let i = 0; i < Math.round(seconds / DT); i++)
    game.update(DT, { ...NO_CONTROLS, ...controls });
}

/** Plays until `done` or `seconds` run out; says whether it got there. */
function playUntil(
  game: Game,
  controls: Partial<Controls>,
  seconds: number,
  done: () => boolean,
): boolean {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    if (done()) return true;
    game.update(DT, { ...NO_CONTROLS, ...controls });
  }
  return done();
}

/** Turns to look along a world direction (across the player's up). */
function face(game: Game, direction: Vec3) {
  const forward = new Vector3(0, 0, -1).applyQuaternion(game.frame);
  const want = new Vector3(...direction);
  const up = new Vector3(0, 1, 0).applyQuaternion(game.frame);
  game.yaw = Math.atan2(forward.clone().cross(want).dot(up), forward.dot(want));
}

/** Puts the player somewhere, standing on `up` and facing `facing`. */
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

/** Looks at a point (with the player standing on +Y). */
function aimAt(game: Game, target: Vec3) {
  const d = new Vector3(...target).sub(game.eye());
  face(game, [d.x, 0, d.z]);
  game.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
}

const single = (segment: Segment) => new Game(buildChamber(roomSpec('test', 'Test', [segment])));

/** Where a lone segment starts and ends: it comes after the start floor, from z = 4. */
const START = 4 - 6;
const onFloorPast = (game: Game, z: number) =>
  game.player.up === PY &&
  game.player.grounded &&
  game.player.pos[2] < z &&
  game.player.pos[1] < 0.5;

describe('endless segments', () => {
  for (const height of [5, 9])
    it(`wall ${height}: walk up it, over and down the far side`, () => {
      const segment = wall(height, 4);
      const game = single(segment);
      const end = START - segment.length;
      const ok = playUntil(game, { forward: 1 }, 15, () => onFloorPast(game, end + 6));
      expect(ok, `stuck at ${game.player.pos.map((v) => v.toFixed(1))} up ${game.player.up}`).toBe(
        true,
      );
      expect(game.shattered).toBe(0);
    });

  for (const span of [12, 16])
    it(`wallrun ${span}: along the west wall over the pit, and down beyond it`, () => {
      const segment = wallrun(span, 'west');
      const game = single(segment);
      const near = START - 5;
      play(game, { forward: 1 }, 0.8);
      expect(game.player.pos[2]).toBeGreaterThan(near);
      face(game, [-1, 0, 0]);
      const onWall = playUntil(game, { forward: 1 }, 3, () => game.player.up === PX);
      expect(onWall, `at ${game.player.pos.map((v) => v.toFixed(1))}`).toBe(true);
      play(game, {}, 0.6);
      face(game, [0, 0, -1]);
      const ok = playUntil(game, { forward: 1 }, 10, () => onFloorPast(game, near - span));
      expect(ok, `at ${game.player.pos.map((v) => v.toFixed(1))} up ${game.player.up}`).toBe(true);
      expect(game.shattered).toBe(0);
    });

  for (const [strips, flip] of [
    [2, false],
    [3, true],
  ] as const)
    it(`stairs ${strips}${flip ? ' flipped' : ''}: a bracket on each strip, then over the top`, () => {
      const segment = stairs(strips, flip);
      const game = single(segment);
      const face = START - 6 + 0.4;
      const xs = Array.from({ length: strips }, (_, i) => (flip ? -1 : 1) * (-4 + i * 3));
      expect(game.pocket.bracket).toBe(strips);
      // From the floor, snap the first; from each bracket, the next.
      place(game, [xs[0], 0, face + 3.5], PY, 5);
      for (let i = 0; i < strips; i++) {
        aimAt(game, [xs[i], 2 * i + 1.5, face]);
        play(game, {}, DT);
        expect(game.ghost?.valid, `ghost ${i}`).toBe(true);
        play(game, { place: true }, DT);
        const bracket = game.placed[i].solid;
        expect(bracket.max[1]).toBeCloseTo(2 * i + 2);
        place(game, [xs[i], 2 * i + 2.1, face + 1], PY, 5);
        expect(game.player.ground, `on bracket ${i}`).toBe(bracket);
      }
      // A hop forward from the top bracket lands on the block.
      const top = strips * 2 + 2;
      game.yaw = 0;
      game.pitch = 0;
      play(game, { forward: 1, jump: true }, DT);
      const up = playUntil(
        game,
        { forward: 1 },
        2,
        () => game.player.grounded && game.player.pos[1] > top - 0.1,
      );
      expect(up, `at ${game.player.pos.map((v) => v.toFixed(1))}`).toBe(true);
      const ok = playUntil(game, { forward: 1 }, 8, () => onFloorPast(game, START - 9));
      expect(ok, `at ${game.player.pos.map((v) => v.toFixed(1))} up ${game.player.up}`).toBe(true);
    });

  it('stairs: the block is too tall to jump onto from the floor', () => {
    const game = single(stairs(2, false));
    play(game, { forward: 1 }, 1.2);
    play(game, { forward: 1, jump: true }, DT);
    play(game, { forward: 1 }, 2);
    expect(game.player.pos[2]).toBeGreaterThan(START - 6);
  });

  it('wallrun: a running jump does not clear the shortest pit', () => {
    const game = single(wallrun(12, 'west'));
    const near = START - 5;
    playUntil(game, { forward: 1, run: true }, 3, () => game.player.pos[2] < near + 0.8);
    play(game, { forward: 1, run: true, jump: true }, DT);
    play(game, { forward: 1, run: true }, 2);
    expect(onFloorPast(game, near - 12)).toBe(false);
  });
});

describe('endless rooms', () => {
  it('chain: a room of wall, wall run and wall plays through to the exit on the controls alone', () => {
    const segments = [wall(7, 3), wallrun(14, 'east'), wall(9, 2)];
    const game = new Game(buildChamber(roomSpec('chain', 'Chain', segments)));
    let z = START;
    for (const segment of segments) {
      const end = z - segment.length;
      if (segment.kind === 'wallrun') {
        const near = z - 5;
        playUntil(game, { forward: 1 }, 3, () => game.player.pos[2] < near + 1.5);
        face(game, [1, 0, 0]);
        expect(playUntil(game, { forward: 1 }, 3, () => game.player.up === 1)).toBe(true);
        play(game, {}, 0.6);
        face(game, [0, 0, -1]);
      }
      const ok = playUntil(game, { forward: 1 }, 15, () => onFloorPast(game, end + 1));
      expect(ok, `${segment.kind} at ${game.player.pos.map((v) => v.toFixed(1))}`).toBe(true);
      face(game, [0, 0, -1]);
      z = end;
    }
    const done = playUntil(game, { forward: 1 }, 4, () => game.complete);
    expect(
      done,
      `end at ${game.player.pos.map((v) => v.toFixed(1))} up ${game.player.up} exit ${JSON.stringify(game.chamber.exit)}`,
    ).toBe(true);
    expect(game.shattered).toBe(0);
  });

  it('get longer and harder the deeper the run goes', () => {
    expect(roomSegments(7, 1)).toHaveLength(1);
    expect(roomSegments(7, 3)).toHaveLength(2);
    expect(roomSegments(7, 9)).toHaveLength(4);
    expect(roomSegments(7, 1)[0].kind).toBe('wall');
  });

  it('are the same for the same seed', () => {
    const a = roomSegments(42, 6).map((s) => [s.kind, s.length]);
    const b = roomSegments(42, 6).map((s) => [s.kind, s.length]);
    expect(a).toEqual(b);
  });

  it('all build, for many seeds and depths', () => {
    for (let seed = 1; seed <= 40; seed++)
      for (let depth = 1; depth <= 12; depth++) {
        const chamber = buildChamber(endlessRoom(seed, depth));
        expect(chamber.pieces.length).toBeGreaterThan(0);
      }
  });

  it('stairs: needs as many brackets as strips', () => {
    expect(stairs(3, false).brackets).toBe(3);
  });
});
