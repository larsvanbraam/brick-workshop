import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Box3, Group, PMREMGenerator, Vector3 } from 'three';
import type { Group as ThreeGroup, PerspectiveCamera } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PLATE_HEIGHT, footprint, getBuildArea } from '@brick-workshop/engine';
import { LDrawBatch, LookCache } from '@brick-workshop/render/ldraw-batches';
import type { BookletModel } from '../desk/booklet-models.ts';
import { sound } from '../audio/sfx.ts';

/** How each page's steps land: one after another, each dropping in from a few plates up. */
const LAND = { gap: 0.13, drop: 0.3, plates: 10 };
/** The turntable's speed, in radians a second. */
const SPIN = 0.32;

/**
 * The model on the booklet's page, built as far as the page being read: earlier pages' pieces
 * stand, this page's drop in a step at a time. A small scene of its own, with a studio light, so it
 * costs little next to the desk.
 */
export function BookletBuild({
  model,
  models,
  page,
}: {
  model: BookletModel;
  models: Record<string, ThreeGroup>;
  /** The page being read, from 0; the model is built through it. */
  page: number;
}) {
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  return (
    <Canvas
      className="booklet-build-canvas"
      dpr={[1, 2]}
      camera={{ fov: 30, near: 0.1, far: 400 }}
      gl={{ antialias: true }}
      aria-hidden
    >
      <Studio />
      <Model model={model} models={models} page={page} reduced={reduced} />
    </Canvas>
  );
}

/** Soft light from a room all round, and a key light from above. */
function Studio() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const generator = new PMREMGenerator(gl);
    const environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = environment;
    return () => {
      scene.environment = null;
      environment.dispose();
      generator.dispose();
    };
  }, [gl, scene]);
  return (
    <>
      <hemisphereLight args={['#ffffff', '#b7a98f', 0.9]} />
      <directionalLight position={[12, 24, 16]} intensity={1.6} />
    </>
  );
}

function Model({
  model,
  models,
  page,
  reduced,
}: {
  model: BookletModel;
  models: Record<string, ThreeGroup>;
  page: number;
  reduced: boolean;
}) {
  const area = getBuildArea(model.assembly);
  const [cache] = useMemo(() => [new LookCache()], []);
  const [batch] = useMemo(() => [new LDrawBatch(undefined, { cache, solidGround: true })], [cache]);
  const turntable = useMemo(() => new Group(), []);
  useEffect(() => {
    turntable.add(batch.object);
    return () => {
      turntable.remove(batch.object);
      batch.dispose();
    };
  }, [turntable, batch]);

  // Framed on the finished model, so the camera stays put while it grows.
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const bounds = useMemo(() => {
    const box = new Box3();
    for (const brick of model.assembly.bricks) {
      const { width, depth, height } = footprint(brick);
      box.expandByPoint(
        new Vector3(brick.x - area / 2, brick.y * PLATE_HEIGHT, area / 2 - brick.z),
      );
      box.expandByPoint(
        new Vector3(
          brick.x + width - area / 2,
          (brick.y + height) * PLATE_HEIGHT,
          area / 2 - brick.z - depth,
        ),
      );
    }
    return box;
  }, [model, area]);
  useEffect(() => {
    const center = bounds.getCenter(new Vector3());
    const radius = bounds.getSize(new Vector3()).length() / 2;
    const half = (camera.fov * Math.PI) / 360;
    const across = Math.atan(Math.tan(half) * (size.width / Math.max(size.height, 1)));
    const distance = (radius / Math.sin(Math.min(half, across))) * 0.9;
    const direction = new Vector3(0.9, 0.75, 1).normalize();
    camera.position.copy(center).add(direction.multiplyScalar(distance));
    camera.lookAt(center);
    turntable.position.set(center.x, 0, center.z);
    batch.object.position.set(-center.x, 0, -center.z);
  }, [bounds, camera, size, turntable, batch]);

  // Which steps stand, and when this page's started landing.
  const [first, end] = model.pages[Math.min(page, model.pages.length - 1)] ?? [0, 0];
  const startedAt = useRef<number | null>(null);
  const shownPage = useRef(-1);
  const landed = useRef(0);
  const entries = useMemo(
    () => model.assembly.bricks.map((brick) => ({ brick, model: models[brick.partId] })),
    [model, models],
  );
  const lastKey = useRef('');
  useFrame(({ clock }, delta) => {
    if (!reduced) turntable.rotation.y += delta * SPIN;
    const now = clock.elapsedTime;
    // Turning back a page shows it as it stood; turning forward lands the new page's steps.
    if (shownPage.current !== page) {
      const forward = page > shownPage.current;
      shownPage.current = page;
      startedAt.current = forward && !reduced ? now : null;
      landed.current = 0;
    }
    const since = startedAt.current === null ? Infinity : now - startedAt.current;
    const shown: typeof entries = [];
    let moving = false;
    for (let step = 0; step < end; step++) {
      const order = step - first;
      const age = step < first ? Infinity : since - order * LAND.gap;
      if (age < 0) continue;
      const landing = Math.min(1, age / LAND.drop);
      if (landing < 1) moving = true;
      else if (order >= landed.current && step >= first && since !== Infinity) {
        landed.current = order + 1;
        sound.play('click', { gain: 0.6 });
      }
      const lift = LAND.plates * (1 - landing) ** 3;
      for (const at of model.steps[step]) {
        const entry = entries[at];
        if (!entry.model) continue;
        shown.push(
          lift > 0.01 ? { ...entry, brick: { ...entry.brick, y: entry.brick.y + lift } } : entry,
        );
      }
    }
    // Redrawn while pieces fall, and once when the page changes.
    const key = `${page}:${shown.length}`;
    if (moving || key !== lastKey.current) {
      lastKey.current = key;
      batch.update(shown, area);
    }
  });

  return <primitive object={turntable} dispose={null} />;
}
