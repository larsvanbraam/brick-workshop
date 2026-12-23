import { Matrix4 } from 'three';
import type { Object3D, Scene } from 'three';
import { partBatchOf } from './part-batch';
import type { Rig } from './part-batch';
import { isPart } from './part-mesh';

/**
 * Something that moves about (a car, a minifigure) costs its few dozen parts a new matrix each, every
 * frame, whether it is seen or not and whether it moved or not. This makes it cost nothing while it is
 * hidden, and nothing while whoever poses it says that it has not moved. With a scene given, the parts it
 * has in common with others are drawn along with theirs (see `part-batch.ts`).
 */
export function atRest(root: Object3D, scene?: Scene) {
  const own = { still: false };
  let settled = false;
  const batch = scene && partBatchOf(scene);
  const rig: Rig = { root, parts: [], seen: false };
  // The parts at the ends of the tree never move by themselves: only what carries them does.
  root.traverse((object) => {
    if (object.children.length || object === root) return;
    object.updateMatrix();
    object.matrixAutoUpdate = false;
  });
  /** What can be shown and hidden, and whether it was last time: what was hidden has not been kept up. */
  const doors: Object3D[] = [];
  let open: boolean[] = [];
  /** Where what it is in stood: that hardly ever moves, but says every frame that it may have. */
  const ground = new Matrix4();

  const place = (object: Object3D) => {
    if (object.matrixAutoUpdate) object.updateMatrix();
    const { parent, matrix, matrixWorld } = object;
    if (parent) matrixWorld.multiplyMatrices(parent.matrixWorld, matrix);
    else matrixWorld.copy(matrix);
    object.matrixWorldNeedsUpdate = false;
    if (batch && isPart(object)) {
      batch.take(object);
      rig.parts.push(object);
    }
    const { children } = object;
    if (!children.length) return;
    doors.push(object);
    if (!object.visible) return;
    for (const child of children) place(child);
  };
  root.updateMatrixWorld = function (this: Object3D) {
    if (!this.visible) {
      settled = false;
      return;
    }
    if (batch) {
      if (!rig.seen) batch.add(rig);
      rig.seen = true;
    }
    if (
      own.still &&
      settled &&
      (!this.parent || ground.equals(this.parent.matrixWorld)) &&
      doors.every(({ visible }, index) => visible === open[index])
    )
      return;
    settled = true;
    if (this.parent) ground.copy(this.parent.matrixWorld);
    rig.parts.length = doors.length = 0;
    place(this);
    open = doors.map(({ visible }) => visible);
  };
  return own;
}
