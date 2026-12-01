import { Edges, Line as FatLine } from '@react-three/drei';
import { DoubleSide } from 'three';
import { PLATE_HEIGHT, footprint, getBricksBounds } from '@brick-workshop/engine';
import type { Brick, PhysicalAssessment } from '@brick-workshop/engine';
import { worldZ } from '@brick-workshop/render/scene-frame';

/** What the balance overlay draws: each standing group, and the joints pulling apart. */
export interface SceneStability {
  groups: PhysicalAssessment['groundedGroups'];
  overloaded: readonly { lowerId: string; upperId: string }[];
}

function Outline({
  brick,
  buildArea,
  explode,
  color,
  fill,
}: {
  brick: Brick;
  buildArea: number;
  explode: boolean;
  color: string;
  /** Washes the piece out, so the outline reads on every brick color. */
  fill?: string;
}) {
  const size = footprint(brick);
  return (
    <mesh
      raycast={() => null}
      position={[
        brick.x + size.width / 2 - buildArea / 2,
        (brick.y + size.height / 2) * PLATE_HEIGHT + (explode ? brick.y * 0.18 : 0),
        worldZ(brick.z + size.depth / 2, buildArea),
      ]}
    >
      <boxGeometry
        args={[size.width + 0.04, size.height * PLATE_HEIGHT + 0.04, size.depth + 0.04]}
      />
      <meshBasicMaterial transparent color={fill} opacity={fill ? 0.55 : 0} depthWrite={false} />
      <Edges color={color} linewidth={2} />
    </mesh>
  );
}

/** More outlined pieces than this get one box round them all, which stays cheap to draw. */
const OUTLINE_LIMIT = 120;

/** Outlines a set of pieces, or boxes them together when there are many. */
export function Outlines({
  bricks,
  buildArea,
  explode,
  color,
  fill,
}: {
  bricks: readonly Brick[];
  buildArea: number;
  explode: boolean;
  color: string;
  fill?: string;
}) {
  if (!bricks.length) return null;
  if (bricks.length <= OUTLINE_LIMIT)
    return bricks.map((brick) => (
      <Outline
        key={brick.id}
        brick={brick}
        buildArea={buildArea}
        explode={explode}
        color={color}
        fill={fill}
      />
    ));
  const bounds = getBricksBounds(bricks);
  const width = bounds.maxX - bounds.minX;
  const depth = bounds.maxZ - bounds.minZ;
  const height = (bounds.maxY - bounds.minY) * PLATE_HEIGHT;
  const lift = explode ? bounds.maxY * 0.18 : 0;
  return (
    <mesh
      raycast={() => null}
      position={[
        bounds.minX + width / 2 - buildArea / 2,
        bounds.minY * PLATE_HEIGHT + (height + lift) / 2,
        worldZ(bounds.minZ + depth / 2, buildArea),
      ]}
    >
      <boxGeometry args={[width + 0.08, height + lift + 0.08, depth + 0.08]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      <Edges color={color} linewidth={2} />
    </mesh>
  );
}

export const NO_POINTER = { pointerEvents: 'none' } as const;
/**
 * Most see-through pieces drawn for a ghost. A big paste draws its first pieces and the box round
 * all of them, since each ghost piece is a mesh of its own.
 */
export const GHOST_LIMIT = 300;

const STABLE = '#30d158';
const FAILING = '#ff453a';
const BACKING = '#1c1c1e';
const noRaycast = () => null;

type Vec3 = [number, number, number];

/** A line drawn over the bricks, with a dark edge so it reads on any brick or board color. */
function Stroke({ points, color, dashed }: { points: Vec3[]; color: string; dashed?: boolean }) {
  const shared = { points, depthTest: false, raycast: noRaycast } as const;
  const dashes = dashed ? { dashed: true, dashSize: 0.3, gapSize: 0.2 } : {};
  return (
    <>
      <FatLine {...shared} {...dashes} color={BACKING} lineWidth={6} renderOrder={10} />
      <FatLine {...shared} {...dashes} color={color} lineWidth={3} renderOrder={11} />
    </>
  );
}

/**
 * Each standing group's floor contact as an outline on the floor, and its center of mass as a
 * dot with a dashed line dropped to the floor: green while the dot lands inside the outline,
 * red when it falls outside and the group tips. Joints whose studs would pull apart show as a
 * red patch where the two pieces meet. All of it is drawn over the bricks, so a center inside
 * a building still shows.
 */
export function StabilityOverlay({
  stability,
  visible,
  buildArea,
}: {
  stability: SceneStability;
  visible: ReadonlyMap<string, Brick>;
  buildArea: number;
}) {
  const at = (x: number, z: number, y: number): Vec3 => [
    x - buildArea / 2,
    y,
    worldZ(z, buildArea),
  ];
  const floor = 0.02;
  return (
    <group>
      {stability.groups.map((group, index) => {
        const color = group.tips ? FAILING : STABLE;
        const center = group.centerOfMass;
        const height = center.y * PLATE_HEIGHT;
        const outline =
          group.support.length > 2 ? [...group.support, group.support[0]] : group.support;
        return (
          <group key={index}>
            {outline.length > 1 && (
              <Stroke points={outline.map((point) => at(point.x, point.z, floor))} color={color} />
            )}
            <Stroke
              points={[at(center.x, center.z, height), at(center.x, center.z, floor)]}
              color={color}
              dashed
            />
            <mesh position={at(center.x, center.z, height)} renderOrder={12} raycast={noRaycast}>
              <sphereGeometry args={[0.3, 20, 12]} />
              <meshBasicMaterial color={color} depthTest={false} transparent />
            </mesh>
            <mesh position={at(center.x, center.z, height)} renderOrder={11} raycast={noRaycast}>
              <sphereGeometry args={[0.4, 20, 12]} />
              <meshBasicMaterial color={BACKING} depthTest={false} transparent />
            </mesh>
            <mesh
              position={at(center.x, center.z, floor)}
              rotation={[-Math.PI / 2, 0, 0]}
              renderOrder={12}
              raycast={noRaycast}
            >
              <ringGeometry args={[0.25, 0.45, 32]} />
              <meshBasicMaterial color={color} depthTest={false} transparent side={DoubleSide} />
            </mesh>
          </group>
        );
      })}
      {stability.overloaded.map(({ lowerId, upperId }) => {
        const lower = visible.get(lowerId);
        const upper = visible.get(upperId);
        if (!lower || !upper) return null;
        const below = footprint(lower);
        const above = footprint(upper);
        const left = Math.max(lower.x, upper.x);
        const right = Math.min(lower.x + below.width, upper.x + above.width);
        const near = Math.max(lower.z, upper.z);
        const far = Math.min(lower.z + below.depth, upper.z + above.depth);
        if (left >= right || near >= far) return null;
        const y = upper.y * PLATE_HEIGHT;
        const corners = [
          at(left, near, y),
          at(right, near, y),
          at(right, far, y),
          at(left, far, y),
          at(left, near, y),
        ];
        return (
          <group key={`${lowerId}:${upperId}`}>
            <mesh
              position={at((left + right) / 2, (near + far) / 2, y)}
              rotation={[-Math.PI / 2, 0, 0]}
              renderOrder={10}
              raycast={noRaycast}
            >
              <planeGeometry args={[right - left + 0.3, far - near + 0.3]} />
              <meshBasicMaterial
                color={FAILING}
                opacity={0.7}
                depthTest={false}
                transparent
                side={DoubleSide}
              />
            </mesh>
            <Stroke points={corners} color={FAILING} />
          </group>
        );
      })}
    </group>
  );
}
