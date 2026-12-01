/** Doors, panes and infills that sit inside frames and arches. */
import { MEASURED_INSERT_FRAMES } from '../measured-parts.ts';
import type { Brick } from './assembly.ts';
import { getConnectionSites } from './connections.ts';
import { getLDrawTransform, getWorldBounds } from './geometry.ts';
import { EPSILON } from './math.ts';
import { footprint, getPart } from './parts.ts';

export const INSERT_FRAME_PARTS: Readonly<Record<string, string>> = Object.freeze({
  '60601': '60592',
  '60602': '60593',
  '86210': '60594',
  '60607': '60594',
  '2529': '60594',
  '60608': '60594',
  '57895': '57894',
  '2494': '2493b',
  '3193a': '3579',
  '3192a': '3579',
  '60616a': '60596',
  '60623': '60596',
  ...MEASURED_INSERT_FRAMES,
});

/**
 * Pieces that fill an arch's opening, and the arch each fits. The infill stands on the studs
 * below and goes in first; the arch then comes down over it.
 */
export const ARCH_INFILL_PARTS: Readonly<Record<string, string>> = Object.freeze({
  '20309': '15254',
  // Rounded-top windows and their panes under a 1 x 4 arch.
  '30044': '3659',
  '30045': '3659',
  '30046': '3659',
});

/**
 * Infills whose rounded head rises into the arch's curve from below: they stand lower than the
 * arch and stop within its height, where the others stand level with it.
 */
const ARCH_NESTING_PARTS: ReadonlySet<string> = new Set(['30044', '30045', '30046']);

/**
 * Whether `infill` fills the opening of `arch`, centred between its legs: level with it, or for
 * a rounded-top window, rising into its curve from below.
 */
export function isArchInfill(infill: Brick, arch: Brick): boolean {
  if (
    ARCH_INFILL_PARTS[infill.partId] !== arch.partId ||
    infill.rotation % 180 !== arch.rotation % 180 ||
    infill.facing ||
    arch.facing
  )
    return false;
  const top = infill.y + getPart(infill.partId).height;
  const fits = ARCH_NESTING_PARTS.has(infill.partId)
    ? infill.y < arch.y && top > arch.y && top <= arch.y + getPart(arch.partId).height
    : infill.y === arch.y;
  if (!fits) return false;
  const along = footprint(arch).width > footprint(arch).depth;
  return along
    ? infill.x === arch.x + 1 && infill.z === arch.z
    : infill.z === arch.z + 1 && infill.x === arch.x;
}

export function isMatchingInsertFrame(insert: Brick, frame: Brick): boolean {
  const framePartId = INSERT_FRAME_PARTS[insert.partId];
  if (
    !framePartId ||
    frame.partId !== framePartId ||
    frame.y !== insert.y ||
    insert.facing ||
    frame.facing ||
    frame.upsideDown
  )
    return false;

  const frameSize = footprint(frame);
  const insertSize = footprint(insert);
  const { hangs } = getPart(insert.partId);
  if (hangs === 'hinge-stud') {
    // Doors hung on their own hinge stud, which stands at one end of the frame's opening.
    // Either end and either face: the leaf spans the opening from a hinge on its centre line.
    const [hinge] = getConnectionSites(insert, 'top');
    return frameSize.width > frameSize.depth
      ? insert.x === frame.x &&
          insertSize.width === frameSize.width &&
          hinge.z === frame.z + 0.5 &&
          (hinge.x === frame.x + 0.5 || hinge.x === frame.x + frameSize.width - 0.5)
      : insert.z === frame.z &&
          insertSize.depth === frameSize.depth &&
          hinge.x === frame.x + 0.5 &&
          (hinge.z === frame.z + 0.5 || hinge.z === frame.z + frameSize.depth - 0.5);
  }
  if (hangs === 'hinge-pins') {
    // Doors hung on the frame's hinge pins: native origin at frame-local (±32, 5), turned to
    // match. Either hinge hole: the door turned like the frame, or half a turn round for the other end.
    const hingeX = { 0: -32, 180: 32 }[(insert.rotation - frame.rotation + 360) % 360];
    if (hingeX === undefined) return false;
    const door = getLDrawTransform(insert);
    const pins = getLDrawTransform(frame);
    const cosine = Math.round(Math.cos((pins.rotation * Math.PI) / 180));
    const sine = Math.round(Math.sin((pins.rotation * Math.PI) / 180));
    return (
      door.x === pins.x + cosine * hingeX + sine * 5 &&
      door.z === pins.z - sine * hingeX + cosine * 5
    );
  }
  if (hangs === 'corner-pins') {
    // Panes hung by their corner pins in the pockets at either end of a frame's opening.
    // Turned like the frame, the pane hangs at the frame-local -x end; upside down it hangs at
    // the +x end with its pin at the bottom. Turned round, it would face into the building.
    if (insert.rotation !== frame.rotation) return false;
    const pin = insert.upsideDown ? [33, 68] : [-33, 4];
    const pane = getLDrawTransform(insert);
    const pockets = getLDrawTransform(frame);
    const cosine = Math.round(Math.cos((pockets.rotation * Math.PI) / 180));
    const sine = Math.round(Math.sin((pockets.rotation * Math.PI) / 180));
    return (
      pane.x === pockets.x + cosine * pin[0] + sine * 3.5 &&
      pane.y === pockets.y + pin[1] &&
      pane.z === pockets.z - sine * pin[0] + cosine * 3.5
    );
  }
  // Glass fills its frame's own cells, turned the same way.
  return frame.rotation === insert.rotation && frame.x === insert.x && frame.z === insert.z;
}

export function isSupportedInsert(brick: Brick, bricks: readonly Brick[]): boolean {
  // Only insert parts can sit in a frame, so other pieces skip the scan; that keeps validating
  // large builds linear.
  return (
    brick.partId in INSERT_FRAME_PARTS &&
    bricks.some((frame) => isMatchingInsertFrame(brick, frame))
  );
}

export function hasEnvelopeContact(upper: Brick, lower: Brick): boolean {
  if (upper.yaw || lower.yaw) {
    // A turned piece touches whatever lies under any part of the box round its turned body.
    const [a, b] = [getWorldBounds(upper), getWorldBounds(lower)];
    return (
      b.maxY === a.minY &&
      a.minX < b.maxX - EPSILON &&
      b.minX < a.maxX - EPSILON &&
      a.minZ < b.maxZ - EPSILON &&
      b.minZ < a.maxZ - EPSILON
    );
  }
  const upperSize = footprint(upper);
  const lowerSize = footprint(lower);
  return (
    lower.y + lowerSize.height === upper.y &&
    upper.x < lower.x + lowerSize.width &&
    lower.x < upper.x + upperSize.width &&
    upper.z < lower.z + lowerSize.depth &&
    lower.z < upper.z + upperSize.depth
  );
}
