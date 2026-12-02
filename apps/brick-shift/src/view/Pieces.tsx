import { useEffect, useMemo } from 'react';
import { Group } from 'three';
import type { Group as ThreeGroup } from 'three';
import { LDrawBatch, LookCache } from '@brick-workshop/render/ldraw-batches';
import type { BatchEntry } from '@brick-workshop/render/ldraw-batches';
import { DIRS } from '../core/dirs.ts';
import { frameTurn } from '../core/turns.ts';
import { pieceBrick } from '../chambers/builder.ts';
import type { Piece } from '../chambers/builder.ts';
import { turnQuaternion } from '../game/game.ts';

/** Baked parts shared by every batch in the game. */
export const LOOKS = new LookCache();

/**
 * Pieces drawn with the shared LDraw batching: one batch per stud direction, each in a frame
 * stood on that direction, where its pieces are ordinary studs-up bricks.
 */
export function buildPieceGroup(pieces: readonly Piece[], models: Record<string, ThreeGroup>) {
  const root = new Group();
  const batches: LDrawBatch[] = [];
  for (const dir of DIRS) {
    const mine = pieces.filter((piece) => piece.face === dir);
    if (!mine.length) continue;
    const entries: BatchEntry[] = [];
    mine.forEach((piece, index) => {
      const model = models[piece.partId];
      if (model) entries.push({ brick: pieceBrick(piece, `${dir}:${index}`), model });
    });
    const frame = new Group();
    frame.quaternion.copy(turnQuaternion(frameTurn(dir)));
    const batch = new LDrawBatch(undefined, { cache: LOOKS });
    batch.update(entries, 0);
    frame.add(batch.object);
    root.add(frame);
    batches.push(batch);
  }
  return {
    root,
    dispose() {
      for (const batch of batches) batch.dispose();
    },
  };
}

export function Pieces({
  pieces,
  models,
  position,
}: {
  pieces: readonly Piece[];
  models: Record<string, ThreeGroup>;
  position?: [number, number, number];
}) {
  const built = useMemo(() => buildPieceGroup(pieces, models), [pieces, models]);
  useEffect(() => () => built.dispose(), [built]);
  return <primitive object={built.root} position={position ?? [0, 0, 0]} />;
}
