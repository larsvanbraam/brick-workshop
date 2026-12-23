import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerspectiveCamera, Vector3 } from 'three';
import type { Group } from 'three';
import type { Brick } from '@brick-workshop/engine';
import { atRest } from '@brick-workshop/render/at-rest';
import { loadLDrawModels } from '@brick-workshop/render/ldraw';
import { MINIFIG_BODY } from '@brick-workshop/render/minifig-parts';
import { keptOf, paceOf } from './frame-rate';
import { assembleMinifig, poseMinifig } from './minifig';
import type { MinifigOutfit, MinifigRig } from './minifig';
import {
  CAMERA_CLEARANCE,
  MINIFIG,
  WalkWorld,
  followDistance,
  spawnWalker,
  stepWalker,
} from './walk';
import type { Walker } from './walk';
import { LOOK_RATE, SIMPLE_TURN_RATE, readGamepads } from './walk-gamepad';
import type { GamepadLayout } from './walk-gamepad';
import { WalkSounds } from './walk-sounds';

export type WalkCamera = 'first' | 'third';

/** The walker as it moves, and the world of boxes it collides with. */
export interface WalkProbe {
  walker: Walker;
  world: WalkWorld;
  /** Which way the camera looks, in radians: yaw 0 looks toward -z, pitch up is positive. */
  look: { yaw: number; pitch: number };
  /**
   * How far the right arm is raised, in radians from hanging down, for whoever has it aim or swing
   * something; it swings along with the walk when left out.
   */
  arm?: number | null;
  /** Whether it takes careful aim: the camera comes in over the shoulder and the view turns finer. */
  aim?: boolean;
  /** Whether it has something to aim with: the camera hangs aside, so the figure is not in the way of it. */
  armed?: boolean;
  /** Whether it stands and turns to be looked at, instead of facing the way the camera does. */
  posing?: boolean;
  /** How far the camera has come in for that, 0 to 1. */
  zoom?: number;
}

/**
 * Where the minifigure starts, in scene x and z; with `y` it stands on the first floor at or
 * above that height (so a game resumed indoors stays indoors), and `yaw` and `pitch` turn the
 * camera as it was.
 */
export interface WalkStart {
  x: number;
  z: number;
  y?: number;
  yaw?: number;
  pitch?: number;
}

const LOOK_SPEED = 0.0022;
/** Where simple controls keep the view, a little downward so the ground ahead shows. */
const SIMPLE_PITCH = -0.12;
const MAX_PITCH = Math.PI / 2 - 0.05;
/** How far behind the minifigure the third-person camera hangs. */
const FOLLOW_DISTANCE = 8;
/**
 * Closer than this the follow camera would sit in the minifigure's head, so the figure hides and
 * the view is as good as first person; it shows again past `SHOW_FIGURE`, so it does not flicker.
 */
const HIDE_FIGURE = 1.4;
const SHOW_FIGURE = 1.9;
/** How fast the follow camera eases back out once a wall is out of the way, per second. */
const FOLLOW_EASE_OUT = 5;
const WALK_FOV = 70;
/** Taking aim: how much narrower the view gets, in degrees, how much nearer, how far aside, and how fast. */
const AIM = { narrower: 25, nearer: 3.7, aside: 2.5, armed: 1.9, ease: 11, finer: 0.5 } as const;

const KEYS = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  jump: ['Space'],
  run: ['ShiftLeft', 'ShiftRight'],
  /** In the air Shift sinks, as Space climbs. */
  sink: ['KeyC', 'ShiftLeft', 'ShiftRight'],
};
/**
 * Two taps of Space this close together take off or land; two taps of forward sprint until it is
 * let go.
 */
const DOUBLE_TAP = 300;
const HANDLED = new Set(Object.values(KEYS).flat());
/** Falls slower than this land as a footstep, so stepping down a plate makes no clack. */
const LANDING_SPEED = 6;

interface FlyState {
  flying: boolean;
  onFlyingChange: (flying: boolean) => void;
  lastSpace: number;
  lastForward: number;
  sprint: boolean;
}

/** A press of jump (Space or A): jumps, and a second press soon after takes off or lands. */
function pressJump(fly: FlyState, now: number) {
  if (now - fly.lastSpace < DOUBLE_TAP) {
    fly.onFlyingChange(!fly.flying);
    fly.lastSpace = -Infinity;
  } else fly.lastSpace = now;
}

/** Keys typed into a field (a search box over the scene) are text, not steps. */
function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

function clampPitch(pitch: number) {
  return Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch));
}

/**
 * Walks a minifigure through the build: WASD or the arrows move, the mouse looks round once the
 * pointer is locked by a click, Space jumps and Shift runs. A double tap of Space takes off;
 * in the air Space climbs and C sinks. A game controller works too (see `walk-gamepad.ts`).
 * Takes the camera over while mounted. With `sound` on, steps, jumps and landings click like
 * plastic.
 */
export function WalkMode({
  bricks,
  buildArea,
  view,
  flying,
  onFlyingChange,
  onViewChange,
  onExit,
  gamepad = 'walk',
  simple = false,
  sound = true,
  start,
  probe,
  world: given,
  revision = 0,
  riding = false,
  active = true,
  outfit,
  figure: shown,
  onFigureReady,
}: {
  bricks: Iterable<Brick>;
  buildArea: number;
  view: WalkCamera;
  flying: boolean;
  onFlyingChange: (flying: boolean) => void;
  /** A controller's View button switches the camera. */
  onViewChange?: (view: WalkCamera) => void;
  /** A controller's Menu button stops walking. */
  onExit?: () => void;
  /**
   * Which controller buttons walking takes (see `walk-gamepad.ts`), or `off` to leave the
   * controller alone, as while a game's menu is open over the scene.
   */
  gamepad?: GamepadLayout | 'off';
  /**
   * Simple controls for small children: one stick (or A and D) steers, left and right turn the
   * minifigure and up and down walk, and the view stays level, with no strafing and no looking up
   * or down.
   */
  simple?: boolean;
  sound?: boolean;
  /** Where the minifigure starts (see `WalkStart`); the front of the board when left out. */
  start?: WalkStart;
  /** Filled with the live walker and the boxes it collides with, for a debug view. */
  probe?: { current: WalkProbe | null };
  /**
   * A collision world the caller keeps up to date itself, chunk by chunk, instead of one built
   * from `bricks`; bump `revision` after changing it so the walker is lifted out of new pieces.
   */
  world?: WalkWorld;
  revision?: number;
  /**
   * The minifigure is in a vehicle: it hides, and walking leaves the keys, the mouse and the
   * camera alone. Whoever drives keeps the walker at the vehicle (through `probe`), so it gets
   * out where the vehicle stopped.
   */
  riding?: boolean;
  /**
   * Whether the keys and the mouse walk and look. Off while a game's menu or another panel is in
   * front, so its keys (Space on a button, WASD) go to the panel instead of the minifigure.
   */
  active?: boolean;
  /** What the minifigure wears; the classic red shirt and blue trousers when left out. */
  outfit?: MinifigOutfit;
  /** Shows or hides the minifigure whatever the view, while something else has the camera. */
  figure?: boolean;
  /**
   * Called once the minifigure's LDraw model is on show, or once it is known it cannot load (the
   * stand-in walks then), so a loading screen can wait for the figure.
   */
  onFigureReady?: () => void;
}) {
  const { camera, gl, scene, invalidate } = useThree();
  const built = useMemo(
    () => (given ? null : new WalkWorld(bricks, buildArea)),
    [given, bricks, buildArea],
  );
  const world = given ?? built!;
  const [spawn] = useState(() => spawnWalker(world, buildArea, start));
  const walker = useRef(spawn);
  const look = useRef({ yaw: start?.yaw ?? 0, pitch: clampPitch(start?.pitch ?? -0.08) });
  useEffect(() => {
    if (!probe) return;
    probe.current = { walker: walker.current, world, look: look.current };
    return () => {
      probe.current = null;
    };
  }, [probe, world]);
  const held = useRef(new Set<string>());
  const jumpQueued = useRef(false);
  const eyeY = useRef(spawn.y + MINIFIG.eye);
  const stride = useRef(0);
  /** Which half-stride the legs are in: each new one is a footstep. */
  const footfall = useRef(0);
  const [sounds] = useState(() => new WalkSounds());
  useEffect(() => {
    sounds.setEnabled(sound);
  }, [sounds, sound]);
  useEffect(() => () => sounds.dispose(), [sounds]);
  /** How far in the camera is for careful aim, 0 to 1. */
  const zoom = useRef(0);
  /** Seconds it has stood to be looked at. */
  const posed = useRef(0);
  /** How far aside it hangs, in studs. */
  const shoulder = useRef(0);
  const figure = useRef<MinifigRig>({
    forward: 1,
    root: null,
    leftLeg: null,
    rightLeg: null,
    leftArm: null,
    rightArm: null,
  });
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
    invalidate();
  }, [view, invalidate]);
  const shownRef = useRef(shown);
  useEffect(() => {
    shownRef.current = shown;
  }, [shown]);
  const ridingRef = useRef(riding);
  useEffect(() => {
    ridingRef.current = riding;
    held.current.clear();
    if (riding) return;
    // Out of the vehicle, the eyes start where the walker was set down.
    eyeY.current = walker.current.y + MINIFIG.eye;
    follow.current.distance = 0;
  }, [riding]);
  const fly = useRef<FlyState>({
    flying,
    onFlyingChange,
    lastSpace: -Infinity,
    lastForward: -Infinity,
    sprint: false,
  });
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
    held.current.clear();
    fly.current.sprint = false;
  }, [active]);
  const flewBefore = useRef(flying);
  useEffect(() => {
    if (flewBefore.current !== flying) sounds.toggleFlight(flying);
    flewBefore.current = flying;
  }, [flying, sounds]);
  useEffect(() => {
    fly.current.flying = flying;
    fly.current.onFlyingChange = onFlyingChange;
    walker.current.flying = flying;
    invalidate();
  }, [flying, onFlyingChange, invalidate]);
  const pad = useRef({
    held: {},
    /** Clicking the left stick in sprints until the stick is let go. */
    sprint: false,
    onViewChange,
    onExit,
    gamepad,
    simple,
  });
  useEffect(() => {
    pad.current.simple = simple;
    pad.current.onViewChange = onViewChange;
    pad.current.onExit = onExit;
    pad.current.gamepad = gamepad;
  }, [simple, onViewChange, onExit, gamepad]);
  // The real minifigure from the LDraw library; a stand-in walks until it has loaded, or for good
  // when the library has no minifigure parts.
  const [models, setModels] = useState<Record<string, Group> | null>(null);
  const ready = useRef(onFigureReady);
  const announced = useRef(false);
  useEffect(() => {
    ready.current = onFigureReady;
  }, [onFigureReady]);
  /** The parts it wears and holds beyond the plain body, as one string so a new list is not news. */
  const extras = [
    outfit?.headgear?.part,
    outfit?.armor?.part,
    outfit?.head,
    ...(outfit?.extras ?? []).map(({ part }) => part),
    ...(outfit?.held ?? []).map(({ part }) => part),
  ]
    .filter(Boolean)
    .join();
  useEffect(() => {
    let cancelled = false;
    loadLDrawModels(extras ? [...MINIFIG_BODY, ...extras.split(',')] : MINIFIG_BODY)
      .then((loaded) => {
        if (!cancelled) setModels(loaded);
      })
      .catch(() => {
        if (!cancelled) ready.current?.();
      });
    return () => {
      cancelled = true;
    };
  }, [extras]);
  const ldrawFigureRef = useRef<MinifigRig | null>(null);
  const ldrawFigure = useMemo(() => {
    const rig = models && assembleMinifig(models, outfit);
    if (rig) atRest(rig.root, scene);
    return rig;
  }, [models, outfit, scene]);
  useEffect(() => {
    if (!ldrawFigure) return;
    const previous = figure.current;
    figure.current = ldrawFigure;
    ldrawFigureRef.current = ldrawFigure;
    announced.current = false;
    invalidate();
    return () => {
      figure.current = previous;
    };
  }, [ldrawFigure, invalidate]);

  // A changed build keeps the walker where it is, lifted out of anything now in its way.
  useEffect(() => {
    const current = walker.current;
    current.y = world.standingHeight(current.x, current.z, current.y);
  }, [world, revision]);

  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const { fov, near } = camera;
    camera.fov = WALK_FOV;
    camera.near = 0.05;
    camera.updateProjectionMatrix();
    return () => {
      camera.fov = fov;
      camera.near = near;
      camera.updateProjectionMatrix();
    };
  }, [camera]);

  useEffect(() => {
    const element = gl.domElement;
    const keydown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || ridingRef.current) return;
      if (!activeRef.current) return;
      if (!HANDLED.has(event.code) || isTyping(event.target)) return;
      event.preventDefault();
      // Keeps the workshop's own shortcuts (Space pans, F frames) out of it.
      event.stopImmediatePropagation();
      sounds.wake();
      if (KEYS.jump.includes(event.code) && !event.repeat) {
        jumpQueued.current = true;
        pressJump(fly.current, performance.now());
      }
      if (KEYS.forward.includes(event.code) && !event.repeat) {
        const now = performance.now();
        if (now - fly.current.lastForward < DOUBLE_TAP) fly.current.sprint = true;
        fly.current.lastForward = now;
      }
      held.current.add(event.code);
      invalidate();
    };
    const keyup = (event: KeyboardEvent) => {
      held.current.delete(event.code);
      if (KEYS.forward.includes(event.code)) fly.current.sprint = false;
    };
    const blur = () => held.current.clear();
    // A click locks the pointer for mouse look; where the page may not lock it (an embedded
    // frame), dragging looks round instead.
    const lock = () => {
      if (!activeRef.current) return;
      sounds.wake();
      if (document.pointerLockElement === element || !element.requestPointerLock) return;
      Promise.resolve(element.requestPointerLock()).catch(() => {});
    };
    let dragging = false;
    const down = (event: PointerEvent) => {
      if (event.button === 0) dragging = true;
    };
    const up = () => {
      dragging = false;
    };
    const move = (event: MouseEvent) => {
      if (ridingRef.current || !activeRef.current) return;
      if (document.pointerLockElement !== element && !dragging) return;
      const speed = LOOK_SPEED * (1 - AIM.finer * zoom.current);
      look.current.yaw -= event.movementX * speed;
      if (pad.current.simple) return;
      look.current.pitch = clampPitch(look.current.pitch - event.movementY * speed);
    };
    // Capture: runs before the camera rig's listeners on the window.
    window.addEventListener('keydown', keydown, true);
    window.addEventListener('keyup', keyup, true);
    window.addEventListener('blur', blur);
    element.addEventListener('click', lock);
    element.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    document.addEventListener('mousemove', move);
    return () => {
      window.removeEventListener('keydown', keydown, true);
      window.removeEventListener('keyup', keyup, true);
      window.removeEventListener('blur', blur);
      element.removeEventListener('click', lock);
      element.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      document.removeEventListener('mousemove', move);
      if (document.pointerLockElement === element) document.exitPointerLock();
    };
  }, [gl, invalidate, sounds]);

  const target = useMemo(() => new Vector3(), []);
  const behind = useMemo(() => new Vector3(), []);
  /** The follow camera's distance last frame, and whether the figure is hidden for being too close. */
  const follow = useRef({ distance: FOLLOW_DISTANCE, hideFigure: false });
  const aside = useMemo(() => new Vector3(), []);
  useFrame(({ clock }, delta) => {
    // In for careful aim, and out again.
    const zoomed = zoom.current;
    const aiming = Boolean(probe?.current?.aim) && !ridingRef.current;
    const step = Math.min(1, delta * AIM.ease);
    zoom.current += ((aiming ? 1 : 0) - zoom.current) * step;
    if (Math.abs((aiming ? 1 : 0) - zoom.current) < 0.004) zoom.current = aiming ? 1 : 0;
    if (ridingRef.current) zoom.current = 0;
    const beside = aiming ? AIM.aside : probe?.current?.armed ? AIM.armed : 0;
    shoulder.current += (beside - shoulder.current) * step;
    if (probe?.current) probe.current.zoom = zoom.current;
    if (zoom.current !== zoomed && camera instanceof PerspectiveCamera) {
      camera.fov = WALK_FOV - AIM.narrower * zoom.current;
      camera.updateProjectionMatrix();
    }
    if (ridingRef.current) {
      if (figure.current.root) figure.current.root.visible = false;
      // Still read, so a button held while getting out is not taken as a press.
      const pads = typeof navigator !== 'undefined' ? navigator.getGamepads?.() : undefined;
      if (pads) readGamepads(pads, pad.current.held, 'walk');
      return;
    }
    const keys = held.current;
    const pressed = (codes: string[]) => codes.some((code) => keys.has(code));
    const current = walker.current;
    const fromX = current.x;
    const fromZ = current.z;
    const airborne = current.flying ?? false;
    let forward = (pressed(KEYS.forward) ? 1 : 0) - (pressed(KEYS.back) ? 1 : 0);
    let strafe = (pressed(KEYS.right) ? 1 : 0) - (pressed(KEYS.left) ? 1 : 0);
    let rise = (pressed(KEYS.jump) ? 1 : 0) - (pressed(KEYS.sink) ? 1 : 0);
    let run = fly.current.sprint || (!airborne && pressed(KEYS.run));
    const finer = 1 - AIM.finer * zoom.current;
    const simple = pad.current.simple;
    // Simple controls: sideways turns instead of strafing.
    let turn = 0;
    if (simple) {
      turn = -strafe;
      strafe = 0;
    }

    const pads = typeof navigator !== 'undefined' ? navigator.getGamepads?.() : undefined;
    const layout = pad.current.gamepad;
    // Read even while off, so a button still held when walking resumes is not taken as a press.
    const read = pads
      ? readGamepads(pads, pad.current.held, layout === 'off' ? 'walk' : layout)
      : null;
    const gamepad = layout === 'off' ? null : read;
    if (gamepad) {
      // The keyboard wins where both are pushed; a half-tilted stick walks slowly.
      if (forward === 0) forward = gamepad.forward;
      if (simple) {
        if (turn === 0) turn = -gamepad.strafe;
      } else if (strafe === 0) strafe = gamepad.strafe;
      if (rise === 0) rise = gamepad.rise;
      if (gamepad.pressed.leftStick) pad.current.sprint = true;
      if (gamepad.forward === 0 && gamepad.strafe === 0) pad.current.sprint = false;
      if (pad.current.sprint || (!airborne && gamepad.run)) run = true;
      // Cubed, so small pushes aim finely and a full push turns fast.
      if (!simple) {
        look.current.yaw -= gamepad.lookX ** 3 * LOOK_RATE.yaw * finer * delta;
        look.current.pitch = clampPitch(
          look.current.pitch + gamepad.lookY ** 3 * LOOK_RATE.pitch * finer * delta,
        );
      }
      if (gamepad.pressed.a) {
        jumpQueued.current = true;
        pressJump(fly.current, performance.now());
      }
      if (gamepad.pressed.y) fly.current.onFlyingChange(!fly.current.flying);
      if (gamepad.pressed.view)
        pad.current.onViewChange?.(viewRef.current === 'first' ? 'third' : 'first');
      if (gamepad.pressed.menu) pad.current.onExit?.();
    }

    if (simple) {
      // Turning is the steering, and the view settles back to level on its own.
      look.current.yaw += turn * SIMPLE_TURN_RATE * delta;
      look.current.pitch += (SIMPLE_PITCH - look.current.pitch) * Math.min(1, delta * 4);
    }

    // Nobody runs and aims.
    if (aiming) run = false;
    const wasGrounded = current.grounded;
    // The speed it was falling at, before the ground stops it.
    const fallSpeed = current.velocityY - MINIFIG.gravity * Math.min(delta, 1 / 20);
    const jumping = jumpQueued.current && wasGrounded && !airborne;
    stepWalker(
      world,
      current,
      {
        forward,
        strafe,
        yaw: look.current.yaw,
        run,
        jump: jumpQueued.current,
        rise,
      },
      delta,
    );
    jumpQueued.current = false;
    // Sinking onto the ground lands.
    if (airborne && !current.flying) {
      fly.current.onFlyingChange(false);
    }
    const went = Math.hypot(current.x - fromX, current.z - fromZ);
    const moved = paceOf(went, Math.min(delta, 1 / 20));
    // Steps up ease in, so climbing a terrace glides instead of jolting; falls follow at once.
    const eye = current.y + MINIFIG.eye;
    eyeY.current =
      eye < eyeY.current ? eye : eyeY.current + (eye - eyeY.current) * Math.min(1, delta * 14);
    stride.current =
      moved > 0.001 ? stride.current + went * 1.6 : stride.current * keptOf(0.8, delta);

    // A foot comes down at each end of the legs' swing.
    const beat = Math.floor(stride.current / Math.PI - 0.5);
    const underfoot = () => world.surface?.(current.x, current.y, current.z) ?? 'plastic';
    if (beat > footfall.current && moved > 0.001 && current.grounded && !current.flying)
      sounds.step(run, underfoot());
    footfall.current = beat;
    if (jumping && current.velocityY > 0) sounds.jump();
    else if (!wasGrounded && current.grounded && !current.flying && -fallSpeed > LANDING_SPEED)
      sounds.land(-fallSpeed, underfoot());

    const { yaw, pitch } = look.current;
    const bob = current.grounded
      ? Math.sin(stride.current * 2) * 0.05 * Math.min(1, moved * 20)
      : 0;
    if (viewRef.current === 'first') {
      camera.position.set(current.x, eyeY.current + bob, current.z);
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
    } else {
      // Over the shoulder, pulled in where a wall is in the way: at once when one comes between,
      // easing back out when it has gone, so a jagged wall does not make the camera jump.
      target.set(current.x, eyeY.current + 0.6, current.z);
      // Under a low ceiling the point above the head is in it; look from the eyes instead.
      if (world.contains(target.x, target.y + CAMERA_CLEARANCE, target.z)) target.y = eyeY.current;
      behind.set(
        Math.sin(yaw) * Math.cos(pitch),
        -Math.sin(pitch),
        Math.cos(yaw) * Math.cos(pitch),
      );
      if (shoulder.current > 0.01) {
        // Aside, so that the figure is not in front of what it aims at, as far as there is room.
        aside.set(Math.cos(yaw), 0, -Math.sin(yaw));
        target.addScaledVector(aside, followDistance(world, target, aside, shoulder.current));
      }
      const far = FOLLOW_DISTANCE - AIM.nearer * zoom.current;
      const room = followDistance(world, target, behind, far);
      const state = follow.current;
      state.distance =
        room < state.distance
          ? room
          : Math.min(
              room,
              state.distance + (room - state.distance) * Math.min(1, delta * FOLLOW_EASE_OUT),
            );
      if (state.distance < HIDE_FIGURE) state.hideFigure = true;
      else if (state.distance > SHOW_FIGURE) state.hideFigure = false;
      camera.position.copy(target).addScaledVector(behind, state.distance);
      // Set from the angles rather than looking at the target, which fails when the camera is on it.
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
    }

    const rig = figure.current;
    const body = rig.root;
    if (body) {
      body.visible =
        shownRef.current ?? (viewRef.current === 'third' && !follow.current.hideFigure);
      body.position.set(current.x, eyeY.current - MINIFIG.eye, current.z);
      // Round to face whoever is looking, and slowly on from there.
      if (probe?.current?.posing) posed.current += delta;
      else posed.current = 0;
      const turned = posed.current
        ? Math.PI * Math.min(1, posed.current * 3) + Math.sin(posed.current * 0.9) * 0.8
        : 0;
      body.rotation.y = yaw + turned;
      poseMinifig(rig, {
        stride: stride.current,
        moved,
        grounded: current.grounded,
        flying: current.flying,
        time: clock.elapsedTime,
      });
      const arm = probe?.current?.arm;
      if (arm != null) rig.rightArm?.rotation.set(arm * rig.forward, 0, 0);
      // Posed and placed: the next frame draws the real figure, so a loading screen may go.
      if (rig === ldrawFigureRef.current && !announced.current) {
        announced.current = true;
        ready.current?.();
      }
    }
    // Keeps drawing while walking: the canvas otherwise renders on demand.
    invalidate();
  });

  if (ldrawFigure) return <primitive object={ldrawFigure.root} />;
  return (
    <Minifig
      onPart={(part, node) => {
        figure.current[part] = node;
      }}
    />
  );
}

const YELLOW = '#f2cd37';
const SHIRT = '#c91a09';
const TROUSERS = '#0055bf';
const HIPS = '#1b2a34';

/** A classic minifigure in scene units, feet at its origin, facing -z. */
function Minifig({
  onPart,
}: {
  onPart: (part: Exclude<keyof MinifigRig, 'forward' | 'head'>, node: Group | null) => void;
}) {
  const plastic = { roughness: 0.35, metalness: 0 };
  const leg = (side: -1 | 1) => (
    // Legs swing from the hips.
    <group
      position={[side * 0.4, 1.75, 0]}
      ref={(node) => {
        onPart(side < 0 ? 'leftLeg' : 'rightLeg', node);
      }}
    >
      <mesh position={[0, -0.75, 0]}>
        <boxGeometry args={[0.76, 1.5, 0.9]} />
        <meshStandardMaterial color={TROUSERS} {...plastic} />
      </mesh>
      <mesh position={[0, -1.6, -0.15]}>
        <boxGeometry args={[0.76, 0.3, 1.2]} />
        <meshStandardMaterial color={TROUSERS} {...plastic} />
      </mesh>
    </group>
  );
  const arm = (side: -1 | 1) => (
    <group
      position={[side * 0.95, 3.35, 0]}
      ref={(node) => {
        onPart(side < 0 ? 'leftArm' : 'rightArm', node);
      }}
    >
      <group rotation={[0, 0, side * 0.12]}>
        <mesh position={[side * 0.08, -0.6, 0]}>
          <cylinderGeometry args={[0.24, 0.27, 1.3, 16]} />
          <meshStandardMaterial color={SHIRT} {...plastic} />
        </mesh>
        <mesh position={[side * 0.1, -1.35, -0.12]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.16, 0.08, 8, 16]} />
          <meshStandardMaterial color={YELLOW} {...plastic} />
        </mesh>
      </group>
    </group>
  );
  return (
    <group
      visible={false}
      ref={(node) => {
        onPart('root', node);
      }}
    >
      {leg(-1)}
      {leg(1)}
      <mesh position={[0, 1.95, 0]}>
        <boxGeometry args={[1.6, 0.4, 0.9]} />
        <meshStandardMaterial color={HIPS} {...plastic} />
      </mesh>
      {/* The torso narrows toward the shoulders. */}
      <mesh position={[0, 2.95, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1, 1, 0.55]}>
        <cylinderGeometry args={[0.85, 1.15, 1.6, 4]} />
        <meshStandardMaterial color={SHIRT} {...plastic} flatShading />
      </mesh>
      {arm(-1)}
      {arm(1)}
      <mesh position={[0, 3.85, 0]}>
        <cylinderGeometry args={[0.28, 0.28, 0.2, 16]} />
        <meshStandardMaterial color={YELLOW} {...plastic} />
      </mesh>
      <mesh position={[0, 4.35, 0]}>
        <cylinderGeometry args={[0.5, 0.5, 0.85, 24]} />
        <meshStandardMaterial color={YELLOW} {...plastic} />
      </mesh>
      <mesh position={[0, 4.85, 0]}>
        <cylinderGeometry args={[0.3, 0.3, 0.17, 16]} />
        <meshStandardMaterial color={YELLOW} {...plastic} />
      </mesh>
      {/* Eyes and a smile on the front (-z). */}
      {[-0.17, 0.17].map((x) => (
        <mesh key={x} position={[x, 4.45, -0.49]}>
          <sphereGeometry args={[0.06, 8, 8]} />
          <meshBasicMaterial color="#111" />
        </mesh>
      ))}
      <mesh position={[0, 4.2, -0.47]} rotation={[0, 0, Math.PI]}>
        <torusGeometry args={[0.16, 0.03, 6, 16, Math.PI]} />
        <meshBasicMaterial color="#111" />
      </mesh>
    </group>
  );
}
