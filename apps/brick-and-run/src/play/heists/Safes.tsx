import { useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import type { WalkProbe } from '@brick-workshop/walk/walk-view';
import { LAYER, toScene, toWorld } from '@brick-workshop/game/frame.ts';
import { SAFES } from '../../world/places/safes.ts';
import type { Safe } from '../../world/places/safes.ts';

/** The safes: a box, a door that swings, a dial that turns while somebody is at it, and what is in it. */

/** How far off they are drawn, and how far a door opens, in radians. */
const [SEEN, WIDE_OPEN] = [120, 2.1];

function build({ size: { wide, deep, high } }: Safe) {
  const steel = new MeshStandardMaterial({ color: '#76818c', roughness: 0.4, metalness: 0.1 });
  const bright = new MeshStandardMaterial({ color: '#c3cad1', roughness: 0.3, metalness: 0.1 });
  const dark = new MeshStandardMaterial({ color: '#0b0d10', roughness: 0.9 });
  const gold = new MeshStandardMaterial({ color: '#ffc928', roughness: 0.3, emissive: '#5a3d00' });
  const root = new Group();
  const box = (
    to: Group,
    material: MeshStandardMaterial,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
  ) => {
    const mesh = new Mesh(new BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.raycast = () => {};
    to.add(mesh);
    return mesh;
  };
  const thick = 0.22 * (wide / 2.8);
  // Four sides and a back, with its door at +z.
  for (const side of [-1, 1])
    box(root, steel, thick, high, deep, side * (wide - thick) * 0.5, high / 2, 0);
  for (const y of [thick / 2, high - thick / 2])
    box(root, steel, wide - thick * 2, thick, deep, 0, y, 0);
  box(root, dark, wide - thick * 2, high - thick * 2, 0.1, 0, high / 2, -deep / 2 + 0.1);
  const loot = new Group();
  // Gold bricks, two by four of course.
  const unit = wide / 7;
  for (let i = 0; i < 9; i++)
    box(
      loot,
      gold,
      unit * 1.7,
      unit * 0.7,
      unit,
      ((i % 3) - 1) * unit * 1.85,
      thick + unit * (0.4 + Math.floor(i / 3) * 0.75),
      0,
    );
  root.add(loot);
  const hinge = new Group();
  hinge.position.set(-wide / 2 + thick, 0, deep / 2 - thick);
  const [dw, dh] = [wide - thick * 2, high - thick * 2];
  box(hinge, steel, dw, dh, thick * 1.4, dw / 2, high / 2, 0);
  box(hinge, bright, dw * 0.86, dh * 0.88, 0.06, dw / 2, high / 2, thick * 0.72);
  const dial = new Group();
  dial.position.set(dw * 0.5, high * 0.58, thick * 0.9);
  const disc = new Mesh(new CylinderGeometry(wide * 0.13, wide * 0.15, 0.2, 24), steel);
  disc.rotation.x = Math.PI / 2;
  dial.add(disc);
  box(dial, gold, wide * 0.03, wide * 0.11, 0.06, 0, wide * 0.07, 0.11);
  hinge.add(dial);
  const wheel = new Group();
  wheel.position.set(dw * 0.5, high * 0.3, thick);
  for (let i = 0; i < 3; i++)
    box(wheel, steel, wide * 0.34, wide * 0.035, 0.1, 0, 0, 0.1).rotation.z = (i * Math.PI) / 3;
  hinge.add(wheel);
  root.add(hinge);
  return { root, hinge, dial, wheel, loot };
}

export function Safes({
  frame,
  probe,
  isOpen,
  turning,
}: {
  frame: number;
  probe: { current: WalkProbe | null };
  isOpen: (id: string) => boolean;
  /** The safe whose dial is being turned, and how far round it is. */
  turning: () => { id: string; at: number } | null;
}) {
  const { invalidate } = useThree();
  // Kept for as long as the page is open, like the street lights.
  const safes = useMemo(
    () =>
      SAFES.map((safe) => {
        const model = build(safe);
        const { x, z } = toScene(safe, frame);
        model.root.position.set(x, safe.layer * LAYER, z);
        // A door to the world's +z looks to the scene's -z.
        model.root.rotation.y = Math.PI - (safe.face * Math.PI) / 2;
        return { safe, ...model, ajar: isOpen(safe.id) ? 1 : 0, since: isOpen(safe.id) ? 9 : 0 };
      }),
    [frame, isOpen],
  );
  useFrame((_, delta) => {
    const walker = probe.current?.walker;
    if (!walker) return;
    const at = toWorld(walker, frame);
    const now = turning();
    for (const each of safes) {
      const { safe, root, hinge, dial, wheel, loot } = each;
      root.visible = Math.hypot(safe.x - at.x, safe.z - at.z) < SEEN;
      const open = isOpen(safe.id);
      each.since = open ? each.since + delta : 0;
      if (!root.visible) {
        each.ajar = open ? 1 : 0;
        continue;
      }
      const to = open ? 1 : 0;
      if (each.ajar !== to) {
        const way = Math.sign(to - each.ajar);
        each.ajar = Math.max(0, Math.min(1, each.ajar + way * delta * 1.1));
        invalidate();
      }
      // First the wheel, and then the door.
      wheel.rotation.z = Math.min(1, each.ajar * 3) * 2.2;
      const swing = Math.max(0, (each.ajar - 0.25) / 0.75);
      hinge.rotation.y = -WIDE_OPEN * (1 - (1 - swing) ** 2);
      // It is in the player's pockets soon enough.
      loot.visible = each.since < 1.6;
      if (now?.id === safe.id) {
        dial.rotation.z = -now.at * Math.PI * 2;
        invalidate();
      }
    }
  });
  return safes.map(({ safe, root }) => <primitive key={safe.id} object={root} />);
}
