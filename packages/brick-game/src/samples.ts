import {
  BoxGeometry,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
} from 'three';
import type { Scene, Vector3 } from 'three';
import type { Brick } from '@brick-workshop/engine';
import { atRest } from '@brick-workshop/render/at-rest';
import { FallbackBatch } from '@brick-workshop/render/fallback-batch';
import { LDrawBatch } from '@brick-workshop/render/ldraw-batches';
import { partMesh } from '@brick-workshop/render/part-mesh';

const RED = 4;
const CLEAR = 47;

/**
 * One of everything that may walk or stream into view later on and is drawn with shaders of its own. The
 * first of each would hold the game up for a tenth of a second and more while they are made, so these are
 * drawn once behind the loading screen, for real, as only that makes the very shaders:
 *
 * - a part by itself, solid and see-through, edges and all, as animals and vehicles have them;
 * - the same part among all those that move about, which are drawn in one go: that has a shader of its own,
 *   and buffers with room for a city that are better sent now as well;
 * - a see-through brick, for a start without a window in sight;
 * - bricks as simple shapes, solid and see-through, for parts whose model has not come in;
 * - the outline of a held piece, which shows once something to put it on is aimed at.
 *
 * It is a speck at `at`, right where the camera is. Take it out of the scene when it has been drawn, but do
 * not dispose of it: that would let the shaders go too.
 */
export function shaderSamples(model: Group, at: Vector3, scene: Scene): Group {
  const brick = (id: string, color: number): Brick => ({ id, partId: '3005', color, x: 0, y: 0, z: 0, rotation: 0 }); // prettier-ignore
  const glass = new LDrawBatch(undefined, { fadeEdges: true, cullEach: false, plainGlass: true });
  glass.update([{ brick: brick('glass', CLEAR), model }], 1);
  const simple = new FallbackBatch();
  simple.update([brick('solid', RED), brick('clear', CLEAR)], 1);
  const box = new BoxGeometry();
  const held = new Mesh(box, new MeshBasicMaterial({ transparent: true, depthWrite: false }));
  const outline = new LineSegments(new EdgesGeometry(box), new LineBasicMaterial());
  const moving = new Group();
  moving.add(partMesh(model, RED));
  const samples = new Group();
  samples.add(
    moving,
    partMesh(model, RED),
    partMesh(model, CLEAR),
    glass.object,
    simple.object,
    held,
    outline,
  );
  samples.scale.setScalar(1e-4);
  samples.position.copy(at);
  samples.traverse((object) => {
    object.frustumCulled = false;
  });
  atRest(moving, scene);
  return samples;
}
