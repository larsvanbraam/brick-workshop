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

/** The corners a run is drawn from, by their number in its own geometry, and in what order. */
interface Corners {
  points: Uint32Array;
  /** Which of the points each corner of each face is; left out for lines, which take them as they come. */
  order: Uint32Array | null;
}

/**
 * Finds the corners that faces have in common. LDraw parts come with every corner of every face apart,
 * three times as many as there are: that much more to send to the graphics card, and to work out on it.
 * Only corners that are the same to the last bit become one, so nothing moves.
 */
function cornersOf(
  { geometry, start, count, mirrored, merged }: Run,
  names: readonly string[],
  lines: boolean,
): Corners {
  // prettier-ignore
  const index = geometry.getIndex();
  // A mirrored piece's faces are wound the other way round.
  const source = Uint32Array.from({ length: count }, (_, i) => {
    const nth = start + (mirrored ? i + [0, 1, -1][i % 3]! : i);
    return index ? index.getX(nth) : nth;
  });
  if (lines) return { points: source, order: null };
  const total = geometry.getAttribute('position').count;
  // Done already, as the parts of a car are before it is put together out of them.
  if (merged && index && count === index.count)
    return { points: Uint32Array.from({ length: total }, (_, i) => i), order: source };
  const attributes = names.map((name) => geometry.getAttribute(name));
  const size = attributes.reduce((sum, { itemSize }) => sum + itemSize, 0);
  const values = new Float32Array(count * size);
  const bits = new Uint32Array(values.buffer);
  let slots = 16;
  while (slots < count * 2) slots *= 2;
  /** One more than the number of the point that a slot holds, or nothing. */
  const table = new Uint32Array(slots);
  const points = new Uint32Array(count);
  const order = new Uint32Array(count);
  let found = 0;
  for (let i = 0; i < count; i++) {
    // Written where the next new point goes, and left there if it turns out to be one.
    let at = found * size;
    for (const attribute of attributes)
      for (let k = 0; k < attribute.itemSize; k++)
        // Nothing and less than nothing are the same place.
        values[at++] = attribute.getComponent(source[i]!, k) + 0;
    let hash = 2166136261;
    for (let k = found * size; k < at; k++) hash = Math.imul(hash ^ bits[k]!, 16777619);
    let slot = (hash ^ (hash >>> 15)) & (slots - 1);
    for (;;) {
      const point = table[slot]! - 1;
      if (point < 0) {
        table[slot] = found + 1;
        points[found] = source[i]!;
        order[i] = found++;
        break;
      }
      let same = true;
      for (let k = 0; same && k < size; k++)
        same = bits[point * size + k] === bits[found * size + k];
      if (same) {
        order[i] = point;
        break;
      }
      slot = (slot + 1) & (slots - 1);
    }
  }
  return { points: points.slice(0, found), order };
}

/** Puts a bucket's runs one after the other. */
function fill({ names, runs, painted, lines }: Bucket) {
  const geometry = new BufferGeometry();
  const each = runs.map((run) => ({ run, ...cornersOf(run, names, lines) }));
  const total = each.reduce((sum, { points }) => sum + points.length, 0);
  for (const name of names) {
    const size = name === 'uv' ? 2 : 3;
    const out = new Float32Array(total * size);
    let to = 0;
    for (const { run, points } of each) {
      const attribute = run.geometry.getAttribute(name) as BufferAttribute;
      const e = run.matrix.elements;
      // A place moves with the piece; a way, such as where a line goes from its point, only turns.
      const moved = PLACES.has(name) ? 1 : 0;
      for (const at of points) {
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
  if (!lines) {
    const drawn = each.reduce((sum, { order }) => sum + order!.length, 0);
    const index = total > 65535 ? new Uint32Array(drawn) : new Uint16Array(drawn);
    let [to, first] = [0, 0];
    for (const { points, order } of each) {
      for (const point of order!) index[to++] = first + point;
      first += points.length;
    }
    geometry.setIndex(new BufferAttribute(index, 1));
  }
  if (painted) {
    // Two bytes to each, for a dark colour is a small number: in one byte black would turn grey.
    const colours = new Uint16Array(total * 4);
    const finishes = new Uint8Array(lines ? 0 : total * 4);
    let at = 0;
    for (const { run, points } of each) {
      if (run.merged) {
        const colour = run.geometry.getAttribute('color');
        const finish = run.geometry.getAttribute('finish');
        for (const point of points) {
          for (let k = 0; k < 4; k++) {
            colours[at * 4 + k] = colour.array[point * 4 + k]!;
            if (!lines) finishes[at * 4 + k] = finish.array[point * 4 + k]!;
          }
          at++;
        }
        continue;
      }
      const { colour, opacity, finish } = run;
      const colourOf = [colour.r, colour.g, colour.b, opacity].map((value) =>
        Math.round(Math.min(1, value) * 65535),
      );
      const finishOf = finish.map((value) => Math.round(Math.min(1, value) * 255));
      for (const end = at + points.length; at < end; at++) {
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
