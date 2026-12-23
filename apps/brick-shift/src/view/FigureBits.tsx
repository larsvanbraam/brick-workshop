import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Group, Quaternion, Vector3 } from 'three';
import type { Object3D } from 'three';
import { keptOf } from '@brick-workshop/walk/frame-rate';
import type { MinifigRig } from '@brick-workshop/walk/minifig';
import { vectorOf } from '../core/dirs.ts';
import type { Game } from '../game/game.ts';
import type { EventSink } from './Stage.tsx';
import { click, play } from './sfx.ts';

/**
 * The minifigure in pieces: its own parts (head, torso, hips, legs, arms, hands) thrown apart by
 * a laser or a hard landing, bouncing off the chamber under the gravity they fell with, then
 * hopping back onto the figure from the feet up, wherever it stands by then (the spawn, after
 * a laser). The game says when (`shattered`, `downed`); this only draws it.
 */

/** How long the parts take to gather after a hard landing; a respawn's rebuild uses all of it. */
const TUMBLE_GATHER = 0.6;
/** Of the gather, the share spent waiting for the parts below to go on first. */
const STAGGER = 0.45;
const GRAVITY = 20;
/** Parts closer to the camera than this are hidden, rather than filling the view. */
const NEAR = 1.5;
const BOUNCE = 0.35;
const SLIDE = 0.7;
/** Every part a little apart from the next, so the click of each going on is heard. */
const SNAP_PITCH = [0.8, 1.6];

interface Bit {
  object: Object3D;
  /** The part on the figure it stands in for, followed back when gathering. */
  home: Object3D;
  position: Vector3;
  quaternion: Quaternion;
  scale: Vector3;
  velocity: Vector3;
  spin: Vector3;
  /** Its place in the order the parts go back on: 0 goes first. */
  rank: number;
  /** Where it was when gathering began. */
  from: { position: Vector3; quaternion: Quaternion } | null;
  snapped: boolean;
}

/** The figure's parts as drawn: every LDraw part under the body and its limb pivots. */
function figureParts(rig: MinifigRig & { root: Group }) {
  const body = rig.root.children[0];
  const pivots = [rig.head, rig.leftLeg, rig.rightLeg, rig.leftArm, rig.rightArm].filter(
    (pivot): pivot is Group => !!pivot,
  );
  const parts: Object3D[] = body.children.filter((child) => !pivots.includes(child as Group));
  for (const pivot of pivots) parts.push(...pivot.children);
  return parts;
}

const random = (spread: number) => (Math.random() - 0.5) * spread;
const randomUnit = () => new Vector3(random(2), random(2), random(2)).normalize();
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
/** How much bigger a part pops as it snaps on, settling back over this share of its gather. */
const POP = 0.18;
const POP_LENGTH = 0.25;

export function FigureBits({
  game,
  rig,
  sink,
  paused,
  shown,
}: {
  game: Game;
  rig: MinifigRig & { root: Group };
  sink: EventSink;
  paused: boolean;
  /** Whether the figure would be drawn now (not in first person or squeezed against a wall). */
  shown: { current: boolean };
}) {
  const camera = useThree((state) => state.camera);
  const group = useMemo(() => new Group(), []);
  const parts = useMemo(() => figureParts(rig), [rig]);
  const bits = useRef<Bit[]>([]);
  /** Which way down was when the parts flew, so they keep falling that way. */
  const down = useRef(new Vector3(0, -1, 0));
  /** A burst heard this frame, laid out once the figure has been posed where it now is. */
  const pending = useRef<(() => void) | null>(null);

  useEffect(() => () => void group.clear(), [group]);

  useEffect(() => {
    /** Lays each part where it is on the figure, ready to throw. */
    const spawn = (kick: (up: Vector3) => { at: Vector3; velocity: Vector3 }) => {
      group.clear();
      rig.root.updateMatrixWorld(true);
      const up = new Vector3(...vectorOf(game.player.up));
      down.current.copy(up).negate();
      const height = (part: Object3D) => part.getWorldPosition(new Vector3()).dot(up);
      const order = [...parts].sort((a, b) => height(a) - height(b));
      bits.current = parts.map((home) => {
        const object = home.clone();
        object.matrixAutoUpdate = true;
        const position = new Vector3();
        const quaternion = new Quaternion();
        const scale = new Vector3();
        home.matrixWorld.decompose(position, quaternion, scale);
        const { at, velocity } = kick(up);
        position.add(at);
        group.add(object);
        return {
          object,
          home,
          position,
          quaternion,
          scale,
          velocity,
          spin: randomUnit().multiplyScalar(6 + Math.random() * 10),
          rank: order.indexOf(home) / Math.max(1, parts.length - 1),
          from: null,
          snapped: false,
        };
      });
    };
    return sink.listen((event) => {
      if (event.type === 'shatter' && event.player)
        pending.current = () =>
          spawn((up) => {
            const out = randomUnit();
            return {
              at: new Vector3(),
              velocity: out
                .multiplyScalar(5 + Math.random() * 5)
                .addScaledVector(up, 5 + Math.random() * 4),
            };
          });
      else if (event.type === 'tumble') {
        play('clatter');
        pending.current = () =>
          spawn((up) => {
            const out = randomUnit();
            out.addScaledVector(up, -out.dot(up)).normalize();
            return {
              at: new Vector3(),
              velocity: out
                .multiplyScalar(2 + Math.random() * 3)
                .addScaledVector(up, 3 + Math.random() * 3),
            };
          });
      } else if (event.type === 'respawn' && !bits.current.length)
        // Fell out of the chamber: the parts lie about the spawn instead, and come together there.
        pending.current = () =>
          spawn((up) => {
            const out = randomUnit();
            out.addScaledVector(up, -out.dot(up)).normalize();
            return {
              at: out.multiplyScalar(1.5 + Math.random() * 1.5).addScaledVector(up, 0.3),
              velocity: new Vector3(),
            };
          });
    });
  }, [game, group, parts, rig, sink]);

  /** Hides a part about to fill the view, flying past the camera. */
  const hideNearCamera = () => {
    for (const bit of bits.current)
      bit.object.visible = bit.object.position.distanceTo(camera.position) > NEAR;
  };

  useFrame((_, delta) => {
    if (pending.current) {
      pending.current();
      pending.current = null;
    }
    if (!bits.current.length) return;
    const downed = game.downed;
    if (game.shattered <= 0 && !downed) {
      // Whole again: the figure takes over.
      group.clear();
      bits.current = [];
      return;
    }
    if (paused) return;
    const dt = Math.min(delta, 1 / 30);
    const gather = downed
      ? downed.kind === 'tumble'
        ? Math.min(TUMBLE_GATHER, downed.total)
        : downed.total
      : 0;
    const gathering = game.shattered <= 0 && !!downed && downed.left <= gather;
    if (gathering) {
      rig.root.updateMatrixWorld(true);
      // Gathering on a figure that is not drawn would only put parts in front of the eye.
      group.visible = shown.current;
      const t = 1 - Math.max(0, downed.left) / gather;
      const up = down.current.clone().negate();
      for (const bit of bits.current) {
        bit.from ??= { position: bit.position.clone(), quaternion: bit.quaternion.clone() };
        const own = Math.min(1, Math.max(0, (t - bit.rank * STAGGER) / (1 - STAGGER)));
        const target = new Vector3();
        const turn = new Quaternion();
        bit.home.matrixWorld.decompose(target, turn, new Vector3());
        const distance = bit.from.position.distanceTo(target);
        bit.object.position
          .lerpVectors(bit.from.position, target, easeOutCubic(own))
          .addScaledVector(up, Math.sin(Math.PI * own) * Math.min(2.5, 0.8 + distance * 0.2));
        bit.object.quaternion.slerpQuaternions(bit.from.quaternion, turn, Math.min(1, own * 1.3));
        // Arriving, it swells a touch and settles, as if pressed on.
        const pop = Math.max(0, 1 - Math.abs(own - (1 - POP_LENGTH)) / POP_LENGTH);
        bit.object.scale.copy(bit.scale).multiplyScalar(1 + POP * pop);
        if (own >= 1 && !bit.snapped) {
          bit.snapped = true;
          click(SNAP_PITCH[0] + (SNAP_PITCH[1] - SNAP_PITCH[0]) * bit.rank);
        }
      }
      hideNearCamera();
      return;
    }
    group.visible = true;
    const world = game.chamber.world;
    const ignore = (solid: { owner: string }) =>
      solid === game.playerSolid || solid.owner.startsWith('cube:');
    for (const bit of bits.current) {
      bit.velocity.addScaledVector(down.current, GRAVITY * dt);
      const step = bit.velocity.clone().multiplyScalar(dt);
      const length = step.length();
      if (length > 1e-5) {
        const direction = step.clone().divideScalar(length);
        const hit = world.raycast(
          bit.position.toArray(),
          direction.toArray(),
          length + 0.15,
          ignore,
        );
        if (hit) {
          const normal = new Vector3(...vectorOf(hit.face));
          const into = bit.velocity.dot(normal);
          bit.position.set(...hit.point).addScaledVector(normal, 0.15);
          if (into < 0) {
            bit.velocity
              .addScaledVector(normal, -into)
              .multiplyScalar(keptOf(SLIDE, dt))
              .addScaledVector(normal, -into * BOUNCE);
            bit.spin.multiplyScalar(keptOf(0.6, dt));
          }
        } else bit.position.add(step);
      }
      const angle = bit.spin.length();
      if (angle > 1e-3)
        bit.quaternion.premultiply(
          new Quaternion().setFromAxisAngle(bit.spin.clone().divideScalar(angle), angle * dt),
        );
      bit.object.position.copy(bit.position);
      bit.object.quaternion.copy(bit.quaternion);
      bit.object.scale.copy(bit.scale);
    }
    hideNearCamera();
  });

  return <primitive object={group} />;
}
