import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, Sphere } from 'three';
import type { LineSegments } from 'three';

/**
 * Bytes for the GPU in a second, about: a steady stream that keeps up with a car, and by
 * the second, so that a frame at twice the pace carries half as much. A far chunk of a city is some
 * three million.
 */
const PACE = 16_000_000;

type Carried = Mesh | LineSegments;

/**
 * Takes big meshes to the GPU an array or two a frame, ahead of their being drawn: three sends all of a
 * geometry the first time it is drawn, and a big one held that frame up for a tenth of a second. It is
 * a mesh of no triangles, which carries whatever array is to be sent next.
 */
export class Courier {
  readonly mesh: Mesh;
  private room = 0;
  private readonly waiting: { mesh: Carried; left: BufferAttribute[]; done: () => void }[] = [];

  constructor() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
    geometry.setDrawRange(0, 0);
    geometry.boundingSphere = new Sphere();
    this.mesh = new Mesh(geometry, new MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.raycast = () => {};
  }

  /** `done` is called once all of the mesh has gone. */
  take(mesh: Carried, done: () => void) {
    const { attributes, index } = mesh.geometry;
    this.waiting.push({
      mesh,
      left: [...Object.values(attributes), ...(index ? [index] : [])] as BufferAttribute[],
      done,
    });
  }

  forget(mesh: Carried) {
    const at = this.waiting.findIndex((each) => each.mesh === mesh);
    if (at >= 0) this.waiting.splice(at, 1);
  }

  /** Before a frame is drawn, `delta` seconds after the last: loads up what goes along with it. */
  load(delta: number) {
    const { geometry } = this.mesh;
    // What went last time is not this mesh's own: it is only let go of.
    for (const name of Object.keys(geometry.attributes))
      if (name !== 'position') geometry.deleteAttribute(name);
    geometry.setIndex(null);
    // What a big array took too much is made up for by the frames after it.
    this.room = Math.min(0, this.room) + PACE * Math.min(delta, 1 / 60);
    for (let nth = 0; this.waiting.length && this.room > 0; nth++) {
      const { mesh, left, done } = this.waiting[0];
      const next = left.shift();
      if (!next) {
        this.waiting.shift();
        done();
        continue;
      }
      this.room -= next.array.byteLength;
      // An index stays one for good, so it has to go as one, and there is only one at a time.
      if (next === mesh.geometry.index) {
        geometry.setIndex(next);
        return;
      }
      geometry.setAttribute(`sent${nth}`, next);
    }
  }
}
