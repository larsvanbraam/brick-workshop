import { PLATE_HEIGHT } from '@brick-workshop/engine';
import { CHUNK, chunkKey } from '../chunks.ts';
import { FarMesh, LAYERED, STUDDED, colorHex, rgb } from './far-mesh.ts';
import type { FarChunk, Point } from './far-mesh.ts';
import { cellColor, waterColor } from './palette.ts';
import type { Terrain } from './terrain.ts';

export type { FarChunk, FarDetail } from './far-mesh.ts';

/** Studs per cell of a far chunk: two by two columns make one, a quarter of the work. */
export const FAR_STEP = 2;
const CELLS = CHUNK / FAR_STEP;
/** One brick layer in scene units: three plates. */
const LAYER = 3 * PLATE_HEIGHT;
/** Sides darken a little, so steps read against the tops. */
const SIDE_SHADE = 0.72;
/** Crown greens, a tree taking one by where it stands so a wood is not one flat colour. */
const CROWNS = [0x184632, 0x1d5237, 0x24603a, 0x2c6b3a] as const;
const TRUNK = 0x582a12;

/**
 * A chunk seen from furthest off: no pieces, only the top of its ground in cells of a few studs,
 * a side wherever a cell stands above its neighbour, a crown on a trunk for each tree and a block
 * for each building. The shader puts studs on the tops and a seam at each brick layer of the
 * sides, so it reads as bricks rather than blocks.
 */
export function farChunk(terrain: Terrain, cx: number, cz: number, frame: number): FarChunk {
  const mesh = new FarMesh();
  const half = frame / 2;
  // Build-grid studs to scene units: the scene centres the frame and runs z the other way.
  const sx = (x: number) => x - half;
  const sz = (z: number) => half - z;
  const UP: Point = [0, 1, 0];
  const box = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    y0: number,
    y1: number,
    hex: number,
    sideStyle = 0,
  ) => {
    const top = rgb(hex);
    const side = rgb(hex, SIDE_SHADE);
    const [a, b, c, d] = [sx(x0), sx(x1), sz(z0), sz(z1)];
    mesh.quad([a, y1, c], [a, y1, d], [b, y1, d], [b, y1, c], UP, top);
    mesh.quad([a, y0, d], [b, y0, d], [b, y1, d], [a, y1, d], [0, 0, -1], side, sideStyle);
    mesh.quad([b, y0, c], [a, y0, c], [a, y1, c], [b, y1, c], [0, 0, 1], side, sideStyle);
    mesh.quad([a, y0, c], [a, y0, d], [a, y1, d], [a, y1, c], [-1, 0, 0], side, sideStyle);
    mesh.quad([b, y0, d], [b, y0, c], [b, y1, c], [b, y1, d], [1, 0, 0], side, sideStyle);
  };

  /** A straight strip of a given width between two points, from `y0` to `y1`: a stretch of track. */
  const strip = (
    [ax, az]: readonly [number, number],
    [bx, bz]: readonly [number, number],
    width: number,
    y0: number,
    y1: number,
    hex: number,
  ) => {
    const length = Math.hypot(bx - ax, bz - az) || 1;
    const [px, pz] = [(-(bz - az) / length) * (width / 2), ((bx - ax) / length) * (width / 2)];
    const at = (x: number, z: number, y: number): Point => [sx(x), y, sz(z)];
    const top = rgb(hex);
    const side = rgb(hex, SIDE_SHADE);
    // Grid z runs the other way in the scene.
    const out: Point = [px, 0, -pz];
    const back: Point = [-px, 0, pz];
    mesh.quad(
      at(ax - px, az - pz, y1),
      at(ax + px, az + pz, y1),
      at(bx + px, bz + pz, y1),
      at(bx - px, bz - pz, y1),
      UP,
      top,
    );
    mesh.quad(
      at(ax + px, az + pz, y0),
      at(bx + px, bz + pz, y0),
      at(bx + px, bz + pz, y1),
      at(ax + px, az + pz, y1),
      out,
      side,
    );
    mesh.quad(
      at(bx - px, bz - pz, y0),
      at(ax - px, az - pz, y0),
      at(ax - px, az - pz, y1),
      at(bx - px, bz - pz, y1),
      back,
      side,
    );
  };

  const heights: number[] = [];
  const hexes: number[] = [];
  for (let z = 0; z < CELLS; z++)
    for (let x = 0; x < CELLS; x++) {
      // A cell takes the look most of its columns have, the tallest of them breaking ties, so
      // a lone column of another colour does not speckle the far ground.
      const seen = new Map<number, number>();
      let height = 0;
      for (let dz = 0; dz < FAR_STEP; dz++)
        for (let dx = 0; dx < FAR_STEP; dx++) {
          const wx = cx * CHUNK + x * FAR_STEP + dx;
          const wz = cz * CHUNK + z * FAR_STEP + dz;
          const column = terrain.column(wx, wz);
          const color =
            column.water > column.height
              ? waterColor(terrain.seed, wx, wz, column.water - column.height)
              : cellColor(terrain, wx, wz, 0, column.height - 1);
          seen.set(color, (seen.get(color) ?? 0) + 1);
          // The cell's first column sets its height, as the full chunk's ground meets it there.
          if (dx === 0 && dz === 0) height = Math.max(column.height, column.water);
        }
      let best = -1;
      let most = 0;
      for (const [color, count] of seen)
        if (count > most) {
          most = count;
          best = color;
        }
      heights.push(height);
      hexes.push(colorHex(best));
    }
  const height = (x: number, z: number) =>
    x < 0 || z < 0 || x >= CELLS || z >= CELLS ? 0 : heights[z * CELLS + x];
  for (let z = 0; z < CELLS; z++)
    for (let x = 0; x < CELLS; x++) {
      const top = heights[z * CELLS + x] * LAYER;
      const tint = rgb(hexes[z * CELLS + x]);
      const side = rgb(hexes[z * CELLS + x], SIDE_SHADE);
      const x0 = cx * CHUNK + x * FAR_STEP;
      const z0 = cz * CHUNK + z * FAR_STEP;
      const x1 = x0 + FAR_STEP;
      const z1 = z0 + FAR_STEP;
      mesh.quad(
        [sx(x0), top, sz(z0)],
        [sx(x0), top, sz(z1)],
        [sx(x1), top, sz(z1)],
        [sx(x1), top, sz(z0)],
        UP,
        tint,
        STUDDED,
      );
      // A side wherever the neighbour stands lower: down to its top inside the chunk, and down
      // to the board at the chunk's edge, where the ground next door covers what is not needed.
      const sides: [number, number, number, number, number, number, Point][] = [
        [x + 1, z, x1, z1, x1, z0, [1, 0, 0]],
        [x - 1, z, x0, z0, x0, z1, [-1, 0, 0]],
        [x, z + 1, x0, z1, x1, z1, [0, 0, -1]],
        [x, z - 1, x1, z0, x0, z0, [0, 0, 1]],
      ];
      for (const [nx, nz, ax, az, bx, bz, normal] of sides) {
        const below = height(nx, nz) * LAYER;
        if (below >= top) continue;
        mesh.quad(
          [sx(ax), below, sz(az)],
          [sx(bx), below, sz(bz)],
          [sx(bx), top, sz(bz)],
          [sx(ax), top, sz(az)],
          normal,
          side,
          LAYERED,
        );
      }
    }
  for (const tree of terrain.treesIn(cx * CHUNK, cz * CHUNK, (cx + 1) * CHUNK, (cz + 1) * CHUNK)) {
    const base = tree.base * LAYER;
    box(tree.x, tree.z, tree.x + 1, tree.z + 1, base, base + 6, TRUNK);
    // A crown as three steps narrowing upward, a dome from afar instead of a block.
    const crown = CROWNS[Math.abs(Math.imul(tree.x, 73856093) ^ Math.imul(tree.z, 19349663)) % 4];
    box(tree.x - 4, tree.z - 4, tree.x + 5, tree.z + 5, base + 5, base + 7.5, crown);
    box(tree.x - 3, tree.z - 3, tree.x + 4, tree.z + 4, base + 7.5, base + 9.5, crown);
    box(tree.x - 1, tree.z - 1, tree.x + 2, tree.z + 2, base + 9.5, base + 11, crown);
  }
  // Buildings as plain blocks in their main colour, owned like their pieces by their anchor's chunk.
  for (const structure of terrain.structuresIn(
    cx * CHUNK,
    cz * CHUNK,
    (cx + 1) * CHUNK,
    (cz + 1) * CHUNK,
  )) {
    const { anchor, bounds, color } = structure;
    if (Math.floor(anchor.x / CHUNK) !== cx || Math.floor(anchor.z / CHUNK) !== cz) continue;
    const hex = colorHex(color, 0x888888);
    if (structure.strip) {
      const { points, width } = structure.strip;
      for (let i = 0; i + 1 < points.length; i++)
        strip(
          points[i]!,
          points[i + 1]!,
          width,
          bounds.bottom * PLATE_HEIGHT,
          bounds.top * PLATE_HEIGHT,
          hex,
        );
      continue;
    }
    if (structure.block === false) continue;
    box(
      bounds.x0,
      bounds.z0,
      bounds.x1,
      bounds.z1,
      bounds.bottom * PLATE_HEIGHT,
      bounds.top * PLATE_HEIGHT,
      hex,
      LAYERED,
    );
  }
  return mesh.done(chunkKey(cx, cz), cx, cz, 'ground');
}
