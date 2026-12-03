import { describe, expect, it } from 'vite-plus/test';
import { NY, PX, PY } from '../core/dirs.ts';
import type { Dir } from '../core/dirs.ts';
import { CHATTER_GAP, IDLE_SECONDS, MUSE_SECONDS, StudBot, newStudBotMemory } from './studbot.ts';
import { REMARKS, observe } from './remarks.ts';
import type { Moment } from './remarks.ts';
import { Game, NO_CONTROLS } from './game.ts';
import { buildChamber } from '../chambers/builder.ts';
import { CHAMBERS } from '../chambers/chambers.ts';

/** Runs S.T.U.D. for `seconds` and returns every line it started saying. */
function run(
  robot: StudBot,
  seconds: number,
  view: { up?: Dir; pos?: number[]; time?: number } = {},
) {
  const said: string[] = [];
  let serial = robot.serial;
  let pos = view.pos ?? [0, 0, 0];
  for (let t = 0; t < seconds; t += 0.05) {
    if (!view.pos) pos = [t * 2, 0, 0];
    robot.update(0.05, { up: view.up ?? PY, pos, time: (view.time ?? 0) + t });
    if (robot.serial !== serial && robot.line) {
      serial = robot.serial;
      said.push(robot.line.text);
    }
  }
  return said;
}

describe('S.T.U.D.', () => {
  it('greets a chamber once a visit, after a moment', () => {
    const memory = newStudBotMemory();
    const robot = new StudBot('01', 0, memory);
    expect(robot.line).toBeNull();
    const said = run(robot, 20);
    expect(said).toHaveLength(3);
    expect(said[0]).toMatch(/I am S\.T\.U\.D\./);
    // A restart of the same chamber doesn't say hello again.
    expect(run(new StudBot('01', 0, memory), 20)).toHaveLength(0);
  });

  it('explains a thing the first time only', () => {
    const memory = newStudBotMemory();
    const robot = new StudBot('sandbox', 0, memory);
    run(robot, 20);
    robot.hear({ type: 'turn', kind: 'corner' });
    expect(run(robot, 2)).toEqual([expect.stringMatching(/Gravity just turned/)]);
    run(robot, 20);
    robot.hear({ type: 'turn', kind: 'corner' });
    expect(run(robot, 5)).toEqual([]);
  });

  it('notices the ceiling', () => {
    const robot = new StudBot('sandbox', 0);
    run(robot, 20);
    expect(run(robot, 2, { up: PX })).toEqual([]);
    expect(run(robot, 2, { up: NY })).toEqual([expect.stringMatching(/ceiling/)]);
  });

  it('counts falls across chambers, and keeps the chatter apart', () => {
    const memory = newStudBotMemory();
    let robot = new StudBot('04', 0, memory, () => 0);
    run(robot, 20);
    let said: string[] = [];
    for (let fall = 0; fall < 4; fall++) {
      robot.hear({ type: 'respawn' });
      said = said.concat(run(robot, 1));
    }
    // The first fall is explained; the rest come too fast for more chatter.
    expect(said).toEqual([expect.stringMatching(/recyclable/)]);
    expect(memory.shatters).toBe(4);
    robot = new StudBot('05', 0, memory);
    run(robot, 20);
    robot.hear({ type: 'respawn' });
    expect(run(robot, 1)).toEqual([expect.stringMatching(/five falls/)]);
  });

  it('cuts in to say goodbye when a chamber is cleared', () => {
    const robot = new StudBot('01', 0);
    run(robot, 1.5, { time: 30 });
    expect(robot.talking).toBe(true);
    robot.hear({ type: 'complete' });
    const said = run(robot, 1, { time: 32 });
    expect(said).toEqual([expect.stringMatching(/fall/)]);
  });

  it('types a line as fast as its voice says it', () => {
    const robot = new StudBot('sandbox', 0);
    run(robot, 1.3);
    expect(robot.line).not.toBeNull();
    robot.paceLine(4);
    run(robot, 3.9);
    expect(robot.talking).toBe(true);
    run(robot, 0.2);
    expect(robot.talking).toBe(false);
  });

  it('pipes up when you stand still, and not more than every so often', () => {
    const robot = new StudBot('sandbox', 0);
    run(robot, 20);
    expect(run(robot, IDLE_SECONDS - 2, { pos: [1, 2, 3] })).toEqual([]);
    expect(run(robot, 4, { pos: [1, 2, 3] })).toHaveLength(1);
    expect(run(robot, IDLE_SECONDS - CHATTER_GAP, { pos: [1, 2, 3] })).toEqual([]);
  });

  it('muses now and then, never the same thing twice in a row', () => {
    const memory = newStudBotMemory();
    const robot = new StudBot('sandbox', 0, memory);
    // Long enough for several musings at their slowest, with the hello and its gaps.
    const said = run(robot, 20 + MUSE_SECONDS[1] * 4);
    // Every musing said is remembered as said; the rest are the hello and the three-minute note.
    const musings = said.filter((text) => memory.mused.has(text));
    expect(musings.length).toBe(memory.mused.size);
    expect(musings.length).toBeGreaterThanOrEqual(3);
    expect(new Set(musings).size).toBe(musings.length);
  });
});

/** A whole moment, standing on the chamber's studs at the origin unless said otherwise. */
const moment = (over: Partial<Moment> = {}): Moment => ({
  up: PY,
  pos: [0, 0, 0],
  time: 0,
  grounded: true,
  speed: 0,
  smooth: false,
  carrying: false,
  underfoot: 'chamber',
  laserNear: false,
  exitNear: false,
  ...over,
});

/** Runs S.T.U.D. through the same moment for `seconds`, walking so it doesn't nudge. */
function live(robot: StudBot, seconds: number, over: Partial<Moment> = {}) {
  const said: string[] = [];
  let serial = robot.serial;
  for (let t = 0; t < seconds; t += 0.05) {
    robot.update(0.05, moment({ pos: [t * 2, 0, 0], ...over }));
    if (robot.serial !== serial && robot.line) {
      serial = robot.serial;
      said.push(robot.line.text);
    }
  }
  return said;
}

const isRemark = (key: string) => (text: string) => REMARKS[key].some((line) => line.text === text);

describe('S.T.U.D. on what is happening', () => {
  /** A robot past its hello, with nothing left to explain the first time. */
  function settled() {
    const memory = newStudBotMemory();
    for (const key of ['turn', 'ceiling', 'shatter', 'place', 'deny']) memory.said.add(key);
    const robot = new StudBot('sandbox', 0, memory);
    live(robot, 20);
    return robot;
  }

  it('remarks on a situation once it has lasted, once while it lasts', () => {
    const robot = settled();
    expect(live(robot, 5, { up: NY })).toEqual([]);
    const said = live(robot, 30, { up: NY });
    expect(said.filter(isRemark('ceiling'))).toHaveLength(1);
  });

  it('warns of a laser at once, and not again straight after', () => {
    const robot = settled();
    expect(live(robot, 1, { laserNear: true })).toEqual([expect.toSatisfy(isRemark('laser'))]);
    live(robot, 15);
    expect(live(robot, 2, { laserNear: true }).filter(isRemark('laser'))).toEqual([]);
  });

  it('gets dizzy when gravity turns over and over', () => {
    const robot = settled();
    const said: string[] = [];
    for (let turn = 0; turn < 4; turn++) {
      robot.hear({ type: 'turn', kind: 'corner' });
      said.push(...live(robot, 1));
    }
    expect(said).toEqual([expect.toSatisfy(isRemark('dizzy'))]);
  });

  it('notices falling into the same beams again', () => {
    const robot = settled();
    robot.hear({ type: 'respawn' });
    live(robot, 15);
    robot.hear({ type: 'respawn' });
    expect(live(robot, 1)).toEqual([expect.toSatisfy(isRemark('again'))]);
  });

  it('sees the moment in a chamber in play', () => {
    const game = new Game(buildChamber(CHAMBERS.find((spec) => spec.id === '01')!));
    const robot = new StudBot('01', 0, newStudBotMemory());
    for (let i = 0; i < 30; i++) game.update(1 / 60, NO_CONTROLS);
    expect(observe(game)).toMatchObject({ grounded: true, underfoot: 'chamber', smooth: false });
    // Walk into the stud wall and up it towards the exit.
    let near = false;
    for (let i = 0; i < 60 * 12 && !game.complete; i++) {
      game.update(1 / 60, { ...NO_CONTROLS, forward: 1 });
      for (const event of game.events) robot.hear(event);
      game.events = [];
      const seen = observe(game);
      robot.update(1 / 60, seen);
      near ||= seen.exitNear;
    }
    expect(game.complete).toBe(true);
    expect(near).toBe(true);
    expect(robot.memory.said.has('turn')).toBe(true);
  });
});
