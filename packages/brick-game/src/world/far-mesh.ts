import { COLORS } from '@brick-workshop/engine';

/**
 * How much of a chunk a far look draws: `bricks` is every piece of the chunk as a plain solid (a
 * box, or a wedge for a slope), for the ring just past the chunks built in full; `ground` is only
 * the top of the terrain in cells of a few studs, with trees and buildings as blocks, for the ring
 * past that.
 */
export type FarDetail = 'bricks' | 'ground';

/**
 * A chunk seen from far off, as a mesh ready to draw. Built off the main thread; the game draws it
 * in the rings past the chunks it loads in full, so the world reaches further than it is built.
 */
export interface FarChunk {
  key: string;
  cx: number;
  cz: number;
  detail: FarDetail;
  /** The corners of its faces in scene units for a frame of `frame` studs, and the triangles. */
  positions: Float32Array;
  indices: Uint32Array;
  /**
   * The rest of a vertex, packed small: a hundred of these are drawn at a time and one arrives nearly
   * every frame, each sent to the GPU in one go. All come in fours, as the GPU wants them: normals
   * (x, y, z, unused) in signed bytes and linear colours (r, g, b, 1) in shorts.
   */
  normals: Int8Array;
  colors: Uint16Array;
  /**
   * Per vertex, where it lies on its face and how big the face is (u, v, width, height), in
   * `EDGE_STEPS` to a scene unit: the shader draws a seam along the face's edges from it.
   */
  edges: Uint16Array;
  /** Per vertex, what the shader adds to its face: `STUDDED`, `LAYERED`, both or neither, and three to spare. */
  styles: Uint8Array;
}

/** Steps to a scene unit in `edges`: a fraction of a seam's width, up to faces 256 units long. */
export const EDGE_STEPS = 256;

/** A top with studs: the shader draws one on every stud of the face. */
export const STUDDED = 1;
/** A side standing for a stack of bricks: the shader draws a seam at every brick layer. */
export const LAYERED = 2;
/** A face that gets no seam round its edges: the shader leaves it plain. */
export const SEAMLESS = 4;

export type Point = readonly [number, number, number];

const hexOf = new Map(COLORS.map((color) => [color.id, Number.parseInt(color.hex.slice(1), 16)]));
/** An LDraw colour's hex, grey for one not in the list. */
export const colorHex = (id: number, fallback = 0x808080) => hexOf.get(id) ?? fallback;

/** An sRGB channel, 0 to 255, as a linear one, 0 to 1: what vertex colours expect. */
const linear = (channel: number) => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
export const rgb = (hex: number, shade = 1): Point => [
  linear((hex >> 16) & 255) * shade,
  linear((hex >> 8) & 255) * shade,
  linear(hex & 255) * shade,
];

/**
 * Gathers a far chunk's triangles. Every face is given with the way it faces out, and its corners
 * are turned to wind that way, so the mesh can be drawn one-sided whichever way the scene's z runs.
 */
export class FarMesh {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly edges: number[] = [];
  private readonly styles: number[] = [];
  private readonly indices: number[] = [];

  /** Triangles so far. */
  get triangles() {
    return this.indices.length / 3;
  }

  /**
   * A four-cornered face in scene units, corners in order round it, facing `out` (any vector
   * pointing out of the face's side, not necessarily its normal).
   */
  quad(a: Point, b: Point, c: Point, d: Point, out: Point, tint: Point, style = 0) {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = d[0] - a[0];
    const vy = d[1] - a[1];
    const vz = d[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-9) return;
    nx /= length;
    ny /= length;
    nz /= length;
    const width = Math.hypot(ux, uy, uz);
    const height = Math.hypot(vx, vy, vz);
    // Corners with their place on the face: a at (0, 0), b along u, d along v.
    const corners: [Point, number, number][] = [
      [a, 0, 0],
      [b, width, 0],
      [c, width, height],
      [d, 0, height],
    ];
    let order = [0, 1, 2, 0, 2, 3];
    if (nx * out[0] + ny * out[1] + nz * out[2] < 0) {
      order = [0, 2, 1, 0, 3, 2];
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    // Three corners given as four (the last two the same) make one triangle, not one and a sliver.
    if (c[0] === d[0] && c[1] === d[1] && c[2] === d[2]) {
      order = order.slice(0, 3);
      corners.pop();
    }
    const first = this.styles.length / 4;
    for (const index of order) this.indices.push(first + index);
    const steps = (length: number) => Math.min(65535, Math.round(length * EDGE_STEPS));
    for (const [point, u, v] of corners) {
      this.positions.push(point[0], point[1], point[2]);
      this.normals.push(Math.round(nx * 127), Math.round(ny * 127), Math.round(nz * 127), 0);
      for (const channel of tint) this.colors.push(Math.round(Math.min(1, channel) * 65535));
      this.colors.push(65535);
      this.edges.push(steps(u), steps(v), steps(width), steps(height));
      this.styles.push(style, 0, 0, 0);
    }
  }

  done(key: string, cx: number, cz: number, detail: FarDetail): FarChunk {
    return {
      key,
      cx,
      cz,
      detail,
      positions: new Float32Array(this.positions),
      indices: new Uint32Array(this.indices),
      normals: new Int8Array(this.normals),
      colors: new Uint16Array(this.colors),
      edges: new Uint16Array(this.edges),
      styles: new Uint8Array(this.styles),
    };
  }
}

/** The arrays of a far chunk, to move them across threads rather than copy them. */
export const farBuffers = (chunk: FarChunk) =>
  [chunk.positions, chunk.indices, chunk.normals, chunk.colors, chunk.edges, chunk.styles].map(
    (array) => array.buffer as ArrayBuffer,
  );
