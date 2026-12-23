import { expect, it, vi } from 'vite-plus/test';
import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { assembled } from './assembled.ts';

// Colours need the LDraw library, which has no part in this.
vi.mock('@brick-workshop/render/ldraw', () => ({
  coloredLDrawModel: (model: Group) => model.clone(),
}));

it('puts pieces where they were, turned the way they were', () => {
  // A plate 1 x 4 as LDraw has it: long along x, its origin in the middle of its top.
  const plate = new Mesh(new BoxGeometry(80, 8, 20), new MeshStandardMaterial());
  plate.geometry.translate(0, 4, 0);
  const model = new Group().add(plate);
  const at = { partId: '3710', color: 4, x: 2, y: 3, z: 6 };
  for (const [rotation, wide, deep] of [
    [0, 1, 4],
    [90, 4, 1],
  ] as const) {
    // prettier-ignore
    const group = assembled([{ ...at, rotation }], { 3710: model }, { x: 2, y: 3, z: 6 });
    group.updateMatrixWorld(true);
    const { min, max } = new Box3().setFromObject(group);
    // The scene's z runs the other way.
    const found = [min.x, max.x, min.y, max.y, min.z, max.z];
    [0, wide, 0, 0.4, -deep, 0].forEach((want, i) => expect(found[i]).toBeCloseTo(want));
  }
});
