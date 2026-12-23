import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  CircleGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  MeshBasicMaterial,
  PointLight,
  SphereGeometry,
  Vector3,
} from 'three';
import { PLATE_HEIGHT } from '@brick-workshop/engine';
import type { DayClock, Weather } from '@brick-workshop/game/sky.ts';
import type { WalkProbe } from '@brick-workshop/walk/walk-view';
import { toScene, toWorld } from '@brick-workshop/game/frame.ts';
import { isUnder } from '../../world/metro/under.ts';
import { lampLevel, streetLights } from '../../world/city/lights.ts';
import type { StreetLight } from '../../world/city/lights.ts';
import { FLASH } from '../wrecks/Blasts.tsx';
import type { Fireworks } from '../wrecks/Blasts.tsx';
import { gloom } from '../weather/weather.ts';

/**
 * The city's lights at night. Every light about glows and throws a pool on the ground, which costs
 * next to nothing, and brightens slowly as the player nears. One real light falls on cars, walls and
 * people: it glides along between the lampposts round the player rather than jump from one to the
 * next. Rain and mist make the lamps glow by day; the pools and the real light wait for dusk.
 */

/** Studs away at which a light starts to show, and at which it is as bright as it gets. */
const SEEN = 260;
const FULL = 110;
const MOST = 400;
/** How far a lamppost pulls at the real light, in studs, and how quickly that follows. */
const PULL = 50;
const FOLLOW = 5;
/** The colour of a blast, which takes the real light for as long as it flashes. */
const BLAZE = new Color('#ffb35c');
const WARM = new Color('#ffc878');
/** What the lampposts glow in: warm mostly, with a street in pink, teal or violet here and there. */
const [PINK, TEAL, VIOLET] = [new Color('#ff3f9f'), new Color('#2fdfe8'), new Color('#a06bff')];
const NEON = [WARM, PINK, WARM, TEAL, WARM, VIOLET, WARM, TEAL] as const;
/** A light's own colour, the same every night; whole streets of them have one. */
function tintOf({ kind, x, z }: StreetLight) {
  if (kind === 'flood') return WARM;
  if (kind === 'tower') return TEAL;
  const at = Math.floor(x / 90) * 7 + Math.floor(z / 90) * 13;
  return NEON[((at % NEON.length) + NEON.length) % NEON.length]!;
}
const DARK = new Color(0, 0, 0);
const POOL = { lamp: 12, tower: 10, flood: 28, glim: 13 } as const;

export function StreetLights({
  seed,
  frame,
  clock,
  probe,
  broken,
  fireworks,
  weather,
}: {
  seed: number;
  frame: number;
  clock: DayClock;
  probe: { current: WalkProbe | null };
  /** The structures knocked down since the player came by. */
  broken: ReadonlyMap<string, unknown>;
  fireworks: Fireworks;
  weather: { readonly current: Weather };
}) {
  // Kept for as long as the page is open, and never disposed: the loading screen waits for these
  // materials to compile, and would wait in vain for one thrown away by a remount.
  const rig = useMemo(() => {
    const group = new Group();
    const glow = new MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: AdditiveBlending,
      // They fade with distance by themselves; fog would light them up in its own colour.
      fog: false,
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
      // From the start, since the materials are compiled with it.
      for (let i = 0; i < MOST; i++) mesh.setColorAt(i, DARK);
      mesh.raycast = () => {};
      group.add(mesh);
    }
    // One, and always in the scene, dark by day: every light is worked out for every pixel, lit or
    // not (six of these took the game from sixty frames a second to ten), and adding one later
    // would recompile every material.
    const real = new PointLight(WARM, 0, 60, 1.5);
    group.add(real);
    return { group, bulbs, pools, glow, pool, real };
  }, []);
  const seen = useMemo(
    () => ({ x: Infinity, z: Infinity, broken: -1, near: [] as StreetLight[] }),
    [],
  );
  const matrix = useMemo(() => new Matrix4(), []);
  const [shade, nearest] = useMemo(() => [new Color(), new Color()], []);
  /** Where the real light is heading and how strong it is there, eased from frame to frame. */
  const glide = useMemo(
    () => ({ at: new Vector3(), to: new Vector3(), strength: 0, color: new Color() }),
    [],
  );
  /** Frames drawn empty at first, so that rain by day finds the shaders ready. */
  const warming = useRef(30);
  useFrame((_, delta) => {
    const walker = probe.current?.walker;
    if (!walker) return;
    const dusk = isUnder(toWorld(walker, frame).z) ? 1 : lampLevel(clock.time);
    const level = Math.max(dusk, gloom(weather.current) * 0.5);
    rig.group.visible = true;
    const warm = warming.current-- > 0;
    rig.bulbs.visible = level > 0 || warm;
    // By day the pools would hardly show, and there are a lot of them to draw over.
    rig.pools.visible = dusk > 0 || warm;
    rig.glow.opacity = level * 0.9;
    rig.pool.opacity = level * 0.85;
    const { flash } = fireworks;
    const blazing = flash.left > 0;
    if (blazing) {
      rig.real.color.copy(BLAZE);
      rig.real.position.copy(flash.at);
      rig.real.intensity = (flash.left / FLASH) ** 2 * 900;
    } else if (!dusk) rig.real.intensity = 0;
    if (!level) return void (glide.strength = 0);
    const { x, z } = toWorld(walker, frame);
    if (Math.hypot(x - seen.x, z - seen.z) > 6 || seen.broken !== broken.size) {
      Object.assign(seen, { x, z, broken: broken.size });
      const far = (light: StreetLight) => Math.hypot(light.x - x, light.z - z);
      seen.near = streetLights(seed)
        .filter((light) => far(light) < SEEN && !broken.has(light.id))
        .sort((a, b) => far(a) - far(b))
        .slice(0, MOST);
      seen.near.forEach((light, index) => {
        const { x: sx, z: sz } = toScene(light, frame);
        const size = light.kind === 'flood' ? 3 : light.kind === 'glim' ? 0.7 : 1;
        matrix.makeScale(size, size, size).setPosition(sx, light.top * PLATE_HEIGHT, sz);
        rig.bulbs.setMatrixAt(index, matrix);
        const pool = light.pool ?? { x: light.x, z: light.z, wide: POOL[light.kind] };
        const { x: px, z: pz } = toScene(pool, frame);
        matrix.makeScale(pool.wide, 1, pool.wide).setPosition(
          px,
          // Over the grass's studs, on the pitch.
          light.foot * PLATE_HEIGHT + (light.pool ? 0.25 : 0.08),
          pz,
        );
        rig.pools.setMatrixAt(index, matrix);
      });
      for (const mesh of [rig.bulbs, rig.pools]) {
        mesh.count = seen.near.length;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    // Every frame, so that no light is seen to switch on or off.
    let [pull, strongest] = [0, 0];
    glide.to.set(0, 0, 0);
    seen.near.forEach((light, index) => {
      const away = Math.hypot(light.x - x, light.z - z);
      const shown = MathUtils.smoothstep(SEEN - away, 0, SEEN - FULL);
      const tint = tintOf(light);
      shade.copy(tint).multiplyScalar(shown);
      rig.bulbs.setColorAt(index, shade);
      // Those on the pitch lie over one another.
      if (light.pool) shade.multiplyScalar(0.16);
      rig.pools.setColorAt(index, shade);
      if (away >= PULL) return;
      const weight = (1 - away / PULL) ** 3;
      pull += weight;
      // The nearest one's own colour: a mix of a few would be a dull grey.
      if (weight > strongest) {
        strongest = weight;
        nearest.copy(tint);
      }
      const { x: lx, z: lz } = toScene(light, frame);
      glide.to.x += lx * weight;
      glide.to.y += (light.top * PLATE_HEIGHT + 0.6) * weight;
      glide.to.z += lz * weight;
    });
    rig.bulbs.instanceColor!.needsUpdate = rig.pools.instanceColor!.needsUpdate = true;
    const ease = 1 - Math.exp(-FOLLOW * delta);
    if (pull > 0) {
      glide.to.divideScalar(pull);
      // Out of the dark it starts where it belongs; after that it only glides.
      if (glide.strength < 0.01) {
        glide.at.copy(glide.to);
        glide.color.copy(nearest);
      } else {
        glide.at.lerp(glide.to, ease);
        glide.color.lerp(nearest, ease);
      }
    }
    glide.strength += (Math.min(1, pull * 1.6) - glide.strength) * ease;
    if (blazing) return;
    rig.real.color.copy(glide.color);
    rig.real.position.copy(glide.at);
    rig.real.intensity = dusk * 170 * glide.strength;
  });
  return <primitive object={rig.group} />;
}
