import { BufferAttribute, BufferGeometry, Group, LineSegments, Matrix4, Mesh } from 'three';
import type { Material, Object3D } from 'three';
import type { LDrawLoader } from 'three/addons/loaders/LDrawLoader.js';

/**
 * LDraw parts parsed ahead of time. Parsing a part (reading its subfiles and smoothing its
 * normals) is most of what loading a build costs in the browser, so `ldrawBakePlugin` runs three's
 * LDrawLoader once, at build time, and stores what it made: the tree of groups, meshes and edge
 * lines, their geometry, and each one's LDraw colour codes. Decoding rebuilds the same objects and
 * lets the loader's final colour pass turn the codes into its materials, as loading a part does.
 *
 * To keep the file small, each mesh's vertices are stored once with an index (the loader repeats
 * them per triangle), and every coordinate as a 16-bit step between its attribute's least and
 * greatest value: well under a thousandth of a stud on the largest plate. The file is a
 * little-endian u32 with the header's length, the header as JSON, padding to four bytes, then the
 * attributes' data back to back, each starting on four bytes.
 */

/**
 * Edge lines drawn only where their surface turns away, as the loader's own class of the same name:
 * the flag is set in the constructor, so a clone (which is how parts are coloured) keeps it.
 */
class ConditionalLineSegments extends LineSegments {
  readonly isConditionalLine = true;
}

/** An attribute's data: where it starts, in bytes; how many values; item size; and its range. */
type BakedAttribute = [offset: number, count: number, itemSize: number, min: number, step: number];

/** One object in a part's tree. */
interface BakedNode {
  /** Group, mesh, edge lines or conditional edge lines. */
  t: 'g' | 'm' | 'l' | 'c';
  name?: string;
  /** The local matrix, when it isn't the identity. */
  m?: number[];
  userData?: Record<string, unknown>;
  /** Attributes by name, each as 16-bit steps. */
  a?: Record<string, BakedAttribute>;
  /** The index: where it starts in bytes, how many entries, and whether they are 32-bit. */
  i?: [offset: number, count: number, wide: 0 | 1];
  /** Draw groups: [start, count, material index]. */
  g?: [number, number, number][];
  /** LDraw colour code of each material, or the one material's. */
  c?: string | string[];
  children?: BakedNode[];
}

export interface BakedHeader {
  version: 2;
  parts: Record<string, BakedNode>;
}

const VERSION = 2;
const STEPS = 65535;

/** Plain JSON data only: the loader's userData holds strings, numbers and lists. */
function jsonSafe(data: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data))
    if (
      value === null ||
      ['string', 'number', 'boolean'].includes(typeof value) ||
      Array.isArray(value)
    )
      out[key] = value;
  return Object.keys(out).length ? out : undefined;
}

const codeOf = (material: Material) => String(material.userData.code);

/** Packs parsed parts, by part ID, into one buffer. */
export function encodeBakedParts(models: Record<string, Group>): Uint8Array {
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  const push = (view: Uint16Array | Uint32Array) => {
    const offset = bytes;
    const chunk = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
    chunks.push(chunk);
    bytes += Math.ceil(chunk.length / 4) * 4;
    return offset;
  };
  const identity = new Matrix4();
  const encodeGeometry = (geometry: BufferGeometry, node: BakedNode) => {
    if (geometry.index) throw new Error('Baked LDraw geometry is expected to be unindexed.');
    const attributes = Object.entries(geometry.attributes);
    const vertices = geometry.getAttribute('position').count;
    // Quantise each attribute over its own range first, so equal vertices compare equal.
    const quantised = attributes.map(([name, attribute]) => {
      const values = attribute.array as ArrayLike<number>;
      let min = Infinity;
      let max = -Infinity;
      for (let index = 0; index < values.length; index++) {
        min = Math.min(min, values[index]);
        max = Math.max(max, values[index]);
      }
      if (!values.length) min = max = 0;
      const step = max > min ? (max - min) / STEPS : 1;
      const steps = new Uint16Array(values.length);
      for (let index = 0; index < values.length; index++)
        steps[index] = Math.round((values[index] - min) / step);
      return { name, itemSize: attribute.itemSize, min, step, steps };
    });
    // Each distinct vertex once, in the order first met; the index lists every corner.
    const seen = new Map<string, number>();
    const index = new Uint32Array(vertices);
    const unique: number[] = [];
    for (let vertex = 0; vertex < vertices; vertex++) {
      const key = quantised
        .map(({ itemSize, steps }) =>
          steps.subarray(vertex * itemSize, (vertex + 1) * itemSize).join(','),
        )
        .join('|');
      let at = seen.get(key);
      if (at === undefined) {
        at = unique.length;
        seen.set(key, at);
        unique.push(vertex);
      }
      index[vertex] = at;
    }
    node.a = {};
    for (const { name, itemSize, min, step, steps } of quantised) {
      const packed = new Uint16Array(unique.length * itemSize);
      unique.forEach((vertex, at) =>
        packed.set(steps.subarray(vertex * itemSize, (vertex + 1) * itemSize), at * itemSize),
      );
      node.a[name] = [push(packed), packed.length, itemSize, min, step];
    }
    const wide = unique.length > 0xffff;
    node.i = [push(wide ? index : Uint16Array.from(index)), index.length, wide ? 1 : 0];
  };
  const encode = (object: Object3D): BakedNode => {
    const isLine = object instanceof LineSegments;
    const node: BakedNode = {
      t:
        object instanceof Mesh
          ? 'm'
          : isLine
            ? (object as LineSegments & { isConditionalLine?: boolean }).isConditionalLine
              ? 'c'
              : 'l'
            : 'g',
    };
    if (object.name) node.name = object.name;
    object.updateMatrix();
    if (!object.matrix.equals(identity)) node.m = object.matrix.toArray();
    const userData = jsonSafe(object.userData);
    if (userData) node.userData = userData;
    if (object instanceof Mesh || object instanceof LineSegments) {
      const geometry = object.geometry as BufferGeometry;
      encodeGeometry(geometry, node);
      if (geometry.groups.length)
        node.g = geometry.groups.map((group) => [
          group.start,
          group.count,
          group.materialIndex ?? 0,
        ]);
      node.c = Array.isArray(object.material)
        ? object.material.map(codeOf)
        : codeOf(object.material as Material);
    }
    if (object.children.length) node.children = object.children.map(encode);
    return node;
  };
  const header: BakedHeader = { version: VERSION, parts: {} };
  for (const [id, model] of Object.entries(models)) header.parts[id] = encode(model);
  const json = new TextEncoder().encode(JSON.stringify(header));
  const start = Math.ceil((4 + json.length) / 4) * 4;
  const out = new Uint8Array(start + bytes);
  new DataView(out.buffer).setUint32(0, json.length, true);
  out.set(json, 4);
  let at = start;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += Math.ceil(chunk.length / 4) * 4;
  }
  return out;
}

/** Reads the header of a baked buffer: which parts it holds, and where their data starts. */
export function readBakedHeader(buffer: ArrayBuffer): { header: BakedHeader; start: number } {
  const length = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 4, length)),
  ) as BakedHeader;
  if (header.version !== VERSION)
    throw new Error(`Unsupported baked LDraw version ${header.version}.`);
  return { header, start: Math.ceil((4 + length) / 4) * 4 };
}

/**
 * Rebuilds baked parts as the loader would have made them. `loader` must have its colours loaded
 * (`preloadMaterials`) and its conditional line material set; it gives the parts their materials.
 */
export function decodeBakedParts(buffer: ArrayBuffer, loader: LDrawLoader): Record<string, Group> {
  const { header, start } = readBakedHeader(buffer);
  const decode = (node: BakedNode): Object3D => {
    let object: Object3D;
    if (node.t === 'g') object = new Group();
    else {
      const geometry = new BufferGeometry();
      for (const [name, [offset, count, size, min, step]] of Object.entries(node.a ?? {})) {
        const steps = new Uint16Array(buffer, start + offset, count);
        const values = new Float32Array(count);
        for (let index = 0; index < count; index++) values[index] = min + steps[index] * step;
        geometry.setAttribute(name, new BufferAttribute(values, size));
      }
      if (node.i) {
        const [offset, count, wide] = node.i;
        geometry.setIndex(
          new BufferAttribute(
            wide
              ? new Uint32Array(buffer.slice(start + offset, start + offset + count * 4))
              : new Uint16Array(buffer, start + offset, count),
            1,
          ),
        );
      }
      for (const [groupStart, count, index] of node.g ?? [])
        geometry.addGroup(groupStart, count, index);
      // Colour codes stand in for materials until the loader's final pass swaps them.
      const materials = node.c as unknown as Material | Material[];
      if (node.t === 'm') object = new Mesh(geometry, materials);
      else {
        // Edge lines go back to plain pairs of points, as the loader makes them: the batches
        // read them that way.
        const lines = geometry.index ? geometry.toNonIndexed() : geometry;
        object =
          node.t === 'c'
            ? new ConditionalLineSegments(lines, materials)
            : new LineSegments(lines, materials);
      }
    }
    if (node.name) object.name = node.name;
    if (node.m)
      new Matrix4().fromArray(node.m).decompose(object.position, object.quaternion, object.scale);
    if (node.userData) object.userData = { ...node.userData };
    for (const child of node.children ?? []) object.add(decode(child));
    return object;
  };
  const colorLoader = loader as LDrawLoader & {
    materialLibrary: Record<string, Material>;
    applyMaterialsToMesh(
      group: Group,
      code: string,
      hierarchy: Record<string, Material>,
      final: boolean,
    ): void;
  };
  const models: Record<string, Group> = {};
  for (const [id, node] of Object.entries(header.parts)) {
    const group = decode(node) as Group;
    colorLoader.applyMaterialsToMesh(group, '16', colorLoader.materialLibrary, true);
    models[id] = group;
  }
  return models;
}
