import { describe, expect, it } from 'vite-plus/test';
import { type Assembly, type Brick, getHingeTilt, validateAssembly } from './core.ts';
import { getBricksBounds, translateBricks, turnBricks } from './core/transform.ts';
import { createExampleAssembly } from './examples/registry.ts';

const piece = (
  id: string,
  partId: string,
  x: number,
  y: number,
  z: number,
  extra: Partial<Brick> = {},
): Brick => ({
  id,
  partId,
  color: 4,
  x,
  y,
  z,
  rotation: 0,
  ...extra,
});

function turnedValid(assembly: Assembly, turns: number) {
  const area = assembly.buildArea ?? 16;
  const bricks = turnBricks(assembly.bricks, turns, { x: area / 2, z: area / 2 });
  return validateAssembly({ ...assembly, bricks });
}

describe('turning groups of pieces', () => {
  // Side-mounted pieces (bakery), yawed track (the yard) and plain walls and roofs.
  it.each(['courtyard-house', 'bakery', 'train-track-yard'])(
    'keeps %s valid at every quarter turn',
    (id) => {
      const assembly = createExampleAssembly(id);
      for (const turns of [1, 2, 3]) expect(turnedValid(assembly, turns)).toEqual([]);
    },
  );

  it('comes back to where it started after four quarter turns', () => {
    const { bricks } = createExampleAssembly('bakery');
    expect(turnBricks(turnBricks(bricks, 1, { x: 8, z: 8 }), 3, { x: 8, z: 8 })).toEqual(bricks);
  });

  it('turns hinged panels with their hinge line', () => {
    const base = piece('base', '3937', 4, 3, 7);
    const tilt = getHingeTilt(base, '+z', 45)!;
    const panel: Assembly = {
      name: 'panel',
      buildArea: 16,
      bricks: [
        piece('wall', '3001', 4, 0, 5),
        base,
        piece('top', '3938', 4, 4, 7, { tilt }),
        piece('plate', '3020', 4, 6, 4, { tilt }),
        piece('tile', '3069b', 4, 7, 5, { tilt, rotation: 90 }),
      ],
    };
    expect(validateAssembly(panel)).toEqual([]);
    for (const turns of [1, 2, 3]) expect(turnedValid(panel, turns)).toEqual([]);
    expect(
      turnBricks(panel.bricks, 1, { x: 8, z: 8 }).find((brick) => brick.id === 'top')?.tilt?.toward,
    ).toBe('+x');
  });

  it('turns in place about the middle of the group, on the stud grid', () => {
    const bricks = [piece('a', '3001', 3, 0, 5), piece('b', '3003', 3, 3, 5)];
    const turned = turnBricks(bricks, 1);
    expect(turned.map(({ x, z, rotation }) => ({ x, z, rotation }))).toEqual([
      { x: 2, z: 6, rotation: 90 },
      { x: 2, z: 6, rotation: 90 },
    ]);
    const before = getBricksBounds(bricks);
    const after = getBricksBounds(turned);
    expect([after.maxX - after.minX, after.maxZ - after.minZ]).toEqual([
      before.maxZ - before.minZ,
      before.maxX - before.minX,
    ]);
    expect(Math.abs((after.minX + after.maxX - before.minX - before.maxX) / 2)).toBeLessThanOrEqual(
      0.5,
    );
    expect(Math.abs((after.minZ + after.maxZ - before.minZ - before.maxZ) / 2)).toBeLessThanOrEqual(
      0.5,
    );
    expect(turnBricks(turnBricks(bricks, 1), -1)).toEqual(bricks);
  });
});

describe('turning groups in place', () => {
  // A 1 x 2 and a 1 x 3 footprint: width and depth differ in parity, so the middle lands half a
  // stud off the grid on every turn.
  it.each([
    ['3004', 0, 0],
    ['3004', 5, 2],
    ['3622', 3, 8],
    ['3622', 6, 1],
  ])('brings a %s at %i, %i back after four quarter turns', (partId, x, z) => {
    const bricks = [piece('a', partId, x, 0, z), piece('b', partId, x, 3, z)];
    let turned = bricks;
    for (let turn = 0; turn < 4; turn += 1) turned = turnBricks(turned, 1);
    expect(turned).toEqual(bricks);
  });
});

describe('moving groups of pieces', () => {
  it('moves pieces with their hinge lines', () => {
    const base = piece('base', '3937', 4, 3, 7);
    const tilt = getHingeTilt(base, '+z', 45)!;
    const [moved] = translateBricks([piece('top', '3938', 4, 4, 7, { tilt })], 2, 3, -1);
    expect(moved).toMatchObject({
      x: 6,
      y: 7,
      z: 6,
      tilt: { ...tilt, y: tilt.y + 3, at: tilt.at - 1 },
    });
  });

  it('keeps a build valid moved across the board', () => {
    const assembly = createExampleAssembly('flower-stall');
    const bounds = getBricksBounds(assembly.bricks);
    const area = assembly.buildArea ?? 16;
    const dx = Math.floor(area - bounds.maxX);
    expect(
      validateAssembly({ ...assembly, bricks: translateBricks(assembly.bricks, dx, 0, 0) }),
    ).toEqual([]);
  });
});
