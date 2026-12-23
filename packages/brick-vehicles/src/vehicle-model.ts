import { Group, Matrix4 } from 'three';
import type { BufferGeometry } from 'three';
import { coloredLDrawModel } from '@brick-workshop/render/ldraw';
import { mergeModel } from '@brick-workshop/render/merge-model';
import { LDRAW_SCALE } from '@brick-workshop/render/scene-frame';
import { buildMinifig } from '@brick-workshop/walk/minifig';
import type { MinifigOutfit } from '@brick-workshop/walk/minifig';
import { dressed } from './models';
import type { Bogie, Placement, Rider, VehicleModel } from './models';
import { carPoses } from './rail';
import type { CarPose } from './rail';
import type { Shed } from './shed';
import { VEHICLES } from './vehicle';
import type { Vehicle } from './vehicle';

/** A vehicle's model in the scene, with the parts that move. */
export interface VehicleRig {
  /** The body as it left the shop, and as it is now, which is less once pieces have come off. */
  whole: Group;
  body: Group;
  /** What the body is drawn without (see `refit`). */
  shed: Shed | undefined;
  /** In scene space: placed and turned to follow the vehicle each frame. */
  root: Group;
  moving: { steer: Group; spin: Group; model: VehicleModel['moving'][number] }[];
  /** The driver, shown while someone drives, and what they were last dressed in. */
  driver: Driver | null;
  wears?: MinifigOutfit;
  /** Whoever drives it when the player does not. */
  occupant: Driver | null;
  /** A train's cars behind the locomotive, each in the scene's own frame (see `poseVehicle`). */
  trailers: Group[];
  /** The locomotive's two bogies, rear first, each swivelling on its pivot under the body. */
  bogies: Group[];
  /** The lights of a patrol car, left and right. */
  beacons: Group[];
  /** How many pieces the body has, after which the lights are numbered. */
  lights: number;
}

/** How a vehicle that lost a wheel stands, in studs and radians. */
const SAG = { pitch: 0.035, roll: 0.05, clear: 0.12 } as const;

interface Driver {
  body: Group;
  leftLeg: Group;
  rightLeg: Group;
  leftArm: Group;
  rightArm: Group;
  rider: Rider;
}

function place(models: Record<string, Group>, placement: Placement) {
  const object = coloredLDrawModel(models[placement.part], placement.color);
  const [x, y, z] = placement.at;
  const [a, b, c, d, e, f, g, h, i] = placement.turn ?? [1, 0, 0, 0, 1, 0, 0, 0, 1];
  new Matrix4()
    .set(a, b, c, x, d, e, f, y, g, h, i, z, 0, 0, 0, 1)
    .decompose(object.position, object.quaternion, object.scale);
  return object;
}

/** Pieces that keep their places among themselves, drawn as one model. */
function together(pieces: readonly Group['children'][number][]) {
  const whole = new Group();
  whole.add(...pieces);
  return pieces.length ? mergeModel(whole) : whole;
}

/**
 * A bogie's holder about its own pivot, which the caller places and turns on the rails, with its
 * wheelset in a group of its own (kept in `userData.spin`) to turn on the axle.
 */
function buildBogie(models: Record<string, Group>, bogie: Bogie) {
  const pivot = new Group();
  const inner = new Group();
  inner.scale.set(...LDRAW_SCALE);
  inner.rotation.y = Math.PI;
  for (const placement of bogie.parts) inner.add(place(models, placement));
  const spin = new Group();
  spin.position.set(...bogie.wheels.pivot);
  for (const placement of bogie.wheels.parts) spin.add(place(models, placement));
  inner.add(spin);
  pivot.add(inner);
  pivot.userData.spin = spin;
  return pivot;
}

/**
 * Builds a vehicle's model from its loaded LDraw parts. The model is drawn in LDraw's frame inside
 * the root, turned upright (see `LDRAW_SCALE`) and round, so its front faces the scene's -z like
 * the walker's yaw 0.
 */
export function buildVehicle(
  model: VehicleModel,
  models: Record<string, Group>,
  outfit?: MinifigOutfit,
): VehicleRig {
  const ldraw = new Group();
  ldraw.scale.set(...LDRAW_SCALE);
  ldraw.rotation.y = Math.PI;
  const whole = together(model.body.map((placement) => place(models, placement)));
  ldraw.add(whole);
  const beacons = (model.beacons ?? []).map((placement) => {
    const light = new Group();
    light.add(place(models, placement));
    ldraw.add(light);
    return light;
  });
  const moving = model.moving.map((entry) => {
    const steer = new Group();
    steer.position.set(...entry.pivot);
    const spin = new Group();
    steer.add(spin);
    spin.add(together(entry.parts.map((placement) => place(models, placement))));
    ldraw.add(steer);
    return { steer, spin, model: entry };
  });
  const seated = (wears?: MinifigOutfit): Driver => {
    const figure = buildMinifig(models, wears);
    for (const limb of [
      figure.leftLeg,
      figure.rightLeg,
      figure.leftArm,
      figure.rightArm,
      figure.head,
    ])
      limb.add(together([...limb.children]));
    figure.body.position.set(...model.rider.seat);
    figure.body.visible = false;
    ldraw.add(figure.body);
    return { ...figure, rider: model.rider };
  };
  const driver = models['973'] ? seated() : null;
  const occupant = models['973'] && outfit ? seated(outfit) : null;
  const root = new Group();
  root.add(ldraw);
  root.visible = false;
  const bogies = (model.bogies ?? []).map((bogie) => buildBogie(models, bogie));
  for (const pivot of bogies) root.add(pivot);
  const trailers = (model.trailers ?? []).map((trailer) => {
    const car = new Group();
    const inner = new Group();
    inner.scale.set(...LDRAW_SCALE);
    inner.rotation.y = Math.PI;
    for (const placement of trailer.body) inner.add(place(models, placement));
    car.add(inner);
    // Each bogie hangs under the car on its own pivot (see `poseBogies`).
    const pivots = trailer.bogies.map((bogie) => buildBogie(models, bogie));
    for (const pivot of pivots) car.add(pivot);
    car.userData.bogies = pivots;
    car.visible = false;
    return car;
  });
  for (const group of [root, ...trailers])
    group.traverse((object) => {
      object.castShadow = true;
    });
  return {
    root,
    whole,
    body: whole,
    shed: undefined,
    moving,
    driver,
    occupant,
    trailers,
    bogies,
    beacons,
    lights: model.body.length,
  };
}

/** Puts the driver in what the player has on, hands free for the wheel. */
export function dressDriver(
  rig: VehicleRig,
  models: Record<string, Group>,
  outfit?: MinifigOutfit,
) {
  const old = rig.driver;
  if (!old || rig.wears === outfit) return;
  rig.wears = outfit;
  const figure = buildMinifig(models, outfit && { ...outfit, held: undefined });
  figure.body.position.copy(old.body.position);
  figure.body.visible = false;
  figure.body.traverse((object) => {
    object.castShadow = true;
  });
  old.body.parent!.add(figure.body);
  old.body.removeFromParent();
  rig.driver = { ...figure, rider: old.rider };
}

/** Draws a vehicle without the pieces it has lost, or whole again. */
export function refit(rig: VehicleRig, vehicle: Vehicle, models: Record<string, Group>) {
  const { shed } = vehicle;
  const old = rig.body;
  const ldraw = old.parent!;
  rig.shed = shed;
  rig.body = rig.whole;
  if (shed?.pieces.size) {
    const left = dressed(vehicle).body.filter((_, index) => !shed.pieces.has(index));
    rig.body = together(left.map((placement) => place(models, placement)));
    rig.body.traverse((object) => {
      object.castShadow = true;
    });
  }
  ldraw.remove(old);
  if (old !== rig.whole)
    old.traverse((object) => {
      if ('geometry' in object) (object.geometry as BufferGeometry).dispose();
    });
  ldraw.add(rig.body);
  rig.moving.forEach(({ steer }, index) => {
    steer.visible = !shed?.wheels.has(index);
  });
  rig.beacons.forEach((light, index) => {
    light.visible = !shed?.pieces.has(rig.lights + index);
  });
}

/** Pieces of a vehicle by themselves, the right way up about their own middle: a brick, or a wheel. */
export function buildLoose(models: Record<string, Group>, parts: readonly Placement[]) {
  const inner = together(parts.map((placement) => place(models, placement)));
  inner.scale.set(...LDRAW_SCALE);
  inner.rotation.y = Math.PI;
  // The lines along a round piece's silhouette are too fine to miss while it flies.
  for (const line of inner.children.filter((each) => 'isConditionalLine' in each))
    inner.remove(line);
  for (const object of inner.children) {
    object.castShadow = 'isMesh' in object;
    object.raycast = () => {};
  }
  const loose = new Group();
  loose.add(inner);
  return loose;
}

/**
 * Sets a car's bogies on the rails under it: each at its own point of the track, turned to follow
 * it, as the car's body carries on between them.
 */
function poseBogies(pivots: readonly Group[], car: CarPose, wheelTurn: number) {
  const [cos, sin] = [Math.cos(car.yaw), Math.sin(car.yaw)];
  car.bogies.forEach((bogie, index) => {
    const pivot = pivots[index];
    if (!pivot) return;
    const [dx, dz] = [bogie.x - car.x, bogie.z - car.z];
    // The car's own frame: the world turned back by the car's heading.
    pivot.position.set(dx * cos - dz * sin, bogie.y - car.y, dx * sin + dz * cos);
    const turn = bogie.yaw - car.yaw;
    pivot.rotation.set(0, Math.atan2(Math.sin(turn), Math.cos(turn)), 0);
    // The wheelset rolls with the train.
    (pivot.userData.spin as Group | undefined)?.rotation.set(wheelTurn, 0, 0);
  });
}

/**
 * Puts the model where the vehicle is, at `y` (the eased height the view shows), turns its
 * wheels, rotor and propeller, and poses the driver. `time` drives the pedalling.
 */
export function poseVehicle(rig: VehicleRig, vehicle: Vehicle, y: number, showDriver: boolean) {
  const { root } = rig;
  root.visible = vehicle.settled;
  root.position.set(vehicle.x, y, vehicle.z);
  root.rotation.set(vehicle.pitch, vehicle.yaw, vehicle.roll, 'YXZ');
  // A wheel short, it is down on that corner.
  const limp = vehicle.shed?.limp;
  if (limp) {
    // That corner rests on the road, which lifts the one across from it.
    const { length, width } = VEHICLES[vehicle.kind];
    root.position.y += (length * SAG.pitch + width * SAG.roll) / 2 - SAG.clear;
    root.rotation.x -= limp.end * SAG.pitch;
    root.rotation.z -= limp.side * SAG.roll;
  }
  if (vehicle.rail && rig.trailers.length) {
    // The cars behind follow the rails, each at its own heading, level with the locomotive.
    const poses = carPoses(vehicle.rail.path, vehicle.rail.spec, vehicle.rail.train);
    rig.trailers.forEach((car, index) => {
      const pose = poses[index + 1];
      car.visible = vehicle.settled && Boolean(pose);
      if (!pose) return;
      car.position.set(pose.x, pose.y - vehicle.y + y, pose.z);
      car.rotation.set(0, pose.yaw, 0);
      poseBogies(car.userData.bogies as Group[], pose, vehicle.wheelTurn);
    });
    const [front] = poses;
    if (front) poseBogies(rig.bogies, front, vehicle.wheelTurn);
  }
  for (const { steer, spin, model } of rig.moving) {
    // LDraw's y points down, so a positive turn about it turns the front to the right.
    steer.rotation.y = model.steer ? vehicle.steer * model.steer : 0;
    const angle =
      model.spin === 'wheel'
        ? vehicle.wheelTurn * (model.gear ?? 1)
        : model.spin === 'engine'
          ? vehicle.propeller
          : 0;
    spin.rotation.set(
      model.axis === 'x' ? angle : 0,
      model.axis === 'y' ? angle : 0,
      model.axis === 'z' ? angle : 0,
    );
  }
  // A patrol car's lights flash by turns.
  if (vehicle.beacon) {
    const phase = Math.floor(performance.now() / 180) % 2;
    rig.beacons.forEach((light, index) => {
      light.visible =
        !rig.shed?.pieces.has(rig.lights + index) && (!vehicle.siren || index % 2 === phase);
    });
  }
  const others = Boolean(vehicle.occupied && !vehicle.driven);
  if (rig.occupant) {
    rig.occupant.body.visible = others;
    if (others) poseDriver(rig.occupant, vehicle);
  }
  if (!rig.driver) return;
  rig.driver.body.visible = showDriver && !rig.driver.rider.hidden;
  if (showDriver) poseDriver(rig.driver, vehicle);
}

function poseDriver(driver: Driver, vehicle: Vehicle) {
  // A negative turn about x swings a limb forward; LDraw's left arm is at +x.
  const { lean, legs, arms, armsOut = 0, pedal = 0 } = driver.rider;
  // Pedalling: the legs go round with the wheels, half a turn apart.
  const crank = Math.sin(vehicle.wheelTurn * 0.7) * pedal;
  driver.body.rotation.x = lean;
  driver.leftLeg.rotation.x = legs + crank;
  driver.rightLeg.rotation.x = legs - crank;
  driver.leftArm.rotation.set(arms, 0, -armsOut);
  driver.rightArm.rotation.set(arms, 0, armsOut);
}
