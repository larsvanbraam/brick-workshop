import { Group, LineSegments, Mesh } from 'three';
import type { BufferGeometry, Material, Object3D } from 'three';
import { PLASTIC } from './finishes';
import { coloredLDrawModel } from './ldraw';
import { mergeModel } from './merge-model';

/**
 * LDraw parts for what moves about: a minifigure's arm, a car's wheel. Each part in each colour is made
 * once, however many wear it, so somebody new costs next to nothing, and all of them can be drawn in one go
 * (see `part-batch.ts`).
 */

const made = new Map<string, Group>();
/** The shapes that more than one thing is made of. */
const shared = new WeakSet<BufferGeometry>();

/** Whether something is a part made here and solid, and so can be drawn along with the others. */
export const isPart = (object: Object3D): object is Mesh =>
  object instanceof Mesh && object.material === PLASTIC.solid && shared.has(object.geometry);

/** A part in a colour, its own to place; without its black outlines if they are not wanted. */
export const partMesh = (model: Group, color: number, lines = true) =>
  commonMesh(`${model.uuid}:${color}`, () => coloredLDrawModel(model, color), lines);

/**
 * The same for something of several parts that never move among themselves, such as a wheel with its tyre:
 * `build` puts it together the first time there is one by that name.
 */
export function commonMesh(name: string, build: () => Object3D, lines = true): Object3D {
  let whole = made.get(name);
  if (!whole) {
    made.set(name, (whole = mergeModel(build())));
    for (const child of whole.children) shared.add((child as Mesh).geometry);
  }
  const pieces: Object3D[] = [];
  for (const each of whole.children as (Mesh | LineSegments)[]) {
    const line = each instanceof LineSegments;
    if (line && !lines) continue;
    const material = each.material as Material;
    const piece = line
      ? new LineSegments(each.geometry, material)
      : new Mesh(each.geometry, material);
    if ('isConditionalLine' in each) Object.assign(piece, { isConditionalLine: true });
    piece.castShadow = each.castShadow;
    piece.receiveShadow = each.receiveShadow;
    pieces.push(piece);
  }
  if (pieces.length === 1) return pieces[0]!;
  const part = new Group();
  if (pieces.length) part.add(...pieces);
  return part;
}
