import type { Edit } from '../build.ts';
import { withEdits } from '../chunks.ts';
import { brickChunk } from './far-bricks.ts';
import { farBuffers } from './far-mesh.ts';
import type { FarChunk, FarDetail } from './far-mesh.ts';
import { farChunk } from './far.ts';
import { generateChunk } from './generate.ts';
import type { ChunkResult } from './generate.ts';
import { Terrain } from './terrain.ts';
import type { WorldSource } from './terrain.ts';

/** Which chunk of which world to build: in full, or only its look from afar. */
export interface ChunkRequest {
  seed: number;
  cx: number;
  cz: number;
  /** Built only to be seen from afar, in this much detail. */
  far?: FarDetail;
  /** The scene's frame, which far chunks are built in. */
  frame?: number;
  /** The player's edits to the chunk, laid over a far look that draws its pieces. */
  edits?: readonly Edit[];
}

export type ChunkMessage = ChunkResult & {
  kind: 'chunk';
  /** How long building it took, in ms, for the debug window. */
  ms: number;
};
export type FarMessage = FarChunk & { kind: 'far' };

/**
 * Builds chunks of a world off the main thread, one per message. A game's worker file calls this
 * with its world's source. The terrain is kept between messages for the same seed, so columns and
 * tree spots worked out for one chunk serve its neighbours.
 */
export function serveChunks(source: WorldSource) {
  let terrain: Terrain | null = null;

  self.onmessage = (event: MessageEvent<ChunkRequest>) => {
    const { seed, cx, cz, far, frame = 128, edits = [] } = event.data;
    const start = performance.now();
    // A long walk would remember columns without end; past a point the memory starts afresh.
    if (terrain?.seed !== seed || terrain.remembered > 400_000) terrain = new Terrain(seed, source);
    if (far) {
      const look =
        far === 'bricks'
          ? brickChunk(
              withEdits(
                `${cx},${cz}`,
                generateChunk(seed, cx, cz, terrain, Infinity).bricks,
                edits,
              ),
              cx,
              cz,
              frame,
            )
          : farChunk(terrain, cx, cz, frame);
      const message: FarMessage = { ...look, kind: 'far' };
      // The arrays move across rather than being copied.
      self.postMessage(message, { transfer: farBuffers(message) });
      return;
    }
    // A streamed world has no edge, so plants are kept wherever they reach.
    const chunk = generateChunk(seed, cx, cz, terrain, Infinity);
    self.postMessage({
      ...chunk,
      kind: 'chunk',
      ms: performance.now() - start,
    } satisfies ChunkMessage);
  };
}
