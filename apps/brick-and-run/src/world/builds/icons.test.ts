import { describe, expect, it } from 'vite-plus/test';
import { getWorldBounds, validateAssembly } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import { BANK, buildBank } from './bank.ts';
import { HOSPITAL, STATION, buildHospital, buildStation } from './civic.ts';
import { ICONS, buildGlass, glassHeight } from './icons.ts';
import { FLAG, SHOWROOM, buildFlag, buildShowroom } from './dealer.ts';
import { TOWERS } from './towers.ts';

const base: Brick[] = [];
for (let x = 0; x < 64; x += 2)
  for (let z = 0; z < 64; z += 2)
    base.push({ id: `base${x}-${z}`, partId: '3022', color: 2, x, y: 0, z, rotation: 0 });

const check = (name: string, pieces: readonly Omit<Brick, 'id'>[]) => {
  const bricks = pieces.map((piece, index) => ({
    ...piece,
    id: `${name}${index}`,
    x: piece.x + 4,
    y: piece.y + 1,
    z: piece.z + 4,
  }));
  expect(
    validateAssembly({ name, bricks: [...base, ...bricks], buildArea: 64 }).slice(0, 3),
    name,
  ).toEqual([]);
  const bounds = pieces.map((piece) => getWorldBounds({ ...piece, id: '' }));
  return {
    x: Math.max(...bounds.map((each) => each.maxX)),
    z: Math.max(...bounds.map((each) => each.maxZ)),
    top: Math.max(...bounds.map((each) => each.maxY)),
  };
};

describe('the one-off buildings', () => {
  for (const { name, size, build } of [
    ...ICONS,
    ...TOWERS,
    { name: 'Vroom & Board', size: SHOWROOM, build: buildShowroom },
    { name: 'its flags', size: FLAG, build: () => buildFlag(4) },
    { name: 'Reassembly General', size: HOSPITAL, build: buildHospital },
    { name: 'Stud & Savings', size: BANK, build: buildBank },
    { name: 'Separation Station', size: STATION, build: buildStation },
  ])
    it(`${name} stands up, within its lot`, () => {
      const { x, z, top } = check(name, build());
      expect(x).toBeLessThanOrEqual(size.width);
      expect(z).toBeLessThanOrEqual(size.depth);
      expect(top).toBeLessThanOrEqual(size.height);
      expect(top).toBeGreaterThan(size.height * 0.85);
    });

  it('has glass towers that stand up, with and without a setback', () => {
    for (const [width, depth, storeys] of [
      [12, 10, 3],
      [16, 14, 8],
      [14, 12, 11],
    ] as const) {
      const plan = { width, depth, storeys, frame: 72, glass: 43 };
      expect(check(`glass${storeys}`, buildGlass(plan)).top).toBe(glassHeight(plan));
    }
  });
});
