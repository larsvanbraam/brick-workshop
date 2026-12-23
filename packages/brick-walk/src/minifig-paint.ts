import {
  BufferAttribute,
  CanvasTexture,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
} from 'three';
import type { BufferGeometry, Object3D } from 'three';

/**
 * Prints on a minifigure: a shirt, sleeves, trousers or a face, drawn on a canvas and wrapped round the
 * part. What is flat (a torso, a leg, an arm) is printed on from four sides, a head all the way round.
 */

export type Side = 'front' | 'right' | 'back' | 'left';
export const SIDES: readonly Side[] = ['front', 'right', 'back', 'left'];

/**
 * Draws one side of a part, as somebody looking at that side sees it, on a sheet a hundred by a hundred:
 * across the part, and from its top to its foot. Right and left are as seen from the front. A head is one
 * sheet of four hundred across, its face about the middle of the first hundred.
 */
export interface Paint {
  /** Tells it from other prints: the same one is drawn once. */
  id: string;
  draw: (context: CanvasRenderingContext2D, side: Side) => void;
}

const known = new Map<string, CanvasTexture>();

function sheet({ id, draw }: Paint, size: number) {
  let texture = known.get(id);
  if (texture) return texture;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [size * SIDES.length, size];
  const context = canvas.getContext('2d')!;
  SIDES.forEach((side, i) => {
    context.save();
    context.beginPath();
    context.rect(i * size, 0, size, size);
    context.clip();
    context.translate(i * size, 0);
    context.scale(size / 100, size / 100);
    draw(context, side);
    context.restore();
  });
  texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  // A head's sheet meets itself at the back.
  texture.wrapS = RepeatWrapping;
  known.set(id, texture);
  return texture;
}

/** Every print's material, and each part's shape with room for it: whoever wears the same has the same. */
const inks = new Map<string, MeshStandardMaterial>();
const cut = new WeakMap<BufferGeometry, Map<string, BufferGeometry>>();

/**
 * Prints on every face of a part. `round` wraps it as round a tin; `from` is the height the print starts at,
 * for a part with something sticking out over it, in its own units.
 */
export function printOn(
  part: Object3D,
  paint: Paint,
  { round = false, from }: { round?: boolean; from?: number } = {},
) {
  if (typeof document === 'undefined') return part;
  part.updateWorldMatrix(true, true);
  const toPart = part.matrixWorld.clone().invert();
  let ink = inks.get(paint.id);
  if (!ink) {
    const map = sheet(paint, round ? 256 : 192);
    inks.set(paint.id, (ink = new MeshStandardMaterial({ map, roughness: 0.35, metalness: 0 })));
  }
  const wearing = `${paint.id}:${round}:${from}`;
  const bare: Mesh[] = [];
  part.traverse((object) => {
    if (object instanceof Mesh) bare.push(object);
  });
  const ready = bare.map((mesh) => cut.get(mesh.geometry)?.get(wearing));
  if (ready.every(Boolean)) {
    bare.forEach((mesh, i) => Object.assign(mesh, { geometry: ready[i], material: ink }));
    return part;
  }
  const meshes: { mesh: Mesh; to: Matrix4; geometry: BufferGeometry }[] = [];
  const low = new Vector3(Infinity, Infinity, Infinity);
  const high = low.clone().negate();
  const at = new Vector3();
  for (const object of bare) {
    const source = object.geometry as BufferGeometry;
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    const to = new Matrix4().multiplyMatrices(toPart, object.matrixWorld);
    const points = geometry.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      at.fromBufferAttribute(points as BufferAttribute, i).applyMatrix4(to);
      low.min(at);
      high.max(at);
    }
    meshes.push({ mesh: object, to, geometry });
  }
  if (from !== undefined) low.y = from;
  const span = high.clone().sub(low);
  const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
  const [ab, ac, out] = [new Vector3(), new Vector3(), new Vector3()];
  for (const { mesh, to, geometry } of meshes) {
    const points = geometry.getAttribute('position') as BufferAttribute;
    const normals = geometry.getAttribute('normal') as BufferAttribute | undefined;
    const uv = new Float32Array(points.count * 2);
    for (let first = 0; first < points.count; first += 3) {
      corners.forEach((corner, i) =>
        corner.fromBufferAttribute(points, first + i).applyMatrix4(to),
      );
      if (normals) {
        out.set(0, 0, 0);
        for (let i = 0; i < 3; i++) out.add(at.fromBufferAttribute(normals, first + i));
        out.transformDirection(to);
      } else
        out.crossVectors(
          ab.subVectors(corners[1], corners[0]),
          ac.subVectors(corners[2], corners[0]),
        );
      const middle = Math.atan2(
        corners[0].x + corners[1].x + corners[2].x,
        -(corners[0].z + corners[1].z + corners[2].z),
      );
      // The front of a figure is -z and its right hand, as seen from there, at +x; y points down.
      const side = Math.abs(out.z) >= Math.abs(out.x) ? (out.z > 0 ? 2 : 0) : out.x > 0 ? 1 : 3;
      corners.forEach((corner, i) => {
        const down = Math.max(0.004, (corner.y - low.y) / span.y);
        let across: number;
        if (round) {
          let turn = Math.atan2(corner.x, -corner.z);
          // On one side of the seam or the other, but not on both.
          if (turn - middle > Math.PI) turn -= Math.PI * 2;
          if (middle - turn > Math.PI) turn += Math.PI * 2;
          across = 0.125 + turn / (Math.PI * 2);
        } else {
          const u =
            side === 0
              ? (corner.x - low.x) / span.x
              : side === 2
                ? (high.x - corner.x) / span.x
                : side === 1
                  ? (corner.z - low.z) / span.z
                  : (high.z - corner.z) / span.z;
          // Off the edge of its own side, or the next one bleeds in.
          across = (side + Math.max(0.012, Math.min(0.988, u))) / SIDES.length;
        }
        uv.set([across, 1 - down], (first + i) * 2);
      });
    }
    geometry.setAttribute('uv', new BufferAttribute(uv, 2));
    geometry.clearGroups();
    geometry.computeBoundingSphere();
    const known = cut.get(mesh.geometry) ?? new Map<string, BufferGeometry>();
    cut.set(mesh.geometry, known.set(wearing, geometry));
    mesh.geometry = geometry;
    mesh.material = ink;
  }
  return part;
}
