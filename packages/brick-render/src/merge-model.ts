import {
  BufferAttribute,
  BufferGeometry,
  Group,
  LineSegments,
  Matrix4,
  Mesh,
  Vector3,
} from 'three';
import type { Material, Object3D } from 'three';

/**
 * Draws a model of many pieces in a few calls: everything in it that shares a finish becomes one
 * mesh, and its edges one set of lines. For models whose pieces keep their places among themselves,
 * such as a car's body; what moves on its own stays out of it.
 */

/** Attributes that are places, moved with the piece, and those that are ways, only turned. */
const PLACES = new Set(['position', 'control0', 'control1']);
const WAYS = new Set(['normal', 'direction']);

interface Bucket {
  lines: boolean;
  /** Lines drawn only along a silhouette, which three tells by this mark. */
  conditional: boolean;
  material: Material;
  shadow: boolean;
  values: Map<string, number[]>;
}

/** What two materials must share to be drawn as one. */
function finishKey(material: Material) {
  const look = material as Material & {
    color?: { getHexString(): string };
    emissive?: { getHexString(): string };
    roughness?: number;
    metalness?: number;
    emissiveIntensity?: number;
    uniforms?: { diffuse?: { value: { getHexString(): string } }; opacity?: { value: number } };
  };
  return [
    material.type,
    look.color?.getHexString(),
    look.uniforms?.diffuse?.value.getHexString(),
    look.uniforms?.opacity?.value,
    look.emissive?.getHexString(),
    look.emissiveIntensity,
    look.roughness,
    look.metalness,
    material.opacity,
    material.transparent,
  ].join();
}

/** The model as one group of merged meshes, in the model's parent's frame. The model is left alone. */
export function mergeModel(model: Object3D): Group {
  model.updateWorldMatrix(true, true);
  const parent = model.parent ? model.parent.matrixWorld.clone().invert() : new Matrix4();
  const buckets = new Map<string, Bucket>();
  const matrix = new Matrix4();
  const vector = new Vector3();
  model.traverse((object) => {
    const lines = object instanceof LineSegments;
    if (!lines && !(object instanceof Mesh)) return;
    const { geometry } = object as Mesh;
    const materials: Material[] = Array.isArray(object.material)
      ? object.material
      : [object.material];
    const conditional = 'isConditionalLine' in object;
    matrix.multiplyMatrices(parent, object.matrixWorld);
    const mirrored = !lines && matrix.determinant() < 0;
    const index = geometry.getIndex();
    const total = index?.count ?? geometry.getAttribute('position').count;
    const groups =
      Array.isArray(object.material) && geometry.groups.length
        ? geometry.groups
        : [{ start: 0, count: total, materialIndex: 0 }];
    for (const { start, count, materialIndex = 0 } of groups) {
      const material = materials[materialIndex];
      if (!material) continue;
      const names = Object.keys(geometry.attributes)
        .filter((name) => PLACES.has(name) || WAYS.has(name))
        .sort();
      const key = [lines, conditional, object.castShadow, finishKey(material), ...names].join('|');
      let bucket = buckets.get(key);
      if (!bucket) {
        const values = new Map(names.map((name) => [name, [] as number[]]));
        bucket = { lines, conditional, material, shadow: object.castShadow, values };
        buckets.set(key, bucket);
      }
      const end = Math.min(start + count, total);
      for (const name of names) {
        const attribute = geometry.getAttribute(name);
        const out = bucket.values.get(name)!;
        for (let i = start; i < end; i++) {
          // A mirrored piece's faces are wound the other way round.
          const at = mirrored
            ? start + [0, 2, 1][(i - start) % 3]! + 3 * Math.floor((i - start) / 3)
            : i;
          vector.fromBufferAttribute(attribute as BufferAttribute, index ? index.getX(at) : at);
          if (PLACES.has(name)) vector.applyMatrix4(matrix);
          else if (name === 'normal') vector.transformDirection(matrix);
          else {
            // Where a line goes from its point: turned and scaled, not moved.
            const { elements: e } = matrix;
            const { x, y, z } = vector;
            vector.set(
              e[0]! * x + e[4]! * y + e[8]! * z,
              e[1]! * x + e[5]! * y + e[9]! * z,
              e[2]! * x + e[6]! * y + e[10]! * z,
            );
          }
          out.push(vector.x, vector.y, vector.z);
        }
      }
    }
  });
  const merged = new Group();
  for (const { lines, conditional, material, shadow, values } of buckets.values()) {
    const geometry = new BufferGeometry();
    for (const [name, list] of values)
      geometry.setAttribute(name, new BufferAttribute(new Float32Array(list), 3));
    geometry.computeBoundingSphere();
    const object = lines ? new LineSegments(geometry, material) : new Mesh(geometry, material);
    if (conditional) Object.assign(object, { isConditionalLine: true });
    object.castShadow = shadow && !lines;
    object.receiveShadow = !lines;
    merged.add(object);
  }
  return merged;
}
