import { describe, expect, it } from 'vite-plus/test';
import {
  FACINGS,
  footprint,
  isMatchingInsertFrame,
  validateAssembly,
} from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import { LIFT_STEP, nextNudge, nextTip, pastePlacement, placementFor } from '../src/placement';

const AREA = 16;
const upright = { rotation: 0 as const };
const brick = (partId: string, x: number, y: number, z: number): Brick => ({
  id: 'hit',
  partId,
  color: 4,
  x,
  y,
  z,
  rotation: 0,
});

describe('placementFor', () => {
  it('centres a piece on the pointer over the board, on the ground', () => {
    const placed = placementFor({ face: 'ground', x: 8.2, z: 8.7 }, '3001', 4, upright, AREA)!;
    const size = footprint(placed);
    expect(placed.y).toBe(0);
    expect(Math.abs(placed.x + size.width / 2 - 8.2)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(placed.z + size.depth / 2 - 8.7)).toBeLessThanOrEqual(0.5);
    expect(validateAssembly({ name: 't', buildArea: AREA, bricks: [placed] })).toEqual([]);
  });

  it('keeps a piece on the board near an edge, and refuses a pointer off it', () => {
    const placed = placementFor({ face: 'ground', x: 15.9, z: 0.1 }, '3001', 4, upright, AREA)!;
    const size = footprint(placed);
    expect(placed.x + size.width).toBeLessThanOrEqual(AREA);
    expect(placed.z).toBeGreaterThanOrEqual(0);
    expect(placementFor({ face: 'ground', x: 17, z: 4 }, '3001', 4, upright, AREA)).toBeNull();
  });

  it('stacks on the top of the piece pointed at, and sets against its sides', () => {
    const hit = brick('3001', 4, 0, 4);
    const size = footprint(hit);
    const top = placementFor({ face: 'top', brick: hit, x: 5, z: 5 }, '3001', 1, upright, AREA)!;
    expect(top.y).toBe(hit.y + size.height);
    const side = placementFor({ face: 'x+', brick: hit, x: 8, z: 5 }, '3003', 1, upright, AREA)!;
    expect(side.x).toBe(hit.x + size.width);
    expect(side.y).toBe(hit.y);
    expect(
      validateAssembly({ name: 't', buildArea: AREA, bricks: [hit, { ...top, id: 'top' }] }),
    ).toEqual([]);
  });

  it('lifts by the plates asked for, and refuses to go below the board', () => {
    const target = { face: 'ground' as const, x: 8, z: 8 };
    expect(placementFor(target, '3001', 4, upright, AREA, 0, LIFT_STEP * 6)!.y).toBe(3);
    expect(placementFor(target, '3001', 4, upright, AREA, 0, -1)).toBeNull();
  });

  it('seats a door in the frame pointed at', () => {
    const frame = brick('3579', 4, 0, 4);
    const door = placementFor(
      { face: 'top', brick: frame, x: 5, z: 4.5 },
      '3193a',
      4,
      upright,
      AREA,
    );
    expect(door).not.toBeNull();
    expect(isMatchingInsertFrame(door!, frame)).toBe(true);
  });
});

describe('tipping and nudging', () => {
  it('tips through every side and back to upright, either way round', () => {
    let facing = nextTip(undefined, 1);
    const seen = [facing];
    for (let step = 1; step < FACINGS.length; step++) seen.push((facing = nextTip(facing, 1)));
    expect(new Set(seen)).toEqual(new Set(FACINGS));
    expect(nextTip(facing, 1)).toBeUndefined();
    expect(nextTip(nextTip(undefined, 1), -1)).toBeUndefined();
  });

  it('slides along the board but not off it', () => {
    const target = { face: 'ground' as const, x: 8, z: 8 };
    let nudge = 0;
    for (let step = 0; step < 40; step++)
      nudge = nextNudge(target, '3001', upright, AREA, nudge, 1);
    const placed = placementFor(target, '3001', 4, upright, AREA, nudge)!;
    const size = footprint(placed);
    expect(Math.max(placed.x + size.width, placed.z + size.depth)).toBe(AREA);
    // One more step changes nothing: the piece is held at the edge.
    expect(nextNudge(target, '3001', upright, AREA, nudge, 1)).toBe(nudge);
  });
});

describe('pastePlacement', () => {
  const stack: Brick[] = [
    { ...brick('3001', 2, 0, 2), id: 'base' },
    { ...brick('3003', 2, 3, 2), id: 'top' },
  ];

  it('moves the group together so its lowest piece lands under the pointer', () => {
    const placed = pastePlacement({ face: 'ground', x: 10.2, z: 10.7 }, stack, AREA)!;
    const dx = placed[0].x - stack[0].x;
    const dz = placed[0].z - stack[0].z;
    expect(placed[0].y).toBe(0);
    expect(placed.map((piece) => [piece.x - dx, piece.y, piece.z - dz])).toEqual(
      stack.map((piece) => [piece.x, piece.y, piece.z]),
    );
    expect(validateAssembly({ name: 't', buildArea: AREA, bricks: placed })).toEqual([]);
  });

  it('stacks a pasted group on top of the piece pointed at', () => {
    const hit = { ...brick('3001', 8, 0, 8), id: 'hit' };
    const placed = pastePlacement({ face: 'top', x: 9, z: 10, brick: hit }, stack, AREA)!;
    expect(placed.map((piece) => piece.y)).toEqual([3, 6]);
    const bricks = [hit, ...placed.map((piece, index) => ({ ...piece, id: `copy-${index}` }))];
    expect(validateAssembly({ name: 't', buildArea: AREA, bricks })).toEqual([]);
  });
});
