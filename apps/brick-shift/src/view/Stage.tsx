import { useEffect, useMemo, useReducer, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  EdgesGeometry,
  Group,
  InstancedMesh,
  LineBasicMaterial,
  Matrix4,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  Quaternion,
  Vector3,
} from 'three';
import type { Group as ThreeGroup, PerspectiveCamera } from 'three';
import { COLORS } from '@brick-workshop/engine';
import { AMBIENT_OCCLUSION, createStudioEnvironment } from '@brick-workshop/render/cinematic-look';
import { paceOf } from '@brick-workshop/walk/frame-rate';
import { Finish, ScaledBloom } from '@brick-workshop/render/finish-view';
import { scaledRenderPass } from '@brick-workshop/render/resolution';
import { assembleMinifig, poseMinifig } from '@brick-workshop/walk/minifig';
import { WalkSounds } from '@brick-workshop/walk/walk-sounds';
import { boxCenter, boxOf } from '../core/body.ts';
import type { Box } from '../core/world.ts';
import type { Vec3 } from '../core/dirs.ts';
import { PALETTE, fillPieces } from '../chambers/builder.ts';
import { CUBE_SIZE, PLAYER } from '../game/game.ts';
import type { Game, GameEvent } from '../game/game.ts';
import { Beams, Buttons, Phases, Receivers } from './Devices.tsx';
import { FigureBits } from './FigureBits.tsx';
import { Pieces } from './Pieces.tsx';
import type { Input } from './input.ts';
import { play } from './sfx.ts';

export type CameraMode = 'first' | 'third';

/** Hands each frame's game events on to the effects that draw them. */
export interface EventSink {
  push(event: GameEvent): void;
  /** Hears every event from now on; returns a function that stops it. */
  listen(listener: (event: GameEvent) => void): () => void;
}

function eventSink(): EventSink {
  const listeners = new Set<(event: GameEvent) => void>();
  return {
    push: (event) => listeners.forEach((listener) => listener(event)),
    listen(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

const CUBE_PIECES = fillPieces(
  [-CUBE_SIZE / 2, -CUBE_SIZE / 2, -CUBE_SIZE / 2],
  [CUBE_SIZE / 2, CUBE_SIZE / 2, CUBE_SIZE / 2],
  2,
  { material: 'brick', color: PALETTE.accent },
);

const FOLLOWER_PIECES = fillPieces(
  [-CUBE_SIZE / 2, -CUBE_SIZE / 2, -CUBE_SIZE / 2],
  [CUBE_SIZE / 2, CUBE_SIZE / 2, CUBE_SIZE / 2],
  2,
  { material: 'brick', color: PALETTE.follower },
);

const colorOf = (code: number) =>
  new Color(COLORS.find((color) => color.id === code)?.hex ?? '#888');

const center = (box: Box): Vec3 => boxCenter(box);
const size = (box: Box): Vec3 => [
  box.max[0] - box.min[0],
  box.max[1] - box.min[1],
  box.max[2] - box.min[2],
];

/** A curtain of red beams: a faint haze with bright lines along its longest side. */
function Laser({ box, game, index }: { box: Box; game: Game; index: number }) {
  const group = useRef<Group>(null);
  const parts = useMemo(() => {
    const dims = size(box);
    const order = [0, 1, 2].sort((a, b) => dims[b] - dims[a]);
    const [long, wide, thin] = order;
    const beams: { position: Vec3; scale: Vec3 }[] = [];
    const count = Math.max(1, Math.round(dims[wide] / 0.8));
    for (let i = 0; i < count; i++) {
      const position = center(box);
      position[wide] = box.min[wide] + ((i + 0.5) * dims[wide]) / count;
      const scale: Vec3 = [0.05, 0.05, 0.05];
      scale[long] = dims[long];
      scale[thin] = Math.min(0.05, dims[thin]);
      beams.push({ position, scale });
    }
    return beams;
  }, [box]);
  const haze = useMemo(
    () =>
      new MeshBasicMaterial({
        color: '#ff2a1a',
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    [],
  );
  const beam = useMemo(() => new MeshBasicMaterial({ color: new Color(4, 0.5, 0.3) }), []);
  useFrame(({ clock }) => {
    if (!group.current) return;
    const on = game.isLaserOn(index);
    group.current.visible = on;
    haze.opacity = 0.1 + Math.sin(clock.elapsedTime * 9 + index) * 0.03;
  });
  return (
    <group ref={group}>
      <mesh position={center(box)} scale={size(box)} material={haze}>
        <boxGeometry />
      </mesh>
      {parts.map((part, i) => (
        <mesh key={i} position={part.position} scale={part.scale} material={beam}>
          <boxGeometry />
        </mesh>
      ))}
    </group>
  );
}

/** The glowing strips along a room's edges, all in one instanced draw. */
export function Lights({ boxes }: { boxes: readonly Box[] }) {
  const mesh = useMemo(() => {
    const instanced = new InstancedMesh(
      new BoxGeometry(),
      new MeshBasicMaterial({ color: new Color(1.7, 1.55, 1.3) }),
      Math.max(1, boxes.length),
    );
    const matrix = new Matrix4();
    boxes.forEach((box, index) => {
      matrix.compose(new Vector3(...center(box)), new Quaternion(), new Vector3(...size(box)));
      instanced.setMatrixAt(index, matrix);
    });
    instanced.count = boxes.length;
    instanced.computeBoundingSphere();
    return instanced;
  }, [boxes]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
    },
    [mesh],
  );
  return <primitive object={mesh} />;
}

function Exit({ box }: { box: Box }) {
  const material = useMemo(
    () =>
      new MeshStandardMaterial({
        color: '#7fd8ff',
        emissive: new Color('#38b8ff'),
        emissiveIntensity: 1.6,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    [],
  );
  useFrame(({ clock }) => {
    material.emissiveIntensity = 1.3 + Math.sin(clock.elapsedTime * 3) * 0.4;
  });
  return (
    <group>
      <mesh position={center(box)} scale={size(box)} material={material}>
        <boxGeometry />
      </mesh>
      <pointLight position={center(box)} color="#6cc8ff" intensity={6} distance={10} decay={1.5} />
    </group>
  );
}

function Doors({ game, models }: { game: Game; models: Record<string, ThreeGroup> }) {
  const refs = useRef<(Group | null)[]>([]);
  useFrame(() => {
    game.chamber.doors.forEach((door, index) => {
      const group = refs.current[index];
      if (group) group.visible = game.isDoorThere(door.id);
    });
  });
  return (
    <>
      {game.chamber.doors.map((door, index) => (
        <group key={door.id} ref={(node) => void (refs.current[index] = node)}>
          <Pieces pieces={door.group.pieces} models={models} />
        </group>
      ))}
    </>
  );
}

function Plates({ game, models }: { game: Game; models: Record<string, ThreeGroup> }) {
  const glows = useRef<(Mesh | null)[]>([]);
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        color: '#7dff8a',
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    [],
  );
  useFrame(() => {
    game.chamber.plates.forEach((plate, index) => {
      const glow = glows.current[index];
      if (glow) glow.visible = game.pressed.has(plate.id);
    });
  });
  return (
    <>
      {game.chamber.plates.map((plate, index) => {
        const box = { min: plate.solid.min, max: plate.solid.max };
        const scale = size(box).map((v) => v + 0.06) as Vec3;
        return (
          <group key={plate.id}>
            <Pieces pieces={plate.pieces} models={models} />
            <mesh
              ref={(node) => void (glows.current[index] = node)}
              position={center(box)}
              scale={scale}
              material={material}
            >
              <boxGeometry />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

function Rotor({
  game,
  id,
  models,
  revision,
}: {
  game: Game;
  id: string;
  models: Record<string, ThreeGroup>;
  revision: number;
}) {
  const rotor = game.chamber.rotors.find((entry) => entry.id === id)!;
  const pivot = useRef<Group>(null);
  // Re-read the pieces whenever a swing finishes.
  const pieces = useMemo(() => game.rotorPieces.get(id) ?? [], [game, id, revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const axis = useMemo(() => {
    const v = new Vector3();
    v.setComponent(rotor.axis, 1);
    return v;
  }, [rotor.axis]);
  useFrame(() => {
    pivot.current?.quaternion.setFromAxisAngle(axis, game.swingAngle(id));
  });
  const [x, y, z] = rotor.pivot;
  return (
    <group position={[x, y, z]}>
      <group ref={pivot}>
        <Pieces pieces={pieces} models={models} position={[-x, -y, -z]} />
      </group>
    </group>
  );
}

function PocketBricks({
  game,
  models,
  revision,
}: {
  game: Game;
  models: Record<string, ThreeGroup>;
  revision: number;
}) {
  const pieces = useMemo(() => game.placed.flatMap((placed) => placed.pieces), [game, revision]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Pieces pieces={pieces} models={models} />;
}

function Ghost({ game }: { game: Game }) {
  const group = useRef<Group>(null);
  const { fill, edges } = useMemo(() => {
    const geometry = new BoxGeometry();
    return {
      fill: new Mesh(
        geometry,
        new MeshBasicMaterial({
          color: '#4ade80',
          transparent: true,
          opacity: 0.25,
          depthWrite: false,
        }),
      ),
      edges: new LineSegments(
        new EdgesGeometry(geometry),
        new LineBasicMaterial({ color: '#bbf7d0', transparent: true, opacity: 0.9 }),
      ),
    };
  }, []);
  useFrame(({ clock }) => {
    const ghost = game.ghost;
    const node = group.current;
    if (!node) return;
    node.visible = !!ghost;
    if (!ghost) return;
    node.position.set(...center(ghost.box));
    node.scale.set(...(size(ghost.box).map((v) => v + 0.04) as Vec3));
    const fillMaterial = fill.material as MeshBasicMaterial;
    const lineMaterial = edges.material as LineBasicMaterial;
    fillMaterial.color.set(ghost.valid ? '#4ade80' : '#f87171');
    lineMaterial.color.set(ghost.valid ? '#bbf7d0' : '#fecaca');
    fillMaterial.opacity = 0.2 + Math.sin(clock.elapsedTime * 6) * 0.06;
  });
  return (
    <group ref={group}>
      <primitive object={fill} />
      <primitive object={edges} />
    </group>
  );
}

function Cubes({ game, models }: { game: Game; models: Record<string, ThreeGroup> }) {
  const refs = useRef<(Group | null)[]>([]);
  useFrame(() => {
    game.cubes.forEach((cube, index) => {
      const node = refs.current[index];
      if (!node) return;
      const c = boxCenter(boxOf(cube.body));
      node.position.set(...c);
      node.quaternion.copy(cube.carried ? game.view : cube.view);
    });
  });
  return (
    <>
      {game.cubes.map((cube, index) => (
        <group key={cube.index} ref={(node) => void (refs.current[index] = node)}>
          <Pieces pieces={cube.follows ? FOLLOWER_PIECES : CUBE_PIECES} models={models} />
        </group>
      ))}
    </>
  );
}

interface Shard {
  mesh: Mesh;
  velocity: Vector3;
  spin: Vector3;
  life: number;
}

/** Bricks flying apart where a laser caught a cube, falling along the player's gravity. */
function Shards({ game, sink }: { game: Game; sink: EventSink }) {
  const group = useRef<Group>(null);
  const shards = useRef<Shard[]>([]);
  const geometry = useMemo(() => new BoxGeometry(0.5, 0.45, 0.5), []);
  useEffect(() => {
    return sink.listen((event) => {
      // The minifigure flies apart into its own parts (FigureBits); these are for cubes.
      if (event.type !== 'shatter' || event.player || !group.current) return;
      for (let i = 0; i < 14; i++) {
        const color = colorOf(event.colors[i % event.colors.length]);
        const mesh = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: 0.35 }));
        mesh.position
          .set(...event.at)
          .add(
            new Vector3(
              Math.random() - 0.5,
              Math.random() - 0.5,
              Math.random() - 0.5,
            ).multiplyScalar(1.4),
          );
        group.current.add(mesh);
        shards.current.push({
          mesh,
          velocity: new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
            .normalize()
            .multiplyScalar(4 + Math.random() * 5)
            .addScaledVector(game.up, 4),
          spin: new Vector3(Math.random(), Math.random(), Math.random()).multiplyScalar(10),
          life: 1.4,
        });
      }
    });
  }, [game, geometry, sink]);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    shards.current = shards.current.filter((shard) => {
      shard.life -= dt;
      shard.velocity.addScaledVector(game.up, -20 * dt);
      shard.mesh.position.addScaledVector(shard.velocity, dt);
      shard.mesh.rotation.x += shard.spin.x * dt;
      shard.mesh.rotation.y += shard.spin.y * dt;
      shard.mesh.scale.setScalar(Math.min(1, shard.life * 2));
      if (shard.life > 0) return true;
      shard.mesh.removeFromParent();
      (shard.mesh.material as MeshStandardMaterial).dispose();
      return false;
    });
  });
  return <group ref={group} />;
}

/** The studio softboxes as an environment, for the plastic's sheen. */
export function Environment() {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  useEffect(() => {
    const environment = createStudioEnvironment(gl, 'studio');
    scene.environment = environment;
    scene.environmentIntensity = 0.4;
    scene.background = new Color('#1d222b');
    return () => {
      scene.environment = null;
      environment.dispose();
    };
  }, [gl, scene]);
  return null;
}

export interface StageProps {
  game: Game;
  input: Input;
  models: Record<string, ThreeGroup>;
  camera: CameraMode;
  onEvent: (event: GameEvent) => void;
  paused: boolean;
}

/**
 * The chamber, its moving parts and the minifigure, with the game stepped once a frame and the
 * camera placed on the player's gravity frame: playerRoot (feet and gravity) → yaw → pitch.
 */
export function Stage({ game, input, models, camera, onEvent, paused }: StageProps) {
  const camera3 = useThree((state) => state.camera) as PerspectiveCamera;
  const revisionRef = useRef(game.revision);
  const [, force] = useRevision();
  const sink = useMemo(() => eventSink(), []);
  const sounds = useMemo(() => new WalkSounds(), []);
  useEffect(() => () => sounds.dispose(), [sounds]);
  const lamp = useMemo(() => new PointLight('#fff4e0', 2, 12, 1.6), []);

  const figure = useMemo(() => {
    try {
      return assembleMinifig(models);
    } catch {
      return null;
    }
  }, [models]);
  const motion = useRef({ stride: 0, last: new Vector3() });
  const figureShown = useRef(false);
  const ticks = useRef(new Map<string, number>());

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 30);
    const controls = input.read(dt);
    if (input.slotKey >= 0) {
      game.selectSlot(input.slotKey);
      input.slotKey = -1;
    }
    if (!paused) game.update(dt, controls);
    for (const event of game.events) {
      onEvent(event);
      sink.push(event);
      sounds.wake();
      switch (event.type) {
        case 'step':
          sounds.step(false);
          break;
        case 'jump':
          sounds.jump();
          break;
        case 'land':
          sounds.land(event.speed);
          break;
        case 'turn':
          play('turn');
          break;
        case 'place':
          play('snap');
          break;
        case 'pickup':
          play('pop');
          break;
        case 'recall':
          play('recall');
          break;
        case 'deny':
          play('deny');
          break;
        case 'grab':
          play('grab');
          break;
        case 'drop':
          play('pop');
          break;
        case 'plate':
          play(event.on ? 'plateOn' : 'plateOff');
          break;
        case 'button':
          play(event.on ? 'plateOn' : 'buzz');
          break;
        case 'receiver':
          play(event.on ? 'chime' : 'plateOff');
          break;
        case 'phase':
          play('phase');
          break;
        case 'rotor':
          play('rotor');
          break;
        case 'shatter':
          play('zap');
          break;
        case 'complete':
          play('done');
          break;
      }
    }
    game.events = [];
    // A tick for each second a timed button has left, quicker and higher near the end.
    for (const button of game.chamber.buttons) {
      const left = game.buttonLeft.get(button.id) ?? 0;
      const before = ticks.current.get(button.id) ?? 0;
      if (left > 0 && Math.ceil(left) < Math.ceil(before)) play(left < 2 ? 'tock' : 'tick');
      ticks.current.set(button.id, left);
    }
    if (game.revision !== revisionRef.current) {
      revisionRef.current = game.revision;
      force();
    }

    // The camera rig.
    const feet = game.viewFeet();
    const up = new Vector3(0, 1, 0).applyQuaternion(game.view);
    const look = game.lookQuaternion(game.view);
    const eye = feet.clone().addScaledVector(up, PLAYER.eye);
    let position = eye.clone();
    let cramped = false;
    if (camera === 'third') {
      const back = new Vector3(1.2, 2.0, 7).applyQuaternion(look);
      const length = back.length();
      const direction = back.clone().divideScalar(length);
      const hit = game.chamber.world.raycast(
        eye.toArray(),
        direction.toArray(),
        length,
        (solid) => solid === game.playerSolid || solid.owner.startsWith('cube:'),
      );
      const reach = hit ? Math.max(0.3, hit.distance - 0.35) : length;
      position = eye.clone().addScaledVector(direction, reach);
      // Squeezed against a wall the figure would fill the view: look from its eyes instead.
      cramped = reach < 2.2;
    }
    figureShown.current = camera === 'third' && !cramped;
    camera3.position.copy(position);
    camera3.quaternion.copy(look);
    game.aimOrigin = position.clone();
    game.aimDirection = new Vector3(0, 0, -1).applyQuaternion(look);
    lamp.position.copy(eye).addScaledVector(up, 1.5);

    if (figure) {
      const root = figure.root;
      root.visible = camera === 'third' && !cramped && game.shattered <= 0 && !game.downed;
      root.position.copy(feet);
      root.quaternion
        .copy(game.view)
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), game.yaw));
      const moved = motion.current.last.distanceTo(feet);
      motion.current.last.copy(feet);
      motion.current.stride += moved * 2.2;
      poseMinifig(figure, {
        stride: motion.current.stride,
        moved: Math.min(paceOf(moved, dt), 0.2),
        grounded: game.player.grounded,
        time: game.time,
      });
    }
  });

  const { chamber } = game;
  return (
    <>
      <Environment />
      <hemisphereLight args={['#f4f6ff', '#8a8178', 0.85]} />
      <directionalLight position={[8, 20, 12]} intensity={0.95} />
      <directionalLight position={[-10, -6, -8]} intensity={0.25} color="#c7d8ff" />
      <primitive object={lamp} />
      <Pieces pieces={chamber.pieces} models={models} />
      <Lights boxes={chamber.lights} />
      <Plates game={game} models={models} />
      <Buttons game={game} models={models} />
      <Receivers game={game} models={models} />
      <Beams game={game} models={models} />
      <Phases game={game} models={models} />
      <Doors game={game} models={models} />
      {chamber.rotors.map((rotor) => (
        <Rotor key={rotor.id} game={game} id={rotor.id} models={models} revision={game.revision} />
      ))}
      <PocketBricks game={game} models={models} revision={game.revision} />
      <Cubes game={game} models={models} />
      {chamber.lasers.map((laser, index) => (
        <Laser key={index} box={laser.box} game={game} index={index} />
      ))}
      {chamber.exit.max[1] > -50 && <Exit box={chamber.exit} />}
      <Ghost game={game} />
      <Shards game={game} sink={sink} />
      {figure && <primitive object={figure.root} />}
      {figure && (
        <FigureBits game={game} rig={figure} sink={sink} paused={paused} shown={figureShown} />
      )}
      <EffectComposer multisampling={0} renderPass={scaledRenderPass}>
        <Finish occlusion={AMBIENT_OCCLUSION} />
        <ScaledBloom intensity={0.4} luminanceThreshold={1} luminanceSmoothing={0.2} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette offset={0.3} darkness={0.45} />
      </EffectComposer>
    </>
  );
}

function useRevision() {
  return useReducer((n: number) => n + 1, 0);
}
