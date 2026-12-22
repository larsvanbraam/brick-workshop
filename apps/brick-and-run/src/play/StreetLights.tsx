import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  CircleGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PointLight,
  SphereGeometry,
} from 'three';
import { PLATE_HEIGHT } from '@brick-workshop/engine';
import type { DayClock } from '@brick-workshop/game/sky.ts';
import type { WalkProbe } from '@brick-workshop/walk/walk-view';
import { lampLevel, streetLights } from '../world/lights.ts';
import type { StreetLight } from '../world/lights.ts';
import { FLASH } from './Blasts.tsx';
import type { Fireworks } from './Blasts.tsx';

/**
 * The city's lights at night. Every light about glows and throws a pool on the ground, which costs
 * next to nothing; the nearest to the player is a real light that falls on cars, walls and people.
 */

const SEEN = 170;
const MOST = 160;
/** The colour of a blast, which takes the real light for as long as it flashes. */
const BLAZE = new Color('#ffb35c');
const WARM = '#ffc878';
const POOL = { lamp: 12, tower: 10, flood: 28 } as const;

export function StreetLights({
  seed,
  frame,
  clock,
  probe,
  broken,
  fireworks,
}: {
  seed: number;
  frame: number;
  clock: DayClock;
  probe: { current: WalkProbe | null };
  /** The structures knocked down since the player came by. */
  broken: ReadonlyMap<string, unknown>;
  fireworks: Fireworks;
}) {
  // Kept for as long as the page is open, and never disposed: the loading screen waits for these
  // materials to compile, and would wait in vain for one thrown away by a remount.
  const rig = useMemo(() => {
    const group = new Group();
    const glow = new MeshBasicMaterial({
      color: WARM,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const bulbs = new InstancedMesh(new SphereGeometry(0.75, 12, 8), glow, MOST);
    // Bright in the middle, nothing at the rim.
    const disc = new CircleGeometry(1, 28);
    disc.rotateX(-Math.PI / 2);
    const count = disc.getAttribute('position').count;
    const shades = Array.from({ length: count }, (_, i) => (i === 0 ? [1, 1, 1] : [0, 0, 0]));
    disc.setAttribute('color', new Float32BufferAttribute(shades.flat(), 3));
    const pool = glow.clone();
    pool.vertexColors = true;
    pool.polygonOffset = true;
    pool.polygonOffsetFactor = -2;
    const pools = new InstancedMesh(disc, pool, MOST);
    for (const mesh of [bulbs, pools]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.raycast = () => {};
      group.add(mesh);
    }
    // One, and always in the scene, dark by day: every light is worked out for every pixel, lit or
    // not (six of these took the game from sixty frames a second to ten), and adding one later
    // would recompile every material.
    const real = new PointLight(new Color(WARM), 0, 45, 1.5);
    group.add(real);
    return { group, bulbs, pools, glow, pool, real };
  }, []);
  const seen = useMemo(
    () => ({ x: Infinity, z: Infinity, broken: -1, near: [] as StreetLight[] }),
    [],
  );
  const matrix = useMemo(() => new Matrix4(), []);
  useFrame(() => {
    const walker = probe.current?.walker;
    if (!walker) return;
    const level = lampLevel(clock.time);
    rig.group.visible = true;
    rig.bulbs.visible = rig.pools.visible = level > 0;
    rig.glow.opacity = level * 0.9;
    rig.pool.opacity = level * 0.85;
    const { flash } = fireworks;
    const blazing = flash.left > 0;
    if (blazing) {
      rig.real.color.copy(BLAZE);
      rig.real.position.copy(flash.at);
      rig.real.intensity = (flash.left / FLASH) ** 2 * 900;
    } else if (!level) rig.real.intensity = 0;
    if (!level) return;
    const [x, z] = [walker.x + frame / 2, frame / 2 - walker.z];
    if (Math.hypot(x - seen.x, z - seen.z) > 6 || seen.broken !== broken.size) {
      Object.assign(seen, { x, z, broken: broken.size });
      const far = (light: StreetLight) => Math.hypot(light.x - x, light.z - z);
      seen.near = streetLights(seed)
        .filter((light) => far(light) < SEEN && !broken.has(light.id))
        .sort((a, b) => far(a) - far(b))
        .slice(0, MOST);
      seen.near.forEach((light, index) => {
        const [sx, sz] = [light.x - frame / 2, frame / 2 - light.z];
        const size = light.kind === 'flood' ? 3 : 1;
        matrix.makeScale(size, size, size).setPosition(sx, light.top * PLATE_HEIGHT, sz);
        rig.bulbs.setMatrixAt(index, matrix);
        const wide = POOL[light.kind];
        matrix.makeScale(wide, 1, wide).setPosition(sx, light.foot * PLATE_HEIGHT + 0.08, sz);
        rig.pools.setMatrixAt(index, matrix);
      });
      for (const mesh of [rig.bulbs, rig.pools]) {
        mesh.count = seen.near.length;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    if (blazing) return;
    const lamp = seen.near[0];
    if (!lamp) return void (rig.real.intensity = 0);
    rig.real.color.set(WARM);
    rig.real.position.set(lamp.x - frame / 2, lamp.top * PLATE_HEIGHT + 0.6, frame / 2 - lamp.z);
    // Dark by the time the next lamp is the nearer, so it does not jump from one to the other.
    const away = Math.hypot(lamp.x - x, lamp.z - z);
    const next = seen.near[1];
    const lead = next ? Math.hypot(next.x - x, next.z - z) - away : 10;
    rig.real.intensity =
      level * 170 * Math.max(0, Math.min(1, lead / 5)) * Math.max(0, 1 - away / 60);
  });
  return <primitive object={rig.group} />;
}
