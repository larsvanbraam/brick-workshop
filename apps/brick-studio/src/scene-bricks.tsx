import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { useThree } from '@react-three/fiber';
import { LineSegments, Matrix4, Mesh } from 'three';
import type { Group } from 'three';
import { FallbackBatch } from '@brick-workshop/render/fallback-batch';
import {
  createFallbackBrickGeometry,
  fallbackShapeKey,
} from '@brick-workshop/render/fallback-geometry';
import { coloredLDrawModel } from '@brick-workshop/render/ldraw';
import { LDrawBatch } from '@brick-workshop/render/ldraw-batches';
import { colorMaterialProperties, displayHex } from '@brick-workshop/render/ldraw-materials';
import { LDRAW_SCALE, getLDrawModelOffset, worldZ } from '@brick-workshop/render/scene-frame';
import {
  BUILD_AREA,
  COLORS,
  PLATE_HEIGHT,
  footprint,
  getLDrawTransform,
} from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';

export type BuildProgress = { done: number; total: number };

/** Rebuilds that place at least this many bricks run in slices between frames. */
const SLICED_REBUILD = 400;

export function LDrawMesh({
  model,
  color,
  rotation,
  matrix,
}: {
  model: Group;
  color: number;
  rotation: number;
  /** The full LDraw turn, row-major; side-mounted and upside-down pieces need more than `rotation`. */
  matrix?: readonly number[];
}) {
  const key = matrix?.join(' ');
  const turn = useMemo(() => {
    if (!key) return undefined;
    const [a, b, c, d, e, f, g, h, i] = key.split(' ').map(Number);
    return new Matrix4()
      .set(a, b, c, 0, d, e, f, 0, g, h, i, 0, 0, 0, 0, 1)
      .premultiply(new Matrix4().makeScale(...LDRAW_SCALE));
  }, [key]);
  const [instance] = useState(() => coloredLDrawModel(model, color));
  useEffect(
    () => () => {
      instance.traverse((object) => {
        if (object instanceof Mesh || object instanceof LineSegments) {
          for (const material of Array.isArray(object.material)
            ? object.material
            : [object.material])
            material.dispose();
        }
      });
    },
    [instance],
  );
  return turn ? (
    <group matrix={turn} matrixAutoUpdate={false} dispose={null}>
      <primitive object={instance} />
    </group>
  ) : (
    // Turning LDraw upright flips its depth too, which turns its quarter turns the other way.
    <group rotation={[0, (-rotation * Math.PI) / 180, 0]} scale={LDRAW_SCALE} dispose={null}>
      <primitive object={instance} />
    </group>
  );
}

function FallbackGeometry({ brick }: { brick: Brick }) {
  const [geometry] = useState(() => createFallbackBrickGeometry(brick));
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <primitive object={geometry} attach="geometry" />;
}

export const BrickMesh = memo(function BrickMesh({
  brick,
  buildArea = BUILD_AREA,
  opacity = 1,
  overrideColor,
  explode = false,
  model,
  castShadow = true,
}: {
  brick: Brick;
  buildArea?: number;
  opacity?: number;
  overrideColor?: string;
  explode?: boolean;
  model?: Group;
  castShadow?: boolean;
}) {
  const size = footprint(brick);
  const definition = COLORS.find((entry) => entry.id === brick.color)!;
  const material = colorMaterialProperties(definition);
  const color = overrideColor ?? displayHex(definition);
  const actualOpacity = overrideColor ? opacity : opacity * material.opacity;
  const elevation = brick.y * PLATE_HEIGHT + (explode ? brick.y * 0.18 : 0);
  // Side-mounted and upside-down pieces need the full LDraw turn, not just the quarter turns.
  const transform = getLDrawTransform(brick);
  return (
    <group
      position={[
        brick.x + size.width / 2 - buildArea / 2,
        elevation,
        worldZ(brick.z + size.depth / 2, buildArea),
      ]}
      userData={{ brickId: brick.id }}
    >
      {model ? (
        <group position={getLDrawModelOffset(brick)}>
          <LDrawMesh
            key={`${brick.partId}:${brick.color}`}
            model={model}
            color={brick.color}
            rotation={transform.rotation}
            matrix={brick.facing || transform.matrix[4] !== 1 ? transform.matrix : undefined}
          />
        </group>
      ) : (
        <mesh castShadow={castShadow} receiveShadow>
          <FallbackGeometry key={fallbackShapeKey(brick)} brick={brick} />
          <meshStandardMaterial
            {...material}
            color={color}
            transparent={actualOpacity < 1}
            opacity={actualOpacity}
            depthWrite={actualOpacity === 1}
          />
        </mesh>
      )}
    </group>
  );
});

/** Every batchable brick in one batched mesh, updated in place as the build changes. */
export function NativeBatch({
  bricks,
  models,
  buildArea,
  explode,
  batchRef,
  onProgress,
}: {
  bricks: readonly Brick[];
  models: Record<string, Group>;
  buildArea: number;
  explode: boolean;
  onProgress?: (progress: BuildProgress | null) => void;
  /** Exposes the batch to the debug overlay. */
  batchRef?: RefObject<LDrawBatch | null>;
}) {
  // The camera stays above the board, and the cinematic stage has a floor of its own.
  const [batch] = useState(() => new LDrawBatch(undefined, { fadeEdges: true, solidGround: true }));
  useEffect(() => {
    if (!batchRef) return;
    batchRef.current = batch;
    return () => {
      batchRef.current = null;
    };
  }, [batch, batchRef]);
  const invalidate = useThree((state) => state.invalidate);
  const shadows = useThree((state) => state.gl.shadowMap);
  const progress = useRef(onProgress);
  useEffect(() => {
    progress.current = onProgress;
  });
  useLayoutEffect(() => {
    const entries = bricks.map((brick) => ({ brick, model: models[brick.partId] }));
    const finish = () => {
      // The cinematic stage only redraws shadows on request.
      shadows.needsUpdate = true;
      invalidate();
      progress.current?.(null);
    };
    // Edits touch a few bricks and land in the same frame; a whole new build is placed in
    // slices so the page keeps responding, and shows up as it is placed.
    if (batch.changes(entries, buildArea, explode) < SLICED_REBUILD) {
      batch.update(entries, buildArea, explode);
      finish();
      return;
    }
    void batch
      .updateInSlices(entries, buildArea, explode, {
        onProgress: (done, total) => {
          progress.current?.({ done, total });
          invalidate();
        },
      })
      .then((complete) => {
        if (complete) finish();
      });
  }, [batch, bricks, models, buildArea, explode, invalidate, shadows]);
  useEffect(() => () => batch.dispose(), [batch]);
  return <primitive object={batch.object} dispose={null} />;
}

/** Bricks without an LDraw model, batched from procedural shapes a few draw calls at a time. */
export function FallbackBatchView({
  bricks,
  buildArea,
  explode,
}: {
  bricks: readonly Brick[];
  buildArea: number;
  explode: boolean;
}) {
  const [batch] = useState(() => new FallbackBatch());
  const invalidate = useThree((state) => state.invalidate);
  const shadows = useThree((state) => state.gl.shadowMap);
  useLayoutEffect(() => {
    if (!batch.update(bricks, buildArea, explode)) return;
    // The cinematic stage only redraws shadows on request.
    shadows.needsUpdate = true;
    invalidate();
  }, [batch, bricks, buildArea, explode, invalidate, shadows]);
  useEffect(() => () => batch.dispose(), [batch]);
  return <primitive object={batch.object} dispose={null} />;
}
