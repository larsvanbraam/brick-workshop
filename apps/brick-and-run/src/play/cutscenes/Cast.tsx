import { useEffect, useMemo, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from 'three';
import { loadLDrawModels } from '@brick-workshop/render/ldraw';
import { MINIFIG_BODY } from '@brick-workshop/render/minifig-parts';
import { assembleMinifig, poseMinifig } from '@brick-workshop/walk/minifig';
import type { MinifigRig } from '@brick-workshop/walk/minifig';
import { toScene } from '@brick-workshop/game/frame.ts';
import type { Actor, Point, Prop, Screening } from './cutscene.ts';

/** Whoever and whatever a cut scene brings along: its actors, price tags and the odd box. */

/** Which way somebody at one spot turns to face another, both in world studs. */
const facing = (from: Point, to: Point) => Math.atan2(-(to[0] - from[0]), to[2] - from[2]);

export function Cast({ screening, frame }: { screening: Screening; frame: number }) {
  const { shots } = screening.scene;
  const everyone = useMemo(() => {
    const found = new Map<string, Actor>();
    for (const shot of shots) for (const actor of shot.actors ?? []) found.set(actor.id, actor);
    return [...found.values()];
  }, [shots]);
  const [rigs, setRigs] = useState<ReadonlyMap<string, MinifigRig & { root: Group }> | null>(null);
  useEffect(() => {
    if (!everyone.length) return;
    let cancelled = false;
    const parts = everyone.flatMap(({ outfit }) => [outfit.head, outfit.headgear?.part ?? '3901']);
    loadLDrawModels([...new Set([...MINIFIG_BODY, ...parts])])
      .then((models) => {
        if (!cancelled)
          setRigs(new Map(everyone.map(({ id, outfit }) => [id, assembleMinifig(models, outfit)])));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [everyone]);
  const props = useMemo(() => shots.map((shot) => (shot.props ?? []).map(buildProp)), [shots]);
  useEffect(
    () => () => {
      for (const { dispose } of props.flat()) dispose();
    },
    [props],
  );

  useFrame(({ clock }, delta) => {
    const { shot, index, time } = screening;
    if (rigs) for (const { root } of rigs.values()) root.visible = false;
    for (const actor of shot.actors ?? []) {
      const rig = rigs?.get(actor.id);
      if (!rig) continue;
      const { from, to } = actor;
      const along = to ? Math.min(1, time / shot.seconds) : 0;
      const at = from.map((value, i) => value + ((to ?? from)[i]! - value) * along);
      const length = to ? Math.hypot(to[0] - from[0], to[2] - from[2]) : 0;
      const now = clock.elapsedTime + from[0];
      // Up and down on the spot: there is no other way to jump without knees.
      const hop = actor.does === 'cheer' ? Math.abs(Math.sin(now * 6)) * 0.55 : 0;
      const ducked =
        actor.ducks === undefined ? 0 : Math.max(0, Math.min(1, (time - actor.ducks) / 0.4));
      rig.root.visible = !screening.skipped;
      const { x, z } = toScene({ x: at[0]!, z: at[2]! }, frame);
      rig.root.position.set(x, at[1]! + hop - ducked * 3.4, z);
      const face = to ?? actor.face;
      rig.root.rotation.y = face ? facing(from, face) : 0;
      poseMinifig(rig, {
        stride: length * along * 1.6,
        moved: length ? (length / shot.seconds) * delta : 0,
        grounded: true,
        time: now,
        waving: actor.does === 'wave' || actor.does === 'cheer',
      });
      if (actor.does === 'cheer') rig.leftArm?.rotation.set(2.6 * rig.forward, 0, 0);
    }
    props.forEach((each, i) => {
      for (const { group, prop, lid } of each) {
        group.visible = i === index && !screening.skipped;
        if (prop.kind !== 'box' || !lid) continue;
        const shut = Math.max(0, Math.min(1, (time - prop.shuts) / 0.5));
        lid.rotation.x = -1.9 * (1 - shut * shut);
      }
    });
  });

  return (
    <>
      {rigs &&
        [...rigs].map(([id, { root }]) => <primitive key={id} object={root} dispose={null} />)}
      {props.flat().map(({ group, prop }, i) => (
        <primitive
          key={i}
          object={group}
          position={[prop.at[0] - frame / 2, prop.at[1], frame / 2 - prop.at[2]]}
          // Its front is +z, a figure's -z.
          rotation-y={facing(prop.at, prop.face) + Math.PI}
          dispose={null}
        />
      ))}
    </>
  );
}

/** Something printed on something: card, in the colours of a clearance sale. */
function print(text: string, paper: string, ink: string, wide: number, high: number) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [512, Math.round((512 * high) / wide)];
  const context = canvas.getContext('2d')!;
  context.fillStyle = paper;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = ink;
  context.lineWidth = 14;
  context.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);
  context.fillStyle = ink;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  let size = canvas.height * 0.5;
  do context.font = `900 ${size}px "Arial Black", Arial, sans-serif`;
  while (context.measureText(text).width > 420 && (size -= 6) > 20);
  context.fillText(text, canvas.width / 2, canvas.height / 2 + size * 0.05);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function buildProp(prop: Prop) {
  const group = new Group();
  const mine: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(thing: T) => {
    mine.push(thing);
    return thing;
  };
  const add = (
    geometry: BoxGeometry | CylinderGeometry | PlaneGeometry,
    material: MeshStandardMaterial,
    [x, y, z]: Point,
    to = group,
  ) => {
    const mesh = new Mesh(keep(geometry), material);
    mesh.position.set(x, y, z);
    mesh.raycast = () => {};
    to.add(mesh);
    return mesh;
  };
  let lid: Group | null = null;
  if (prop.kind === 'tag') {
    const [wide, high] = [4 * (prop.size ?? 1), 2.2 * (prop.size ?? 1)];
    const map = keep(print(prop.text, '#ffd83d', '#c91a09', wide, high));
    const card = keep(new MeshStandardMaterial({ map, side: DoubleSide, roughness: 0.5 }));
    const stick = keep(new MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.4 }));
    add(new CylinderGeometry(0.12, 0.12, 3, 8), stick, [0, 1.5, -0.1]);
    add(new PlaneGeometry(wide, high), card, [0, 3 + high / 2 - 0.4, 0]);
  } else {
    const [wide, high, deep] = [5.2, 3.1, 3.6];
    const cardboard = keep(new MeshStandardMaterial({ color: '#b98a55', roughness: 0.9 }));
    const map = keep(print(prop.text, '#c99a63', '#7a1f12', wide, high));
    const front = keep(new MeshStandardMaterial({ map, roughness: 0.9 }));
    add(new BoxGeometry(wide, 0.2, deep), cardboard, [0, 0.1, 0]);
    add(new BoxGeometry(wide, high, 0.15), cardboard, [0, high / 2, -deep / 2]);
    add(new BoxGeometry(wide, high, 0.15), cardboard, [0, high / 2, deep / 2]);
    add(new PlaneGeometry(wide, high), front, [0, high / 2, deep / 2 + 0.09]);
    for (const side of [-1, 1])
      add(new BoxGeometry(0.15, high, deep), cardboard, [(side * wide) / 2, high / 2, 0]);
    // Tall enough to shut over a hat. It turns about the back's top edge.
    lid = new Group();
    lid.position.set(0, high, -deep / 2);
    group.add(lid);
    add(new BoxGeometry(wide + 0.3, 0.2, deep + 0.3), cardboard, [0, 0.1, deep / 2], lid);
  }
  return {
    group,
    prop,
    lid,
    dispose: () => {
      for (const thing of mine) thing.dispose();
    },
  };
}
