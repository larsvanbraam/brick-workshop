import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { Group, Mesh, Group as ThreeGroup } from 'three';
import { axisOf, signOf, vectorOf } from '../core/dirs.ts';
import type { Dir, Vec3 } from '../core/dirs.ts';
import type { Box } from '../core/world.ts';
import { DIR_COLORS, PALETTE } from '../chambers/builder.ts';
import type { Piece } from '../chambers/builder.ts';
import type { Game } from '../game/game.ts';
import { Pieces } from './Pieces.tsx';

/**
 * The newer switches and what they drive, drawn from the game each frame: beam emitters and
 * their beams, receivers, timed buttons and the switchable studs.
 */

const centre = (box: Box): Vec3 => [
  (box.min[0] + box.max[0]) / 2,
  (box.min[1] + box.max[1]) / 2,
  (box.min[2] + box.max[2]) / 2,
];
const extent = (box: Box): Vec3 => [
  box.max[0] - box.min[0],
  box.max[1] - box.min[1],
  box.max[2] - box.min[2],
];

/** A thin glowing square laid on face `face` of a box, a hair proud of it. */
function faceSquare(box: Box, face: Dir, inset = 0.15): { position: Vec3; scale: Vec3 } {
  const axis = axisOf(face);
  const position = centre(box);
  const scale = extent(box).map((v) => Math.max(0.05, v - inset * 2)) as Vec3;
  position[axis] = (signOf(face) > 0 ? box.max[axis] : box.min[axis]) + signOf(face) * 0.03;
  scale[axis] = 0.04;
  return { position, scale };
}

const MAX_CELLS = 64;

/** An emitter, its glowing face and its beams, each running as far as the game says. */
function Beam({
  game,
  index,
  models,
}: {
  game: Game;
  index: number;
  models: Record<string, ThreeGroup>;
}) {
  const beam = game.chamber.beams[index];
  const lens = useRef<Mesh>(null);
  const { cores, haze } = useMemo(() => {
    const geometry = new BoxGeometry();
    const count = Math.min(MAX_CELLS, beam.cells.length);
    const coreMesh = new InstancedMesh(
      geometry,
      new MeshBasicMaterial({ color: new Color(4, 0.6, 0.3) }),
      count,
    );
    const hazeMesh = new InstancedMesh(
      geometry,
      new MeshBasicMaterial({
        color: '#ff3a24',
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
      count,
    );
    coreMesh.frustumCulled = false;
    hazeMesh.frustumCulled = false;
    return { cores: coreMesh, haze: hazeMesh };
  }, [beam]);
  const lensMaterial = useMemo(() => new MeshBasicMaterial({ color: new Color(3, 0.5, 0.25) }), []);
  const square = useMemo(() => faceSquare(beam.emitter, beam.dir), [beam]);
  useFrame(({ clock }) => {
    const cells = game.beamCells[index] ?? [];
    const axis = axisOf(beam.dir);
    const matrix = new Matrix4();
    const turn = new Quaternion();
    let count = 0;
    for (const cell of cells.slice(0, MAX_CELLS)) {
      const size = extent(cell);
      if (size[axis] < 0.01) continue;
      const core: Vec3 = [0.12, 0.12, 0.12];
      core[axis] = size[axis];
      matrix.compose(new Vector3(...centre(cell)), turn, new Vector3(...core));
      cores.setMatrixAt(count, matrix);
      const fuzz: Vec3 = size.map((v) => v * 0.7) as Vec3;
      fuzz[axis] = size[axis];
      matrix.compose(new Vector3(...centre(cell)), turn, new Vector3(...fuzz));
      haze.setMatrixAt(count, matrix);
      count++;
    }
    cores.count = count;
    haze.count = count;
    cores.instanceMatrix.needsUpdate = true;
    haze.instanceMatrix.needsUpdate = true;
    (haze.material as MeshBasicMaterial).opacity = 0.13 + Math.sin(clock.elapsedTime * 11) * 0.03;
    if (lens.current) lens.current.visible = cells.length > 0;
  });
  return (
    <group>
      <Pieces pieces={beam.pieces} models={models} />
      <mesh ref={lens} position={square.position} scale={square.scale} material={lensMaterial}>
        <boxGeometry />
      </mesh>
      <primitive object={cores} />
      <primitive object={haze} />
    </group>
  );
}

export function Beams({ game, models }: { game: Game; models: Record<string, ThreeGroup> }) {
  return (
    <>
      {game.chamber.beams.map((_, index) => (
        <Beam key={index} game={game} index={index} models={models} />
      ))}
    </>
  );
}

/** Receivers: a dim red eye on a black block, bright green while a beam reaches it. */
export function Receivers({ game, models }: { game: Game; models: Record<string, ThreeGroup> }) {
  const eyes = useRef<(Mesh | null)[]>([]);
  const off = useMemo(() => new MeshBasicMaterial({ color: '#5a1a14' }), []);
  const on = useMemo(() => new MeshBasicMaterial({ color: new Color(0.6, 3, 0.9) }), []);
  useFrame(() => {
    game.chamber.receivers.forEach((receiver, index) => {
      const eye = eyes.current[index];
      if (eye) eye.material = game.pressed.has(receiver.id) ? on : off;
    });
  });
  return (
    <>
      {game.chamber.receivers.map((receiver, index) => {
        const square = faceSquare(receiver.solid, receiver.face, 0.3);
        return (
          <group key={receiver.id}>
            <Pieces pieces={receiver.pieces} models={models} />
            <mesh
              ref={(node) => void (eyes.current[index] = node)}
              position={square.position}
              scale={square.scale}
              material={off}
            >
              <boxGeometry />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

/**
 * Timed buttons: lime tiles that sink a little while running, with a glow that blinks faster as
 * the time runs out.
 */
export function Buttons({ game, models }: { game: Game; models: Record<string, ThreeGroup> }) {
  const tops = useRef<(Group | null)[]>([]);
  const glows = useRef<(Mesh | null)[]>([]);
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        color: '#d4ff4a',
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    [],
  );
  useFrame(({ clock }) => {
    game.chamber.buttons.forEach((button, index) => {
      const left = game.buttonLeft.get(button.id) ?? 0;
      const share = left / button.seconds;
      const top = tops.current[index];
      if (top) {
        const sink = new Vector3(...vectorOf(button.face)).multiplyScalar(left > 0 ? -0.2 : 0);
        top.position.copy(sink);
      }
      const glow = glows.current[index];
      if (glow) {
        glow.visible = left > 0;
        // Blinks faster as it runs down: twice a second when full, eight times near the end.
        const rate = 2 + (1 - share) * 6;
        material.opacity =
          0.25 + 0.25 * (0.5 + 0.5 * Math.sin(clock.elapsedTime * rate * Math.PI * 2));
      }
    });
  });
  return (
    <>
      {game.chamber.buttons.map((button, index) => {
        const box = { min: button.solid.min, max: button.solid.max };
        const scale = extent(box).map((v) => v + 0.08) as Vec3;
        return (
          <group key={button.id}>
            <group ref={(node) => void (tops.current[index] = node)}>
              <Pieces pieces={button.pieces} models={models} />
            </group>
            <mesh
              ref={(node) => void (glows.current[index] = node)}
              position={centre(box)}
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

/** A set of switchable studs as it looks switched off: its stud tops dark grey. */
function switchedOff(pieces: readonly Piece[]): Piece[] {
  return pieces.map((piece) =>
    piece.color === DIR_COLORS[piece.face] ? { ...piece, color: PALETTE.off } : piece,
  );
}

/** Both sets of switchable studs, each drawn lit or dark as the game has them. */
export function Phases({ game, models }: { game: Game; models: Record<string, ThreeGroup> }) {
  const { a, b } = game.chamber.phases;
  const dark = useMemo(() => ({ a: switchedOff(a), b: switchedOff(b) }), [a, b]);
  const sets = useRef<Record<string, Group | null>>({});
  useFrame(() => {
    const show = (key: string, visible: boolean) => {
      const node = sets.current[key];
      if (node) node.visible = visible;
    };
    show('a-on', !game.phaseB);
    show('a-off', game.phaseB);
    show('b-on', game.phaseB);
    show('b-off', !game.phaseB);
  });
  if (!a.length && !b.length) return null;
  const set = (key: string, pieces: readonly Piece[]) => (
    <group key={key} ref={(node) => void (sets.current[key] = node)}>
      <Pieces pieces={pieces} models={models} />
    </group>
  );
  return (
    <>
      {set('a-on', a)}
      {set('a-off', dark.a)}
      {set('b-on', b)}
      {set('b-off', dark.b)}
    </>
  );
}
