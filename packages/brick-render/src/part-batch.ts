import { BatchedMesh, BufferAttribute, BufferGeometry, Frustum, Matrix4, Vector3 } from 'three';
import type { Camera, DataTexture, Mesh, Object3D, Scene } from 'three';
import { plastic } from './finishes';

/**
 * Draws the parts of everyone and everything that moves about in one call: the arms, legs and hats of a
 * street full of people and the wheels of its cars are the same few dozen shapes over and over. Each was a
 * draw call of its own, a couple of hundred to a frame. They stay where they are in the scene, on the limbs
 * and axles that move them, but are passed over there, and drawn here from where that puts them.
 */

/** Something that stands in the scene with parts to draw: a person, a car (see `atRest`). */
export interface Rig {
  root: Object3D;
  parts: Mesh[];
  /** Whether it was in the scene as the scene was last gone through. */
  seen: boolean;
}

interface Insides {
  _multiDrawStarts: Int32Array;
  _multiDrawCounts: Int32Array;
  _multiDrawCount: number;
  _indirectTexture: DataTexture;
  _matricesTexture: DataTexture;
  _maxVertexCount: number;
  _maxIndexCount: number;
}

/**
 * Room for all that a city full of cars and people was seen to need, and a half more: growing means sending
 * all of it to the graphics card again, in the middle of a drive.
 */
const ROOM = { parts: 1024, vertices: 320_000, indices: 960_000 } as const;

const view = new Matrix4();
const frustum = new Frustum();
const centre = new Vector3();

class PartBatch {
  readonly mesh: BatchedMesh;
  private readonly rigs = new Set<Rig>();
  private readonly shapes = new Map<BufferGeometry, { start: number; count: number }>();
  /** What is about this frame: its shape, whether it casts a shadow, and where its middle is and how far it reaches. */
  private count = 0;
  private starts = new Int32Array(ROOM.parts);
  private counts = new Int32Array(ROOM.parts);
  private casts = new Uint8Array(ROOM.parts);
  private spheres = new Float32Array(ROOM.parts * 4);
  private stale = true;

  constructor() {
    const mesh = new BatchedMesh(ROOM.parts, ROOM.vertices, ROOM.indices, plastic());
    this.mesh = mesh;
    mesh.name = 'Moving parts';
    this.number();
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.raycast = () => {};
    // There from the start, with a shape in it, so that its shaders are made along with the others.
    mesh.visible = false;
    // The scene is gone through once a frame, and everyone in it is seen then.
    mesh.updateMatrixWorld = () => {
      this.stale = true;
    };
    mesh.onBeforeRender = (_renderer, _scene, camera) => this.list(camera, false);
    mesh.onBeforeShadow = (_renderer, _object, _camera, shadowCamera) =>
      this.list(shadowCamera, true);
  }

  add(rig: Rig) {
    this.rigs.add(rig);
  }

  /** Takes a part over from the scene, which passes it by from now on. */
  take(part: Mesh) {
    part.layers.mask = 0;
    if (!this.shapes.has(part.geometry)) this.learn(part.geometry);
  }

  private learn(shape: BufferGeometry) {
    const { mesh } = this;
    const vertices = shape.getAttribute('position').count;
    const indexed = numbered(shape);
    const indices = indexed.getIndex()!.count;
    if (mesh.unusedVertexCount < vertices || mesh.unusedIndexCount < indices) {
      const { _maxVertexCount: most, _maxIndexCount: mostIndices } = mesh as unknown as Insides;
      mesh.setGeometrySize(
        mesh.unusedVertexCount < vertices ? most * 2 + vertices : most,
        mesh.unusedIndexCount < indices ? mostIndices * 2 + indices : mostIndices,
      );
    }
    this.shapes.set(shape, mesh.getGeometryRangeAt(mesh.addGeometry(indexed))!);
    // The first time all of it is sent, but three keeps what it was told of piece by piece until then,
    // and would send all that again along with the next shape.
    const { attributes, index } = mesh.geometry;
    for (const each of [...Object.values(attributes), index!] as BufferAttribute[])
      each.onUpload(() => each.clearUpdateRanges());
    mesh.visible = true;
  }

  /** Goes round everyone who is about, once a frame, for which parts there are to draw and where. */
  private gather() {
    this.stale = false;
    let count = 0;
    let matrices = this.matrices;
    for (const rig of this.rigs) {
      // Gone from the scene, and forgotten: it is told of again if it comes back.
      if (!rig.seen) {
        this.rigs.delete(rig);
        continue;
      }
      rig.seen = false;
      if (!isShown(rig.root, null)) continue;
      for (const part of rig.parts) {
        if (!isShown(part, rig.root)) continue;
        if (count === this.starts.length) {
          this.grow();
          matrices = this.matrices;
        }
        const { start, count: corners } = this.shapes.get(part.geometry)!;
        this.starts[count] = start;
        this.counts[count] = corners;
        this.casts[count] = part.castShadow ? 1 : 0;
        const world = part.matrixWorld;
        world.toArray(matrices, count * 16);
        const { center, radius } = part.geometry.boundingSphere!;
        centre
          .copy(center)
          .applyMatrix4(world)
          .toArray(this.spheres, count * 4);
        this.spheres[count * 4 + 3] = radius * world.getMaxScaleOnAxis();
        count++;
      }
    }
    this.count = count;
    (this.mesh as unknown as Insides)._matricesTexture.needsUpdate = true;
  }

  private get matrices() {
    return (this.mesh as unknown as Insides)._matricesTexture.image.data as Float32Array;
  }

  private grow() {
    const room = this.starts.length * 2;
    const bigger = <T extends Int32Array | Uint8Array | Float32Array>(old: T, into: T) => {
      into.set(old);
      return into;
    };
    this.starts = bigger(this.starts, new Int32Array(room));
    this.counts = bigger(this.counts, new Int32Array(room));
    this.casts = bigger(this.casts, new Uint8Array(room));
    this.spheres = bigger(this.spheres, new Float32Array(room * 4));
    this.mesh.setInstanceCount(room);
    this.number();
  }

  /** The nth thing drawn is the nth there is. */
  private number() {
    const { _indirectTexture: texture } = this.mesh as unknown as Insides;
    const listed = texture.image.data as Uint32Array;
    listed.forEach((_, i) => {
      listed[i] = i;
    });
    texture.needsUpdate = true;
  }

  /** What of it a camera sees. */
  private list(camera: Camera, shadow: boolean) {
    if (this.stale) this.gather();
    const inside = this.mesh as unknown as Insides;
    const bytes = this.mesh.geometry.getIndex()?.array.BYTES_PER_ELEMENT ?? 1;
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(view, camera.coordinateSystem, camera.reversedDepth);
    let drawn = 0;
    next: for (let i = 0; i < this.count; i++) {
      // On the list with nothing of it to draw, until found in view: the list itself never changes.
      inside._multiDrawCounts[i] = 0;
      if (shadow && !this.casts[i]) continue;
      centre.fromArray(this.spheres, i * 4);
      for (const plane of frustum.planes)
        if (plane.distanceToPoint(centre) < -this.spheres[i * 4 + 3]!) continue next;
      inside._multiDrawStarts[i] = this.starts[i]! * bytes;
      inside._multiDrawCounts[i] = this.counts[i]!;
      drawn = i + 1;
    }
    inside._multiDrawCount = drawn;
  }
}

/** Whether something is to be seen, going by what it is part of, as far up as `top`. */
function isShown(object: Object3D, top: Object3D | null) {
  for (let each: Object3D | null = object; each && each !== top; each = each.parent)
    if (!each.visible) return false;
  return true;
}

/** The same shape with its corners numbered, as every shape in a batch has to have them. */
function numbered(shape: BufferGeometry) {
  if (shape.index) return shape;
  const { count } = shape.getAttribute('position');
  const copy = new BufferGeometry();
  for (const [name, attribute] of Object.entries(shape.attributes))
    copy.setAttribute(name, attribute);
  copy.setIndex(
    new BufferAttribute(
      Uint32Array.from({ length: count }, (_, i) => i),
      1,
    ),
  );
  copy.boundingSphere = shape.boundingSphere;
  return copy;
}

const batches = new WeakMap<Scene, PartBatch>();

/** The one batch of a scene, put in it the first time it is asked for. */
export function partBatchOf(scene: Scene) {
  let batch = batches.get(scene);
  if (!batch) {
    batches.set(scene, (batch = new PartBatch()));
    // Nobody moves the scene itself, and while it might be, everything in it is placed anew every frame.
    scene.matrixAutoUpdate = false;
    scene.add(batch.mesh);
  }
  return batch;
}
export type { PartBatch };
