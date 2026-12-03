import { describe, expect, it } from 'vite-plus/test';
import { Vector3 } from 'three';
import { NX, PX, PY } from '../core/dirs.ts';
import type { Dir, Vec3 } from '../core/dirs.ts';
import { buildChamber } from './builder.ts';
import {
  COMBOS,
  DEBUTS,
  PUZZLES,
  carry,
  climbrun,
  endlessRoom,
  highrun,
  leap,
  roomSegments,
  roomSpec,
  stairs,
  wall,
  wallrun,
} from './endless.ts';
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

const at = (game: Game) => `at ${game.player.pos.map((v) => v.toFixed(1))} up ${game.player.up}`;

/** Snaps a bracket from where the player stands onto `target`; returns its solid. */
function snap(game: Game, target: Vec3) {
  aimAt(game, target);
  play(game, {}, DT);
  expect(game.ghost?.valid, `ghost at ${target}`).toBe(true);
  play(game, { place: true }, DT);
  return game.placed[game.placed.length - 1].solid;
}

describe('endless combinations', () => {
  for (const [span, side] of [
    [12, 'west'],
    [16, 'east'],
  ] as const)
    it(`highrun ${span} ${side}: bracket up the side wall, jump at the high studs, run`, () => {
      const segment = highrun(span, side);
      const game = single(segment);
      const near = START - 8;
      const sign = side === 'west' ? -1 : 1;
      const wallX = sign * 6;
      // Bracket one from the floor, bracket two from bracket one.
      place(game, [sign * 3, 0, near + 4], PY, 5);
      const one = snap(game, [wallX, 1.5, near + 4]);
      expect(one.max[1]).toBeCloseTo(2);
      place(game, [wallX - sign * 1.2, 2.1, near + 4], PY, 5);
      expect(game.player.ground).toBe(one);
      const two = snap(game, [wallX, 3.5, near + 1]);
      expect(two.max[1]).toBeCloseTo(4);
      place(game, [wallX - sign * 1.2, 4.1, near + 1], PY, 5);
      expect(game.player.ground).toBe(two);
      face(game, [sign, 0, 0]);
      play(game, { jump: true, forward: 1 }, DT);
      const up = side === 'west' ? PX : NX;
      expect(
        playUntil(game, { forward: 1 }, 1.5, () => game.player.up === up),
        at(game),
      ).toBe(true);
      play(game, {}, 0.6);
      expect(game.player.up, `held on the wall ${at(game)}`).toBe(up);
      face(game, [0, 0, -1]);
      expect(
        playUntil(game, { forward: 1 }, 10, () => onFloorPast(game, near - span)),
        at(game),
      ).toBe(true);
      expect(game.shattered).toBe(0);
    });

  it('highrun: from the first bracket alone, the wall lets go', () => {
    const game = single(highrun(12, 'west'));
    const near = START - 8;
    place(game, [-3, 0, near + 4], PY, 5);
    const one = snap(game, [-6, 1.5, near + 4]);
    place(game, [-4.8, 2.1, near + 4], PY, 5);
    expect(game.player.ground).toBe(one);
    face(game, [-1, 0, 0]);
    play(game, { jump: true, forward: 1 }, DT);
    play(game, { forward: 1 }, 1.5);
    expect(game.player.up).toBe(PY);
  });

  it('highrun: a jump from the floor does not reach the studs', () => {
    const game = single(highrun(12, 'west'));
    const near = START - 8;
    // At the pit's edge, beside the studs, jump at the wall.
    place(game, [-5, 0, near + 0.8], PY, 5);
    face(game, [-1, 0, 0]);
    play(game, { jump: true, forward: 1 }, DT);
    play(game, { forward: 1 }, 1.5);
    expect(game.player.up).toBe(PY);
  });

  for (const span of [14, 16])
    it(`leap ${span}: run the west wall, leap to the pillar, over it and down`, () => {
      const segment = leap(span);
      const game = single(segment);
      const near = START - 5;
      const far = near - span;
      play(game, { forward: 1 }, 0.8);
      face(game, [-1, 0, 0]);
      expect(
        playUntil(game, { forward: 1 }, 3, () => game.player.up === PX),
        at(game),
      ).toBe(true);
      play(game, {}, 0.6);
      face(game, [0, 0, -1]);
      // Along the wall till beside the pillar, then off it.
      expect(
        playUntil(game, { forward: 1 }, 6, () => game.player.pos[2] < far + 5),
        at(game),
      ).toBe(true);
      play(game, { jump: true }, DT);
      expect(
        playUntil(game, {}, 1.5, () => game.player.up === NX),
        at(game),
      ).toBe(true);
      play(game, {}, 0.6);
      face(game, [0, 1, 0]);
      expect(
        playUntil(game, { forward: 1 }, 4, () => game.player.up === PY),
        at(game),
      ).toBe(true);
      face(game, [0, 0, -1]);
      expect(
        playUntil(game, { forward: 1 }, 8, () => onFloorPast(game, far)),
        at(game),
      ).toBe(true);
      expect(game.shattered).toBe(0);
    });

  it('leap: running on along the wall drops you in the beams', () => {
    const game = single(leap(14));
    play(game, { forward: 1 }, 0.8);
    face(game, [-1, 0, 0]);
    playUntil(game, { forward: 1 }, 3, () => game.player.up === PX);
    play(game, {}, 0.6);
    face(game, [0, 0, -1]);
    play(game, { forward: 1 }, 6);
    expect(onFloorPast(game, START - 5 - 14)).toBe(false);
  });

  for (const side of ['west', 'east'] as const)
    it(`climbrun ${side}: bracket up the block, onto the wall from its top, over the pit`, () => {
      const segment = climbrun(20, side, false);
      const game = single(segment);
      const face0 = START - 6 + 0.4;
      place(game, [-4, 0, face0 + 3.5], PY, 5);
      for (let i = 0; i < 3; i++) {
        const x = -4 + i * 3;
        const bracket = snap(game, [x, 2 * i + 1.5, face0]);
        place(game, [x, 2 * i + 2.1, face0 + 1], PY, 5);
        expect(game.player.ground).toBe(bracket);
      }
      game.yaw = 0;
      play(game, { forward: 1, jump: true }, DT);
      expect(
        playUntil(game, { forward: 1 }, 2, () => game.player.grounded && game.player.pos[1] > 7.9),
        at(game),
      ).toBe(true);
      // Across the top to the side wall, and onto it.
      play(game, {}, 0.3);
      face(game, [side === 'west' ? -1 : 1, 0, 0]);
      const up = side === 'west' ? PX : NX;
      expect(
        playUntil(game, { forward: 1 }, 3, () => game.player.up === up),
        at(game),
      ).toBe(true);
      play(game, {}, 0.6);
      face(game, [0, 0, -1]);
      const far = START - 6 - 3 - 20;
      expect(
        playUntil(game, { forward: 1 }, 10, () => onFloorPast(game, far)),
        at(game),
      ).toBe(true);
      expect(game.shattered).toBe(0);
    });

  for (const height of [6, 8])
    it(`carry ${height}: the cube up and over the wall, onto the plate, and through the gate`, () => {
      const segment = carry(height);
      const game = single(segment);
      const cube = game.cubes[0];
      const back = START - 9 - 2;
      const plateNear = back - 4;
      // Pick it up from behind it, looking at it.
      place(game, [3, 0, START - 0.5], PY, 5);
      aimAt(game, [3, 1, START - 3]);
      play(game, { grab: true }, DT);
      expect(cube.carried).toBe(true);
      game.pitch = 0;
      face(game, [0, 0, -1]);
      // Over the wall with it, and on to the plate's near edge.
      expect(
        playUntil(game, { forward: 1 }, 12, () => onFloorPast(game, back - 0.5)),
        at(game),
      ).toBe(true);
      face(game, [0, 0, -1]);
      expect(cube.carried, 'still carrying it').toBe(true);
      playUntil(game, { forward: 1 }, 3, () => game.player.pos[2] < plateNear + 1.5);
      game.pitch = -0.7;
      play(game, { place: true }, DT);
      play(game, {}, 1.5);
      expect(cube.carried).toBe(false);
      expect(
        cube.body.ground?.owner,
        `cube at ${cube.body.pos.map((v) => v.toFixed(1))}, player ${at(game)}, plate z ${plateNear - 4}..${plateNear}`,
      ).toBe(`plate:carry${-START}`);
      expect(game.isDoorThere(`carry${-START}`)).toBe(false);
      game.pitch = 0;
      // On along the same side, over the cube on the plate's far edge and down off it.
      expect(
        playUntil(game, { forward: 1 }, 6, () => onFloorPast(game, START - segment.length + 1)),
        at(game),
      ).toBe(true);
    });

  it('carry: a cube at the far edge of the plate can be walked over, not stood stuck behind', () => {
    const game = single(carry(6));
    const plateFar = START - 9 - 2 - 4 - 4;
    const cube = game.cubes[0];
    cube.body.pos = [0, 0, plateFar + 1.1];
    play(game, {}, 1);
    expect(cube.body.ground?.owner).toBe(`plate:carry${-START}`);
    place(game, [0, 0, plateFar + 4], PY, 5);
    expect(
      playUntil(game, { forward: 1 }, 4, () => onFloorPast(game, plateFar - 2)),
      at(game),
    ).toBe(true);
  });

  it('carry: standing on the plate opens the gate, but it shuts before you get there', () => {
    const segment = carry(6);
    const game = single(segment);
    const plateNear = START - 9 - 2 - 4;
    place(game, [0, 0, plateNear - 2], PY, 5);
    expect(game.isDoorThere(`carry${-START}`)).toBe(false);
    play(game, { forward: 1, run: true }, 3);
    expect(game.isDoorThere(`carry${-START}`)).toBe(true);
    expect(game.player.pos[2]).toBeGreaterThan(plateNear - 4 - 6);
  });

  it('climbrun: a running jump off the top does not clear the pit', () => {
    const game = single(climbrun(20, 'west', false));
    const back = START - 6 - 3;
    place(game, [0, 8, back + 2.5], PY, 5);
    play(game, { forward: 1, run: true }, 0.25);
    play(game, { forward: 1, run: true, jump: true }, DT);
    play(game, { forward: 1, run: true }, 3);
    expect(onFloorPast(game, back - 20)).toBe(false);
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
      for (let depth = 1; depth <= 16; depth++) {
        const chamber = buildChamber(endlessRoom(seed, depth));
        expect(chamber.pieces.length).toBeGreaterThan(0);
      }
  });

  it('bring in combinations from room 5, and only them, stairs and puzzles from room 9', () => {
    const kinds = (from: number, to: number) => {
      const seen = new Set<string>();
      for (let seed = 1; seed <= 60; seed++)
        for (let depth = from; depth <= to; depth++)
          for (const segment of roomSegments(seed, depth)) seen.add(segment.kind);
      return seen;
    };
    expect([...kinds(1, 4)].some((kind) => COMBOS.includes(kind as never))).toBe(false);
    for (const kind of COMBOS) expect(kinds(5, 8).has(kind)).toBe(true);
    expect([...kinds(9, 14)].sort()).toEqual([...['stairs', ...COMBOS, ...PUZZLES]].sort());
  });

  it('bring in the puzzles one a room from room 3, each leading the room it debuts in', () => {
    const debut = (kind: string) =>
      Number(Object.entries(DEBUTS).find(([, debuted]) => debuted === kind)![0]);
    expect(PUZZLES.map(debut)).toEqual([3, 4, 5, 6]);
    for (let seed = 1; seed <= 60; seed++)
      for (let depth = 1; depth <= 14; depth++) {
        const segments = roomSegments(seed, depth);
        if (DEBUTS[depth]) expect(segments[0].kind).toBe(DEBUTS[depth]);
        for (const segment of segments)
          if (PUZZLES.includes(segment.kind))
            expect(debut(segment.kind)).toBeLessThanOrEqual(depth);
        // The switchable studs answer to one set of switches a room.
        expect(segments.filter((segment) => segment.kind === 'swap').length).toBeLessThanOrEqual(1);
      }
  });

  it('stairs: needs as many brackets as strips', () => {
    expect(stairs(3, false).brackets).toBe(3);
  });
});
