import { describe, expect, it } from 'vite-plus/test';
import { validateAddition, validateAssembly } from './core.ts';
import type { Assembly, Brick } from './core.ts';
import { createExampleAssembly } from './examples/registry.ts';

/** A small seeded generator, so a failure replays the same way. */
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

/** Validating in full, on a fresh array so no remembered result is reused. */
const fullIssues = (assembly: Assembly, brick: Brick) =>
  validateAssembly({ ...assembly, bricks: [...assembly.bricks, brick] });

function expectSameAsFull(assembly: Assembly, brick: Brick) {
  const added = validateAddition(assembly, brick);
  if (added) expect(added.issues, `adding ${brick.id}`).toEqual(fullIssues(assembly, brick));
  return added;
}

/**
 * Builds the example again a piece at a time. Every few steps it checks the addition against
 * validating in full, along with a misplaced copy of a piece and an addition to an older
 * snapshot, which takes over the index a later assembly built on. Checking in full costs a
 * whole validation, so large builds check fewer steps or only their first pieces.
 */
function replay(exampleId: string, seed: number, { every = 1, limit = Infinity } = {}) {
  const next = random(seed);
  const example = createExampleAssembly(exampleId);
  const source = { ...example, bricks: example.bricks.slice(0, limit) };
  const snapshots: Assembly[] = [];
  let assembly: Assembly = { ...source, bricks: [] };
  let fast = 0;
  for (const [index, brick] of source.bricks.entries()) {
    const checked = index % every === 0;
    if (checked && index % 5 === 0 && assembly.bricks.length) {
      const model = assembly.bricks[Math.floor(next() * assembly.bricks.length)];
      const offset = () => [-1, -0.5, 0, 0.5, 1][Math.floor(next() * 5)];
      expectSameAsFull(assembly, {
        ...structuredClone(model),
        id: `probe-${index}`,
        x: model.x + offset(),
        y: Math.max(0, model.y + Math.round(offset() * 3)),
        z: model.z + offset(),
      });
      const older = snapshots[Math.floor(next() * snapshots.length)];
      if (older) expectSameAsFull(older, structuredClone(brick));
    }
    const added = checked ? expectSameAsFull(assembly, brick) : validateAddition(assembly, brick);
    if (added) fast += 1;
    assembly = added?.assembly ?? { ...assembly, bricks: [...assembly.bricks, brick] };
    if (index % 50 === 0) snapshots.push(assembly);
  }
  expect(validateAssembly(assembly)).toEqual([]);
  return fast / source.bricks.length;
}

describe('adding one piece', { timeout: 60_000 }, () => {
  it.each([
    ['flower-stall', 1, {}],
    ['steam-train', 2, {}],
    ['wishing-well', 3, {}],
    ['catalog-sampler', 4, {}],
    ['jail-tower', 5, {}],
    ['train-track-yard', 6, { every: 7 }],
    // SNOT facades: bricks added beside plates already mounted on their side studs.
    ['nordiska-museet', 8, { every: 4, limit: 1500 }],
    ['hill-valley', 9, { every: 4, limit: 1500 }],
  ])('matches validating %s in full', (exampleId, seed, options) => {
    replay(exampleId, seed, options);
  });

  it('checks upright pieces on their own among tilted and yawed ones', () => {
    // The track yard is all yawed sections; nearly every addition should skip the full check.
    expect(replay('train-track-yard', 7, { every: Infinity })).toBeGreaterThan(0.9);
  });
});
