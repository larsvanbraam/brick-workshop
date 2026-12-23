import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  CircleGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  SphereGeometry,
  SpotLight,
  Vector3,
} from 'three';
import type { DayClock, Weather } from '@brick-workshop/game/sky.ts';
import { VEHICLES, forwardOf } from '@brick-workshop/vehicles/vehicle';
import { STAGES } from '@brick-workshop/vehicles/shed';
import type { Vehicle, VehicleKind } from '@brick-workshop/vehicles/vehicle';
import { lampLevel } from '../../world/city/lights.ts';
import { gloom } from '../weather/weather.ts';

/**
 * Headlights, on from dusk, and in rain and mist, for every car with someone in it. They glow and light a patch of road
 * ahead; the player's own is a real beam, which falls on whatever is in front of it.
 */

/** Where the lamps are: how far either side of the middle, and how high, in studs. */
const LAMPS: Partial<Record<VehicleKind, { side: number; height: number }>> = {
  car: { side: 1.5, height: 3.1 },
  racecar: { side: 1.2, height: 1.6 },
  supercar: { side: 2.5, height: 2.1 },
  ambulance: { side: 2.5, height: 1.9 },
  motorcycle: { side: 0, height: 2.7 },
  tractor: { side: 0.5, height: 3.4 },
  metro: { side: 1.5, height: 4.7 },
  speedboat: { side: 0.5, height: 1.9 },
  jetski: { side: 0, height: 1.2 },
};
const BEAM = '#fff0cf';
const UP = new Vector3(0, 1, 0);

export function Headlights({
  vehicles,
  clock,
  weather,
}: {
  vehicles: readonly Vehicle[];
  clock: DayClock;
  weather: { readonly current: Weather };
}) {
  // Kept for as long as the page is open, and never disposed: the loading screen waits for these
  // materials to compile, and would wait in vain for one thrown away by a remount.
  const rig = useMemo(() => {
    const group = new Group();
    const glow = new MeshBasicMaterial({
      color: BEAM,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const lamps = new InstancedMesh(new SphereGeometry(0.42, 10, 6), glow, vehicles.length * 2);
    const disc = new CircleGeometry(1, 24);
    disc.rotateX(-Math.PI / 2);
    const count = disc.getAttribute('position').count;
    const shades = Array.from({ length: count }, (_, i) => (i === 0 ? [1, 1, 1] : [0, 0, 0]));
    disc.setAttribute('color', new Float32BufferAttribute(shades.flat(), 3));
    const patch = glow.clone();
    patch.vertexColors = true;
    patch.polygonOffset = true;
    patch.polygonOffsetFactor = -3;
    const patches = new InstancedMesh(disc, patch, vehicles.length);
    for (const mesh of [lamps, patches]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.raycast = () => {};
      group.add(mesh);
    }
    const beam = new SpotLight(BEAM, 0, 70, 0.5, 0.7, 1.2);
    group.add(beam, beam.target);
    return { group, lamps, patches, glow, patch, beam };
  }, [vehicles.length]);
  const scratch = useMemo(
    () => ({
      matrix: new Matrix4(),
      turn: new Quaternion(),
      at: new Vector3(),
      size: new Vector3(),
    }),
    [],
  );
  /** Frames drawn empty at first, so that rain by day finds the shaders ready. */
  const warming = useRef(30);
  useFrame(() => {
    // Underground they are always on. By day the weather turns them on, and they light less.
    const dusk = lampLevel(clock.time);
    const level = vehicles.some(({ kind, driven }) => driven && kind === 'metro')
      ? 1
      : Math.max(dusk, gloom(weather.current) * 0.8);
    rig.lamps.visible = rig.patches.visible = level > 0 || warming.current-- > 0;
    rig.beam.intensity = 0;
    if (!level) return void (rig.lamps.count = rig.patches.count = 0);
    rig.glow.opacity = level;
    rig.patch.opacity = level * 0.5 * Math.max(dusk, 0.4);
    const { matrix, turn, at, size } = scratch;
    let lamps = 0;
    let patches = 0;
    for (const vehicle of vehicles) {
      const lamp = LAMPS[vehicle.kind];
      if (!lamp || !vehicle.settled || !(vehicle.driven || vehicle.occupied)) continue;
      // With hardly a brick left on it there are no lamps either; the player keeps enough to see by.
      const dark = vehicle.shed?.stage === STAGES.length;
      if (dark && !vehicle.driven) continue;
      const ahead = forwardOf(vehicle.yaw);
      const nose = VEHICLES[vehicle.kind].length / 2;
      for (const side of dark ? [] : lamp.side ? [-lamp.side, lamp.side] : [0]) {
        matrix.makeTranslation(
          vehicle.x + ahead.x * nose + Math.cos(vehicle.yaw) * side,
          vehicle.y + lamp.height,
          vehicle.z + ahead.z * nose - Math.sin(vehicle.yaw) * side,
        );
        rig.lamps.setMatrixAt(lamps++, matrix);
      }
      const reach = nose + 9;
      at.set(vehicle.x + ahead.x * reach, vehicle.y + 0.1, vehicle.z + ahead.z * reach);
      turn.setFromAxisAngle(UP, vehicle.yaw);
      matrix.compose(at, turn, size.set(lamp.side ? 5 : 3, 1, 10));
      rig.patches.setMatrixAt(patches++, matrix);
      if (!vehicle.driven) continue;
      rig.beam.intensity = Math.max(dusk, level * 0.3) * (dark ? 190 : 420);
      rig.beam.position.set(
        vehicle.x + ahead.x * nose,
        vehicle.y + lamp.height + 0.6,
        vehicle.z + ahead.z * nose,
      );
      rig.beam.target.position.set(
        vehicle.x + ahead.x * (nose + 26),
        vehicle.y,
        vehicle.z + ahead.z * (nose + 26),
      );
    }
    rig.lamps.count = lamps;
    rig.patches.count = patches;
    rig.lamps.instanceMatrix.needsUpdate = rig.patches.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={rig.group} />;
}
