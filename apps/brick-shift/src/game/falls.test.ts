import { describe, expect, it } from 'vite-plus/test';
import { buildChamber } from '../chambers/builder.ts';
import type { ChamberSpec } from '../chambers/builder.ts';
import { SANDBOX } from '../chambers/chambers.ts';
import { Game, NO_CONTROLS, REBUILD_SECONDS, TUMBLE_SECONDS } from './game.ts';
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

/** Drops the player from `height` studs in the sandbox, until it has landed. */
function drop(height: number) {
  const game = new Game(buildChamber(SANDBOX));
  play(game, {}, 0.3);
  game.player.pos = [0, height, 3];
  game.player.grounded = false;
  const events = play(game, {}, Math.sqrt((2 * height) / 20) + 0.1);
  return { game, events };
}

const LASER_ROOM: ChamberSpec = {
  id: 'laser',
  title: 'Laser',
  intro: '',
  spawn: { pos: [0, 0, 0], up: '+Y', facing: '-Z' },
  build(c) {
    c.room([-6, 0, -16], [6, 12, 4]);
    c.laser([-6, 0, -9], [6, 3, -8]);
  },
};

describe('falling to pieces', () => {
  it('a short drop is only a landing', () => {
    const { game, events } = drop(6);
    expect(game.player.grounded).toBe(true);
    expect(events.some((event) => event.type === 'tumble')).toBe(false);
    expect(game.downed).toBeNull();
  });

  it('a long drop knocks the minifigure apart where it lands, and holds it still a moment', () => {
    const { game, events } = drop(11);
    expect(events.filter((event) => event.type === 'tumble')).toHaveLength(1);
    expect(events.some((event) => event.type === 'respawn')).toBe(false);
    expect(game.downed?.kind).toBe('tumble');
    const z = game.player.pos[2];
    play(game, { forward: 1, jump: true }, TUMBLE_SECONDS - 0.3);
    expect(game.player.pos[2]).toBeCloseTo(z, 3);
    expect(game.player.grounded).toBe(true);
    play(game, {}, 0.3);
    expect(game.downed).toBeNull();
    play(game, { forward: 1 }, 0.5);
    expect(game.player.pos[2]).toBeLessThan(z - 1);
  });

  it('a laser blows the minifigure apart, and it rebuilds itself at the spawn', () => {
    const game = new Game(buildChamber(LASER_ROOM));
    let shatter: GameEvent | undefined;
    for (let i = 0; i < 180 && !shatter; i++)
      shatter = play(game, { forward: 1 }, DT).find((event) => event.type === 'shatter');
    expect(shatter?.type === 'shatter' && shatter.player).toBe(true);
    expect(game.shattered).toBeGreaterThan(0);
    while (game.shattered > 0) play(game, {}, DT);
    expect(game.shattered).toBe(0);
    expect(game.downed?.kind).toBe('rebuild');
    play(game, { forward: 1 }, REBUILD_SECONDS - 0.1);
    expect(game.player.pos[2]).toBeCloseTo(0, 3);
    play(game, {}, 0.1);
    expect(game.downed).toBeNull();
  });
});
