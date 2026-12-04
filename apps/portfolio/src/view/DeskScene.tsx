import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useStore, useThree } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import {
  Box3,
  CanvasTexture,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  PointLight,
  SRGBColorSpace,
  SpotLight,
  Vector3,
} from 'three';
import type { Group as ThreeGroup } from 'three';
import { LDrawBatch, LookCache } from '@brick-workshop/render/ldraw-batches';
import { CinematicStage } from '@brick-workshop/render/cinematic';
import { assembleMinifig, poseMinifig } from '@brick-workshop/walk/minifig';
import { TOP_PROJECTS } from '../content.ts';
import { drawBoxArt } from '../desk/box-art.ts';
import { OUTFIT } from '../desk/parts.ts';
import { drawGlass, drawSky, moves } from '../desk/sky.ts';
import type { Outside, Phase } from '../desk/outside.ts';
import { planBuildSteps } from '../desk/build-order.ts';
import { ANCHORS, BOARD, DESK_BRICKS, sceneBox, scenePoint } from '../desk/scene-units.ts';
import type { DeskBox } from '../desk/scene-units.ts';
import { drawTerminal } from '../terminal/screen.ts';
import { hitAt } from '../terminal/screen.ts';
import type { ScreenHit } from '../terminal/screen.ts';
import type { Effect, Terminal } from '../terminal/terminal.ts';
import type { PerfStats } from './Stats.tsx';
import { Flight, SCREEN, cameraPose } from './camera.ts';
import type { View } from './camera.ts';
import { SandboxLayer } from './SandboxLayer.tsx';
import { OccasionProps } from './OccasionProps.tsx';
import { PosterLayer } from './PosterLayer.tsx';
import { POSTER_PIECES } from '../desk/poster.ts';
import type { Poster } from '../desk/poster.ts';
import { lastPointer } from './desk-remote.ts';
import type { DeskRemote } from './desk-remote.ts';
import { sound } from '../audio/sfx.ts';
import type { SandboxControls } from './SandboxLayer.tsx';
import { BOX_IDS, DeskMotion, MOVERS, REST } from './motion.ts';
import type { Mover } from './motion.ts';

/** Something on the desk you can point at: what the inspector calls it and what clicking does. */
export interface Hotspot {
  id: string;
  /** Shown like an element in DevTools: tag, class and the rest. */
  selector: string;
  box: DeskBox;
  /** A terminal command, or `focus` for the screen itself. */
  action: string;
  /** What it is called on its tag, when the desk shows what can be clicked. */
  label: string;
  /** Left off the tags: the keyboard does what the monitor does. */
  tagless?: true;
}

export const HOTSPOTS: readonly Hotspot[] = [
  {
    id: 'monitor',
    selector: 'canvas.crt#terminal',
    box: ANCHORS.monitor,
    action: 'focus',
    label: 'terminal',
  },
  {
    id: 'keyboard',
    selector: 'input.keyboard[wasd]',
    box: ANCHORS.keyboard,
    action: 'focus',
    label: 'keyboard',
    tagless: true,
  },
  {
    id: 'pc',
    selector: 'main.pc[turbo]',
    box: ANCHORS.pc,
    action: 'neofetch',
    label: 'system info',
  },
  ...TOP_PROJECTS.slice(0, ANCHORS.boxes.length).map((project, index) => ({
    id: `box-${project.id}`,
    selector: `article.set#${project.setNumber}`,
    box: ANCHORS.boxes[index],
    action: `open ${project.id}`,
    label: project.title,
  })),
  {
    id: 'lamp',
    selector: 'button.lamp[aria-pressed]',
    box: {
      x: [ANCHORS.lampBase.x[0], ANCHORS.lampShade.x[1]],
      y: [1, ANCHORS.lampShade.y[1]],
      z: [ANCHORS.lampShade.z[0], ANCHORS.lampBase.z[1]],
    },
    action: 'lamp',
    label: 'lamp',
  },
  {
    id: 'duck',
    selector: 'aside.rubber-duck',
    box: ANCHORS.duck,
    action: 'duck',
    label: 'rubber duck',
  },
  {
    id: 'phone',
    selector: 'a.phone[href^="tel:hi"]',
    box: ANCHORS.phone,
    action: 'contact',
    label: 'phone',
  },
  {
    id: 'mug',
    selector: 'div.mug.coffee--hot',
    box: ANCHORS.mug,
    action: 'coffee',
    label: 'coffee',
  },
  {
    id: 'cactus',
    selector: 'div.cactus[needs-water=false]',
    box: ANCHORS.cactus,
    action: 'water',
    label: 'cactus',
  },
  {
    id: 'cube',
    selector: 'div.cube[solved=false]',
    box: ANCHORS.cube,
    action: 'cube',
    label: 'cube',
  },
  {
    id: 'cassettes',
    selector: 'audio.mixtape',
    box: ANCHORS.cassettes,
    action: 'play',
    label: 'mixtape',
  },
  {
    id: 'floppies',
    selector: 'ul.floppies',
    box: ANCHORS.floppies,
    action: 'projects',
    label: 'all projects',
  },
  { id: 'cork', selector: 'ol.todo', box: ANCHORS.cork, action: 'todo', label: 'to-do list' },
  {
    id: 'poster',
    selector: 'img.poster[image-rendering=pixelated]',
    box: ANCHORS.poster,
    action: 'poster',
    label: 'poster',
  },
  {
    id: 'window',
    selector: 'div.window[night]',
    box: ANCHORS.window,
    action: 'weather',
    label: 'window',
  },
  {
    id: 'sandbox',
    selector: 'section.plate[contenteditable]',
    box: { ...ANCHORS.sandbox, y: [ANCHORS.sandbox.y[0], ANCHORS.sandbox.y[1] + 3] },
    action: 'build',
    label: 'build here',
  },
];

/** The room's bounds, for the stage's lights. */
const DESK_BOUNDS = new Box3(new Vector3(-BOARD / 2, 0, -2), new Vector3(BOARD / 2, 26, BOARD / 2));

export type { View };

/** How the intro builds the desk: a step lands every so often, each piece dropping into place. */
const BUILD = { seconds: 2.8, drop: 0.32, dropPlates: 14 };

/** Shared with the camera while the desk builds: how far along it is, from 0 to 1. */
export interface BuildProgress {
  done: number;
  /** Set to finish at once: someone clicked or typed. */
  skip: boolean;
}

/** The succulent right of the figure, which makes way for an occasion's build. */
const SUCCULENT_PIECES: ReadonlySet<number> = new Set(
  DESK_BRICKS.flatMap((brick, index) => {
    const { x, z } = ANCHORS.succulent;
    return brick.x >= x[0] && brick.x < x[1] && brick.z >= z[0] && brick.z < z[1] && brick.y >= 1
      ? [index]
      : [];
  }),
);
/**
 * The window's panes. Clear plastic reflects the room's lights so brightly that it hid the sky
 * behind it; left out, the sky shows through the frames, and the sky draws a glint of glass.
 */
const GLASS_PIECES: ReadonlySet<number> = new Set(
  DESK_BRICKS.flatMap((brick, index) => {
    const { x, y, z } = ANCHORS.window;
    // The panes, and the length of drainpipe outside that would stand in the view.
    const pipe =
      brick.x < x[0] && brick.y >= y[0] && brick.y < y[1] && brick.z >= z[0] && brick.z < z[1];
    return brick.partId === '86210' || pipe ? [index] : [];
  }),
);
/** Left out of the room's batch: the glass, and the poster, which draws its own. */
const ALWAYS_HIDDEN: ReadonlySet<number> = new Set([
  ...GLASS_PIECES,
  ...POSTER_PIECES.map((piece) => piece.index),
]);
const HIDDEN_ON_OCCASIONS: ReadonlySet<number> = new Set([...ALWAYS_HIDDEN, ...SUCCULENT_PIECES]);

/** Pieces drawn on their own, so they can move: the loose things on the desk. */
const MOVING_PIECES = new Set(MOVERS.flatMap((mover) => mover.pieces));

/** A loose thing on the desk, in a group that turns and lifts about its pivot. */
export interface MoverRig extends Mover {
  group: Group;
  batch: LDrawBatch;
  /** Where the group stands at rest: its base centre, or its middle for things that flip. */
  pivot: Vector3;
}

function useMoverRigs(cache: LookCache) {
  const rigs = useMemo(
    () =>
      MOVERS.map((mover): MoverRig => {
        const box = sceneBox(mover.box);
        const middle = mover.id === 'cassettes' ? (box.max.y - box.min.y) / 2 : 0;
        const pivot = new Vector3(
          (box.min.x + box.max.x) / 2,
          box.min.y + middle,
          (box.min.z + box.max.z) / 2,
        );
        const group = new Group();
        group.position.copy(pivot);
        const batch = new LDrawBatch(undefined, { cullEach: false, cache });
        batch.object.position.copy(pivot).negate();
        group.add(batch.object);
        return { ...mover, group, batch, pivot };
      }),
    [cache],
  );
  useEffect(() => () => rigs.forEach((rig) => rig.batch.dispose()), [rigs]);
  return rigs;
}

function DeskBricks({
  models,
  building,
  progress,
  onBuilt,
  motion,
  idle,
  rigs,
  cache,
  hidden,
  buildColors,
}: {
  models: Record<string, ThreeGroup>;
  /** Pieces left out once the desk stands but built with it, in these colours: the poster's. */
  buildColors: ReadonlyMap<number, number>;
  /** Pieces left off: the succulent, while an occasion's build stands in its place. */
  hidden: ReadonlySet<number>;
  /** How the things you can click move; null when motion is reduced. */
  motion: DeskMotion | null;
  /** Nothing else is going on, so something on the desk may stir now and then. */
  idle: boolean;
  /** Builds the desk step by step instead of showing it whole. */
  building: boolean;
  progress: BuildProgress;
  onBuilt: () => void;
  rigs: readonly MoverRig[];
  cache: LookCache;
}) {
  const [batch] = useState(() => new LDrawBatch(undefined, { solidGround: true, cache }));
  const shadows = useThree((state) => state.gl.shadowMap);
  const entries = useMemo(
    () => DESK_BRICKS.map((brick) => ({ brick, model: models[brick.partId] })),
    [models],
  );
  const castShadows = useCallback((object: Object3D) => {
    object.traverse((child) => {
      child.castShadow = true;
      child.receiveShadow = true;
    });
  }, []);
  const draw = useCallback(
    (shown: typeof entries) => {
      batch.update(shown, BOARD);
      castShadows(batch.object);
    },
    [batch, castShadows],
  );
  /** The desk standing: the room in one batch, each loose thing in its own. */
  const stand = useCallback(() => {
    draw(entries.filter((_, index) => !MOVING_PIECES.has(index) && !hidden.has(index)));
    for (const rig of rigs) {
      rig.batch.update(
        rig.pieces.map((index) => entries[index]),
        BOARD,
      );
      castShadows(rig.group);
    }
  }, [draw, entries, rigs, castShadows, hidden]);
  // The whole desk at once, when it isn't being built.
  useLayoutEffect(() => {
    if (building) return;
    stand();
    shadows.needsUpdate = true;
  }, [stand, shadows, building]);
  const steps = useMemo(() => (building ? planBuildSteps() : []), [building]);
  // Build time, which counts at most a thirtieth of a second a frame: a slow first frame (shaders
  // compiling) or a slow machine slows the build down rather than skipping most of it.
  const time = useRef(0);
  const finished = useRef(false);
  const frame = useRef(0);
  /** How many steps have landed, each with a click of studs. */
  const landed = useRef(0);
  useFrame((_, delta) => {
    if (!building || finished.current) return;
    if (frame.current > 0) time.current += Math.min(delta, 1 / 30);
    const elapsed = progress.skip ? Infinity : time.current;
    const interval = (BUILD.seconds - BUILD.drop) / Math.max(1, steps.length - 1);
    const shown: typeof entries = [];
    steps.forEach((step, index) => {
      const age = elapsed - index * interval;
      if (age < 0) return;
      const landing = Math.min(1, age / BUILD.drop);
      // Falls fast and settles: out of the sky, easing into its studs.
      const lift = BUILD.dropPlates * (1 - landing) ** 3;
      for (const at of step) {
        // The poster's bricks build with the rest, in the picture it will show.
        const painted = buildColors.get(at);
        if (hidden.has(at) && painted === undefined) continue;
        const base = entries[at];
        const entry =
          painted === undefined ? base : { ...base, brick: { ...base.brick, color: painted } };
        shown.push(
          lift > 0.01 ? { ...entry, brick: { ...entry.brick, y: entry.brick.y + lift } } : entry,
        );
      }
    });
    progress.done = Math.min(1, elapsed / BUILD.seconds);
    // A step clicks home as it lands; skipping to the end lands the rest in silence.
    const settled = Math.floor((elapsed - BUILD.drop) / interval) + 1;
    if (!progress.skip && settled > landed.current && landed.current < steps.length)
      sound.play('click', { gain: 0.7 });
    landed.current = Math.max(landed.current, Math.min(settled, steps.length));
    const done = elapsed >= (steps.length - 1) * interval + BUILD.drop;
    if (done) stand();
    else draw(shown);
    // The shadows are redrawn now and then while it builds, and once it stands.
    if (done || frame.current++ % 6 === 0) shadows.needsUpdate = true;
    if (done) {
      finished.current = true;
      progress.done = 1;
      onBuilt();
    }
  });
  // Once it stands: each loose thing to its pose. Only group transforms change, so this is cheap;
  // the shadows follow every other frame while anything moves, and once more as it settles.
  const moving = useRef(0);
  useFrame(({ clock }, delta) => {
    if (!motion || (building && !finished.current)) return;
    if (!motion.update(clock.elapsedTime, Math.min(delta, 0.1), idle)) return;
    for (const rig of rigs) {
      const pose = motion.poses.get(rig.id) ?? REST;
      rig.group.position.set(rig.pivot.x + pose.x, rig.pivot.y + pose.y, rig.pivot.z + pose.z);
      rig.group.rotation.set(pose.pitch, pose.yaw, pose.roll, 'YXZ');
      // Squashed down, it spreads a little, keeping its volume.
      const spread = 1 / Math.sqrt(pose.squash);
      rig.group.scale.set(spread, pose.squash, spread);
    }
    if (!motion.moving() || moving.current++ % 2 === 0) shadows.needsUpdate = true;
  });
  useEffect(() => () => batch.dispose(), [batch]);
  return (
    <group>
      <primitive object={batch.object} dispose={null} />
      {rigs.map((rig) => (
        <primitive key={rig.id} object={rig.group} dispose={null} />
      ))}
    </group>
  );
}

/** How long the CRT takes to warm up: a bright line that opens into the picture. */
const POWER_ON_SECONDS = 0.7;

/** How long the figure takes to drop onto the desk, and the box art to fade in, once it stands. */
const DROP_IN_SECONDS = 0.45;

/** Masks a drawn screen to a band opening from the middle, with a glowing line along it. */
function drawPowerOn(context: CanvasRenderingContext2D, progress: number) {
  const { width, height } = context.canvas;
  // The line holds for a moment, then the picture opens up and down from it.
  const open = Math.max(0, (progress - 0.25) / 0.75);
  const band = Math.max(2, height * open * open * (3 - 2 * open));
  const top = (height - band) / 2;
  context.fillStyle = '#000';
  context.fillRect(0, 0, width, top);
  context.fillRect(0, top + band, width, height - top - band);
  const glow = 1 - open;
  const line = context.createLinearGradient(0, 0, width, 0);
  line.addColorStop(0, 'rgba(255, 220, 150, 0)');
  line.addColorStop(0.5, `rgba(255, 236, 200, ${0.9 * glow})`);
  line.addColorStop(1, 'rgba(255, 220, 150, 0)');
  context.fillStyle = line;
  context.fillRect(0, height / 2 - 3, width, 6);
}

function Screen({
  terminal,
  focused,
  booted,
  shown,
  motion,
  onTerminal,
  onPoint,
}: {
  terminal: Terminal;
  focused: boolean;
  booted: boolean;
  motion: DeskMotion | null;
  /** What picking a project on the screen asks of the page. */
  onTerminal: (effects: Effect[]) => void;
  /** The pointer is over something on the screen that a click runs. */
  onPoint: (pointing: boolean) => void;
  /** The desk stands; until then the screen is hidden and its glow dark. */
  shown: boolean;
}) {
  const { canvas, texture, material } = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.height = 840;
    canvas.width = Math.round((840 * SCREEN.size.x) / SCREEN.size.y);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    const material = new MeshBasicMaterial({ map: texture, toneMapped: false });
    return { canvas, texture, material };
  }, []);
  const drawn = useRef('');
  /** The picker's rows as last drawn, for the pointer. */
  const hits = useRef<ScreenHit[]>([]);
  const hitUnder = (event: ThreeEvent<PointerEvent | MouseEvent>) =>
    event.uv
      ? hitAt(hits.current, event.uv.x * canvas.width, (1 - event.uv.y) * canvas.height)
      : undefined;
  const poweredAt = useRef<number | null>(null);
  useFrame(({ clock }) => {
    const context = canvas.getContext('2d')!;
    if (!booted) {
      if (drawn.current === 'off') return;
      drawn.current = 'off';
      context.fillStyle = '#000';
      context.fillRect(0, 0, canvas.width, canvas.height);
      texture.needsUpdate = true;
      return;
    }
    if (poweredAt.current === null) {
      poweredAt.current = clock.elapsedTime;
      sound.play('crt');
    }
    const warming = (clock.elapsedTime - poweredAt.current) / POWER_ON_SECONDS;
    const blink = Math.floor(clock.elapsedTime * 1.8) % 2 === 0;
    const key = `${terminal.version}:${blink}:${focused}:${warming < 1 ? warming : 'on'}`;
    if (key === drawn.current) return;
    drawn.current = key;
    hits.current = drawTerminal(context, terminal, { focused, blink });
    if (warming < 1) drawPowerOn(context, warming);
    texture.needsUpdate = true;
  });
  // The glow it throws on the desk brightens while the monitor is pointed at.
  const glow = useRef<PointLight>(null);
  useFrame((_, delta) => {
    const light = glow.current;
    if (!light) return;
    const target = shown ? (focused ? 26 : 18) + (motion?.hovered === 'monitor' ? 14 : 0) : 0;
    light.intensity += (target - light.intensity) * (1 - Math.exp(-delta * 10));
  });
  useEffect(
    () => () => {
      texture.dispose();
      material.dispose();
    },
    [texture, material],
  );
  return (
    <group>
      <mesh
        position={SCREEN.center}
        material={material}
        visible={shown}
        // The picker's rows, the glowing words and the bar answer the pointer: pointing lights
        // one up, a click runs it.
        onPointerMove={(event) => {
          const hit = hitUnder(event);
          onPoint(Boolean(hit));
          terminal.hover(hit?.action ? { action: hit.action, left: hit.left, top: hit.top } : null);
          if (hit?.index !== undefined) terminal.highlight(hit.index);
        }}
        onPointerOut={() => {
          onPoint(false);
          terminal.hover(null);
        }}
        onClick={(event) => {
          const hit = hitUnder(event);
          if (!hit) return;
          event.stopPropagation();
          if (hit.index !== undefined) onTerminal(terminal.pick(hit.index));
          else if (hit.action) onTerminal(terminal.act(hit.action));
        }}
      >
        <planeGeometry args={[SCREEN.size.x, SCREEN.size.y]} />
      </mesh>
      {/* The amber glow the screen throws onto the keyboard and the desk. */}
      <pointLight
        ref={glow}
        position={[SCREEN.center.x, SCREEN.center.y - 1, SCREEN.center.z + 3]}
        color="#ffb04a"
        intensity={0}
        distance={22}
        decay={1.6}
      />
    </group>
  );
}

function BoxArt({ rigs }: { rigs: readonly MoverRig[] }) {
  const meshes = useRef<(Mesh | null)[]>([]);
  const faces = useMemo(
    () =>
      ANCHORS.boxes.map((slot, index) => {
        const project = TOP_PROJECTS[index];
        const box = sceneBox(slot);
        const width = box.max.x - box.min.x - 0.3;
        const height = box.max.y - box.min.y - 0.25;
        const canvas = document.createElement('canvas');
        canvas.height = 256;
        canvas.width = Math.round((256 * width) / height);
        if (project) drawBoxArt(canvas, project, ANCHORS.boxColors[index]);
        const texture = new CanvasTexture(canvas);
        texture.colorSpace = SRGBColorSpace;
        texture.anisotropy = 8;
        return {
          key: slot.x.join() + slot.y.join(),
          // Fades in as the build finishes, rather than appearing at once.
          material: new MeshBasicMaterial({ map: texture, transparent: true, opacity: 0 }),
          texture,
          width,
          height,
          position: new Vector3(
            (box.min.x + box.max.x) / 2,
            (box.min.y + box.max.y) / 2 - 0.04,
            box.max.z + 0.012,
          ),
          show: !!project,
        };
      }),
    [],
  );
  // The art rides along with its box: the box's group's move, applied to where it sits at rest.
  const shownAt = useRef<number | null>(null);
  const local = useMemo(() => new Vector3(), []);
  useFrame(({ clock }) => {
    shownAt.current ??= clock.elapsedTime;
    const opacity = Math.min(1, (clock.elapsedTime - shownAt.current) / DROP_IN_SECONDS);
    for (const face of faces) face.material.opacity = opacity;
    faces.forEach((face, index) => {
      const rig = rigs.find((entry) => entry.id === BOX_IDS[index]);
      const mesh = meshes.current[index];
      if (!rig || !mesh) return;
      rig.group.updateMatrix();
      mesh.position.copy(local.copy(face.position).sub(rig.pivot).applyMatrix4(rig.group.matrix));
      mesh.quaternion.copy(rig.group.quaternion);
      mesh.scale.copy(rig.group.scale);
    });
  });
  useEffect(
    () => () =>
      faces.forEach((face) => {
        face.texture.dispose();
        face.material.dispose();
      }),
    [faces],
  );
  return (
    <>
      {faces.map((face, index) =>
        face.show ? (
          <mesh
            key={face.key}
            ref={(mesh) => {
              meshes.current[index] = mesh;
            }}
            position={face.position}
            material={face.material}
          >
            <planeGeometry args={[face.width, face.height]} />
          </mesh>
        ) : null,
      )}
    </>
  );
}

/** A flash of lightning, `t` seconds after the window is clicked: two strikes, 0 to 1. */
function lightning(t: number) {
  if (t < 0 || t > 0.7) return 0;
  const strike = (at: number, length: number) =>
    t >= at && t < at + length ? 1 - (t - at) / length : 0;
  return Math.max(strike(0, 0.12), 0.7 * strike(0.22, 0.08), strike(0.34, 0.3));
}

/** The light the window lets in, by time of day: its colour and how strong. */
const DAYLIGHT: Record<Phase, { color: string; intensity: number }> = {
  night: { color: '#9fb8ff', intensity: 10 },
  dawn: { color: '#ffc6a0', intensity: 22 },
  day: { color: '#fff2dc', intensity: 40 },
  golden: { color: '#ffbf6e', intensity: 34 },
  dusk: { color: '#ff9a70', intensity: 18 },
};

/** How often a storm outside strikes on its own, in seconds. */
const STORM_EVERY = 7.3;

/** Utrecht's sky outside the window, and the light it lets in. */
function WindowSky({
  shown,
  motion,
  outside,
}: {
  shown: boolean;
  motion: DeskMotion | null;
  outside: Outside;
}) {
  const { material, position, width, height, canvas, texture } = useMemo(() => {
    const box = sceneBox(ANCHORS.window);
    const width = box.max.z - box.min.z;
    const height = box.max.y - box.min.y;
    const canvas = document.createElement('canvas');
    canvas.height = 256;
    canvas.width = Math.round((256 * width) / height);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return {
      canvas,
      texture,
      material: new MeshBasicMaterial({ map: texture, toneMapped: false }),
      position: new Vector3(
        box.min.x - 0.6,
        (box.min.y + box.max.y) / 2,
        (box.min.z + box.max.z) / 2,
      ),
      width,
      height,
    };
  }, []);
  useEffect(
    () => () => {
      material.dispose();
      texture.dispose();
    },
    [material, texture],
  );
  // Drawn when the moment outside changes, and about thirty times a second while rain, snow or
  // leaves move in it.
  const drawn = useRef({ outside: null as Outside | null, at: -1 });
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const daylight = useMemo(() => new Color(), []);
  // Clicked, it storms for a moment: the sky and its light flash. A real storm strikes by itself.
  const light = useRef<PointLight>(null);
  useFrame(({ clock }) => {
    const now = clock.elapsedTime;
    const animated = moves(outside) && !reduced;
    if (drawn.current.outside !== outside || (animated && now - drawn.current.at > 1 / 30)) {
      drawSky(canvas, outside, animated ? now : 0);
      drawGlass(canvas.getContext('2d')!, outside, animated ? now : 0);
      texture.needsUpdate = true;
      drawn.current = { outside, at: now };
    }
    const at = motion?.flashes.get('window');
    const clicked = at === undefined ? 0 : lightning(now - at);
    const storm = outside.sky === 'storm' && !reduced ? lightning(now % STORM_EVERY) : 0;
    const flash = Math.max(clicked, storm);
    material.color.setScalar(1 + 2.5 * flash);
    if (light.current) {
      const { color, intensity } = DAYLIGHT[outside.phase];
      const grey = ['overcast', 'fog', 'drizzle', 'rain', 'snow', 'storm'].includes(outside.sky);
      light.current.color.copy(daylight.set(flash > 0 ? '#c8d4ff' : color));
      light.current.intensity = shown ? intensity * (grey ? 0.6 : 1) + 140 * flash : 0;
    }
  });
  return (
    <group>
      <mesh position={position} rotation={[0, Math.PI / 2, 0]} material={material} visible={shown}>
        <planeGeometry args={[width + 1.5, height + 1.5]} />
      </mesh>
      {/* Daylight or moonlight through the glass. */}
      <pointLight
        ref={light}
        position={[position.x + 3.5, position.y + 0.5, position.z]}
        color="#9fb8ff"
        intensity={0}
        distance={22}
        decay={1.3}
      />
    </group>
  );
}

const SHADE = sceneBox(ANCHORS.lampShade);
/** The bulb hangs under the end of the arm, beneath the dome. */
const BULB = new Vector3(
  (SHADE.min.x + SHADE.max.x) / 2,
  SHADE.min.y - 0.45,
  (SHADE.min.z + SHADE.max.z) / 2,
);

function Lamp({ on, shown }: { on: boolean; shown: boolean }) {
  const { x, z } = BULB;
  const shade = SHADE;
  const { light, target } = useMemo(() => {
    const light = new SpotLight('#ffd7a0', 0, 0, 0.75, 0.6, 1.2);
    const target = new Object3D();
    light.castShadow = true;
    // The lamp's shadows end before the floor past the board's edge. The floor's shadow catcher
    // darkens wherever any shadowing light is blocked, and the board blocks the lamp from all of
    // it: without this, a dark smear lies in front of the desk, lamp on or off. (With no
    // `distance`, the shadow camera keeps this `far`.)
    const edge = Math.min(
      BULB.x + BOARD / 2,
      BOARD / 2 - BULB.x,
      BULB.z + BOARD / 2,
      BOARD / 2 - BULB.z,
    );
    light.shadow.camera.far = Math.hypot(edge, BULB.y) - 0.3;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.bias = -0.0004;
    light.target = target;
    return { light, target };
  }, []);
  const glow = useMemo(
    () => new MeshBasicMaterial({ color: new Color(6, 4.6, 2.8), toneMapped: false }),
    [],
  );
  const shadows = useThree((state) => state.gl.shadowMap);
  useEffect(() => {
    glow.color.set(on ? new Color(6, 4.6, 2.8) : new Color(0.08, 0.07, 0.06));
    shadows.needsUpdate = true;
  }, [on, glow, shadows]);
  // The light warms up and dies down rather than snapping, when switched and as the desk lands;
  // switched on, the bulb flickers before it holds.
  const switchedOn = useRef<number | null>(null);
  const wasOn = useRef(on);
  useFrame(({ clock }, delta) => {
    if (on && !wasOn.current) switchedOn.current = clock.elapsedTime;
    wasOn.current = on;
    const since = switchedOn.current === null ? Infinity : clock.elapsedTime - switchedOn.current;
    const flicker = since < 0.45 ? [1, 0.1, 0.8, 0.2, 1, 0.5, 1][Math.floor(since / 0.065)] : 1;
    const target = on && shown ? 90 * flicker : 0;
    // A flicker is sharp; otherwise it eases.
    if (since < 0.45) light.intensity = target;
    else light.intensity += (target - light.intensity) * (1 - Math.exp(-delta * 9));
    if (Math.abs(target - light.intensity) < 0.05) light.intensity = target;
  });
  return (
    <group>
      {/* The bulb hangs under the end of the arm, beneath the dome. */}
      <primitive object={light} position={BULB} />
      <primitive object={target} position={[x + 6, 0.8, z + 4]} />
      <mesh
        position={[x, shade.min.y - 0.42, z]}
        rotation={[Math.PI / 2, 0, 0]}
        material={glow}
        visible={shown}
      >
        <circleGeometry args={[0.7, 24]} />
      </mesh>
    </group>
  );
}

function Figure({ models, waving }: { models: Record<string, ThreeGroup>; waving: boolean }) {
  const rig = useMemo(() => assembleMinifig(models, OUTFIT), [models]);
  useEffect(() => {
    rig.root.visible = true;
    rig.root.traverse((object) => {
      object.castShadow = true;
    });
  }, [rig]);
  const { x, y, z } = ANCHORS.figure;
  // It stands on the desk's veneer, a plate above the studs the anchor names.
  const at = scenePoint(x + 0.5, y + 1, z + 0.5);
  // It drops onto the desk as the build finishes, like the last piece.
  const arrived = useRef<number | null>(null);
  useFrame(({ clock, pointer }) => {
    arrived.current ??= clock.elapsedTime;
    const t = Math.min(1, (clock.elapsedTime - arrived.current) / DROP_IN_SECONDS);
    rig.root.position.y = at.y + 3 * (1 - t) ** 3;
    poseMinifig(rig, {
      stride: 0,
      moved: 0,
      grounded: true,
      time: clock.elapsedTime,
      waving,
      // The figure keeps an eye on the pointer.
      look: Math.max(-0.7, Math.min(0.7, -pointer.x * 0.9)),
    });
  });
  // Facing the camera, a little turned toward the keyboard.
  return (
    <primitive
      object={rig.root}
      position={[at.x, at.y + 3, at.z]}
      rotation={[0, Math.PI - 0.35, 0]}
    />
  );
}

/** Invisible boxes over the things on the desk, which catch the pointer. */
function Hotspots({
  onHover,
  onPick,
}: {
  onHover: (hotspot: Hotspot | null, event?: ThreeEvent<PointerEvent>) => void;
  onPick: (hotspot: Hotspot) => void;
}) {
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      }),
    [],
  );
  // A finger has no hover: its first tap on a thing shows what it is, the second picks it.
  const armed = useRef<string | null>(null);
  return (
    <>
      {HOTSPOTS.map((hotspot) => {
        const box = sceneBox(hotspot.box);
        const size = box.getSize(new Vector3()).addScalar(0.1);
        return (
          <mesh
            key={hotspot.id}
            position={box.getCenter(new Vector3())}
            material={material}
            onPointerOver={(event) => {
              event.stopPropagation();
              onHover(hotspot, event);
            }}
            onPointerMove={(event) => {
              event.stopPropagation();
              onHover(hotspot, event);
            }}
            onPointerOut={() => onHover(null)}
            onClick={(event) => {
              event.stopPropagation();
              if (lastPointer === 'touch' && armed.current !== hotspot.id) {
                armed.current = hotspot.id;
                onHover(hotspot, event as unknown as ThreeEvent<PointerEvent>);
                return;
              }
              armed.current = null;
              onPick(hotspot);
            }}
          >
            <boxGeometry args={[size.x, size.y, size.z]} />
          </mesh>
        );
      })}
    </>
  );
}

/** Where each thing on the desk shows on the page, every frame, for the tags that name them. */
function TagProjector({ remote }: { remote: DeskRemote }) {
  const centers = useMemo(
    () =>
      HOTSPOTS.map((hotspot) => ({
        id: hotspot.id,
        center: sceneBox(hotspot.box).getCenter(new Vector3()),
      })),
    [],
  );
  const point = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    for (const { id, center } of centers) {
      point.copy(center).project(camera);
      remote.anchors.set(
        id,
        point.z > 1
          ? null
          : { x: ((point.x + 1) / 2) * size.width, y: ((1 - point.y) / 2) * size.height },
      );
    }
  });
  return null;
}

/** Eases the camera to the view's pose, with a little parallax from the pointer. */
function CameraRig({ view, progress }: { view: View; progress: BuildProgress }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const look = useRef(new Vector3());
  const placed = useRef(false);
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  // To and from the window the camera flies over the monitor rather than through it.
  const flight = useRef<Flight | null>(null);
  const lastView = useRef(view);
  useFrame(({ pointer }, delta) => {
    const pose = cameraPose(view, size.width / Math.max(size.height, 1), camera.fov, progress.done);
    if (lastView.current !== view) {
      if (placed.current && !reduced && Flight.needed(lastView.current, view))
        flight.current = new Flight(camera.position, look.current, lastView.current, view);
      lastView.current = view;
    }
    if (flight.current) {
      const at = flight.current.step(Math.min(delta, 1 / 30), pose);
      camera.position.copy(at.position);
      look.current.copy(at.target);
      camera.lookAt(look.current);
      if (flight.current.done) flight.current = null;
      return;
    }
    const sway = reduced ? 0 : view === 'screen' ? 0.25 : view === 'window' ? 0.3 : 1.2;
    pose.position.x += pointer.x * sway;
    pose.position.y += pointer.y * sway * 0.5;
    const ease = placed.current && !reduced ? 1 - Math.exp(-delta * 2.4) : 1;
    placed.current = true;
    camera.position.lerp(pose.position, ease);
    look.current.lerp(pose.target, ease);
    camera.lookAt(look.current);
  });
  return null;
}

/**
 * Keeps the scene's clock running through a change of frameloop. R3F restarts its clock at zero
 * whenever the frameloop changes (the desk pauses behind an open booklet), and everything that
 * animates from a moment on that clock would play again: the figure dropping onto the desk, the
 * box art fading in. This puts the time back after each change.
 */
function KeepClock() {
  const store = useStore();
  useEffect(() => {
    const { setFrameloop, clock } = store.getState();
    store.setState({
      setFrameloop: (frameloop) => {
        const elapsed = clock.elapsedTime;
        setFrameloop(frameloop);
        clock.elapsedTime = elapsed;
      },
    });
    return () => store.setState({ setFrameloop });
  }, [store]);
  return null;
}

/** Counts frames and draw calls for the stats panel. */
function PerfProbe({ stats }: { stats: PerfStats }) {
  const gl = useThree((state) => state.gl);
  const frames = useRef({ count: 0, since: 0 });
  useFrame(() => {
    const now = performance.now();
    if (!frames.current.since) frames.current.since = now;
    frames.current.count++;
    if (now - frames.current.since >= 500) {
      stats.fps = Math.round((frames.current.count * 1000) / (now - frames.current.since));
      frames.current = { count: 0, since: now };
    }
    // The composer draws in several passes; count the whole frame, not its last pass.
    gl.info.autoReset = false;
    stats.calls = gl.info.render.calls;
    stats.triangles = gl.info.render.triangles;
    gl.info.reset();
  });
  return null;
}

export function DeskScene({
  building,
  built,
  progress,
  onBuilt,
  booted,
  onFirstFrame,
  models,
  terminal,
  focused,
  view,
  lamp,
  waving,
  stats,
  onHover,
  onPick,
  onTerminal,
  onPoint,
  sandbox,
  remote,
  outside,
  poster,
  levels,
}: {
  /** The poster's pictures, and the music it follows as an equaliser. */
  poster: Poster;
  levels: (bands: number) => number[] | null;
  /** Utrecht's sky now, for the window. */
  outside: Outside;
  /** For the page outside the canvas: the tags, and picking from them. */
  remote: DeskRemote;
  models: Record<string, ThreeGroup>;
  terminal: Terminal;
  /** The visitor's bricks on the plate, and what they hold. */
  sandbox: SandboxControls;
  focused: boolean;
  view: View;
  lamp: boolean;
  waving: boolean;
  stats: PerfStats;
  onHover: (hotspot: Hotspot | null, event?: ThreeEvent<PointerEvent>) => void;
  onPick: (hotspot: Hotspot) => void;
  /** What the terminal asks of the page when a project is picked on the screen. */
  onTerminal: (effects: Effect[]) => void;
  /** The pointer is over a link or row on the screen: the page shows the hand. */
  onPoint: (pointing: boolean) => void;
  /** The splash is gone: the CRT powers on. */
  booted: boolean;
  /** Called once the desk has been drawn for the first time. */
  onFirstFrame: () => void;
  /** The intro builds the desk step by step. */
  building: boolean;
  /** The desk stands: the screen, box art, sky, lamp and figure appear. */
  built: boolean;
  progress: BuildProgress;
  onBuilt: () => void;
}) {
  const root = useRef<Group>(null);
  const first = useRef(true);
  const motion = useMemo(
    () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? null : new DeskMotion()),
    [],
  );
  const clock = useThree((state) => state.clock);
  // One cache of baked parts for the room's batch and each loose thing's.
  const cache = useMemo(() => new LookCache(), []);
  const rigs = useMoverRigs(cache);
  // Once it stands, every material is compiled in the background. Three compiles a shader the
  // first time it draws it, and some only show when a thing tips over (the cassettes' hollow
  // undersides): compiled then, they stall the page for half a second mid-trick.
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    if (built) void gl.compileAsync(scene, camera);
  }, [built, gl, scene, camera]);
  useEffect(() => {
    remote.hover = (id) => motion?.hover(id, clock.elapsedTime);
    remote.pick = (id) => motion?.pick(id, clock.elapsedTime);
  }, [remote, motion, clock]);
  // Leaving the desk takes the pointer off whatever it was on.
  useEffect(() => {
    if (view !== 'desk') motion?.hover(null, clock.elapsedTime);
  }, [view, motion, clock]);
  useFrame(() => {
    if (!first.current) return;
    first.current = false;
    // Wait one more frame, so the bricks are on screen before the splash fades.
    requestAnimationFrame(() => onFirstFrame());
  });
  // The poster's picture as the desk builds, so it lands with the wall.
  const posterColors = useMemo(
    () =>
      new Map(
        POSTER_PIECES.map(({ index, column, row }) => [index, poster.art.pixels[row][column]]),
      ),
    [poster],
  );
  return (
    <>
      <CinematicStage
        mood={lamp ? 'studio' : 'night'}
        bounds={DESK_BOUNDS}
        walking
        smaa
        keepDpr
        seeThrough={false}
      />
      <group ref={root}>
        <DeskBricks
          models={models}
          building={building}
          progress={progress}
          onBuilt={onBuilt}
          motion={motion}
          idle={booted && view === 'desk'}
          rigs={rigs}
          cache={cache}
          hidden={outside.occasion ? HIDDEN_ON_OCCASIONS : ALWAYS_HIDDEN}
          buildColors={posterColors}
        />
        {/* The lights are there from the start, dark until the desk stands: adding a light
            later recompiles every material, a stutter just as the build lands. */}
        <Screen
          terminal={terminal}
          focused={focused}
          booted={booted}
          shown={built}
          motion={motion}
          onTerminal={onTerminal}
          onPoint={onPoint}
        />
        <WindowSky shown={built} motion={motion} outside={outside} />
        <Lamp on={lamp} shown={built} />
        {built && (
          <>
            <BoxArt rigs={rigs} />
            <Figure models={models} waving={waving} />
            <PosterLayer poster={poster} levels={levels} models={models} cache={cache} />
            {outside.occasion && (
              <OccasionProps occasion={outside.occasion} models={models} cache={cache} />
            )}
            <SandboxLayer
              controls={sandbox}
              models={models}
              cache={cache}
              active={view === 'sandbox'}
            />
            {/* Only on the desk: zoomed in, the screen is just the terminal. */}
            {view === 'desk' && (
              <Hotspots
                onHover={(hotspot, event) => {
                  motion?.hover(hotspot?.id ?? null, clock.elapsedTime);
                  onHover(hotspot, event);
                }}
                onPick={(hotspot) => {
                  motion?.pick(hotspot.id, clock.elapsedTime);
                  onPick(hotspot);
                }}
              />
            )}
          </>
        )}
      </group>
      <CameraRig view={view} progress={progress} />
      <PerfProbe stats={stats} />
      <KeepClock />
      <TagProjector remote={remote} />
    </>
  );
}
