import { BatchedMesh, Frustum, Matrix4, Sphere, Vector3 } from 'three';
import type { BufferGeometry, Camera, DataTexture, Material, WebGLRenderer } from 'three';

/**
 * A batched mesh's draw list, made again only as far as something changed. While a batch is only partly in
 * view three goes through all of its pieces every frame, and for each takes its matrix out of a texture and
 * moves a sphere with it: a millisecond and a half of every frame for a city's few thousand. What is drawn
 * here stands still, so where its pieces are is worked out once, and a frame only holds that against the
 * edges of the view. What is outside them stays on the list with nothing of it to draw, so that the list the
 * graphics card has can stay as it is: sending every layer of every chunk a new one as the camera turned took
 * as long again.
 */

/** What three keeps to itself about a batch. */
interface Insides {
  _visibilityChanged: boolean;
  _instanceInfo: { visible: boolean; active: boolean; geometryIndex: number }[];
  _geometryInfo: { start: number; count: number }[];
  _multiDrawStarts: Int32Array;
  _multiDrawCounts: Int32Array;
  _multiDrawCount: number;
  _indirectTexture: DataTexture;
  _matricesTexture: DataTexture;
}

interface Pieces {
  length: number;
  ids: Uint32Array;
  starts: Int32Array;
  counts: Int32Array;
  /** Each piece's middle and how far it reaches, in the batch's own space; left out until asked for. */
  spheres: Float32Array | null;
  /** See-through pieces from the furthest to the nearest, and how far ahead each is. */
  order: Uint32Array;
  depths: Float32Array;
}

/** Puts them in order again: they were before the camera moved, so few of them have to move far. */
function byDepth({ length, order, depths, spheres }: Pieces, camera: Camera, world: Matrix4) {
  matrix.copy(world).invert();
  eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(matrix);
  ahead.set(0, 0, -1).transformDirection(camera.matrixWorld).transformDirection(matrix);
  for (let i = 0; i < length; i++)
    depths[i] =
      (spheres![i * 4]! - eye.x) * ahead.x +
      (spheres![i * 4 + 1]! - eye.y) * ahead.y +
      (spheres![i * 4 + 2]! - eye.z) * ahead.z;
  for (let i = 1; i < length; i++) {
    const piece = order[i]!;
    const depth = depths[piece]!;
    let to = i;
    for (; to > 0 && depths[order[to - 1]!]! < depth; to--) order[to] = order[to - 1]!;
    order[to] = piece;
  }
}

const matrix = new Matrix4();
const sphere = new Sphere();
const frustum = new Frustum();
/** The view's six edges, flat, and the view they are of: most batches of a scene look through the same one. */
const edges = new Float64Array(24);
const seen = new Matrix4().makeScale(0, 0, 0);
const eye = new Vector3();
const ahead = new Vector3();

function edgesOf(camera: Camera, world: Matrix4) {
  matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(world);
  if (matrix.equals(seen)) return;
  seen.copy(matrix);
  frustum.setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth);
  frustum.planes.forEach(({ normal, constant }, i) => {
    edges[i * 4] = normal.x;
    edges[i * 4 + 1] = normal.y;
    edges[i * 4 + 2] = normal.z;
    edges[i * 4 + 3] = constant;
  });
}

export function keepDrawList(mesh: BatchedMesh) {
  const own = mesh as unknown as Insides & BatchedMesh;
  let pieces: Pieces | null = null;
  let matrices = -1;
  let texture: DataTexture | null = null;
  /** Whose list the graphics card has. */
  let told: Pieces | null = null;
  /** Whether the list as it is has every piece in it. */
  let whole = false;

  const gather = (geometry: BufferGeometry): Pieces => {
    const bytes = geometry.getIndex()?.array.BYTES_PER_ELEMENT ?? 1;
    const all = own._instanceInfo;
    const [ids, starts, counts] = [
      new Uint32Array(all.length),
      new Int32Array(all.length),
      new Int32Array(all.length),
    ];
    let length = 0;
    all.forEach(({ visible, active, geometryIndex }, id) => {
      if (!visible || !active) return;
      const { start, count } = own._geometryInfo[geometryIndex]!;
      ids[length] = id;
      starts[length] = start * bytes;
      counts[length++] = count;
    });
    const order = Uint32Array.from({ length }, (_, i) => i);
    return { length, ids, starts, counts, spheres: null, order, depths: new Float32Array(length) };
  };
  const measure = ({ length, ids }: Pieces) => {
    const spheres = new Float32Array(length * 4);
    for (let i = 0; i < length; i++) {
      const id = ids[i]!;
      own.getMatrixAt(id, matrix);
      own.getBoundingSphereAt(own._instanceInfo[id]!.geometryIndex, sphere)!.applyMatrix4(matrix);
      sphere.center.toArray(spheres, i * 4);
      spheres[i * 4 + 3] = sphere.radius;
    }
    return spheres;
  };

  const make = (camera: Camera, geometry: BufferGeometry, cull: boolean, sort: boolean) => {
    if (own._visibilityChanged) pieces = null;
    else if (whole && !cull && !sort && texture === own._indirectTexture) return;
    pieces ??= gather(geometry);
    own._visibilityChanged = false;
    if (matrices !== own._matricesTexture.version) {
      matrices = own._matricesTexture.version;
      pieces.spheres = null;
    }
    if (cull || sort) pieces.spheres ??= measure(pieces);
    const { length, ids, starts, counts, order } = pieces;
    const spheres = cull ? pieces.spheres : null;
    if (cull) edgesOf(camera, own.matrixWorld);
    if (sort) byDepth(pieces, camera, own.matrixWorld);
    const inView = (i: number) => {
      if (!spheres) return true;
      const [x, y, z] = [spheres[i * 4]!, spheres[i * 4 + 1]!, spheres[i * 4 + 2]!];
      const outside = -spheres[i * 4 + 3]!;
      for (let e = 0; e < 24; e += 4)
        if (edges[e]! * x + edges[e + 1]! * y + edges[e + 2]! * z + edges[e + 3]! < outside)
          return false;
      return true;
    };
    const [toStarts, toCounts] = [own._multiDrawStarts, own._multiDrawCounts];
    const listed = own._indirectTexture.image.data as Uint32Array;
    let count = 0;
    if (sort) {
      for (let nth = 0; nth < length; nth++) {
        const i = order[nth]!;
        if (!inView(i)) continue;
        toStarts[count] = starts[i]!;
        toCounts[count] = counts[i]!;
        listed[count++] = ids[i]!;
      }
      own._indirectTexture.needsUpdate = true;
      told = null;
    } else {
      if (told !== pieces || texture !== own._indirectTexture) {
        listed.set(ids.subarray(0, length));
        toStarts.set(starts.subarray(0, length));
        own._indirectTexture.needsUpdate = true;
        told = pieces;
      }
      for (let i = 0; i < length; i++) {
        const seen = inView(i);
        toCounts[i] = seen ? counts[i]! : 0;
        if (seen) count = i + 1;
      }
    }
    texture = own._indirectTexture;
    own._multiDrawCount = count;
    whole = !cull && !sort;
  };

  const plain = (camera: Camera, material: Material) =>
    (own.sortObjects && (!material.transparent || own.customSort !== null)) ||
    'isArrayCamera' in camera ||
    (material as Material & { wireframe?: boolean }).wireframe === true;

  mesh.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
    if (plain(camera, material)) {
      whole = false;
      told = null;
      BatchedMesh.prototype.onBeforeRender.call(
        mesh,
        renderer,
        scene,
        camera,
        geometry,
        material,
        group,
      );
    } else make(camera, geometry, own.perObjectFrustumCulled, own.sortObjects);
  };
  /**
   * A shadow covers a small area round the camera and is redrawn now and then, so each piece is held against
   * it whatever the view does: that saves drawing the whole batch into it for little work.
   */
  mesh.onBeforeShadow = (
    renderer: WebGLRenderer,
    _object,
    _camera,
    shadowCamera,
    geometry,
    material,
  ) => {
    if (!plain(shadowCamera, material)) return make(shadowCamera, geometry, true, false);
    whole = false;
    told = null;
    const before = own.perObjectFrustumCulled;
    own.perObjectFrustumCulled = true;
    BatchedMesh.prototype.onBeforeRender.call(
      mesh,
      renderer,
      null as never,
      shadowCamera,
      geometry,
      material,
      null as never,
    );
    own.perObjectFrustumCulled = before;
    // The view's own list is made again after it, as three would after a change.
    own._visibilityChanged = true;
  };
}
