import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  LineSegments,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import type { Material, Object3D, Texture } from 'three';
import { EDGES, PLASTIC } from './finishes';

/**
 * Draws a model of many pieces in a few calls: all its plastic becomes one mesh, what is see-through
 * another, and its edges one set of lines (two, with those along its silhouette). For models whose pieces
 * keep their places among themselves, such as a car's body; what moves on its own stays out of it.
 */

/** Attributes that are places, moved with the piece, and those that are ways, only turned. */
const PLACES = new Set(['position', 'control0', 'control1']);
const WAYS = new Set(['normal', 'direction']);

/** Some faces or lines of a piece, to go into the same mesh as others like it. */
interface Run {
  geometry: BufferGeometry;
  start: number;
  count: number;
  matrix: Matrix4;
  mirrored: boolean;
  colour: Color;
  opacity: number;
  finish: readonly [rough: number, metal: number, glow: number];
  /** Merged before: its colours are in its corners already. */
  merged: boolean;
}

interface Bucket {
  lines: boolean;
  /** Lines drawn only along a silhouette, which three tells by this mark. */
  conditional: boolean;
  material: Material;
  /** Whether its colours are in its corners, or it keeps the material it came with. */
  painted: boolean;
  shadow: boolean;
  names: string[];
  runs: Run[];
  corners: number;
}

type Look = Material & {
  color?: Color;
  map?: Texture | null;
  uniforms?: { diffuse?: { value: Color }; opacity?: { value: number } };
};

const SHARED = new Set<Material>([
  ...Object.values(PLASTIC),
  ...Object.values(EDGES).flatMap((each) => Object.values(each)),
]);

/** How much of its own colour something gives off. */
function glowOf({ color, emissive, emissiveIntensity }: MeshStandardMaterial) {
  const most = Math.max(color.r, color.g, color.b);
  return most ? (Math.max(emissive.r, emissive.g, emissive.b) * emissiveIntensity) / most : 0;
}

/** The model as one group of merged meshes, in the model's parent's frame. The model is left alone. */
export function mergeModel(model: Object3D): Group {
  model.updateWorldMatrix(true, true);
  const parent = model.parent ? model.parent.matrixWorld.clone().invert() : new Matrix4();
  const buckets = new Map<string, Bucket>();
  model.traverse((object) => {
    const lines = object instanceof LineSegments;
    if (!lines && !(object instanceof Mesh)) return;
    const { geometry } = object as Mesh;
    const materials: Material[] = Array.isArray(object.material)
      ? object.material
      : [object.material];
    const conditional = 'isConditionalLine' in object;
    const matrix = new Matrix4().multiplyMatrices(parent, object.matrixWorld);
    const mirrored = !lines && matrix.determinant() < 0;
    const total = geometry.getIndex()?.count ?? geometry.getAttribute('position').count;
    const groups =
      Array.isArray(object.material) && geometry.groups.length
        ? geometry.groups
        : [{ start: 0, count: total, materialIndex: 0 }];
    for (const { start, count: wanted, materialIndex = 0 } of groups) {
      const material = materials[materialIndex] as Look | undefined;
      const count = Math.min(wanted, total - start);
      if (!material || count <= 0) continue;
      const colour = material.uniforms?.diffuse?.value ?? material.color;
      const opacity = material.uniforms?.opacity?.value ?? material.opacity;
      const kind = material.transparent ? 'glass' : 'solid';
      // With a picture on it, it keeps its own material.
      const painted = Boolean(
        colour && !material.map && (lines || material instanceof MeshStandardMaterial),
      );
      const names = Object.keys(geometry.attributes)
        .filter((name) => PLACES.has(name) || WAYS.has(name) || (!painted && name === 'uv'))
        .sort();
      const look = painted ? kind : material.uuid;
      const key = [lines, conditional, object.castShadow, look, ...names].join('|');
      let bucket = buckets.get(key);
      if (!bucket) {
        const shared = lines ? EDGES[conditional ? 'conditional' : 'plain'][kind] : PLASTIC[kind];
        bucket = {
          lines,
          conditional,
          material: painted ? shared : material,
          painted,
          shadow: object.castShadow,
          names,
          runs: [],
          corners: 0,
        };
        buckets.set(key, bucket);
      }
      const finish =
        painted && material instanceof MeshStandardMaterial
          ? ([material.roughness, material.metalness, glowOf(material)] as const)
          : ([1, 0, 0] as const);
      bucket.runs.push({
        geometry,
        start,
        count,
        matrix,
        mirrored,
        colour: colour ?? new Color(),
        opacity,
        finish,
        merged: SHARED.has(material),
      });
      bucket.corners += count;
    }
  });
  const merged = new Group();
  for (const bucket of buckets.values()) {
    const { lines, conditional, material, shadow } = bucket;
    const geometry = fill(bucket);
    const object = lines ? new LineSegments(geometry, material) : new Mesh(geometry, material);
    if (conditional) Object.assign(object, { isConditionalLine: true });
    object.castShadow = shadow && !lines;
    object.receiveShadow = !lines;
    merged.add(object);
  }
  return merged;
}

/** Puts a bucket's runs one after the other. */
function fill({ names, runs, corners, painted, lines }: Bucket) {
  const geometry = new BufferGeometry();
  for (const name of names) {
    const size = name === 'uv' ? 2 : 3;
    const out = new Float32Array(corners * size);
    let to = 0;
    for (const { geometry: from, start, count, matrix, mirrored } of runs) {
      const attribute = from.getAttribute(name) as BufferAttribute;
      const index = from.getIndex();
      const e = matrix.elements;
      // A place moves with the piece; a way, such as where a line goes from its point, only turns.
      const moved = PLACES.has(name) ? 1 : 0;
      for (let i = 0; i < count; i++) {
        // A mirrored piece's faces are wound the other way round.
        const nth = mirrored ? i + [0, 1, -1][i % 3]! : i;
        const at = index ? index.getX(start + nth) : start + nth;
        const [x, y] = [attribute.getX(at), attribute.getY(at)];
        if (size === 2) {
          out[to++] = x;
          out[to++] = y;
          continue;
        }
        const z = attribute.getZ(at);
        let nx = e[0]! * x + e[4]! * y + e[8]! * z + e[12]! * moved;
        let ny = e[1]! * x + e[5]! * y + e[9]! * z + e[13]! * moved;
        let nz = e[2]! * x + e[6]! * y + e[10]! * z + e[14]! * moved;
        if (name === 'normal') {
          const long = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
          nx /= long;
          ny /= long;
          nz /= long;
        }
        out[to++] = nx;
        out[to++] = ny;
        out[to++] = nz;
      }
    }
    geometry.setAttribute(name, new BufferAttribute(out, size));
  }
  if (painted) {
    // Two bytes to each, for a dark colour is a small number: in one byte black would turn grey.
    const colours = new Uint16Array(corners * 4);
    const finishes = new Uint8Array(lines ? 0 : corners * 4);
    let at = 0;
    for (const { geometry: from, start, count, mirrored, merged, ...run } of runs) {
      if (merged) {
        const [colour, finish] = [from.getAttribute('color'), from.getAttribute('finish')];
        for (let i = 0; i < count; i++, at++) {
          const nth = start + (mirrored ? i + [0, 1, -1][i % 3]! : i);
          for (let k = 0; k < 4; k++) {
            colours[at * 4 + k] = colour.array[nth * 4 + k]!;
            if (!lines) finishes[at * 4 + k] = finish.array[nth * 4 + k]!;
          }
        }
        continue;
      }
      const { colour, opacity, finish } = run;
      const colourOf = [colour.r, colour.g, colour.b, opacity].map((value) =>
        Math.round(Math.min(1, value) * 65535),
      );
      const finishOf = finish.map((value) => Math.round(Math.min(1, value) * 255));
      for (const end = at + count; at < end; at++) {
        colours.set(colourOf, at * 4);
        if (!lines) finishes.set(finishOf, at * 4);
      }
    }
    geometry.setAttribute('color', new BufferAttribute(colours, 4, true));
    if (!lines) geometry.setAttribute('finish', new BufferAttribute(finishes, 4, true));
  }
  geometry.computeBoundingSphere();
  return geometry;
}
