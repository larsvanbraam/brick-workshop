import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  TorusGeometry,
  Vector3,
  OctahedronGeometry,
  PerspectiveCamera,
  Quaternion,
} from 'three';
import { loadLDrawModels } from '@brick-workshop/render/ldraw';
import { LDRAW_SCALE } from '@brick-workshop/render/scene-frame';
import { MINIFIG_ARMOR } from '@brick-workshop/render/minifig-parts';
import { TOOL_PARTS } from '@brick-workshop/render/tool-parts';
import { buildHeld } from '@brick-workshop/walk/minifig';
import { toScene } from '@brick-workshop/game/frame.ts';
import { whoosh } from './impact.ts';
import { isPadActive, readPads } from '@brick-workshop/game/gamepad.ts';
import { MINIFIG } from '@brick-workshop/walk/walk';
import type { WalkProbe } from '@brick-workshop/walk/walk-view';
import { CITY_LAYER } from '../../world/map/map.ts';
import { LEAN, SHOT, SWING as REACH, lean, pickTarget } from './aim.ts';
import { STASH } from './stash.ts';
import type { Stashed } from './stash.ts';
import { Bloom, sight } from './sight.ts';
import { Shots } from './shots.ts';
import type { Shot, Struck, Vec } from './shots.ts';
import type { Rarity, Weapon } from './weapons.ts';

/** The player's weapons at work: aiming, swinging, what is in the air, and what lies about to find. */

const SEEN = 90;
/** Seconds from a swing's start to its landing, and to the arm being back. */
const LANDS = 0.11;
const SWING = 0.3;
/** Seconds the arm stays where it hit something. */
const HELD = 0.075;
/** Seconds before one picked up lies there again, once the player is well away. */
const AGAIN = 180;
const RINGS: Readonly<Record<Rarity, string>> = {
  common: '#e9e4d6',
  uncommon: '#4fa3ff',
  rare: '#ff8a2b',
  legendary: '#ff4fa0',
};
const MOST_STUDS = 160;

export interface ArsenalProps {
  frame: number;
  probe: { current: WalkProbe | null };
  /** On foot, and not in a menu. */
  active: boolean;
  /** What is in hand. */
  weapon: Weapon;
  /** What is at a spot in the scene. */
  strikes: (at: Vec) => Struck | null;
  /** Who there is to aim at, by the middle of them. */
  targets: () => Iterable<Vec>;
  /** Takes a shot from what is carried. */
  onUse: (weapon: Weapon) => void;
  onLand: (weapon: Weapon, struck: Struck, at: Vec, way: Vec) => void;
  onSwing: (weapon: Weapon, from: Vec, way: Vec) => boolean;
  /** Standing at a counter: what is used then is the counter. */
  counter: (() => void) | null;
  /** Building, or done building. */
  onBuild: () => void;
  /** The next weapon along, or the one at a place in the row. */
  onPick: (pick: { by: number } | { at: number }) => void;
  /** Walked over one. Says whether it was any use. */
  onFind: (weapon: Weapon) => boolean;
}

/** Seconds a muzzle flashes. */
const FLASH = 0.055;

/** How high over its stone's foot the grip of a sword stuck in one is. */
const STUCK = 6;

/** A weapon as a model standing in the scene, upright and pointing at -z, about its grip. */
function model(weapon: Weapon, models: Record<string, Group>) {
  const outer = new Group();
  const inner = buildHeld(models, weapon.parts);
  inner.scale.set(...LDRAW_SCALE);
  inner.rotation.y = Math.PI;
  outer.add(inner);
  outer.traverse((object) => {
    object.raycast = () => {};
  });
  return outer;
}

export function Arsenal(props: ArsenalProps) {
  const { gl, camera, invalidate } = useThree();
  const live = useRef(props);
  useEffect(() => {
    live.current = props;
  });
  const [models, setModels] = useState<Record<string, Group> | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadLDrawModels([...TOOL_PARTS, ...MINIFIG_ARMOR, '3005', '3062b', '4589'])
      .then((loaded) => {
        if (!cancelled) setModels(loaded);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const state = useRef({
    /** The button is down, and a press waits to be acted on. */
    down: false,
    pressed: false,
    rest: 0,
    swing: Infinity,
    held: 0,
    landed: true,
    /** The trigger: let go, pulled to fire, or pulled for something else. */
    padFire: 'up' as 'up' | 'firing' | 'spent',
    padStep: false,
    padBuild: false,
    /** The right button, held to take careful aim. */
    aim: false,
    /** How far the last shots have kicked the view up and aside, in radians, and what is left of the flash. */
    kick: { up: 0, aside: 0 },
    flash: 0,
    /** Seconds until the sight looks again at what is in it, and what is said about the last shot. */
    look: 0,
    from: { x: 0, z: 0 },
    pace: 0,
    /** Whether a controller was the last thing used, and so gets help aiming. */
    assist: false,
  });
  const { active } = props;
  useEffect(() => {
    if (!active) state.current.down = state.current.pressed = state.current.aim = false;
  }, [active]);

  useEffect(() => {
    const element = gl.domElement;
    const typing = (target: EventTarget | null) =>
      target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
    const press = () => {
      if (live.current.active) state.current.down = state.current.pressed = true;
    };
    const release = () => {
      state.current.down = false;
    };
    const mousemove = () => {
      state.current.assist = false;
    };
    const mousedown = (event: MouseEvent) => {
      // The click that takes hold of the mouse is not a shot.
      if (event.button === 2) state.current.aim = live.current.active;
      if (event.button === 0 && document.pointerLockElement === element) press();
    };
    const mouseup = (event: MouseEvent) => {
      if (event.button === 0) release();
      if (event.button === 2) state.current.aim = false;
    };
    const blur = () => {
      release();
      state.current.aim = false;
    };
    const contextmenu = (event: MouseEvent) => {
      if (live.current.active) event.preventDefault();
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || typing(event.target)) return;
      if (!live.current.active) return;
      if (event.code === 'KeyG' && !event.repeat) press();
      else if (event.code === 'KeyB' && !event.repeat) live.current.onBuild();
      else if (event.code === 'KeyQ' && !event.repeat) live.current.onPick({ by: 1 });
      else if (/^Digit[1-9]$/.test(event.code))
        live.current.onPick({ at: Number(event.code.slice(5)) - 1 });
    };
    const keyup = (event: KeyboardEvent) => {
      if (event.code === 'KeyG') release();
    };
    const wheel = (event: WheelEvent) => {
      if (live.current.active && event.deltaY)
        live.current.onPick({ by: event.deltaY > 0 ? 1 : -1 });
    };
    element.addEventListener('mousedown', mousedown);
    document.addEventListener('mousemove', mousemove);
    window.addEventListener('mouseup', mouseup);
    element.addEventListener('contextmenu', contextmenu);
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', blur);
    element.addEventListener('wheel', wheel, { passive: true });
    return () => {
      element.removeEventListener('mousedown', mousedown);
      document.removeEventListener('mousemove', mousemove);
      window.removeEventListener('mouseup', mouseup);
      element.removeEventListener('contextmenu', contextmenu);
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur);
      element.removeEventListener('wheel', wheel);
    };
  }, [gl]);

  const [shots] = useState(() => new Shots());
  const [bloom] = useState(() => new Bloom());
  // Kept for as long as the page is open, like the street lights.
  const rig = useMemo(() => {
    const root = new Group();
    const studs = new InstancedMesh(
      new CylinderGeometry(0.24, 0.24, 0.2, 10),
      new MeshBasicMaterial({ color: '#ffd83d' }),
      MOST_STUDS,
    );
    studs.frustumCulled = false;
    studs.count = 0;
    studs.raycast = () => {};
    const inView = new Group();
    const ring = new TorusGeometry(1.15, 0.09, 6, 28).rotateX(Math.PI / 2);
    // Too small to see, but drawn: that makes its shader behind the loading screen, or the first weapon
    // to come into sight would hold the game up. Hidden it would not do.
    const first = new Mesh(ring, new MeshBasicMaterial());
    first.scale.setScalar(0);
    first.frustumCulled = false;
    first.raycast = () => {};
    // The flash at the end of a barrel: always there, and too small to see but for a moment.
    const flash = new Mesh(
      new OctahedronGeometry(1, 0),
      new MeshBasicMaterial({ color: '#ffe9a0', fog: false }),
    );
    flash.scale.setScalar(0);
    flash.frustumCulled = false;
    flash.raycast = () => {};
    root.add(studs, inView, first, flash);
    return {
      root,
      studs,
      flash,
      /** The weapon in the player's own view. */
      inView,
      shown: null as string | null,
      thrown: new Map<number, Group>(),
      lying: new Map<Stashed, Group>(),
      taken: new Map<Stashed, number>(),
      ring,
      rings: {} as Partial<Record<Rarity, MeshBasicMaterial>>,
      matrix: new Matrix4(),
      ahead: new Vector3(),
      right: new Vector3(),
    };
  }, []);

  /** Where the player is aiming: whatever the middle of the view first meets, and what that is. */
  const aim = (eye: Vec, strikes: (at: Vec) => Struck | null): Vec & { on: Struck | null } => {
    const { ahead } = rig;
    camera.getWorldDirection(ahead);
    // From beside the figure on, so nothing between it and the camera is in the way.
    const start = camera.position.distanceTo(new Vector3(eye.x, eye.y, eye.z)) + 0.8;
    for (let far = start; far < 90; far += far < 25 ? 0.5 : 1) {
      const at = {
        x: camera.position.x + ahead.x * far,
        y: camera.position.y + ahead.y * far,
        z: camera.position.z + ahead.z * far,
      };
      const on = far > start + 2 ? strikes(at) : null;
      if (on) return { ...at, on };
    }
    return {
      x: camera.position.x + ahead.x * 90,
      y: camera.position.y + ahead.y * 90,
      z: camera.position.z + ahead.z * 90,
      on: null,
    };
  };

  useFrame(({ clock }, frameTime) => {
    const delta = Math.min(frameTime, 0.05);
    const now = clock.elapsedTime;
    const { weapon, strikes, frame, probe, counter, active: ready } = live.current;
    const walker = probe.current?.walker;
    if (!walker || !probe.current) return;
    const { look } = probe.current;
    const mind = state.current;
    const eye = { x: walker.x, y: walker.y + MINIFIG.eye, z: walker.z };

    // A controller: the right trigger uses it, the shoulder buttons change it.
    const pads = navigator.getGamepads?.() ?? [];
    const pad = readPads(pads)?.down;
    if (isPadActive(pads)) mind.assist = true;
    const trigger = pad?.has('rt') ?? false;
    // Still held from driving, it is the accelerator: only a fresh pull counts.
    if (!trigger) mind.padFire = 'up';
    else if (mind.padFire === 'up') {
      mind.padFire = ready ? 'firing' : 'spent';
      if (ready) mind.pressed = true;
    } else if (!ready) mind.padFire = 'spent';
    const fire = ready && mind.padFire === 'firing';
    const step = pad?.has('rb') ? 1 : pad?.has('lb') ? -1 : 0;
    if (ready && step && !mind.padStep) live.current.onPick({ by: step });
    mind.padStep = step !== 0;
    const build = pad?.has('left') ?? false;
    if (ready && build && !mind.padBuild) live.current.onBuild();
    mind.padBuild = build;

    const aimed =
      ready && !counter && weapon.kind !== 'swing' && (mind.aim || (pad?.has('lt') ?? false));
    probe.current.aim = aimed;
    probe.current.armed = ready && weapon.kind !== 'swing';
    const zoom = probe.current.zoom ?? 0;
    // How fast they go, evened out a little.
    const gone =
      Math.hypot(walker.x - mind.from.x, walker.z - mind.from.z) / Math.max(delta, 0.004);
    mind.pace += (Math.min(16, gone) - mind.pace) * Math.min(1, delta * 9);
    mind.from = { x: walker.x, z: walker.z };
    bloom.step(delta);
    // A handful of pellets goes wide whatever the care taken.
    const base = weapon.kind === 'shoot' ? (weapon.stray ?? 0) : 0;
    const stray = Math.max(
      bloom.stray(base, mind.pace, weapon.kind === 'shoot' ? zoom : 1),
      weapon.pellets ? base * 0.75 : 0,
    );

    /** In plain sight: nothing solid between the eye and them. */
    const sees = ({ x, y, z }: Vec) => {
      const [dx, dy, dz] = [x - eye.x, y - eye.y, z - eye.z];
      const away = Math.hypot(dx, dy, dz);
      for (let far = 1; far < away - 1.2; far += 0.7) {
        const at = far / away;
        const met = strikes({ x: eye.x + dx * at, y: eye.y + dy * at, z: eye.z + dz * at });
        if (met?.kind === 'solid') return false;
      }
      return true;
    };
    const seek = (within: { cone: number; reach: number }) => {
      camera.getWorldDirection(rig.ahead);
      return pickTarget(camera.position, rig.ahead, live.current.targets(), within, sees);
    };
    // While the player is looking or walking about, the view leans toward whom they nearly aim at.
    const steering = pads.some((each) =>
      each?.axes.slice(0, 4).some((axis) => Math.abs(axis) > 0.2),
    );
    if (ready && mind.assist && steering) {
      const target = seek(weapon.kind === 'swing' ? { ...REACH, cone: 0.4 } : LEAN);
      if (target) {
        const turn = lean(camera.position, look, target, delta);
        look.yaw += turn.yaw;
        look.pitch += turn.pitch;
      }
    }

    mind.rest -= delta;
    // A blow that lands stops the arm for a moment, which is what makes it land.
    mind.held -= delta;
    if (mind.held <= 0) mind.swing += delta;
    // The view comes down again after a kick, but for what the player has made up for themselves.
    const settle = Math.min(1, delta * 8);
    look.pitch -= mind.kick.up * settle;
    look.yaw -= mind.kick.aside * settle * 0.5;
    mind.kick.up -= mind.kick.up * settle;
    mind.kick.aside -= mind.kick.aside * settle;
    mind.flash = Math.max(0, mind.flash - delta);
    const lit = (mind.flash / FLASH) * ((rig.flash.userData.size as number | undefined) ?? 0);
    rig.flash.scale.set(lit * 0.7, lit * 0.7, lit * 1.7);
    const { yaw, pitch } = look;
    const way = {
      x: -Math.sin(yaw) * Math.cos(pitch),
      y: Math.sin(pitch),
      z: -Math.cos(yaw) * Math.cos(pitch),
    };
    if (ready && counter) {
      if (mind.pressed) counter();
      // The button has to come up again before it fires anything.
      mind.down = false;
      if (mind.padFire === 'firing') mind.padFire = 'spent';
    } else if (ready && mind.rest <= 0 && (mind.pressed || (weapon.auto && (mind.down || fire)))) {
      mind.rest = weapon.every;
      mind.swing = 0;
      mind.landed = weapon.kind !== 'swing';
      if (weapon.kind === 'swing') whoosh();
      if (weapon.kind !== 'swing') {
        // From the right hand.
        const hand = {
          x: walker.x + Math.cos(yaw) * 0.8 + way.x * 1.4,
          y: walker.y + 3.1,
          z: walker.z - Math.sin(yaw) * 0.8 + way.z * 1.4,
        };
        const helped = mind.assist && !weapon.blast ? seek(SHOT) : null;
        shots.fire(weapon, hand, helped ?? aim(eye, strikes), stray);
        if (weapon.kind === 'shoot') {
          bloom.shot(weapon.every);
          const heavy = weapon.blast || weapon.pellets ? 0.04 : weapon.auto ? 0.009 : 0.021;
          const kick = heavy * (1 - 0.45 * zoom);
          mind.kick.up += kick;
          mind.kick.aside += (Math.random() - 0.5) * kick * 0.7;
          look.pitch += kick;
          mind.flash = FLASH;
          rig.flash.position.set(
            hand.x + way.x * 1.5,
            hand.y + way.y * 1.5 + 0.1,
            hand.z + way.z * 1.5,
          );
          rig.flash.rotation.set(pitch, yaw, Math.random() * 3, 'YXZ');
          rig.flash.userData.size = weapon.blast || weapon.pellets ? 0.9 : 0.5;
        }
        live.current.onUse(weapon);
      }
    }
    if (weapon.kind !== 'swing') {
      sight.zoom = zoom;
      sight.stray = stray;
      if (camera instanceof PerspectiveCamera) sight.view = (camera.fov * Math.PI) / 180;
      mind.look -= delta;
      if (mind.look <= 0) {
        mind.look = 0.07;
        const { on } = aim(eye, strikes);
        sight.on = ready && on ? (on.kind === 'person' && on.high ? 'head' : on.kind) : null;
      }
    }
    mind.pressed = false;
    if (!mind.landed && mind.swing >= LANDS) {
      mind.landed = true;
      const from = { x: eye.x, y: walker.y + 2.6, z: eye.z };
      const helped = ready && mind.assist ? seek({ ...REACH, reach: weapon.reach + 5 }) : null;
      if (helped) {
        const away = Math.hypot(helped.x - from.x, helped.y - from.y, helped.z - from.z) || 1;
        way.x = (helped.x - from.x) / away;
        way.y = (helped.y - from.y) / away;
        way.z = (helped.z - from.z) / away;
      }
      if (ready && live.current.onSwing(weapon, from, way)) mind.held = HELD;
    }

    // The arm: level behind a gun, back and over for a swing or a throw, down with nothing to do.
    const swung = Math.min(1, mind.swing / SWING);
    const busy = swung < 1;
    const over = 2.7 - 2 * Math.min(1, swung * 2.2);
    probe.current.arm = !ready
      ? null
      : weapon.kind === 'shoot'
        ? Math.PI / 2 + pitch + (busy ? 0.28 * (1 - swung) : 0)
        : weapon.parts.length
          ? busy
            ? over
            : 1
          : busy
            ? 1.7 * Math.sin(swung * Math.PI)
            : null;

    shots.step(
      delta,
      { x: walker.x, y: walker.y + 2.8, z: walker.z },
      strikes,
      (shot, struck, going) => live.current.onLand(shot.weapon, struck, { ...shot.at }, going),
    );

    if (models) {
      // In the player's own eyes there is no figure to hold it, so it is held up to the camera.
      const own = camera.position.distanceTo(rig.right.set(eye.x, eye.y, eye.z)) < 1.2;
      if (rig.shown !== weapon.id) {
        rig.shown = weapon.id;
        rig.inView.clear();
        rig.inView.add(model(weapon, models));
      }
      rig.inView.visible = ready && own && weapon.parts.length > 0;
      if (rig.inView.visible) {
        rig.inView.position.set(0.95, -1.05, -2.3).applyQuaternion(camera.quaternion);
        rig.inView.position.add(camera.position);
        rig.inView.quaternion.copy(camera.quaternion);
        const kick = busy ? 1 - swung : 0;
        rig.inView.rotateX(weapon.kind === 'shoot' ? kick * 0.2 : busy ? 0.6 - 1.7 * swung : 0);
      }

      drawShots(shots.flying, rig, models, now);

      // What lies about near here, turning slowly over its ring.
      for (const stashed of STASH) {
        const { x, z } = toScene(stashed, frame);
        const ground = (stashed.layer ?? CITY_LAYER) * 1.2;
        const away = Math.hypot(x - walker.x, z - walker.z);
        const taken = rig.taken.get(stashed);
        if (taken !== undefined && now - taken > AGAIN && away > SEEN) rig.taken.delete(stashed);
        const there = away < SEEN && !rig.taken.has(stashed);
        let lying = rig.lying.get(stashed);
        if (there && !lying) {
          lying = new Group();
          const turning = model(stashed.weapon, models);
          turning.name = 'turning';
          const { rarity } = stashed.weapon;
          const ring = new Mesh(
            rig.ring,
            (rig.rings[rarity] ??= new MeshBasicMaterial({ color: RINGS[rarity] })),
          );
          ring.raycast = () => {};
          lying.add(turning);
          if (stashed.stuck) turning.rotation.x = Math.PI;
          else lying.add(ring);
          lying.position.set(x, ground + 0.15, z);
          rig.lying.set(stashed, lying);
          rig.root.add(lying);
        }
        if (!lying) continue;
        lying.visible = there;
        if (!there) continue;
        const turning = lying.getObjectByName('turning')!;
        if (stashed.stuck) turning.position.y = STUCK;
        else {
          turning.position.y = 1.7 + Math.sin(now * 2 + stashed.x) * 0.2;
          turning.rotation.y = now * 1.2;
        }
        // The stone is in the way of getting any closer.
        if (ready && away < (stashed.stuck ? 2.8 : 1.8) && Math.abs(walker.y - ground) < 3)
          if (live.current.onFind(stashed.weapon)) rig.taken.set(stashed, now);
      }
    }
    if (shots.flying.length || busy) invalidate();
  });
  return <primitive object={rig.root} />;
}

/** For drawing shots, so that a hail of them makes no garbage. */
const streak = {
  up: new Vector3(0, 1, 0),
  along: new Vector3(),
  turn: new Quaternion(),
  at: new Vector3(),
  size: new Vector3(0.8, 7, 0.8),
};

/** Studs as instances of one little disc; anything bigger as its own model, tumbling. */
function drawShots(
  flying: readonly Shot[],
  rig: { root: Group; studs: InstancedMesh; thrown: Map<number, Group>; matrix: Matrix4 },
  models: Record<string, Group>,
  now: number,
) {
  let studs = 0;
  const about = new Set<number>();
  for (const shot of flying) {
    const { at, velocity, weapon, id } = shot;
    if (weapon.kind === 'shoot' && !weapon.blast) {
      if (studs < MOST_STUDS) {
        // Drawn out along its way, or at this speed there would be nothing to see of it.
        const speed = Math.hypot(velocity.x, velocity.y, velocity.z) || 1;
        streak.along.set(velocity.x / speed, velocity.y / speed, velocity.z / speed);
        streak.turn.setFromUnitVectors(streak.up, streak.along);
        streak.at.set(at.x, at.y, at.z);
        rig.studs.setMatrixAt(studs++, rig.matrix.compose(streak.at, streak.turn, streak.size));
      }
      continue;
    }
    about.add(id);
    let group = rig.thrown.get(id);
    if (!group) {
      group = model(weapon, models);
      rig.thrown.set(id, group);
      rig.root.add(group);
    }
    group.position.set(at.x, at.y, at.z);
    const yaw = Math.atan2(-velocity.x, -velocity.z);
    if (weapon.kind === 'shoot')
      group.rotation.set(
        Math.atan2(velocity.y, Math.hypot(velocity.x, velocity.z)),
        yaw,
        now * 6,
        'YXZ',
      );
    else if (weapon.returns) group.rotation.set(0, now * 22, 0);
    else group.rotation.set(-now * 11, yaw, 0, 'YXZ');
  }
  for (const [id, group] of rig.thrown)
    if (!about.has(id)) {
      rig.root.remove(group);
      rig.thrown.delete(id);
    }
  rig.studs.count = studs;
  rig.studs.instanceMatrix.needsUpdate = true;
}
