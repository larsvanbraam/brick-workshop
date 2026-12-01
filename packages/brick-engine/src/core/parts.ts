/** Looking parts up, registering runtime parts, and a placed piece's footprint. */
import { COLORS } from '../color-catalog.ts';
import type { Brick } from './assembly.ts';
import { PARTS } from './catalog.ts';
import { FACINGS } from './part-types.ts';
import type { Part } from './part-types.ts';

export const PARTS_BY_ID = new Map(PARTS.map((part) => [part.id, part]));

export const COLOR_IDS = new Set(COLORS.map((color) => color.id));

export const RUNTIME_PARTS = new Map<string, Part>();

/** Counts registered parts, which can make cached validations stale. */
export let partsVersion = 0;

export function registerPart(part: Part): void {
  if (PARTS_BY_ID.has(part.id)) return;
  if (
    !/^[a-z0-9_-]+$/i.test(part.id) ||
    !part.name.trim() ||
    ![part.width, part.depth, part.height].every((value) => Number.isFinite(value) && value > 0) ||
    ![0, 90, 180, 270].includes(part.ldrawRotation) ||
    // Hinges need measured pivots, so only catalogue parts have them.
    part.hinge !== undefined ||
    !part.connections ||
    ![...part.connections.topStuds, ...part.connections.bottomReceivers].every(
      (site) =>
        Number.isFinite(site.x) &&
        Number.isFinite(site.z) &&
        site.x >= 0 &&
        site.x < part.width &&
        site.z >= 0 &&
        site.z < part.depth,
    ) ||
    (part.sideStuds !== undefined &&
      (!Array.isArray(part.sideStuds) ||
        !part.sideStuds.every(
          (stud) =>
            [stud.x, stud.y, stud.z].every(Number.isFinite) && FACINGS.includes(stud.facing),
        )))
  )
    throw new Error(`Invalid runtime part definition: ${part.id}`);
  RUNTIME_PARTS.set(part.id, part);
  partsVersion += 1;
}

export function isRuntimePart(partId: string): boolean {
  return RUNTIME_PARTS.has(partId);
}

export function getPart(partId: string): Part {
  const part = PARTS_BY_ID.get(partId) ?? RUNTIME_PARTS.get(partId);
  if (!part) throw new Error(`Unknown part: ${partId}`);
  return part;
}

export function footprint(brick: Brick) {
  const part = getPart(brick.partId);
  // A strung part's grid footprint is its first end stud; the rest follows the cord.
  if (brick.strung) return { width: 1, depth: 1, height: part.height };
  const turned = brick.rotation === 90 || brick.rotation === 270;
  const width = turned ? part.depth : part.width;
  const depth = turned ? part.width : part.depth;
  if (!brick.facing) return { width, depth, height: part.height };
  // On its side the depth stands up (2.5 plates a stud) and the height becomes the thickness
  // out from the wall (0.4 studs a plate).
  const thickness = (part.height * 2) / 5;
  const across = brick.facing.endsWith('z');
  return {
    width: across ? width : thickness,
    depth: across ? thickness : width,
    height: depth * 2.5,
  };
}
