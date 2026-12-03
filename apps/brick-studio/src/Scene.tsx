import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import { CameraControls, Html } from '@react-three/drei';
import { Box3, Line, Vector3 } from 'three';
import type { Group } from 'three';
import { canBatchLDrawModel } from '@brick-workshop/render/ldraw-batches';
import type { LDrawBatch } from '@brick-workshop/render/ldraw-batches';
import { getSceneHeight, worldZ } from '@brick-workshop/render/scene-frame';
import { CinematicStage } from '@brick-workshop/render/cinematic';
import { usePowerSaving } from '@brick-workshop/render/power-saving';
import type { CinematicMood } from '@brick-workshop/render/cinematic';
import { WalkMode } from '@brick-workshop/walk/walk-view';
import type { WalkCamera } from '@brick-workshop/walk/walk-view';
import { PLATE_HEIGHT, footprint, getBricksBounds, getBuildArea } from '@brick-workshop/engine';
import type { Assembly, Brick } from '@brick-workshop/engine';
import {
  DebugHelpers,
  DebugOverlay,
  DebugProbe,
  DebugStore,
  useDebugOptions,
} from '@brick-workshop/render/scene-debug';
import { BrickMesh, FallbackBatchView, NativeBatch } from './scene-bricks';
import type { BuildProgress } from './scene-bricks';
import { CameraRig } from './scene-camera';
import type { PointerDevice } from './scene-camera';
import { SceneReady, StillCapture } from './scene-capture';
import { GHOST_LIMIT, NO_POINTER, Outlines, StabilityOverlay } from './scene-overlays';
import type { SceneStability } from './scene-overlays';
import { pointerTarget, targetKey } from './scene-pointer';
import type { PointerTarget } from './scene-pointer';
import { WorkshopStage } from './scene-stage';

export { LDrawMesh } from './scene-bricks';
export type { BuildProgress } from './scene-bricks';
export type { PointerDevice } from './scene-camera';
export { captureScene } from './scene-capture';
export type { SceneStability } from './scene-overlays';
export type { PointerTarget } from './scene-pointer';
export { WorkshopEnvironment } from './scene-stage';

export type SceneMode = 'select' | 'place' | 'erase';

interface SceneProps {
  assembly: Assembly;
  /** The selected pieces, outlined in blue. */
  selectedIds: readonly string[];
  /** A click in select mode: the piece hit (null for empty space), and whether ⇧ or ⌘ was held. */
  onSelect: (id: string | null, additive: boolean) => void;
  mode?: SceneMode;
  /** Pieces outlined in red: the one a click would remove, or those in a placement's way. */
  highlightIds?: readonly string[];
  onHover?: (target: PointerTarget | null) => void;
  onActivate?: (target: PointerTarget, modifiers: { alt: boolean; shift: boolean }) => void;
  /** Two-finger scrolling orbits instead of zooming. */
  trackpad?: boolean;
  /**
   * Whether the camera keys (Space to pan, F to fit) answer. The workshop turns them off while
   * a dialog is open or the minifigure walks, by the same rule as its own shortcuts.
   */
  shortcuts?: boolean;
  onPointerDevice?: (device: PointerDevice) => void;
  /** The pieces a click would place, drawn see-through. */
  ghost: readonly Brick[] | null;
  ghostValid: boolean;
  /** Why the ghost can't go there, shown over it. */
  ghostLabel?: string | null;
  layer: number;
  /** When set, only these pieces show: the building steps so far. */
  shownIds?: ReadonlySet<string> | null;
  /** The current building step's pieces, outlined. */
  stepIds?: readonly string[];
  explode: boolean;
  view: 'perspective' | 'top' | 'front';
  cameraRevision: number;
  models: Record<string, Group>;
  onReady: () => void;
  /** Swaps the workshop for a dark, dramatically lit stage meant for screenshots. */
  cinematic?: {
    mood: CinematicMood;
    turntable: boolean;
    /** A minifigure walks the build, seen through its eyes or over its shoulder. */
    walk?: WalkCamera | null;
    /** The walker is flying. */
    flying?: boolean;
    onFlyingChange?: (flying: boolean) => void;
    /** A controller switched the walk camera. */
    onWalkViewChange?: (view: WalkCamera) => void;
    /** A controller stopped the walk. */
    onWalkExit?: () => void;
    /** Steps, jumps and landings make plastic clicks. */
    sound?: boolean;
  } | null;
  /** Parts still loading: their bricks wait for them instead of showing fallback shapes. */
  pendingParts?: readonly string[];
  /** Hears how far a big rebuild has come, and `null` once the model is complete. */
  onBuildProgress?: (progress: BuildProgress | null) => void;
  /** Draws where the build's weight sits over its floor contact, and joints pulling apart. */
  stability?: SceneStability | null;
}

const noop = () => {};

export const Scene = memo(function Scene(props: SceneProps) {
  const saving = usePowerSaving();
  const cinematic = props.cinematic ?? null;
  const buildArea = getBuildArea(props.assembly);
  const height = useMemo(
    () => getSceneHeight(props.assembly, props.explode),
    [props.assembly, props.explode],
  );
  const eligible = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(props.models).map(([id, model]) => [id, canBatchLDrawModel(model)]),
      ),
    [props.models],
  );
  const pending = useMemo(() => new Set(props.pendingParts ?? []), [props.pendingParts]);
  const displays = useMemo(() => {
    const batched: Brick[] = [];
    const fallback: Brick[] = [];
    const separate: Brick[] = [];
    for (const brick of props.assembly.bricks) {
      if (brick.y >= props.layer) continue;
      if (props.shownIds && !props.shownIds.has(brick.id)) continue;
      if (pending.has(brick.partId)) continue;
      // Bricks without native geometry are batched from fallback shapes; only models the
      // batch can't take are drawn one by one.
      if (eligible[brick.partId]) batched.push(brick);
      else if (!props.models[brick.partId]) fallback.push(brick);
      else separate.push(brick);
    }
    return { batched, fallback, separate };
  }, [props.assembly, props.layer, props.shownIds, props.models, eligible, pending]);
  // A new object whenever anything that casts a shadow changes: the pieces shown, or parts
  // that finished loading. The piece being placed casts none.
  const scenery = useMemo(
    () => ({}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [displays, props.models, props.explode],
  );
  const visible = useMemo(
    () =>
      new Map(
        props.assembly.bricks
          .filter(
            (brick) => brick.y < props.layer && (!props.shownIds || props.shownIds.has(brick.id)),
          )
          .map((brick) => [brick.id, brick]),
      ),
    [props.assembly, props.layer, props.shownIds],
  );
  const visibleBricks = useMemo(() => [...visible.values()], [visible]);
  const selected = useMemo(
    () => props.selectedIds.flatMap((id) => visible.get(id) ?? []),
    [props.selectedIds, visible],
  );
  const highlighted = useMemo(() => {
    const chosen = new Set(props.selectedIds);
    return (props.highlightIds ?? []).flatMap((id) =>
      chosen.has(id) ? [] : (visible.get(id) ?? []),
    );
  }, [props.highlightIds, props.selectedIds, visible]);
  const stepped = useMemo(
    () => (props.stepIds ?? []).flatMap((id) => visible.get(id) ?? []),
    [props.stepIds, visible],
  );
  const ghostTop = useMemo(() => {
    if (!props.ghost?.length) return null;
    const bounds = getBricksBounds(props.ghost);
    return new Vector3(
      (bounds.minX + bounds.maxX) / 2 - buildArea / 2,
      bounds.maxY * PLATE_HEIGHT + 0.3,
      worldZ((bounds.minZ + bounds.maxZ) / 2, buildArea),
    );
  }, [props.ghost, buildArea]);
  const mode = props.mode ?? 'select';
  const bounds = useMemo(() => {
    if (!visible.size) return null;
    const box = new Box3();
    for (const brick of visible.values()) {
      const size = footprint(brick);
      const lift = props.explode ? brick.y * 0.18 : 0;
      box.expandByPoint(
        new Vector3(
          brick.x - buildArea / 2,
          brick.y * PLATE_HEIGHT + lift,
          worldZ(brick.z + size.depth, buildArea),
        ),
      );
      box.expandByPoint(
        new Vector3(
          brick.x + size.width - buildArea / 2,
          (brick.y + size.height) * PLATE_HEIGHT + lift,
          worldZ(brick.z, buildArea),
        ),
      );
    }
    return box;
  }, [visible, buildArea, props.explode]);
  const [debug, setDebug] = useDebugOptions();
  const [debugStore] = useState(() => new DebugStore());
  useEffect(() => () => debugStore.dispose(), [debugStore]);
  const batchRef = useRef<LDrawBatch | null>(null);
  const unbatchedBoxes = useMemo(() => {
    if (!debug.enabled || !debug.unbatched) return [];
    return displays.separate.map((brick) => {
      const size = footprint(brick);
      const lift = props.explode ? brick.y * 0.18 : 0;
      return new Box3(
        new Vector3(
          brick.x - buildArea / 2,
          brick.y * PLATE_HEIGHT + lift,
          worldZ(brick.z + size.depth, buildArea),
        ),
        new Vector3(
          brick.x + size.width - buildArea / 2,
          (brick.y + size.height) * PLATE_HEIGHT + lift,
          worldZ(brick.z, buildArea),
        ),
      );
    });
  }, [debug.enabled, debug.unbatched, displays.separate, buildArea, props.explode]);
  const hoverKey = useRef('');
  const [fullStill, setFullStill] = useState(false);
  const rig = useRef<CameraControls>(null);
  const { onHover } = props;
  function hover(target: PointerTarget | null) {
    const key = targetKey(target);
    if (key === hoverKey.current) return;
    hoverKey.current = key;
    onHover?.(target);
    if (debug.enabled) debugStore.hover(target);
  }
  function resolve(event: ThreeEvent<PointerEvent | MouseEvent>) {
    // Explode spreads bricks apart, so hits no longer map onto build positions.
    if (props.explode) return null;
    const target = pointerTarget(event, visible, buildArea);
    if (target !== undefined) event.stopPropagation();
    return target;
  }
  return (
    <>
      <Canvas
        shadows
        frameloop="demand"
        camera={{ position: [21, 19, 24], fov: 38, near: 0.1, far: 500 }}
        // The drawing buffer is not kept between frames (that costs a copy every frame); a
        // screenshot draws its own frame and reads it at once (StillCapture).
        gl={{ antialias: true }}
        // A device saving power (a low battery, a busy CPU) draws at 1x.
        dpr={saving ? 1 : [1, 2]}
        onPointerMissed={(event) => {
          if (mode === 'select' && event.type === 'click')
            props.onSelect(null, event.shiftKey || event.metaKey || event.ctrlKey);
        }}
        onPointerLeave={() => hover(null)}
        style={{ cursor: mode === 'place' ? 'crosshair' : 'default' }}
        aria-label="Interactive 3D brick model"
      >
        {cinematic ? (
          <CinematicStage
            mood={cinematic.mood}
            bounds={bounds}
            full={fullStill}
            walking={Boolean(cinematic.walk)}
          />
        ) : (
          <WorkshopStage buildArea={buildArea} scenery={scenery} />
        )}
        <group
          onPointerMove={(event) => {
            const target = resolve(event);
            if (target !== undefined) hover(target);
          }}
          onClick={(event) => {
            // A drag orbits the camera; only a still click acts on the build.
            if (event.delta > 5) return;
            const target = resolve(event);
            if (target === undefined) return;
            if (mode === 'select')
              props.onSelect(
                target?.brick?.id ?? null,
                event.shiftKey || event.metaKey || event.ctrlKey,
              );
            else if (target)
              props.onActivate?.(target, {
                alt: event.altKey,
                shift: event.shiftKey,
              });
          }}
          onDoubleClick={(event) => {
            // Double-click recenters the orbit on that spot; while building, clicks place pieces.
            if (mode !== 'select' || event.object instanceof Line) return;
            event.stopPropagation();
            void rig.current?.moveTo(event.point.x, event.point.y, event.point.z, true);
          }}
        >
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} userData={{ ground: true }}>
            <planeGeometry args={[200, 200]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
          <NativeBatch
            bricks={displays.batched}
            models={props.models}
            buildArea={buildArea}
            explode={props.explode}
            batchRef={batchRef}
            onProgress={props.onBuildProgress}
          />
          <FallbackBatchView
            bricks={displays.fallback}
            buildArea={buildArea}
            explode={props.explode}
          />
          {displays.separate.map((brick) => (
            <BrickMesh
              key={brick.id}
              brick={brick}
              buildArea={buildArea}
              explode={props.explode}
              model={props.models[brick.partId]}
            />
          ))}
        </group>
        <Outlines bricks={selected} buildArea={buildArea} explode={props.explode} color="#0a84ff" />
        <Outlines bricks={stepped} buildArea={buildArea} explode={props.explode} color="#e08a00" />
        <Outlines
          bricks={highlighted}
          buildArea={buildArea}
          explode={props.explode}
          color="#b0000f"
          fill="#ffffff"
        />
        {props.stability && !props.explode && !cinematic && (
          <StabilityOverlay stability={props.stability} visible={visible} buildArea={buildArea} />
        )}
        {props.ghost && (
          <group raycast={() => null}>
            {props.ghost.slice(0, GHOST_LIMIT).map((brick) => (
              <BrickMesh
                key={brick.id}
                brick={brick}
                buildArea={buildArea}
                opacity={props.ghostValid ? 0.6 : 0.45}
                overrideColor={props.ghostValid ? undefined : '#ff453a'}
                // Its shadow would redraw the whole build's shadow map on every pointer move.
                castShadow={false}
              />
            ))}
            <Outlines
              bricks={props.ghost}
              buildArea={buildArea}
              explode={false}
              color={props.ghostValid ? '#ffffff' : '#ff453a'}
            />
          </group>
        )}
        {props.ghostLabel && ghostTop && (
          // Without a transform, Html applies only `style`: the label must let the pointer
          // through, or the canvas reads it as the pointer leaving and drops the ghost.
          <Html position={ghostTop} center zIndexRange={[20, 0]} style={NO_POINTER}>
            <div className="ghost-label" role="status">
              {props.ghostLabel}
            </div>
          </Html>
        )}
        <CameraRig
          view={props.view}
          revision={props.cameraRevision}
          height={height}
          buildArea={buildArea}
          bounds={bounds}
          controls={rig}
          trackpad={props.trackpad ?? false}
          shortcuts={props.shortcuts ?? true}
          onDevice={props.onPointerDevice}
          cinematic={cinematic !== null}
          turntable={cinematic?.turntable ?? false}
          walking={Boolean(cinematic?.walk)}
        />
        {cinematic?.walk && (
          <WalkMode
            bricks={visibleBricks}
            buildArea={buildArea}
            view={cinematic.walk}
            flying={cinematic.flying ?? false}
            onFlyingChange={cinematic.onFlyingChange ?? noop}
            onViewChange={cinematic.onWalkViewChange}
            onExit={cinematic.onWalkExit}
            sound={cinematic.sound ?? true}
          />
        )}
        <StillCapture onFull={setFullStill} />
        <SceneReady onReady={props.onReady} />
        {debug.enabled && (
          <>
            <DebugProbe store={debugStore} options={debug} batch={batchRef} />
            <DebugHelpers
              options={debug}
              bounds={bounds}
              unbatched={unbatchedBoxes}
              buildArea={buildArea}
            />
          </>
        )}
      </Canvas>
      {debug.enabled && (
        <DebugOverlay
          store={debugStore}
          options={debug}
          onChange={setDebug}
          counts={{
            visible: visible.size,
            batched: displays.batched.length,
            separate: displays.separate.length,
            fallback: displays.fallback.length,
            total: props.assembly.bricks.length,
          }}
        />
      )}
    </>
  );
});
