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
  /** Triangles in scene units for a frame of `frame` studs: positions, normals, linear colours. */
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  /**
   * Per vertex, where it lies on its face and how big the face is, in scene units (u, v, width,
   * height): the shader draws a seam along the face's edges from it.
   */
  edges: Float32Array;
  /** Per vertex, what the shader adds to its face: `STUDDED`, `LAYERED`, both or neither. */
  styles: Float32Array;
}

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

  /** Triangles so far. */
  get triangles() {
    return this.positions.length / 9;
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
    if (c[0] === d[0] && c[1] === d[1] && c[2] === d[2]) order = order.slice(0, 3);
    for (const index of order) {
      const [point, u, v] = corners[index];
      this.positions.push(point[0], point[1], point[2]);
      this.normals.push(nx, ny, nz);
      this.colors.push(tint[0], tint[1], tint[2]);
      this.edges.push(u, v, width, height);
      this.styles.push(style);
    }
  }

  done(key: string, cx: number, cz: number, detail: FarDetail): FarChunk {
    return {
      key,
      cx,
      cz,
      detail,
      positions: new Float32Array(this.positions),
      normals: new Float32Array(this.normals),
      colors: new Float32Array(this.colors),
      edges: new Float32Array(this.edges),
      styles: new Float32Array(this.styles),
    };
  }
}

/** The arrays of a far chunk, to move them across threads rather than copy them. */
export const farBuffers = (chunk: FarChunk) =>
  [chunk.positions, chunk.normals, chunk.colors, chunk.edges, chunk.styles].map(
    (array) => array.buffer as ArrayBuffer,
  );
