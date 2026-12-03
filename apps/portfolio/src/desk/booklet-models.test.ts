import { describe, expect, it } from 'vite-plus/test';
import { PROJECTS } from '../content.ts';
import { bookletModel, sharePages, shiftChamber } from './booklet-models.ts';

describe('the booklet models', () => {
  it('builds the Brick Shift chamber through the engine', () => {
    expect(shiftChamber().bricks.length).toBeGreaterThan(30);
  });

  it('gives every page of a booklet with a model some pieces, and uses every step', () => {
    for (const project of PROJECTS) {
      const model = bookletModel(project.id, project.steps.length);
      if (!model) continue;
      expect(model.pages).toHaveLength(project.steps.length);
      for (const [start, end] of model.pages) expect(end).toBeGreaterThan(start);
      expect(model.pages.at(-1)![1]).toBe(model.steps.length);
      expect(model.steps.flat()).toHaveLength(model.assembly.bricks.length);
    }
  });

  it('shares steps out by pieces', () => {
    expect(sharePages([1, 1, 1, 1], 2)).toEqual([
      [0, 2],
      [2, 4],
    ]);
    expect(sharePages([10, 1, 1, 1], 2)).toEqual([
      [0, 1],
      [1, 4],
    ]);
    expect(sharePages([1, 1], 3)).toEqual([
      [0, 1],
      [1, 2],
      [2, 2],
    ]);
  });
});
