import { describe, expect, it } from 'vite-plus/test';
import { getWorldBounds, validateAssembly } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import { awning, bungalow, diner, pumps, stilts, townhouse, turret, villa } from './homes.ts';
import type { Design } from './homes.ts';

const COAT = { wall: 15, second: 226, trim: 71, roof: 320, accent: 4 };
const DESIGNS: Record<string, Design> = {
  bungalow: bungalow(COAT),
  stilts: stilts(COAT),
  villa: villa(COAT),
  townhouse2: townhouse(COAT, 2),
  townhouse3: townhouse(COAT, 3),
  awning12: awning(COAT, 12),
  awning14: awning(COAT, 14),
  awning16: awning(COAT, 16),
  cup: diner(COAT, 'cup'),
  cake: diner(COAT, 'cake'),
  stack: diner(COAT, 'stack'),
  turret: turret(COAT),
  pumps: pumps(COAT),
};

const base: Brick[] = [];
for (let x = 0; x < 32; x += 2)
  for (let z = 0; z < 32; z += 2)
    base.push({ id: `base${x}-${z}`, partId: '3022', color: 2, x, y: 0, z, rotation: 0 });

describe('homes and shops', () => {
  for (const [name, { width, depth, height, build }] of Object.entries(DESIGNS))
    it(`${name} stands up, and fills its lot`, () => {
      const pieces = build();
      const bricks = pieces.map((piece, index) => ({
        ...piece,
        id: `${name}${index}`,
        x: piece.x + 4,
        y: piece.y + 1,
        z: piece.z + 4,
      }));
      const wrong = validateAssembly({ name, bricks: [...base, ...bricks], buildArea: 32 }).map(
        ({ brickId, code }) => {
          const piece = pieces[Number(brickId?.slice(name.length))];
          return `${code} ${piece?.partId} ${piece?.x},${piece?.y},${piece?.z}`;
        },
      );
      expect(wrong.slice(0, 5)).toEqual([]);
      const bounds = pieces.map((piece) => getWorldBounds({ ...piece, id: '' }));
      expect(
        Math.min(...bounds.map((each) => Math.min(each.minX, each.minZ))),
      ).toBeGreaterThanOrEqual(0);
      expect(Math.max(...bounds.map((each) => each.maxX))).toBeLessThanOrEqual(width);
      expect(Math.max(...bounds.map((each) => each.maxZ))).toBeLessThanOrEqual(depth);
      expect(Math.max(...bounds.map((each) => each.maxY))).toBe(height);
    });
});
