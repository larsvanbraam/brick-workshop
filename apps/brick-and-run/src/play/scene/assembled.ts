import { Group, Matrix4 } from 'three';
import { PLATE_HEIGHT, getLDrawTransform } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import { coloredLDrawModel } from '@brick-workshop/render/ldraw';
import { LDRAW_SCALE } from '@brick-workshop/render/scene-frame';

/** Bricks as real models in one group, about a spot in their own studs and plates. */
export function assembled(
  bricks: readonly Omit<Brick, 'id'>[],
  models: Record<string, Group>,
  middle: { x: number; y: number; z: number },
) {
  const inside = new Group();
  inside.scale.set(...LDRAW_SCALE);
  inside.position.set(-middle.x, -middle.y * PLATE_HEIGHT, middle.z);
  for (const brick of bricks) {
    const model = models[brick.partId];
    if (!model) continue;
    const { x, y, z, matrix } = getLDrawTransform({ ...brick, id: '' });
    const [a, b, c, d, e, f, g, h, i] = matrix;
    const piece = new Group();
    piece.applyMatrix4(new Matrix4().set(a, b, c, x, d, e, f, y, g, h, i, z, 0, 0, 0, 1));
    piece.add(coloredLDrawModel(model, brick.color));
    inside.add(piece);
  }
  const group = new Group();
  group.add(inside);
  return group;
}
