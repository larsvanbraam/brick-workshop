import { Line } from 'three';
import type { Object3D } from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { PLATE_HEIGHT, footprint } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import { worldZ } from '@brick-workshop/render/scene-frame';

/** Where the pointer rests on the board, in stud and plate units. */
export interface PointerTarget {
  face: 'ground' | 'top' | 'bottom' | 'x-' | 'x+' | 'z-' | 'z+';
  brick?: Brick;
  x: number;
  z: number;
}

/** Finds the brick an intersection belongs to: batched instances or a separate brick group. */
function hitBrickId(object: Object3D, instanceId: number | undefined) {
  if (instanceId !== undefined && Array.isArray(object.userData.brickIds))
    return object.userData.brickIds[instanceId] as string | undefined;
  for (let current: Object3D | null = object; current; current = current.parent)
    if (typeof current.userData.brickId === 'string') return current.userData.brickId as string;
  return undefined;
}

/**
 * Turns a hit into the face it lands on, from the brick's footprint rather than the mesh normal,
 * so studs, slopes and LDraw's mirrored transforms all resolve the same way.
 */
export function pointerTarget(
  event: ThreeEvent<PointerEvent | MouseEvent>,
  bricks: ReadonlyMap<string, Brick>,
  buildArea: number,
): PointerTarget | null | undefined {
  if (event.object instanceof Line) return undefined;
  const x = event.point.x + buildArea / 2;
  const z = worldZ(event.point.z, buildArea);
  if (event.object.userData.ground) return { face: 'ground', x, z };
  const id = hitBrickId(event.object, event.batchId ?? event.instanceId);
  const brick = id === undefined ? undefined : bricks.get(id);
  if (!brick) return undefined;
  const size = footprint(brick);
  const plates = event.point.y / PLATE_HEIGHT;
  if (plates >= brick.y + size.height - 0.3) return { face: 'top', brick, x, z };
  if (plates <= brick.y + 0.05) return { face: 'bottom', brick, x, z };
  const sides = [
    ['x-', x - brick.x],
    ['x+', brick.x + size.width - x],
    ['z-', z - brick.z],
    ['z+', brick.z + size.depth - z],
  ] as const;
  const [face] = sides.reduce((nearest, side) => (side[1] < nearest[1] ? side : nearest));
  return { face, brick, x, z };
}

export function targetKey(target: PointerTarget | null) {
  return target
    ? `${target.face}:${target.brick?.id ?? ''}:${Math.floor(target.x * 2)}:${Math.floor(target.z * 2)}`
    : '';
}
