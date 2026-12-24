import { useEffect, useMemo, useRef, useState } from 'react';
import { atRest } from '@brick-workshop/render/at-rest';
import { Courier } from '@brick-workshop/render/courier';
import { EdgeLod } from '@brick-workshop/render/edge-lod';
import { isPart } from '@brick-workshop/render/part-mesh';
import { useFrame, useThree } from '@react-three/fiber';
import { LineSegments, Mesh, PerspectiveCamera, Vector3 } from 'three';
import type { Group, Scene } from 'three';
import { loadLDrawModels } from '@brick-workshop/render/ldraw';
import { MINIFIG_PARTS } from '@brick-workshop/render/minifig-parts';
import { paceOf } from '@brick-workshop/walk/frame-rate';
import { MINIFIG, followDistance } from '@brick-workshop/walk/walk';
import type { WalkWorld } from '@brick-workshop/walk/walk';
import { LOOK_RATE, readGamepads } from '@brick-workshop/walk/walk-gamepad';
import type { MinifigOutfit } from '@brick-workshop/walk/minifig';
import type { WalkCamera, WalkProbe } from '@brick-workshop/walk/walk-view';
import { DriveSounds } from './drive-sounds';
import { Smoke } from './smoke';
import { Tyres } from './tyres';
import { Wake } from './wake';
import { tyreSlip } from './drive-sound-model';
import { MODELS, dressed, modelParts } from './models';
import { buildVehicle, dressDriver, poseVehicle, refit } from './vehicle-model';
import type { VehicleRig } from './vehicle-model';
import {
  IDLE,
  VEHICLES,
  distanceTo,
  exitPlace,
  isAtRest,
  isAircraft,
  isBoat,
  forwardOf,
  parkedBoxes,
  settleVehicle,
  specOf,
  stepVehicle,
} from './vehicle';
import type { DriveInput, Vehicle, VehicleKind } from './vehicle';

/** How close the walker must be to a vehicle's side to get in, in studs. */
export const REACH = 2.5;

const KEYS = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  /** Climbs in an aircraft; the handbrake on wheels. */
  up: ['Space'],
  down: ['ShiftLeft', 'ShiftRight', 'KeyC'],
  horn: ['KeyH'],
};
const DRIVING = new Set(Object.values(KEYS).flat());
const ENTER = 'KeyE';
/** The standard gamepad's X button (square on a PlayStation pad): gets in and out. */
const PAD_X = 2;

/** Vehicles that drive themselves are solid within this many studs of the walker. */
const PILOT_SOLID = 40;

/**
 * What speed does to the picture: how much wider it gets, in degrees, how much further back the camera
 * hangs, of its own distance, and from what share of a car's top speed.
 */
const RUSH = { wider: 13, further: 0.2, from: 0.45, top: 34 } as const;
const calm = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

const LOOK_SPEED = 0.0022;
/** After this long without looking round, the camera swings back behind the vehicle. */
const LOOK_RETURN = 1.4;

/** How boats bob: how high and how far over, and how near the camera, all in studs or radians. */
const BOB = { height: 0.07, tilt: 0.014, seen: 140 } as const;

/** Keys typed into a field are text, not driving. */
function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/** The vehicle within reach of the walker, nearest first, or null. */
export function vehicleInReach(
  vehicles: readonly Vehicle[],
  walker: { x: number; y: number; z: number },
) {
  let best: Vehicle | null = null;
  let bestDistance = REACH;
  for (const vehicle of vehicles) {
    if (!vehicle.settled || vehicle.driven) continue;
    const spec = VEHICLES[vehicle.kind];
    // A train's rails stand on a bed a layer or more above the ground the walker comes along.
    const below = spec.handling === 'rail' ? 3.5 : 2;
    if (walker.y < vehicle.y - below || walker.y > vehicle.y + spec.height + 1) continue;
    const distance = distanceTo(vehicle, walker.x, walker.z);
    if (distance < bestDistance) {
      best = vehicle;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * The island's vehicles: drawn where they stand, solid to walk into while parked, and driven by the
 * minifigure. E (or a controller's X) gets in when the walker is beside one and out again. On
 * wheels W and S drive and brake, A and D steer and Space is the handbrake; a helicopter climbs
 * with Space and sinks with Shift, and an airplane pulls up and dives with them. H sounds the
 * horn. While driving the vehicle takes the camera over from walking, following behind it (or
 * from the driver's seat in first person), and keeps the walker with it.
 */
export function Vehicles({
  vehicles,
  world,
  probe,
  driving,
  onDrive,
  onNear,
  view,
  onViewChange,
  active,
  paused = !active,
  sound = true,
  light = () => 1,
  wears,
}: {
  /** The vehicles, which this moves; the caller keeps them, for saving where they are. */
  vehicles: readonly Vehicle[];
  world: WalkWorld;
  /** The walker, which drives along with its vehicle and gets out beside it. */
  probe: { current: WalkProbe | null };
  /** The vehicle being driven, by ID. */
  driving: string | null;
  /** Getting in (an ID) or out (null); `flying` asks the walker to fly, out of an aircraft. */
  onDrive: (id: string | null, flying?: boolean) => void;
  /** The vehicle the walker could get in now, whenever that changes. */
  onNear: (kind: VehicleKind | null) => void;
  view: WalkCamera;
  onViewChange?: (view: WalkCamera) => void;
  /** Off while a menu is open: no getting in or out, and the vehicle coasts. */
  active: boolean;
  /** Whether those that drive themselves stand still; while `active` is off, when left out. */
  paused?: boolean;
  sound?: boolean;
  /** How bright unlit things are, 0 to 1: smoke does not glow in the dark. */
  light?: () => number;
  /** What the player has on; the classic red and blue, when left out. */
  wears?: MinifigOutfit;
}) {
  const { camera, gl, scene, invalidate } = useThree();
  const [models, setModels] = useState<Record<string, Group> | null>(null);
  useEffect(() => {
    let cancelled = false;
    const parts = new Set<string>(MINIFIG_PARTS);
    for (const model of Object.values(MODELS))
      for (const part of modelParts(model)) parts.add(part);
    loadLDrawModels([...parts])
      .then((loaded) => {
        if (!cancelled) setModels(loaded);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  // Rigs are kept by paint, so a car sprayed another colour gets a new one and the rest stay.
  const [garage] = useState(() => new Map<string, VehicleRig>());
  const [coat, setCoat] = useState(() => coatOf(vehicles));
  const rigs = useMemo(() => {
    void coat; // The vehicles change in place; their paint says when.
    const built = new Map<string, VehicleRig>();
    if (models)
      for (const vehicle of vehicles) {
        const key = `${vehicle.id}:${vehicle.kind}:${vehicle.paint}`;
        const rig = garage.get(key) ?? buildVehicle(dressed(vehicle), models, vehicle.occupant);
        garage.set(key, rig);
        built.set(vehicle.id, rig);
      }
    return built;
  }, [models, vehicles, garage, coat]);
  useEffect(() => {
    invalidate();
  }, [rigs, invalidate]);

  const state = useRef({
    driving,
    onDrive,
    onNear,
    onViewChange,
    active,
    paused,
    view,
    /** A press of E (or X) waiting to be acted on. */
    toggle: false,
    honk: false,
    near: null as VehicleKind | null,
    /** Vehicles whose boxes stand in the walk world, by where they stood when parked. */
    parked: new Map<string, string>(),
    coats: new Coats(),
    /** The height each model is drawn at, easing toward its vehicle's. */
    shown: new Map<string, number>(),
    look: { yaw: 0, pitch: 0, idle: 0 },
    /** The follow camera: its heading as it swings round after the vehicle, and its distance. */
    chase: { yaw: Number.NaN, distance: 0 },
    padHeld: {},
    padX: false,
    bumped: 0,
    /** How fast it feels, 0 to 1, and the lens as it was before that. */
    rush: 0,
    lens: 0,
    calm: calm(),
  });
  useEffect(() => {
    Object.assign(state.current, { driving, onDrive, onNear, onViewChange, active, paused, view });
    invalidate();
  }, [driving, onDrive, onNear, onViewChange, active, paused, view, invalidate]);

  const [courier] = useState(() => new Courier());
  const held = useRef(new Set<string>());
  const [sounds] = useState(() => new DriveSounds());
  useEffect(() => sounds.setEnabled(sound), [sounds, sound]);
  useEffect(() => () => sounds.dispose(), [sounds]);
  // The engine starts on getting in and stops on getting out.
  const drivenKind = vehicles.find((vehicle) => vehicle.id === driving)?.kind ?? null;
  useEffect(() => {
    held.current.clear();
    const live = state.current;
    live.look = { yaw: 0, pitch: 0, idle: 0 };
    live.chase = { yaw: Number.NaN, distance: 0 };
    if (!drivenKind) {
      sounds.stop();
      return;
    }
    sounds.wake();
    sounds.start(drivenKind);
  }, [drivenKind, sounds]);
  // Whoever is driving at the start (a resumed game) is at the controls.
  useEffect(() => {
    for (const vehicle of vehicles) vehicle.driven = vehicle.id === driving;
  }, [vehicles, driving]);

  useEffect(() => {
    const element = gl.domElement;
    const keydown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
      const live = state.current;
      if (!live.active) return;
      if (event.code === ENTER && !event.repeat) {
        live.toggle = true;
        sounds.wake();
        invalidate();
        return;
      }
      if (!live.driving || !DRIVING.has(event.code)) return;
      event.preventDefault();
      // Keeps walking's own keys (Space jumps) out of it.
      event.stopImmediatePropagation();
      if (KEYS.horn.includes(event.code) && !event.repeat) live.honk = true;
      held.current.add(event.code);
      invalidate();
    };
    const keyup = (event: KeyboardEvent) => {
      held.current.delete(event.code);
    };
    const blur = () => held.current.clear();
    let dragging = false;
    const down = (event: PointerEvent) => {
      if (event.button === 0) dragging = true;
    };
    const up = () => {
      dragging = false;
    };
    const move = (event: MouseEvent) => {
      const live = state.current;
      if (!live.driving) return;
      if (document.pointerLockElement !== element && !dragging) return;
      live.look.yaw -= event.movementX * LOOK_SPEED;
      live.look.pitch = Math.max(
        -1.2,
        Math.min(1.2, live.look.pitch - event.movementY * LOOK_SPEED),
      );
      live.look.idle = 0;
    };
    window.addEventListener('keydown', keydown, true);
    window.addEventListener('keyup', keyup, true);
    window.addEventListener('blur', blur);
    element.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    document.addEventListener('mousemove', move);
    return () => {
      window.removeEventListener('keydown', keydown, true);
      window.removeEventListener('keyup', keyup, true);
      window.removeEventListener('blur', blur);
      element.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      document.removeEventListener('mousemove', move);
    };
  }, [gl, invalidate, sounds]);

  const [smoke] = useState(() => new Smoke());
  useEffect(() => () => smoke.dispose(), [smoke]);
  const [wake] = useState(() => new Wake());
  useEffect(() => () => wake.dispose(), [wake]);
  const [tyres] = useState(() => new Tyres());
  useEffect(() => () => tyres.dispose(), [tyres]);
  const chimney = useMemo(() => new Vector3(), []);

  const target = useMemo(() => new Vector3(), []);
  const behind = useMemo(() => new Vector3(), []);
  const eye = useMemo(() => new Vector3(), []);

  useFrame(({ clock }, delta) => {
    const live = state.current;
    const walker = probe.current?.walker;
    const look = probe.current?.look;
    let animating = false;

    // A controller: X gets in and out, the sticks and triggers drive.
    const pads = typeof navigator !== 'undefined' ? navigator.getGamepads?.() : undefined;
    const pad = pads ? readGamepads(pads, live.padHeld, 'walk') : null;
    const xDown = Boolean(
      pads && [...pads].some((entry) => entry?.connected && entry.buttons[PAD_X]?.pressed),
    );
    if (xDown && !live.padX && live.active) live.toggle = true;
    live.padX = xDown;

    let current = live.driving
      ? vehicles.find((vehicle) => vehicle.id === live.driving)
      : undefined;

    if (live.toggle && walker) {
      live.toggle = false;
      if (current) {
        // Getting out: the vehicle is left to roll to a stop (or settle, in the air), and the
        // walker is set down beside it, flying if it was up in the air.
        current.driven = false;
        const airborne = !current.grounded && isAircraft(current.kind);
        // A train stops dead where it stands, so none of its cars runs on through the walker.
        if (current.rail) {
          current.rail.train.speed = 0;
          current.speed = 0;
        }
        if (isAtRest(current)) {
          world.setBoxes(boxKey(current), parkedBoxes(current));
          live.parked.set(current.id, parkedAt(current));
        }
        const place = exitPlace(world, current, airborne);
        const [x, z] = [place.x, place.z];
        walker.x = x;
        walker.z = z;
        walker.y = place.y;
        walker.velocityY = 0;
        walker.grounded = !airborne;
        walker.flying = airborne;
        if (look) {
          look.yaw = current.yaw;
          look.pitch = -0.08;
        }
        live.onDrive(null, airborne);
        // Out for the rest of this frame too: the walker stays where it was set down, and is not
        // carried along with the vehicle it has just left.
        live.driving = null;
        current = undefined;
      } else {
        const vehicle = vehicleInReach(vehicles, walker);
        if (vehicle) {
          world.removeGroup(boxKey(vehicle));
          live.parked.delete(vehicle.id);
          vehicle.driven = true;
          live.onDrive(vehicle.id);
        }
      }
    }

    // The vehicles nobody drives: settle onto the ground as it loads, roll to a stop when left,
    // and stand solid for the walker once still.
    for (const vehicle of vehicles) {
      // One a save game left the player in still has to find its ground.
      if (vehicle.driven && vehicle.settled) continue;
      if (vehicle.pilot && !vehicle.driven) {
        // Drives itself. It is solid only to someone on foot near it: cars that meet are up to
        // whoever pilots them, since a box would stop the player's car dead.
        if (!live.paused) vehicle.pilot(vehicle, Math.min(delta, 0.1));
        const near =
          vehicle.settled &&
          !current &&
          walker !== undefined &&
          Math.hypot(vehicle.x - walker.x, vehicle.z - walker.z) < PILOT_SOLID;
        const at = near ? parkedAt(vehicle) : '';
        if (near && live.parked.get(vehicle.id) !== at) {
          world.setBoxes(boxKey(vehicle), parkedBoxes(vehicle));
          live.parked.set(vehicle.id, at);
        } else if (!near && live.parked.delete(vehicle.id)) world.removeGroup(boxKey(vehicle));
        if (vehicle.settled && !live.paused) animating = true;
        continue;
      }
      if (!vehicle.settled) {
        // One sent back to its spot leaves nothing solid behind where it stood.
        if (live.parked.delete(vehicle.id)) world.removeGroup(boxKey(vehicle));
        if (!settleVehicle(world, vehicle)) continue;
        animating = true;
      }
      const resting = isAtRest(vehicle) && vehicle.engine === 0;
      if (!resting) {
        stepVehicle(world, vehicle, IDLE, delta);
        animating = true;
      }
      const at = parkedAt(vehicle);
      if (resting && live.parked.get(vehicle.id) !== at) {
        world.setBoxes(boxKey(vehicle), parkedBoxes(vehicle));
        live.parked.set(vehicle.id, at);
      } else if (!resting && live.parked.has(vehicle.id)) {
        world.removeGroup(boxKey(vehicle));
        live.parked.delete(vehicle.id);
      }
    }

    // The vehicle being driven, once it stands somewhere.
    if (current && walker && current.settled) {
      animating = true;
      const keys = held.current;
      const pressed = (codes: string[]) => codes.some((code) => keys.has(code));
      const spec = specOf(current);
      const input: DriveInput = { ...IDLE };
      if (live.active) {
        input.throttle = (pressed(KEYS.forward) ? 1 : 0) - (pressed(KEYS.back) ? 1 : 0);
        input.steer = (pressed(KEYS.right) ? 1 : 0) - (pressed(KEYS.left) ? 1 : 0);
        const rise = (pressed(KEYS.up) ? 1 : 0) - (pressed(KEYS.down) ? 1 : 0);
        const air = isAircraft(current.kind);
        if (spec.handling === 'ground') input.brake = pressed(KEYS.up);
        else input.rise = rise;
        if (pad) {
          // The left stick steers and drives; on wheels the triggers drive too.
          if (!input.steer) input.steer = pad.strafe;
          if (!input.throttle) input.throttle = pad.forward || (air ? 0 : pad.rise);
          if (air && !input.rise) input.rise = pad.rise;
          // LB, which runs on foot, is the handbrake.
          if (spec.handling === 'ground' && pad.run) input.brake = true;
          live.look.yaw -= pad.lookX ** 3 * LOOK_RATE.yaw * delta;
          live.look.pitch = Math.max(
            -1.2,
            Math.min(1.2, live.look.pitch + pad.lookY ** 3 * LOOK_RATE.pitch * delta),
          );
          if (pad.lookX || pad.lookY) live.look.idle = 0;
          if (pad.pressed.y) live.honk = true;
          if (pad.pressed.view) live.onViewChange?.(live.view === 'first' ? 'third' : 'first');
        }
      }
      if (live.honk) {
        live.honk = false;
        sounds.honk();
      }
      const before = current.speed;
      const hit = stepVehicle(world, current, input, delta);
      // On wheels a wall takes its speed off it bit by bit, less of it in a shorter frame.
      const lost = Math.abs(before - current.speed);
      const impact = spec.handling === 'ground' ? paceOf(lost, Math.min(delta, 1 / 20)) : lost;
      if (hit) current.onCrash?.(current, before);
      if (hit && impact > 3 && performance.now() - live.bumped > 300) {
        live.bumped = performance.now();
        sounds.bump(impact);
      }
      const revs =
        spec.handling === 'helicopter'
          ? current.engine
          : Math.min(
              1,
              Math.abs(current.speed) / spec.maxSpeed +
                (spec.handling === 'airplane' ? current.engine * 0.3 : 0),
            );
      sounds.update({
        revs,
        throttle: Math.abs(input.throttle),
        speed: current.speed,
        maxSpeed: spec.maxSpeed,
        steer: input.steer,
        brake: input.brake,
        grounded: current.grounded,
        slide: current.slide,
        delta,
      });
      const slip =
        spec.handling === 'ground'
          ? tyreSlip({
              speed: current.speed,
              maxSpeed: spec.maxSpeed,
              // Only a slide marks the road: a quick corner just squeals.
              steer: 0,
              brake: input.brake,
              grounded: current.grounded,
              slide: current.slide,
            })
          : 0;
      tyres.follow(current, slip, light);
      // The walker rides along, so the world streams in round the vehicle and a save finds it.
      walker.x = current.x;
      walker.z = current.z;
      walker.y = current.y;
      walker.velocityY = 0;
      walker.flying = !current.grounded && isAircraft(current.kind);
      if (look) {
        look.yaw = current.yaw;
        look.pitch = -0.08;
      }
    }

    if (live.coats.changed(vehicles)) setCoat(coatOf(vehicles));

    // Draw each vehicle where it is, easing over the steps its wheels climb.
    let refitted = false;
    for (const vehicle of vehicles) {
      const rig = rigs.get(vehicle.id);
      if (!rig) continue;
      if (!vehicle.settled) {
        rig.root.visible = false;
        // Out of sight it is to cost nothing, from the start.
        restOf(rig, scene);
        continue;
      }
      // What came off it is left out from now on: one vehicle a frame, for each is a little work.
      if (rig.shed !== vehicle.shed) {
        if (models && !refitted) {
          refitted = true;
          // The outlines come back first, or those of a body put aside would stay hidden.
          edgesOf(rig).update(0);
          refit(rig, vehicle, models);
          edges.delete(rig);
          rests.delete(rig);
        }
        animating = true;
      }
      const far = Math.hypot(vehicle.x - camera.position.x, vehicle.z - camera.position.z);
      edgesOf(rig).update(far);
      const last = live.shown.get(vehicle.id);
      const shown =
        last === undefined || !Number.isFinite(last) || Math.abs(vehicle.y - last) > 4
          ? vehicle.y
          : last + (vehicle.y - last) * Math.min(1, delta * (vehicle.y < last ? 18 : 12));
      if (Math.abs(shown - vehicle.y) > 0.002) animating = true;
      live.shown.set(vehicle.id, shown);
      const firstPerson = vehicle.driven && live.view === 'first';
      const { draught = 0 } = VEHICLES[vehicle.kind];
      // Afloat it is never quite still, as far off as anyone would notice.
      const bobs = isBoat(vehicle.kind) && far < BOB.seen;
      const time = clock.elapsedTime + vehicle.x * 0.13 + vehicle.z * 0.17;
      const y = shown - draught + (bobs ? Math.sin(time * 1.7) * BOB.height : 0);
      if (vehicle.driven && models) dressDriver(rig, models, wears);
      poseVehicle(rig, vehicle, y, vehicle.driven && !firstPerson);
      if (bobs) {
        rig.root.rotation.x += Math.sin(time * 1.3) * BOB.tilt;
        rig.root.rotation.z += Math.sin(time * 1.1 + 1) * BOB.tilt;
        animating = true;
        wake.follow(vehicle, delta, camera.position);
      }
      restOf(rig, scene).pose(vehicle, y);
      if (!isSent(rig, far, courier) && far > CLOSE) rig.root.visible = false;
    }
    courier.load(delta);

    // A steam locomotive's chimney puffs while it works, harder the faster it goes.
    for (const vehicle of vehicles) {
      const rig = vehicle.kind === 'train' ? rigs.get(vehicle.id) : undefined;
      if (!rig || !vehicle.settled) continue;
      const working = vehicle.driven ? 5 + Math.abs(vehicle.speed) * 0.7 : vehicle.engine * 1.5;
      if (working > 0.05) {
        rig.root.updateMatrixWorld();
        // The chimney's top, in the locomotive's own frame (see `train-model.ts`).
        chimney.set(0.5, 12.8, -5.5);
        rig.root.localToWorld(chimney);
        const ahead = forwardOf(vehicle.yaw);
        smoke.emit(delta, chimney, working, {
          x: ahead.x * vehicle.speed,
          z: ahead.z * vehicle.speed,
        });
      }
    }
    if (smoke.step(delta)) animating = true;
    if (wake.step(delta)) animating = true;
    if (!current) tyres.follow(undefined, 0, light);
    if (tyres.step(delta)) animating = true;

    // The faster it goes, the wider the view: past a car's own top speed there is more to come.
    const fast = current ? Math.abs(current.speed) / RUSH.top : 0;
    const wish = live.calm ? 0 : Math.max(0, Math.min(1, (fast - RUSH.from) / (1 - RUSH.from)));
    live.rush += (wish - live.rush) * Math.min(1, delta * 2.2);
    if (camera instanceof PerspectiveCamera && (current || live.lens)) {
      live.lens ||= camera.fov;
      const rushed = live.rush > 0.004;
      const fov = live.lens + (rushed ? live.rush * RUSH.wider : 0);
      if (camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      if (!current && !rushed) live.lens = 0;
    }

    if (current) {
      const rig = rigs.get(current.id);
      const spec = VEHICLES[current.kind];
      const lookAround = live.look;
      lookAround.idle += delta;
      if (lookAround.idle > LOOK_RETURN) {
        const ease = Math.min(1, delta * 2.5);
        lookAround.yaw -= lookAround.yaw * ease;
        lookAround.pitch -= lookAround.pitch * ease;
      }
      const shown = live.shown.get(current.id) ?? current.y;
      // Nothing follows a metro train through its tunnel: that is always seen from the cab.
      if ((live.view === 'first' || current.kind === 'metro') && rig) {
        // From the driver's eyes, turning and tipping with the vehicle.
        const { seat, eye: lookout } = MODELS[current.kind].rider;
        const [sx, sy, sz] = lookout ?? seat;
        rig.root.updateMatrixWorld();
        eye.set(-sx * 0.05, -sy * 0.05 + 1.15, sz * 0.05);
        rig.root.localToWorld(eye);
        camera.position.copy(eye);
        camera.rotation.set(
          current.pitch + lookAround.pitch,
          current.yaw + lookAround.yaw,
          current.roll * 0.5,
          'YXZ',
        );
      } else {
        // Behind and above, swinging round after the vehicle as it turns, pulled in where a wall
        // is in the way.
        const chase = live.chase;
        if (!Number.isFinite(chase.yaw)) chase.yaw = current.yaw;
        // In a slide it looks where the car is going, more than where it points.
        let turn = current.yaw + (current.slide ?? 0) * 0.6 - chase.yaw;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        chase.yaw += turn * Math.min(1, delta * 4);
        const yaw = chase.yaw + lookAround.yaw;
        const air = isAircraft(current.kind);
        const pitch = Math.max(
          -1.2,
          Math.min(
            0.9,
            (air ? -0.2 : -0.24) +
              lookAround.pitch +
              (spec.handling === 'airplane' ? current.pitch * 0.5 : 0),
          ),
        );
        target.set(current.x, shown + spec.height * 0.75, current.z);
        behind.set(
          Math.sin(yaw) * Math.cos(pitch),
          -Math.sin(pitch),
          Math.cos(yaw) * Math.cos(pitch),
        );
        const far = spec.follow * (1 + live.rush * RUSH.further);
        const room = followDistance(world, target, behind, far);
        chase.distance =
          room < chase.distance
            ? room
            : Math.min(room, chase.distance + (room - chase.distance) * Math.min(1, delta * 4));
        camera.position
          .copy(target)
          .addScaledVector(behind, Math.max(chase.distance, MINIFIG.radius));
        camera.rotation.set(pitch, yaw, 0, 'YXZ');
      }
    }

    // What the walker could get in, for the game's prompt.
    if (!current && walker) {
      const near = vehicleInReach(vehicles, walker)?.kind ?? null;
      if (near !== live.near) {
        live.near = near;
        live.onNear(near);
      }
    } else if (live.near !== null) {
      live.near = null;
      live.onNear(null);
    }

    // Keeps drawing while anything moves: the canvas otherwise renders on demand.
    if (animating) invalidate();
  });

  // The same elements until a rig changes, so a render of the game passes them by.
  const drawn = useMemo(
    () =>
      [...rigs].map(([id, rig]) => (
        <group key={id}>
          <primitive object={rig.root} dispose={null} />
          {rig.trailers.map((car, index) => (
            <primitive key={index} object={car} dispose={null} />
          ))}
        </group>
      )),
    [rigs],
  );
  return (
    <>
      <primitive object={courier.mesh} dispose={null} />
      <primitive object={smoke.group} dispose={null} />
      <primitive object={wake.mesh} dispose={null} />
      <primitive object={tyres.lines} dispose={null} />
      <primitive object={tyres.puffs} dispose={null} />
      {drawn}
    </>
  );
}

/** What of a vehicle shows in how its model stands, but for its height, which is eased. */
const POSE = [
  'x',
  'z',
  'yaw',
  'pitch',
  'roll',
  'steer',
  'wheelTurn',
  'propeller',
  'driven',
  'occupied',
] as const satisfies readonly (keyof Vehicle)[];

/** Tells a rig that stands just as it did from one that has to be worked out again. */
class Rest {
  private readonly parts: { still: boolean }[];
  private readonly last: unknown[] = [];

  constructor(rig: VehicleRig, scene: Scene) {
    this.parts = [rig.root, ...rig.trailers].map((root) => atRest(root, scene));
  }

  pose(vehicle: Vehicle, y: number) {
    const { last } = this;
    let still = last[0] === y;
    last[0] = y;
    for (let i = 0; i < POSE.length; i++) {
      const value = vehicle[POSE[i]!];
      if (last[i + 1] === value) continue;
      last[i + 1] = value;
      still = false;
    }
    for (const part of this.parts) part.still = still;
  }
}
const rests = new WeakMap<VehicleRig, Rest>();
function restOf(rig: VehicleRig, scene: Scene) {
  let own = rests.get(rig);
  if (!own) rests.set(rig, (own = new Rest(rig, scene)));
  return own;
}

/** Each rig's outlines, found once. */
const edges = new WeakMap<VehicleRig, EdgeLod>();
function edgesOf(rig: VehicleRig) {
  let own = edges.get(rig);
  if (!own) edges.set(rig, (own = new EdgeLod([rig.root, ...rig.trailers])));
  return own;
}

/** Studs away from which one's model is sent ahead, past where the fog closes, and near enough not to wait for it. */
const AHEAD = 200;
const CLOSE = 40;
const sent = new WeakMap<VehicleRig, { done: boolean }>();
/**
 * Whether a vehicle's body is with the graphics card, which it is sent to a bit at a time once it comes
 * within reach: a megabyte or more, which would hold up the frame it was first seen in.
 */
function isSent(rig: VehicleRig, far: number, courier: Courier) {
  let state = sent.get(rig);
  if (!state && far < AHEAD) {
    const own: { done: boolean } = { done: false };
    sent.set(rig, (state = own));
    let left = 0;
    rig.body.traverse((object) => {
      if (!(object instanceof Mesh || object instanceof LineSegments) || isPart(object)) return;
      left++;
      courier.take(object, () => (own.done = --left === 0));
    });
    own.done = left === 0;
  }
  return state?.done ?? false;
}

/** Notices when one is sprayed, or becomes another kind altogether. */
class Coats {
  private kinds: string[] = [];
  private paints: Vehicle['paint'][] = [];

  changed(vehicles: readonly Vehicle[]) {
    let news = this.kinds.length !== vehicles.length;
    this.kinds.length = this.paints.length = vehicles.length;
    vehicles.forEach(({ kind, paint }, i) => {
      if (this.kinds[i] === kind && this.paints[i] === paint) return;
      this.kinds[i] = kind;
      this.paints[i] = paint;
      news = true;
    });
    return news;
  }
}

/** Every vehicle's paint, which its model was made for. */
const coatOf = (vehicles: readonly Vehicle[]) =>
  vehicles.map((vehicle) => `${vehicle.kind}${vehicle.paint ?? ''}`).join();

const boxKey = (vehicle: Vehicle) => `vehicle:${vehicle.id}`;
/** Where a vehicle stands, to tell when its parked boxes are out of date. */
const parkedAt = (vehicle: Vehicle) =>
  `${vehicle.x.toFixed(2)},${vehicle.y.toFixed(2)},${vehicle.z.toFixed(2)},${vehicle.yaw.toFixed(3)}`;
