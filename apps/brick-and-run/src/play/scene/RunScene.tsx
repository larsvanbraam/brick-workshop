import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import type { Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYER, toScene } from '@brick-workshop/game/frame.ts';
import type { Vehicle } from '@brick-workshop/vehicles/vehicle';
import { brickamiColumn } from '../../world/map/column.ts';
import { CITY_LAYER } from '../../world/map/map.ts';
import { PLATFORM } from '../../world/metro/under.ts';
import { LOST_BRICKS } from '../jobs/jobs.ts';
import type { Spot, Step } from '../jobs/jobs.ts';
import { VENUES } from '../trade/trade.ts';

/** The rings before what the city has to offer; what is for sale has its own two. */
const RINGS: Partial<Record<(typeof VENUES)[number]['kind'], string>> = {
  metro: '#4da3ff',
  shop: '#ff8a2b',
  clothes: '#ff6fc1',
};

/** The far side of a ring and the near one are the same colour, so both can be drawn in one pass. */
const RING = new MeshBasicMaterial({
  transparent: true,
  opacity: 0.5,
  depthWrite: false,
  side: DoubleSide,
  forceSinglePass: true,
});
const LOST_RED = new MeshStandardMaterial({ color: '#e8402a', emissive: '#7a1408' });
/** A lost brick, two studs and all. */
const LOST = mergeGeometries([
  new BoxGeometry(1.6, 0.96, 0.8),
  ...[-0.4, 0.4].map((stud) => new CylinderGeometry(0.24, 0.24, 0.16, 12).translate(stud, 0.56, 0)),
]);

/** Steps the game each frame, and draws where to go and the bricks still lost. */
export function RunScene({
  seed,
  onFrame,
  frame,
  goal,
  vehicles,
  marked,
  found,
  owned,
  bare,
}: {
  seed: number;
  onFrame: (delta: number) => void;
  frame: number;
  goal: Step | null;
  vehicles: readonly Vehicle[];
  /** The vehicle a job is about, by ID. */
  marked: string | null;
  found: ReadonlySet<number>;
  owned: ReadonlySet<string>;
  /** Without its markers, for a cut scene. */
  bare: boolean;
}) {
  const { invalidate, scene, gl } = useThree();
  // For measuring in development: what is in the scene, and what a frame of it costs.
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { brickAndRunScene: { scene, gl } });
  }, [scene, gl]);
  const beacon = useRef<Mesh>(null);
  const arrow = useRef<Mesh>(null);
  // Before the vehicles move, so they go by where the player is now.
  useFrame(({ clock, camera }, delta) => {
    onFrame(Math.min(delta, 0.1));
    const time = clock.elapsedTime;
    if (beacon.current) beacon.current.rotation.y = time;
    const car = marked === null ? undefined : vehicles.find(({ id }) => id === marked);
    if (arrow.current) {
      arrow.current.visible = car?.settled ?? false;
      if (car) {
        // Never smaller than can be made out, however far ahead it is.
        const far = Math.hypot(car.x - camera.position.x, car.z - camera.position.z);
        const size = Math.max(1, far / 26);
        arrow.current.scale.setScalar(size);
        arrow.current.position.set(
          car.x,
          car.y + 5.6 + size * 1.4 + Math.sin(time * 4) * 0.4,
          car.z,
        );
      }
      arrow.current.rotation.y = time * 2;
    }
    const { mesh, spots, turn } = lost;
    turn.makeRotationY(time * 1.4);
    spots.forEach((spot, index) => mesh.setMatrixAt(index, turn.setPosition(spot)));
    mesh.instanceMatrix.needsUpdate = true;
    invalidate();
  }, -1);
  // On the ground, which up the mountain is a long way up.
  const place = (spot: Spot) => {
    const { height } = brickamiColumn(seed, Math.floor(spot.x), Math.floor(spot.z));
    const { x, z } = toScene(spot, frame);
    return [x, height * LAYER, z] as const;
  };
  const markers = useMemo(() => {
    // One draw for all of them.
    const rings = new InstancedMesh(
      new CylinderGeometry(2, 2, 1.4, 20, 1, true),
      RING,
      VENUES.length,
    );
    rings.raycast = () => {};
    VENUES.forEach(({ id, kind, below, ...spot }, index) => {
      const { x, z } = toScene(spot, frame);
      const y = (below ? PLATFORM : CITY_LAYER) * LAYER + 0.7;
      rings.setMatrixAt(index, new Matrix4().makeTranslation(x, y, z));
      rings.setColorAt(index, new Color(RINGS[kind] ?? (owned.has(id) ? '#8fe0c8' : '#ffd83d')));
    });
    return rings;
  }, [frame, owned]);
  useEffect(() => () => void markers.dispose(), [markers]);
  // The game renders each time a chunk arrives; these change only when one is found.
  const lost = useMemo(() => {
    const spots = LOST_BRICKS.filter((_, index) => !found.has(index)).map((spot) => {
      const { x, z } = toScene(spot, frame);
      return new Vector3(x, CITY_LAYER * LAYER + 0.3, z);
    });
    const mesh = new InstancedMesh(LOST, LOST_RED, Math.max(1, spots.length));
    mesh.count = spots.length;
    // They turn on the spot, all over the city.
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    return { mesh, spots, turn: new Matrix4() };
  }, [frame, found]);
  useEffect(() => () => void lost.mesh.dispose(), [lost]);
  return (
    <>
      {goal && !bare && (
        <mesh ref={beacon} position={place(goal)} raycast={() => null}>
          <cylinderGeometry args={[5, 5, 60, 8, 1, true]} />
          <meshBasicMaterial
            color="#ff8a5c"
            transparent
            opacity={0.28}
            depthWrite={false}
            side={2}
            forceSinglePass
          />
        </mesh>
      )}
      {/* Over the car a job is about, and seen through whatever is in between. */}
      <mesh ref={arrow} visible={false} rotation-x={Math.PI} raycast={() => null}>
        <coneGeometry args={[0.9, 1.8, 4]} />
        <meshBasicMaterial color="#ff8a5c" depthTest={false} transparent fog={false} />
      </mesh>
      <primitive object={lost.mesh} dispose={null} />
      <primitive object={markers} visible={!bare} dispose={null} />
    </>
  );
}
