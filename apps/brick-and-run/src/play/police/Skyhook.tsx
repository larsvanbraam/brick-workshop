import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  CircleGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import type { WalkProbe } from '@brick-workshop/walk/walk-view';
import type { Pilots } from '../traffic/pilots.ts';

/**
 * The Separators' searchlight: a cone from their helicopter to whoever it looks for. Drawn, not lit: a
 * real light is worked out for every pixel there is.
 */

const DOWN = new Vector3(0, -1, 0);
const WIDE = 5.5;

export function Skyhook({
  pilots,
  probe,
  covered,
}: {
  pilots: Pilots;
  probe: { current: WalkProbe | null };
  /** Whether the player is under something, where the light does not reach. */
  covered: { current: boolean };
}) {
  // Never disposed, like the street lights' rig.
  const rig = useMemo(() => {
    const group = new Group();
    const material = new MeshBasicMaterial({
      color: '#fff3cf',
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
      blending: AdditiveBlending,
      fog: false,
    });
    const cone = new CylinderGeometry(0.5, WIDE, 1, 24, 1, true);
    // From the lamp down. Only its outside is drawn: from within it is a glare over everything.
    cone.translate(0, -0.5, 0);
    const beam = new Mesh(cone, material);
    const lampGlow = material.clone();
    lampGlow.opacity = 0.9;
    const lamp = new Mesh(new SphereGeometry(0.7, 12, 8), lampGlow);
    const disc = new CircleGeometry(WIDE, 28);
    disc.rotateX(-Math.PI / 2);
    const count = disc.getAttribute('position').count;
    const shades = Array.from({ length: count }, (_, i) => (i ? 0.25 : 1)).flatMap((s) => [
      s,
      s,
      s,
    ]);
    disc.setAttribute('color', new Float32BufferAttribute(shades, 3));
    const spill = material.clone();
    spill.vertexColors = true;
    spill.opacity = 0.5;
    const spot = new Mesh(disc, spill);
    for (const mesh of [beam, spot, lamp]) {
      mesh.frustumCulled = false;
      mesh.raycast = () => {};
      group.add(mesh);
    }
    group.visible = false;
    return {
      group,
      beam,
      spot,
      lamp,
      at: new Vector3(),
      way: new Vector3(),
      turn: new Quaternion(),
    };
  }, []);
  useFrame((_, delta) => {
    const helicopter = pilots.skyhook();
    const walker = probe.current?.walker;
    rig.group.visible = helicopter !== null && walker !== undefined;
    if (!helicopter || !walker) return;
    // It sweeps about when it has lost them.
    const time = performance.now() / 700;
    const stray = covered.current ? 14 : 0.8;
    const goal = {
      x: walker.x + Math.cos(time) * stray,
      z: walker.z + Math.sin(time * 1.3) * stray,
    };
    const ease = Math.min(1, delta * 4);
    rig.at.x += (goal.x - rig.at.x) * ease;
    rig.at.z += (goal.z - rig.at.z) * ease;
    rig.at.y = walker.y + 0.12;
    rig.spot.position.copy(rig.at);
    rig.beam.position.set(helicopter.x, helicopter.y + 0.6, helicopter.z);
    rig.lamp.position.copy(rig.beam.position);
    rig.way.copy(rig.at).sub(rig.beam.position);
    rig.beam.scale.set(1, rig.way.length(), 1);
    rig.beam.quaternion.copy(rig.turn.setFromUnitVectors(DOWN, rig.way.normalize()));
  });
  return <primitive object={rig.group} />;
}
