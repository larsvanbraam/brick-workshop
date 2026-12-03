import { describe, expect, it } from 'vite-plus/test';
import { getPart } from '@brick-workshop/engine';
import { buildChamber, pieceBrick } from './builder.ts';
import { CHAMBERS, SANDBOX } from './chambers.ts';
import { Game, NO_CONTROLS } from '../game/game.ts';
import type { Controls } from '../game/game.ts';

const ALL = [SANDBOX, ...CHAMBERS];
const DT = 1 / 60;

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
});
