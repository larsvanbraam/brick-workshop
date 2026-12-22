import { Object3D } from 'three';

/**
 * Something that moves about (a car, a minifigure) costs its hundred-odd parts a new matrix each, every
 * frame, whether it is seen or not and whether it moved or not. This makes it cost nothing while it is
 * hidden, and nothing while whoever poses it says that it has not moved.
 */
export function atRest(root: Object3D) {
  const own = { still: false };
  let settled = false;
  // The parts at the ends of the tree never move by themselves: only what carries them does.
  root.traverse((object) => {
    if (object.children.length || object === root) return;
    object.updateMatrix();
    object.matrixAutoUpdate = false;
  });
  root.updateMatrixWorld = function (this: Object3D, force?: boolean) {
    if (!this.visible) {
      settled = false;
      return;
    }
    if (own.still && settled && !force) return;
    settled = true;
    Object3D.prototype.updateMatrixWorld.call(this, force);
  };
  return own;
}
