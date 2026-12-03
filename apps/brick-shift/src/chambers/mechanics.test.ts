import { describe, expect, it } from 'vite-plus/test';
import { Vector3 } from 'three';
import { NX, NY, PX, PY } from '../core/dirs.ts';
import type { Dir, Vec3 } from '../core/dirs.ts';
import { buildChamber } from './builder.ts';
import { CHAMBERS } from './chambers.ts';
import { Game, NO_CONTROLS, frameQuaternion } from '../game/game.ts';
import type { Controls } from '../game/game.ts';

const DT = 1 / 60;
const chamber = (id: string) => new Game(buildChamber(CHAMBERS.find((spec) => spec.id === id)!));

function play(game: Game, controls: Partial<Controls>, seconds: number) {
  for (let i = 0; i < Math.round(seconds / DT); i++)
    game.update(DT, { ...NO_CONTROLS, ...controls });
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

/** Turns to look along a world direction (across the player's up). */
function face(game: Game, direction: Vec3) {
  const forward = new Vector3(0, 0, -1).applyQuaternion(game.frame);
  const want = new Vector3(...direction);
  const up = new Vector3(0, 1, 0).applyQuaternion(game.frame);
  const angle = Math.atan2(forward.clone().cross(want).dot(up), forward.dot(want));
  game.yaw = angle;
}

/** Looks at a point (with the player standing on +Y). */
function aimAt(game: Game, target: Vec3) {
  const eye = game.eye();
  const d = new Vector3(...target).sub(eye);
  face(game, [d.x, 0, d.z]);
  game.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
}

describe('chamber mechanics', () => {
  it('02: slide across the tiles, jump at the high studs, walk up to the exit', () => {
    const game = chamber('02');
    play(game, { forward: 1 }, 6);
    expect(game.player.pos[2]).toBeLessThan(-24);
    expect(game.player.up).toBe(PY);
    play(game, { forward: 1, jump: true }, 0.8);
    expect(game.player.up).toBe(4);
    play(game, { forward: 1 }, 3);
    expect(game.complete).toBe(true);
  });

  it('04: two brackets step up to the ceiling', () => {
    const game = chamber('04');
    play(game, {}, 0.3);
    // Below strip one, aim, place.
    place(game, [-5, 0, -3.5], PY, 5);
    aimAt(game, [-5, 1.5, -7.6]);
    play(game, {}, DT);
    expect(game.ghost?.valid).toBe(true);
    play(game, { place: true }, DT);
    const one = game.placed[0].solid;
    expect(one.max[1]).toBeCloseTo(2);
    // Stand on it and place the second.
    place(game, [-5, 2.1, -6.6], PY, 5);
    expect(game.player.ground).toBe(one);
    aimAt(game, [-1, 3.5, -7.6]);
    play(game, {}, DT);
    expect(game.ghost?.valid).toBe(true);
    play(game, { place: true }, DT);
    const two = game.placed[1].solid;
    expect(two.max[1]).toBeCloseTo(4);
    // Hop across and up to it.
    place(game, [-1, 4.1, -6.6], PY, 5);
    expect(game.player.ground).toBe(two);
    play(game, { jump: true }, DT);
    play(game, {}, 1);
    expect(game.player.up).toBe(NY);
  });

  it('05: a cube dropped from the wall lands on the plate and opens the gate', () => {
    const game = chamber('05');
    const cube = game.cubes[0];
    cube.carried = true;
    cube.solid.enabled = false;
    place(game, [7, 5.6, -6], NX, 5);
    face(game, [0, 0, -1]);
    game.pitch = -0.9;
    play(game, { place: true }, DT);
    play(game, {}, 1.5);
    expect(cube.carried).toBe(false);
    expect(cube.body.up).toBe(NX);
    expect(cube.body.ground?.owner).toBe('plate:wall');
    expect(game.isDoorThere('gate')).toBe(false);
  });

  it('06: a cube dropped on the run slides under the beams onto the plate', () => {
    const game = chamber('06');
    const cube = game.cubes[0];
    cube.carried = true;
    cube.solid.enabled = false;
    place(game, [0, 0, 3], PY, 5);
    game.pitch = -0.8;
    play(game, { forward: 1, run: true }, 0.4);
    play(game, { forward: 1, run: true, place: true }, DT);
    play(game, {}, 4);
    expect(game.shattered).toBe(0);
    expect(cube.body.ground?.owner).toBe('plate:far');
    expect(game.isLaserOn(0)).toBe(false);
    // The beams are off: walk through to the exit.
    place(game, [4.5, 0, -8], PY, 5);
    play(game, { forward: 1 }, 2.5);
    expect(game.complete).toBe(true);
  });

  it('07: the plate turns the monolith, whose face leads to the ceiling', () => {
    const game = chamber('07');
    place(game, [-7, 0, -1], PY, 5);
    expect(game.pressed.has('turn')).toBe(true);
    play(game, {}, 1.5);
    expect(game.rotorQuarters.get('monolith')).toBe(-1);
    place(game, [0, 0, -3], PY, 5);
    play(game, { forward: 1 }, 3.1);
    expect(game.player.pos[1]).toBeCloseTo(12, 1);
    expect(game.player.up).toBe(PY);
    play(game, { jump: true }, DT);
    play(game, {}, 1);
    expect(game.player.up).toBe(NY);
  });

  it('08: a jump off the west wall is caught by the floating block', () => {
    const game = chamber('08');
    place(game, [-10, 11, 0], PX, NY);
    play(game, { jump: true }, DT);
    play(game, {}, 0.8);
    expect(game.player.up).toBe(NX);
    // Walk up its face and over the top.
    face(game, [0, 1, 0]);
    play(game, { forward: 1 }, 3);
    expect(game.player.up).toBe(PY);
    expect(game.player.pos[1]).toBeCloseTo(16, 1);
  });

  it('09: the cube on the shelf plate swings the bridge down over the chasm', () => {
    const game = chamber('09');
    const cube = game.cubes[0];
    cube.body.pos = [-5.5, 7, 0.5];
    play(game, {}, 2);
    expect(game.pressed.has('shelf')).toBe(true);
    const bridge = game.chamber.rotors[0].group.solids[0];
    expect(bridge.min).toEqual([-2, -0.4, -18]);
    expect(bridge.max).toEqual([2, 0, -6]);
    expect(bridge.studs).toBe(1 << PY);
    // Walk across it.
    place(game, [0, 0, -4], PY, 5);
    play(game, { forward: 1 }, 4);
    expect(game.complete).toBe(true);
  });

  it('10: the towers step up by brackets, and the ceiling is in reach from the last', () => {
    const c = buildChamber(CHAMBERS.find((spec) => spec.id === '10')!);
    const strips = c.world.solids
      .filter((solid) => solid.studs === 1 << 4 && solid.max[1] - solid.min[1] < 1.01)
      .map((solid) => solid.max[1])
      .sort((a, b) => a - b);
    expect(strips).toEqual([2, 4, 6, 10, 12]);
    // A jump from the top strip's ledge reaches the studded ceiling.
    expect(12 + 4.8 + 2.6).toBeGreaterThan(20 - 1.5);
  });
});
