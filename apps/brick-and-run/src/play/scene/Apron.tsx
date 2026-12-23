import { useEffect, useMemo, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import type { Material, Object3D } from 'three';
import { PLATE_HEIGHT } from '@brick-workshop/engine';
import { loadLDrawModels } from '@brick-workshop/render/ldraw';
import { plastic } from '@brick-workshop/render/finishes';
import { mergeModel } from '@brick-workshop/render/merge-model';
import { buildAirliner } from '@brick-workshop/vehicles/airliner-model';
import { VEHICLES } from '@brick-workshop/vehicles/vehicle';
import type { Vehicle } from '@brick-workshop/vehicles/vehicle';
import type { WalkBox, WalkWorld } from '@brick-workshop/walk/walk';
import type { WalkProbe } from '@brick-workshop/walk/walk-view';
import { toScene, toWorld } from '@brick-workshop/game/frame.ts';
import { trailer, tug } from '../../world/builds/hangar.ts';
import { AIRPORT, CITY_LAYER } from '../../world/map/map.ts';
import { CARS, Flight, baggageTrains } from './apron.ts';
import type { Obstacle, Place } from './apron.ts';
import { assembled } from './assembled.ts';

/** The airport's own traffic (see `apron.ts`), drawn in a handful of meshes however many there are. */

const GROUND = CITY_LAYER * 3 * PLATE_HEIGHT;
/** Studs past the tarmac's edge at which it all goes to sleep, and at which the tugs do. */
const AWAKE = 150;
const TUGS = 120;
/** Studs from the player at which a train is solid: nobody else runs into one. */
const SOLID = 40;
const UP = new Vector3(0, 1, 0);

const FIELD = {
  x0: AIRPORT.apron.x0,
  x1: AIRPORT.apron.x1,
  z0: AIRPORT.apron.z0,
  z1: AIRPORT.runways[1]!.z1,
};
const outside = (x: number, z: number, z1: number) =>
  Math.hypot(Math.max(FIELD.x0 - x, 0, x - FIELD.x1), Math.max(FIELD.z0 - z, 0, z - z1));

/** Its merged meshes as instances, without edges: a tug is small, and its lines are most of its cost. */
const instanced = (model: Object3D, count: number) =>
  mergeModel(model)
    .children.filter((child): child is Mesh => child instanceof Mesh)
    .map((mesh) => {
      const many = new InstancedMesh(
        mesh.geometry,
        plastic((mesh.material as Material).transparent),
        count,
      );
      many.frustumCulled = false;
      many.count = 0;
      many.receiveShadow = true;
      many.raycast = () => {};
      return many;
    });

function build(models: Record<string, Group>) {
  const root = new Group();
  const middle = { x: 2, y: 0, z: 3 };
  const kinds = [tug(), trailer(0), trailer(4)].map((design) =>
    instanced(assembled(design.build(), models, middle), 3),
  );
  for (const mesh of kinds.flat()) root.add(mesh);
  const plane = mergeModel(assembled(buildAirliner(1), models, { x: 14, y: 0, z: 16 }));
  plane.visible = false;
  plane.traverse((object) => {
    object.raycast = () => {};
  });
  root.add(plane);
  return { root, kinds, plane };
}

export function Apron({
  frame,
  probe,
  vehicles,
  walk,
}: {
  frame: number;
  probe: { current: WalkProbe | null };
  vehicles: readonly Vehicle[];
  walk: WalkWorld;
}) {
  const [rig, setRig] = useState<ReturnType<typeof build> | null>(null);
  useEffect(() => {
    let cancelled = false;
    const pieces = [tug(), trailer()].flatMap((design) => design.build()).concat(buildAirliner(1));
    loadLDrawModels([...new Set(pieces.map(({ partId }) => partId))])
      .then((models) => {
        if (!cancelled) setRig(build(models));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      walk.removeGroup('apron');
    };
  }, [walk]);
  const life = useMemo(
    () => ({
      trains: baggageTrains(),
      flight: new Flight(),
      things: [] as Obstacle[],
      boxes: Array.from({ length: CARS * 3 }, (): WalkBox => ({
        minX: 0,
        maxX: 0,
        minY: 0,
        maxY: 0,
        minZ: 0,
        maxZ: 0,
      })),
      solid: false,
      place: { x: 0, z: 0, dx: 1, dz: 0 } as Place,
      matrix: new Matrix4(),
      turn: new Quaternion(),
      at: new Vector3(),
      one: new Vector3(1, 1, 1),
    }),
    [],
  );
  /** Everything it should not run into: whoever is about, and what they left in the way. */
  const lookAbout = (x: number, z: number) => {
    const { things } = life;
    let count = 0;
    const note = (tx: number, tz: number, room: number) => {
      const thing = (things[count] ??= { x: 0, z: 0, room: 0 });
      thing.x = tx;
      thing.z = tz;
      thing.room = room;
      count++;
    };
    note(x, z, 4);
    for (const { settled, kind, x: vx, z: vz } of vehicles) {
      const { x: wx, z: wz } = toWorld({ x: vx, z: vz }, frame);
      if (settled && outside(wx, wz, FIELD.z1) < 20)
        note(wx, wz, Math.min(9, VEHICLES[kind].length / 2) + 2.5);
    }
    things.length = count;
  };
  useFrame((_, delta) => {
    const walker = probe.current?.walker;
    if (!rig || !walker) return;
    const { x, z } = toWorld(walker, frame);
    const near = outside(x, z, FIELD.z1) < AWAKE;
    rig.root.visible = near;
    if (!near) {
      if (life.solid) walk.removeGroup('apron');
      life.solid = false;
      return;
    }
    const dt = Math.min(delta, 0.05);
    lookAbout(x, z);
    const { trains, flight, place, matrix, turn, at, one, boxes } = life;
    const working = outside(x, z, AIRPORT.apron.z1) < TUGS;
    let close = false;
    if (working)
      trains.forEach((train, index) => {
        train.step(dt, life.things, trains);
        for (let car = 0; car < CARS; car++) {
          train.car(car, place);
          turn.setFromAxisAngle(UP, Math.atan2(-place.dx, place.dz));
          const { x: sx, z: sz } = toScene(place, frame);
          at.set(sx, GROUND, sz);
          matrix.compose(at, turn, one);
          for (const mesh of rig.kinds[car]!) mesh.setMatrixAt(index, matrix);
          const box = boxes[index * CARS + car]!;
          const [wide, deep] = Math.abs(place.dx) > 0.7 ? [2.9, 2] : [2, 2.9];
          box.minX = at.x - wide;
          box.maxX = at.x + wide;
          box.minZ = at.z - deep;
          box.maxZ = at.z + deep;
          box.minY = GROUND;
          box.maxY = GROUND + (car ? 10 : 11) * PLATE_HEIGHT;
          close ||= Math.hypot(place.x - x, place.z - z) < SOLID;
        }
      });
    for (const kind of rig.kinds)
      for (const mesh of kind) {
        mesh.count = working ? trains.length : 0;
        mesh.instanceMatrix.needsUpdate = working;
      }
    if (close) walk.setBoxes('apron', boxes);
    else if (life.solid) walk.removeGroup('apron');
    life.solid = close;

    flight.step(dt, life.things);
    rig.plane.visible = flight.away <= 0;
    if (!rig.plane.visible) return;
    flight.track.at(flight.distance, place);
    const spot = toScene(place, frame);
    rig.plane.position.set(spot.x, GROUND + flight.height, spot.z);
    // It was drawn nose to -z, the other way from the tugs.
    rig.plane.rotation.set(-flight.pitch, Math.atan2(place.dx, -place.dz), 0, 'YXZ');
  });
  return rig && <primitive object={rig.root} />;
}
