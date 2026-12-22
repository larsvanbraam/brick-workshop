import type { Object3D } from 'three';

/**
 * The black outlines of something that moves (a car, a minifigure): drawn while it is near, and left
 * out once it is too small on the screen for them to be seen. They are half its draw calls.
 */
export class EdgeLod {
  private readonly lines: Object3D[] = [];
  private shown = true;

  constructor(roots: readonly Object3D[]) {
    for (const root of roots)
      root.traverse((object) => {
        if ('isLine' in object) this.lines.push(object);
      });
  }

  /** Shows or hides them for a distance from the camera, in studs. */
  update(distance: number) {
    // Not on and off again for something that keeps just that far away.
    const show = distance < (this.shown ? 46 : 42);
    if (show === this.shown) return;
    this.shown = show;
    for (const line of this.lines) line.visible = show;
  }
}
