import { describe, expect, it } from 'vite-plus/test';
import { Quaternion, Vector3 } from 'three';
import { getPart } from '@brick-workshop/engine';
import { buildChamber, pieceBrick } from './builder.ts';
import { CHAMBERS, SANDBOX } from './chambers.ts';
import { Game, NO_CONTROLS } from '../game/game.ts';
import type { Controls } from '../game/game.ts';
import { NX, NY, PX, PY } from '../core/dirs.ts';
import type { Vec3 } from '../core/dirs.ts';

const ALL = [SANDBOX, ...CHAMBERS];
const DT = 1 / 60;

/** Snaps the selected pocket brick onto the studs at `target`, aiming straight at it. */
function placeAt(game: Game, target: [number, number, number]) {
  const count = game.placed.length;
  game.aimOrigin = game.eye();
  game.aimDirection = new Vector3(...target).sub(game.eye()).normalize();
  play(game, { place: true }, DT);
  expect(game.placed.length).toBe(count + 1);
  return game.placed[count].solid;
}

/** Turns (by yaw, across the player's up) to look along a world direction. */
function faceAlong(game: Game, direction: [number, number, number]) {
  const forward = new Vector3(0, 0, -1).applyQuaternion(game.frame);
  const up = new Vector3(0, 1, 0).applyQuaternion(game.frame);
  const want = new Vector3(...direction);
  game.yaw = Math.atan2(forward.clone().cross(want).dot(up), forward.dot(want));
}

/** Walks (with real controls) toward a point, across the player's up, until near it or `until`. */
function walkTo(
  game: Game,
  target: [number, number, number],
  {
    until,
    run = false,
    limit = 10,
    near = 0.15,
  }: { until?: () => boolean; run?: boolean; limit?: number; near?: number } = {},
) {
  for (let i = 0; i < limit / DT; i++) {
    if (until?.()) return;
    const up = new Vector3(
      ...[0, 0, 0].map((_, k) => (k === Math.floor(game.player.up / 2) ? 1 : 0)),
    );
    const want = new Vector3(...target).sub(new Vector3(...game.player.pos));
    want.addScaledVector(up, -want.dot(up));
    if (!until && want.length() < near) return;
    const look = game.frame
      .clone()
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), game.yaw));
    const f = new Vector3(0, 0, -1).applyQuaternion(look).dot(want);
    const s = new Vector3(1, 0, 0).applyQuaternion(look).dot(want);
    const scale = Math.max(Math.abs(f), Math.abs(s), 1e-9);
    const slow = until ? 1 : Math.min(1, want.length() / 1.5);
    game.update(DT, {
      ...NO_CONTROLS,
      forward: (f / scale) * slow,
      strafe: (s / scale) * slow,
      run,
    });
  }
}

/** Grabs a cube by aiming straight at its middle. */
function grab(game: Game, index = 0) {
  const cube = game.cubes[index];
  const c = cube.solid;
  const centre = new Vector3(
    (c.min[0] + c.max[0]) / 2,
    (c.min[1] + c.max[1]) / 2,
    (c.min[2] + c.max[2]) / 2,
  );
  game.aimOrigin = game.eye();
  game.aimDirection = centre.sub(game.eye()).normalize();
  play(game, { grab: true }, DT);
  game.aimOrigin = null;
  game.aimDirection = null;
  expect(cube.carried).toBe(true);
}

/** Walks toward a world-space wish, from wherever the player stands, until `want` is null. */
function steerTo(game: Game, want: (p: number[]) => number[] | null, frames = 900) {
  for (let i = 0; i < frames && !game.complete; i++) {
    const w = want(game.player.pos);
    if (!w) return;
    const v = new Vector3(...w);
    const look = game.lookQuaternion();
    const forward = new Vector3(0, 0, -1).applyQuaternion(look).dot(v);
    const strafe = new Vector3(1, 0, 0).applyQuaternion(look).dot(v);
    const clamp = (x: number) => Math.max(-1, Math.min(1, x));
    play(game, { forward: clamp(forward), strafe: clamp(strafe) }, DT);
  }
}

/** A running hop from one bracket to the next, a stud or two over and 2.4 up. */
function hop(game: Game, from: [number, number, number], yaw: number) {
  game.player.pos = from;
  game.yaw = yaw;
  play(game, {}, 0.1);
  play(game, { forward: 1, run: true }, 0.12);
  play(game, { forward: 1, run: true, jump: true }, 0.45);
  play(game, { forward: 0.2 }, 0.2);
  play(game, {}, 0.5);
}

/** Steers toward a wanted world direction each frame until `done`, with real controls. */
function steer(game: Game, want: (p: Vec3) => Vec3, done: () => boolean, seconds = 10) {
  for (let i = 0; i < seconds / DT && !done(); i++) {
    const w = new Vector3(...want(game.player.pos));
    const look = game.lookQuaternion();
    const f = new Vector3(0, 0, -1).applyQuaternion(look).dot(w);
    const s = new Vector3(1, 0, 0).applyQuaternion(look).dot(w);
    const m = Math.max(Math.abs(f), Math.abs(s), 1e-9);
    const k = Math.min(1, m) / m;
    play(game, { forward: f * k, strafe: s * k }, DT);
  }
  return done();
}

function play(game: Game, controls: Partial<Controls>, seconds: number) {
  for (let i = 0; i < seconds / DT; i++) game.update(DT, { ...NO_CONTROLS, ...controls });
}

describe('chambers', () => {
  it.each(ALL.map((spec) => [spec.id, spec] as const))(
    '%s builds and starts on its feet',
    (_, spec) => {
      const chamber = buildChamber(spec);
      expect(chamber.pieces.length).toBeGreaterThan(5);
      for (const piece of chamber.pieces) {
        const brick = pieceBrick(piece, 'x');
        const part = getPart(brick.partId);
        // Every piece fills its box exactly in its own frame.
        const size = [0, 1, 2].map((i) => piece.max[i] - piece.min[i]).sort((a, b) => a - b);
        const want = [part.width, part.depth, part.height * 0.4].sort((a, b) => a - b);
        size.forEach((value, i) => expect(value).toBeCloseTo(want[i], 3));
      }
      const game = new Game(chamber);
      expect(
        chamber.world.fits(
          { min: game.playerSolid.min, max: game.playerSolid.max },
          (solid) => solid === game.playerSolid,
        ),
      ).toBe(true);
      play(game, {}, 1);
      expect(game.player.grounded).toBe(true);
      expect(game.player.up).toBe(chamber.spawn.up);
      expect(game.shattered).toBe(0);
      for (const cube of game.cubes) expect(cube.body.grounded).toBe(true);
    },
  );

  it('01 is solved by walking forward and up', () => {
    const game = new Game(buildChamber(CHAMBERS[0]));
    play(game, { forward: 1 }, 6);
    expect(game.complete).toBe(true);
  });

  it('03: a bracket on the strip, a hop, and a jump to the ceiling', () => {
    const game = new Game(buildChamber(CHAMBERS[2]));
    play(game, {}, 0.5);
    // Walk up to a stud short of the strip, look at it, and snap the bracket on.
    play(game, { forward: 1 }, 0.25);
    const strip = game.player.pos;
    expect(strip[2]).toBeGreaterThan(-1);
    // Look at the middle of the strip, a stud high on the pillar's face.
    game.pitch = Math.atan2(1.5 - game.eye().y, game.player.pos[2] + 4.6);
    play(game, {}, 0.05);
    expect(game.ghost?.valid).toBe(true);
    play(game, { place: true }, DT);
    expect(game.placed.length).toBe(1);
    const ledge = game.placed[0].solid;
    expect(ledge.max[1]).toBeCloseTo(2);
    game.pitch = 0;
    // Jump onto it.
    play(game, { forward: 1, jump: true }, 0.4);
    play(game, { forward: 0.4 }, 0.3);
    play(game, {}, 0.4);
    expect(game.player.ground).toBe(ledge);
    play(game, { jump: true }, DT);
    play(game, {}, 1);
    expect(game.player.up).toBe(3);
  });

  it('04: two brackets, a running hop, the ceiling, and over the block upside down', () => {
    const game = new Game(buildChamber(CHAMBERS[3]));
    play(game, {}, 0.5);
    game.player.pos = [-5, 0, -4];
    play(game, {}, 0.2);
    const low = placeAt(game, [-5, 1.5, -7.6]);
    expect(low.max[1]).toBeCloseTo(2);
    play(game, { forward: 1, jump: true }, 0.4);
    play(game, { forward: 0.4 }, 0.3);
    play(game, {}, 0.4);
    expect(game.player.ground).toBe(low);
    const high = placeAt(game, [-1, 3.5, -7.6]);
    expect(high.max[1]).toBeCloseTo(4);
    // A running hop east from the low bracket onto the high one.
    game.player.pos = [-5.6, 2.0001, -6.2];
    game.yaw = -Math.PI / 2;
    play(game, {}, 0.1);
    play(game, { forward: 1, run: true }, 0.12);
    play(game, { forward: 1, run: true, jump: true }, 0.45);
    play(game, { forward: 0.2 }, 0.2);
    play(game, {}, 0.5);
    expect(game.player.ground).toBe(high);
    game.yaw = 0;
    play(game, { jump: true }, DT);
    play(game, {}, 1);
    expect(game.player.up).toBe(3);
    // Upside down: east of the beams, over the block, then across to the exit.
    for (let i = 0; i < 600 && !game.complete; i++) {
      const p = game.player.pos;
      const want = new Vector3(p[2] > -18 ? 5.5 - p[0] : -p[0], 0, -1);
      const look = game.lookQuaternion();
      const forward = new Vector3(0, 0, -1).applyQuaternion(look).dot(want);
      const strafe = new Vector3(1, 0, 0).applyQuaternion(look).dot(want);
      play(game, { forward: Math.sign(forward), strafe: Math.max(-1, Math.min(1, strafe)) }, DT);
    }
    expect(game.shattered).toBe(0);
    expect(game.complete).toBe(true);
  });

  it('07: the plate turns the monolith, up its face, a jump to the ceiling, along to the exit', () => {
    const game = new Game(buildChamber(CHAMBERS[6]));
    play(game, {}, 0.5);
    expect(
      steer(
        game,
        (p) => [-7 - p[0], 0, -1 - p[2]],
        () => game.pressed.has('turn'),
      ),
    ).toBe(true);
    play(game, {}, 1.5);
    expect(game.rotorQuarters.get('monolith')).toBe(-1);
    expect(
      steer(
        game,
        (p) => [-p[0], 0, -4 - p[2]],
        () => Math.hypot(game.player.pos[0], game.player.pos[2] + 4) < 0.3,
      ),
    ).toBe(true);
    // Into the stud face and up it, onto the top.
    expect(
      steer(
        game,
        (p) => (game.player.up === PY ? [-p[0], 0, -1] : [-p[0], 1, 0]),
        () => game.player.up === PY && game.player.pos[1] > 11.9 && game.player.grounded,
      ),
    ).toBe(true);
    steer(
      game,
      (p) => [-p[0], 0, -10 - p[2]],
      () => Math.hypot(game.player.pos[0], game.player.pos[2] + 10) < 0.3,
    );
    play(game, {}, 0.3);
    expect(game.player.pos[1]).toBeCloseTo(12, 1);
    play(game, { jump: true }, DT);
    play(game, {}, 1);
    expect(game.player.up).toBe(NY);
    expect(
      steer(
        game,
        (p) => [-6 - p[0], 0, -12 - p[2]],
        () => game.complete,
      ),
    ).toBe(true);
    expect(game.shattered).toBe(0);
  });

  it('08: up the west wall, a jump caught by the floating block, over it and along to the exit', () => {
    const game = new Game(buildChamber(CHAMBERS[7]));
    play(game, {}, 0.5);
    expect(
      steer(
        game,
        (p) => (game.player.up === PY ? [-1, 0, -p[2]] : [0, 1, -p[2]]),
        () => game.player.up === PX && game.player.pos[1] > 11,
      ),
    ).toBe(true);
    play(game, {}, 0.3);
    play(game, { jump: true }, DT);
    play(game, {}, 0.8);
    expect(game.player.up).toBe(NX);
    play(game, {}, 0.5);
    expect(game.player.grounded).toBe(true);
    expect(
      steer(
        game,
        (p) => (game.player.up === NX ? [0, 1, -p[2]] : [1, 0, -p[2]]),
        () => game.complete,
      ),
    ).toBe(true);
    expect(game.shattered).toBe(0);
  });

  it('02: across the tiles, a jump at the far studs, up to the exit', () => {
    const game = new Game(buildChamber(CHAMBERS[1]));
    play(game, { forward: 1 }, 6);
    expect(game.player.pos[2]).toBeLessThan(-24);
    expect(game.player.up).toBe(2);
    play(game, { forward: 1, jump: true }, 0.8);
    expect(game.player.up).toBe(4);
    play(game, { forward: 1 }, 3);
    expect(game.shattered).toBe(0);
    expect(game.complete).toBe(true);
  });

  it('05: cube up the stud wall onto the plate, down again and through the gate', () => {
    const game = new Game(buildChamber(CHAMBERS[4]));
    play(game, {}, 0.5);
    walkTo(game, [-3, 0, 1.5]);
    play(game, {}, 0.3);
    grab(game);
    // Carry it to the east wall and walk up it.
    walkTo(game, [3, 0, -6]);
    faceAlong(game, [1, 0, 0]);
    play(game, { forward: 1 }, 1);
    expect(game.player.up).toBe(1);
    walkTo(game, [7, 5.6, -5]);
    play(game, {}, 0.3);
    faceAlong(game, [0, 0, -1]);
    game.pitch = -0.9;
    play(game, { place: true }, DT);
    game.pitch = 0;
    play(game, {}, 1.5);
    const cube = game.cubes[0];
    expect(cube.carried).toBe(false);
    expect(cube.body.ground?.owner).toBe('plate:wall');
    expect(game.isDoorThere('gate')).toBe(false);
    // Down the wall onto the floor, and through the open gate.
    walkTo(game, [7, -5, -4], { until: () => game.player.up === 2, limit: 3 });
    expect(game.player.up).toBe(2);
    play(game, {}, 0.3);
    walkTo(game, [0, 0, -22.5], { until: () => game.complete, limit: 8 });
    expect(game.shattered).toBe(0);
    expect(game.complete).toBe(true);
  });

  it('06: the cube dropped on the run slides under the beams onto the plate', () => {
    const game = new Game(buildChamber(CHAMBERS[5]));
    play(game, {}, 0.5);
    walkTo(game, [-2, 0, 3.3]);
    grab(game);
    walkTo(game, [0, 0, 3.3]);
    play(game, {}, 0.3);
    faceAlong(game, [0, 0, -1]);
    game.pitch = -0.8;
    // Run at the tiles, drop it at full speed, and stop on the studs short of them.
    walkTo(game, [0, 0, -10], { run: true, until: () => game.player.pos[2] < 0.2 });
    play(game, { forward: 1, run: true, place: true }, DT);
    game.pitch = 0;
    play(game, {}, 1);
    expect(game.cubes[0].carried).toBe(false);
    expect(game.player.pos[2]).toBeGreaterThan(-2);
    play(game, {}, 4);
    expect(game.cubes[0].body.ground?.owner).toBe('plate:far');
    expect(game.pressed.has('far')).toBe(true);
    // The beams are off: across the tiles to the exit.
    walkTo(game, [4.5, 0, -20.5], { until: () => game.complete, limit: 10 });
    expect(game.shattered).toBe(0);
    expect(game.complete).toBe(true);
  });

  it('09: two brackets, the cube carried up to the shelf plate, and over the bridge', () => {
    const game = new Game(buildChamber(CHAMBERS[8]));
    play(game, {}, 0.5);
    // Both brackets from the floor.
    game.player.pos = [0, 0, 2];
    play(game, {}, 0.2);
    const low = placeAt(game, [-3.6, 1.5, 2]);
    expect(low.max[1]).toBeCloseTo(2);
    game.player.pos = [0, 0, -2];
    play(game, {}, 0.2);
    const high = placeAt(game, [-3.6, 3.5, -2]);
    expect(high.max[1]).toBeCloseTo(4);
    // Pick up the cube.
    game.aimDirection = new Vector3(3, 1, -2).sub(game.eye()).normalize();
    play(game, { grab: true }, DT);
    const cube = game.cubes[0];
    expect(cube.carried).toBe(true);
    // Carry it up: onto the low bracket, a running hop north onto the high one, west onto the shelf.
    game.player.pos = [0, 0, 2];
    game.yaw = Math.PI / 2;
    play(game, {}, 0.2);
    play(game, { forward: 1, jump: true }, 0.4);
    play(game, { forward: 0.4 }, 0.3);
    play(game, {}, 0.4);
    expect(game.player.ground).toBe(low);
    hop(game, [-2.6, 2.0001, 2.6], 0);
    expect(game.player.ground).toBe(high);
    game.player.pos = [-2.6, 4.0001, -2.5];
    game.yaw = Math.PI / 2;
    play(game, {}, 0.1);
    play(game, { forward: 1, jump: true }, 0.3);
    play(game, { forward: 1 }, 0.3);
    play(game, {}, 0.4);
    expect(game.player.pos[1]).toBeCloseTo(6, 2);
    expect(game.pressed.size).toBe(0);
    // South of the plate, facing it: drop the cube on it.
    steerTo(game, (p) =>
      Math.hypot(p[0] + 5.5, p[2] + 3) < 0.15 ? null : [-5.5 - p[0], 0, -3 - p[2]],
    );
    play(game, {}, 0.3);
    game.yaw = Math.PI;
    game.pitch = 0;
    play(game, { place: true }, DT);
    expect(cube.carried).toBe(false);
    play(game, {}, 2);
    expect(cube.body.ground?.owner).toBe('plate:shelf');
    expect(game.rotorQuarters.get('bridge')).toBe(-1);
    // Off the shelf to the east, and over the bridge to the exit.
    steerTo(game, (p) => (p[1] < 0.5 ? null : [1, 0, 0]), 300);
    steerTo(game, (p) => [-p[0], 0, -1]);
    expect(game.shattered).toBe(0);
    expect(game.complete).toBe(true);
  });

  it('09: the standing bridge cannot be climbed over without the cube', () => {
    const game = new Game(buildChamber(CHAMBERS[8]));
    play(game, {}, 0.5);
    steerTo(game, (p) => (game.player.up === 2 ? [-p[0], 0, -1] : [0, 1, 0]), 600);
    play(game, { forward: 1 }, 3);
    expect(game.player.pos[2]).toBeGreaterThan(-6.4);
    expect(game.complete).toBe(false);
  });

  it('10: three brackets up tower one, recall, two up tower two, the ceiling, and the far wall', () => {
    const game = new Game(buildChamber(CHAMBERS[9]));
    play(game, {}, 0.5);
    game.player.pos = [-6, 0, -4.4];
    play(game, {}, 0.2);
    const one = placeAt(game, [-6, 1.5, -7.6]);
    expect(one.max[1]).toBeCloseTo(2);
    play(game, { forward: 1, jump: true }, 0.4);
    play(game, { forward: 0.4 }, 0.3);
    play(game, {}, 0.4);
    expect(game.player.ground).toBe(one);
    const two = placeAt(game, [-3, 3.5, -7.6]);
    expect(two.max[1]).toBeCloseTo(4);
    hop(game, [-7, 2.0001, -6.2], -Math.PI / 2);
    expect(game.player.ground).toBe(two);
    const three = placeAt(game, [0, 5.5, -7.6]);
    expect(three.max[1]).toBeCloseTo(6);
    hop(game, [-4, 4.0001, -6.2], -Math.PI / 2);
    expect(game.player.ground).toBe(three);
    // North, up onto tower one.
    game.player.pos = [0, 6.0001, -6.2];
    game.yaw = 0;
    play(game, {}, 0.1);
    play(game, { forward: 1, jump: true }, 0.5);
    play(game, { forward: 1 }, 0.3);
    play(game, {}, 0.4);
    expect(game.player.pos[1]).toBeCloseTo(8, 2);
    // Across to the shelf, recall them all, and build again on tower two.
    steerTo(game, (p) =>
      Math.hypot(p[0] - 3, p[2] + 13.8) < 0.15 ? null : [3 - p[0], 0, -13.8 - p[2]],
    );
    play(game, { recall: true }, DT);
    expect(game.pocket.bracket).toBe(3);
    game.yaw = 0;
    play(game, {}, 0.3);
    const a = placeAt(game, [3, 9.5, -16.6]);
    expect(a.max[1]).toBeCloseTo(10);
    play(game, { forward: 1, jump: true }, 0.4);
    play(game, { forward: 0.4 }, 0.3);
    play(game, {}, 0.4);
    expect(game.player.ground).toBe(a);
    const b = placeAt(game, [6, 11.5, -16.6]);
    expect(b.max[1]).toBeCloseTo(12);
    hop(game, [2.6, 10.0001, -15.4], -Math.PI / 2);
    expect(game.player.ground).toBe(b);
    // Straight up to the studded ceiling.
    play(game, { jump: true }, DT);
    play(game, {}, 1);
    expect(game.player.up).toBe(3);
    // Upside down east of the beams to the far wall, then down it to the exit.
    steerTo(
      game,
      (p) => (game.player.up === 3 ? [5.5 - p[0], 0, -1] : [-p[0], 5.5 - p[1], 0]),
      1500,
    );
    expect(game.shattered).toBe(0);
    expect(game.complete).toBe(true);
  });
});
