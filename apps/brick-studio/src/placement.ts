/** Where the piece in hand lands under the pointer: on, against, under or in what it points at. */
import {
  FACINGS,
  INSERT_FRAME_PARTS,
  MAX_HEIGHT,
  footprint,
  getConnectionSites,
  getPart,
  isMatchingInsertFrame,
  seatOnClips,
  seatOnSideStuds,
  translateBricks,
} from '@brick-workshop/engine';
import type { Brick, Facing, Part, Rotation } from '@brick-workshop/engine';
import type { PointerTarget } from './Scene';

/**
 * A door or pane seated in the frame under the pointer, turned as chosen when that fits and
 * otherwise half or a quarter turn round (which picks the hinge end of a door). A casement goes
 * in the half of the frame nearest the pointer, upside down when that is the far end.
 */
function seatInFrame(
  frame: Brick,
  insert: Brick,
  pointer?: { x: number; z: number },
): Brick | null {
  const flips = getPart(insert.partId).flippable ? [false, true] : [false];
  const seats: Brick[] = [];
  for (const turn of [0, 180, 90, 270]) {
    const rotation = ((insert.rotation + turn) % 360) as Rotation;
    for (const upsideDown of flips)
      for (const dx of [0, -0.5, 0.5, -2, 2])
        for (const dz of [0, -0.5, 0.5, -2, 2]) {
          const { upsideDown: _, ...upright } = insert;
          const seated: Brick = {
            ...upright,
            rotation,
            x: frame.x + dx,
            y: frame.y,
            z: frame.z + dz,
            ...(upsideDown ? { upsideDown: true as const } : {}),
          };
          if (isMatchingInsertFrame(seated, frame)) seats.push(seated);
        }
    if (seats.length) break;
  }
  if (!pointer) return seats[0] ?? null;
  const distance = (brick: Brick) => {
    const size = footprint(brick);
    return Math.hypot(brick.x + size.width / 2 - pointer.x, brick.z + size.depth / 2 - pointer.z);
  };
  return seats.sort((first, second) => distance(first) - distance(second))[0] ?? null;
}

/**
 * How a piece of `size` sits around the pointer before any nudge: centered on it and kept on the
 * board, with studs lined up with the brick that was hit. `along` is the axis [ and ] slide it
 * on (its long side, or the side it is set against), and `min`/`max` how far it can slide there
 * before it would leave the board.
 */
function centeredAround(
  target: PointerTarget,
  size: { width: number; depth: number },
  area: number,
) {
  const hit = target.brick;
  const offsetX = hit ? hit.x % 1 : 0;
  const offsetZ = hit ? hit.z % 1 : 0;
  const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);
  const start = (pointer: number, length: number, offset: number) =>
    clamp(Math.round(pointer - length / 2 - offset) + offset, area - length);
  const x = start(target.x, size.width, offsetX);
  const z = start(target.z, size.depth, offsetZ);
  // Against a side the piece's place across that side is fixed, so it slides along it.
  const along =
    target.face === 'x-' || target.face === 'x+'
      ? 'z'
      : target.face === 'z-' || target.face === 'z+'
        ? 'x'
        : size.width >= size.depth
          ? 'x'
          : 'z';
  const [from, length] = along === 'x' ? [x, size.width] : [z, size.depth];
  return { x, z, along, min: -from, max: area - length - from } as const;
}

/** How the piece in hand is turned: spun about the vertical and, tipped over, on its side. */
export interface Pose {
  rotation: Rotation;
  facing?: Facing;
}

/** Upright, then tipped onto its side facing each level direction in turn. */
export const TIPS: readonly (Facing | undefined)[] = [undefined, ...FACINGS];
export const nextTip = (facing: Facing | undefined, direction: 1 | -1) =>
  TIPS[(TIPS.indexOf(facing) + direction + TIPS.length) % TIPS.length];
/** The way a piece's top points when it is mounted on the side of a brick facing out. */
const SIDE_FACES: Partial<Record<PointerTarget['face'], Facing>> = {
  'x-': '-x',
  'x+': '+x',
  'z-': '-z',
  'z+': '+z',
};
/** Plates ↑ and ↓ lift a piece by: the finest height a clip can hold a bar at. */
export const LIFT_STEP = 0.5;

/** The nudge [ or ] leads to from `nudge`, held to what keeps the piece on the board. */
export function nextNudge(
  target: PointerTarget,
  partId: string,
  pose: Pose,
  area: number,
  nudge: number,
  step: number,
) {
  const size = footprint({ id: '', partId, color: 0, x: 0, y: 0, z: 0, ...pose });
  const { min, max } = centeredAround(target, size, area);
  const clamp = (value: number) => Math.min(Math.max(value, min), max);
  return clamp(clamp(nudge) + step);
}

/**
 * Where a piece lands for the face under the pointer: on top of a brick, against one of its
 * sides at the same level, below it, or on the board. Studs line up with the brick that was hit.
 * `nudge` slides it that many studs along its long side (or along the side it is set against),
 * so it can sit anywhere along a wall, not only centered on the pointer, and `lift` raises or
 * lowers it that many plates, such as a bar slid up or down through a clip.
 */
export function placementFor(
  target: PointerTarget,
  partId: string,
  color: number,
  pose: Pose,
  area: number,
  nudge = 0,
  lift = 0,
): Brick | null {
  const upright: Brick = {
    id: 'placement-preview',
    partId,
    color,
    x: 0,
    y: 0,
    z: 0,
    rotation: pose.rotation,
  };
  const hit = target.brick;
  if (hit && INSERT_FRAME_PARTS[partId] === hit.partId) return seatInFrame(hit, upright, target);
  const brick: Brick = pose.facing ? { ...upright, facing: pose.facing } : upright;
  let size = footprint(brick);
  if (!hit && (target.x < 0 || target.z < 0 || target.x > area || target.z > area)) return null;
  const centered = centeredAround(target, size, area);
  const shift = Math.min(Math.max(nudge, centered.min), centered.max);
  let x = centered.x + (centered.along === 'x' ? shift : 0);
  let z = centered.z + (centered.along === 'z' ? shift : 0);
  let y = 0;
  if (hit) {
    const hitSize = footprint(hit);
    y =
      target.face === 'top'
        ? hit.y + hitSize.height
        : target.face === 'bottom'
          ? hit.y - size.height
          : hit.y;
    if (target.face === 'x-') x = hit.x - size.width;
    if (target.face === 'x+') x = hit.x + hitSize.width;
    if (target.face === 'z-') z = hit.z - size.depth;
    if (target.face === 'z+') z = hit.z + hitSize.depth;
    // Tipped and pointed at a wall, it turns to face out from it and seats on its side studs:
    // those on the face pointed at first, else on a side next to it (a recessed face, such as
    // the one behind a side stud, reads as its neighbour).
    const outward = SIDE_FACES[target.face];
    if (pose.facing && outward) {
      const turn = FACINGS.indexOf(outward);
      for (const side of [outward, FACINGS[(turn + 1) % 4], FACINGS[(turn + 3) % 4]]) {
        const seated = seatOnSideStuds({ ...brick, facing: side, x, y, z }, hit);
        if (!seated) continue;
        ({ x, y, z } = seated);
        brick.facing = side;
        size = footprint(brick);
        break;
      }
    }
  }
  y += lift;
  // Pointed at a piece it can clip to, it turns as needed and slides into the clip, or takes
  // the clip onto its bar, staying where it is along the bar so ↑ ↓ [ ] slide it there.
  // Pointing at one of its studs from above still stacks on them.
  const onStud =
    hit &&
    target.face === 'top' &&
    getConnectionSites(hit, 'top').some(
      (site) => Math.abs(site.x - target.x) < 0.5 && Math.abs(site.z - target.z) < 0.5,
    );
  const clipped = hit && !onStud && clipInto({ ...brick, x, y, z }, hit);
  if (clipped) {
    ({ x, y, z } = clipped);
    brick.rotation = clipped.rotation;
    if (clipped.facing) brick.facing = clipped.facing;
    else delete brick.facing;
    size = footprint(brick);
  }
  if (
    y < 0 ||
    y + size.height > MAX_HEIGHT ||
    x < 0 ||
    z < 0 ||
    x + size.width > area ||
    z + size.depth > area
  )
    return null;
  return { ...brick, x, y, z };
}

/** Whether one piece has a clip and the other a bar it could hold. */
function canClip(first: Part, second: Part) {
  return !!(
    (first.clips?.length && second.bars?.length) ||
    (first.bars?.length && second.clips?.length)
  );
}

/**
 * `brick` clipped to `host` in the pose nearest the one it has: as it is, then tipped other
 * ways, then turned, so a bar finds the way a clip runs without the user hunting for it.
 */
export function clipInto(brick: Brick, host: Brick): Brick | null {
  if (!canClip(getPart(brick.partId), getPart(host.partId))) return null;
  const { facing: _, ...upright } = brick;
  const turns = [0, 90, 180, 270].map((turn) => ((brick.rotation + turn) % 360) as Rotation);
  for (const facing of [brick.facing, ...TIPS.filter((tip) => tip !== brick.facing)])
    for (const rotation of turns) {
      const seated = seatOnClips({ ...upright, rotation, ...(facing ? { facing } : {}) }, host);
      if (seated) return seated;
    }
  return null;
}

/** The fields that make one ghost the same as another. */
export const PLACEMENT_KEYS = ['partId', 'color', 'x', 'y', 'z', 'rotation', 'facing'] as const;

/** The piece a pasted group goes by: its lowest upright piece, placed as it would be alone. */
function pasteAnchor(group: readonly Brick[]) {
  const upright = group.filter(
    (brick) => !brick.facing && !brick.tilt && !brick.strung && !brick.yaw,
  );
  return (upright.length ? upright : group).reduce((low, brick) => (brick.y < low.y ? brick : low));
}

/**
 * Where copied pieces land under the pointer: moved together so that their lowest upright piece
 * sits where it would on its own, keeping how they stand to each other.
 */
export function pastePlacement(
  target: PointerTarget,
  group: readonly Brick[],
  area: number,
  lift = 0,
): Brick[] | null {
  if (!group.length) return null;
  const anchor = pasteAnchor(group);
  const spot = placementFor(
    target,
    anchor.partId,
    anchor.color,
    { rotation: anchor.rotation },
    area,
    0,
    lift,
  );
  if (!spot) return null;
  return translateBricks(group, spot.x - anchor.x, spot.y - anchor.y, spot.z - anchor.z);
}
