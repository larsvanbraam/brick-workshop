import { useEffect, useMemo, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Fog,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';
import { PLATE_HEIGHT } from '@brick-workshop/engine';
import type { WalkWorld } from '@brick-workshop/walk/walk';
import type { WalkProbe } from '@brick-workshop/walk/walk-view';
import { brickamiColumn } from '../world/column.ts';
import { RainSound } from './rain-sound.ts';
import type { Climate } from './weather.ts';

/**
 * Rain round the camera, its splashes on the ground round the player, and its sound. The drops are
 * one draw call, moved by the graphics card; the splashes one more. Under a roof none falls, and
 * while it is dry it all sleeps.
 */

const LAYER = 3 * PLATE_HEIGHT;
const DROPS = 7000;
/** The box of rain that goes round with the camera, and how far ahead of it its middle is. */
const BOX = new Vector3(44, 30, 44);
const AHEAD = 14;
/** How fast a drop falls and is blown, in studs a second. */
const FALL = 42;
const WIND = { x: 7, z: 3 };
/** How much of the camera's own speed the drops lean against. */
const LEAN = 0.6;
const SPLASHES = 180;
const LIFE = 0.35;
/** How far round the player splashes land, in studs. */
const ROUND = 24;
/** Frames the empty meshes are drawn at first, so that their shaders are ready for the first drop. */
const WARM = 30;
/** Where a roof is looked for, round the player: most of these have to be under it. */
const OVERHEAD = [
  [0, 0],
  [1.6, 0],
  [-1.6, 0],
  [0, 1.6],
  [0, -1.6],
] as const;

const DROP_VERTEX = /* glsl */ `
  attribute vec4 drop;
  uniform vec3 box;
  uniform vec3 middle;
  uniform vec3 shift;
  uniform vec3 fall;
  varying float vShow;
  void main() {
    // A few speeds, each a simple share of the fall's, so that the shift can be wrapped.
    float pace = 1.0 + floor(drop.w * 3.0) * 0.25;
    vec3 at = mod(drop.xyz * box + shift * pace - middle + box * 0.5, box) + middle - box * 0.5;
    vec3 away = cameraPosition - at;
    float far = length(away);
    vec3 along = normalize(fall);
    vec3 side = normalize(cross(along, away)) * max(0.018, far * 0.001);
    at += side * position.x - along * position.y * (1.1 + drop.w * 0.9);
    vShow = smoothstep(3.0, 14.0, far) * (1.0 - smoothstep(box.x * 0.3, box.x * 0.5, length(at.xz - middle.xz)))
      * (1.0 - position.y * 0.8);
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }
`;
const DROP_FRAGMENT = /* glsl */ `
  uniform vec3 color;
  uniform float opacity;
  varying float vShow;
  void main() {
    gl_FragColor = vec4(color, vShow * opacity);
    #include <colorspace_fragment>
  }
`;
const SPLASH_VERTEX = /* glsl */ `
  attribute vec4 spot;
  uniform float now;
  uniform float life;
  varying vec2 vAt;
  varying float vAge;
  void main() {
    vAge = clamp((now - spot.w) / life, 0.0, 1.0);
    vAt = position.xz;
    vec3 at = spot.xyz + position * (0.08 + 0.28 * vAge);
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }
`;
const SPLASH_FRAGMENT = /* glsl */ `
  uniform vec3 color;
  uniform float opacity;
  varying vec2 vAt;
  varying float vAge;
  void main() {
    float r = length(vAt);
    float ring = smoothstep(0.45, 0.75, r) * (1.0 - smoothstep(0.8, 1.0, r));
    gl_FragColor = vec4(color, ring * (1.0 - vAge) * opacity);
    #include <colorspace_fragment>
  }
`;

function createRain() {
  const drops = new InstancedBufferGeometry();
  drops.setAttribute(
    'position',
    new Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3),
  );
  drops.setIndex([0, 1, 2, 0, 2, 3]);
  const seeds = Float32Array.from({ length: DROPS * 4 }, () => Math.random());
  drops.setAttribute('drop', new InstancedBufferAttribute(seeds, 4));
  drops.instanceCount = 0;
  const color = new Color();
  const material = new ShaderMaterial({
    vertexShader: DROP_VERTEX,
    fragmentShader: DROP_FRAGMENT,
    uniforms: {
      box: { value: BOX },
      middle: { value: new Vector3() },
      shift: { value: new Vector3() },
      fall: { value: new Vector3(WIND.x, -FALL, WIND.z) },
      color: { value: color },
      opacity: { value: 0 },
    },
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  const rings = new InstancedBufferGeometry();
  rings.setAttribute(
    'position',
    new Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3),
  );
  rings.setIndex([0, 1, 2, 0, 2, 3]);
  // All long over, so that each is thrown anew as soon as it rains.
  const spots = new InstancedBufferAttribute(new Float32Array(SPLASHES * 4).fill(-LIFE), 4);
  spots.setUsage(DynamicDrawUsage);
  rings.setAttribute('spot', spots);
  rings.instanceCount = 0;
  const ringed = new ShaderMaterial({
    vertexShader: SPLASH_VERTEX,
    fragmentShader: SPLASH_FRAGMENT,
    uniforms: {
      now: { value: 0 },
      life: { value: LIFE },
      color: { value: color },
      opacity: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const group = new Group();
  const falling = new Mesh(drops, material);
  const landing = new Mesh(rings, ringed);
  for (const mesh of [falling, landing]) {
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    mesh.renderOrder = 5;
    group.add(mesh);
  }
  return { group, falling, landing, drops, rings, spots, material, ringed, color };
}

export function Rain({
  weather,
  probe,
  walk,
  seed,
  frame,
  playing,
}: {
  weather: Climate;
  probe: { current: WalkProbe | null };
  walk: WalkWorld;
  seed: number;
  frame: number;
  playing: boolean;
}) {
  // Kept for as long as the page is open, and never disposed, like the street lights' rig.
  const rig = useMemo(() => createRain(), []);
  const [sound] = useState(() => new RainSound());
  useEffect(() => () => sound.stop(), [sound]);
  const state = useMemo(
    () => ({
      frames: 0,
      was: new Vector3(Infinity, 0, 0),
      speed: new Vector3(),
      ahead: new Vector3(),
      covered: false,
      look: 0,
      /** How far under cover, eased. */
      cover: 0,
      strikes: weather.strikes,
    }),
    [weather],
  );
  useFrame(({ camera, scene }, delta) => {
    const step = Math.min(delta, 0.1);
    const amount = weather.current.rain;
    const walker = probe.current?.walker;
    if (weather.strikes !== state.strikes) {
      state.strikes = weather.strikes;
      if (playing) sound.thunder(1 + Math.random() * 1.5, state.cover);
    }
    const warming = ++state.frames < WARM;
    if (!walker || amount <= 0.01) {
      rig.falling.visible = rig.landing.visible = warming;
      rig.drops.instanceCount = rig.rings.instanceCount = 0;
      state.was.x = Infinity;
      return sound.set(0, 0);
    }
    state.look -= step;
    if (state.look <= 0) {
      state.look = 0.25;
      // With some width: a point on the seam between two bricks is in neither.
      const under = OVERHEAD.filter(([dx, dz]) => {
        const [x, z] = [walker.x + dx, walker.z + dz];
        const above = { minY: walker.y + 6, maxY: walker.y + 60 };
        return (
          walk.query({ minX: x - 0.3, maxX: x + 0.3, minZ: z - 0.3, maxZ: z + 0.3, ...above })
            .length > 0
        );
      });
      state.covered = under.length >= 3;
    }
    state.cover += ((state.covered ? 1 : 0) - state.cover) * Math.min(1, step * 4);
    const open = 1 - state.cover;
    sound.set(playing ? amount : 0, state.cover);
    rig.falling.visible = rig.landing.visible = warming || open > 0.02;

    // The camera's speed, smoothed: a jump is not one.
    const { was, speed, ahead } = state;
    if (step > 0 && was.distanceTo(camera.position) < 8)
      speed.lerp(was.subVectors(camera.position, was).divideScalar(step), Math.min(1, step * 6));
    else speed.set(0, 0, 0);
    was.copy(camera.position);
    camera.getWorldDirection(ahead).setY(0).normalize();
    const { uniforms } = rig.material;
    const gust = 1 + weather.current.cloud * amount;
    const shift = uniforms.shift!.value as Vector3;
    shift.x += WIND.x * gust * step;
    shift.y -= FALL * step;
    shift.z += WIND.z * gust * step;
    // Four boxes hold a whole number of every drop's falls.
    shift.set(shift.x % (BOX.x * 4), shift.y % (BOX.y * 4), shift.z % (BOX.z * 4));
    (uniforms.fall!.value as Vector3)
      .set(WIND.x * gust, -FALL, WIND.z * gust)
      .addScaledVector(speed, -LEAN);
    (uniforms.middle!.value as Vector3).copy(camera.position).addScaledVector(ahead, AHEAD);
    uniforms.opacity!.value = 0.6 * open;
    rig.drops.instanceCount = Math.round(DROPS * (0.3 + 0.7 * amount));
    // Lit as the air is, and never quite lost in the dark.
    if (scene.fog instanceof Fog)
      rig.color.copy(scene.fog.color).multiplyScalar(1.25).addScalar(0.09);

    const now = (rig.ringed.uniforms.now!.value += step) as number;
    rig.ringed.uniforms.opacity!.value = 0.6 * open * Math.min(1, amount * 2);
    rig.rings.instanceCount = SPLASHES;
    const spots = rig.spots.array as Float32Array;
    let thrown = Math.ceil((SPLASHES / LIFE) * step);
    for (let i = 0; i < SPLASHES && thrown > 0; i++) {
      if (now - spots[i * 4 + 3]! < LIFE) continue;
      thrown--;
      const x = walker.x + ahead.x * 6 + (Math.random() - 0.5) * ROUND * 2;
      const z = walker.z + ahead.z * 6 + (Math.random() - 0.5) * ROUND * 2;
      const column = brickamiColumn(seed, Math.floor(x + frame / 2), Math.floor(frame / 2 - z));
      const ground = Math.max(column.height, column.water) * LAYER;
      // On whatever is highest there, as far up as the player is.
      let top = ground;
      for (const box of walk.query({
        minX: x,
        maxX: x,
        minZ: z,
        maxZ: z,
        minY: ground + 0.01,
        maxY: walker.y + 3,
      }))
        top = Math.max(top, box.maxY);
      spots.set([x, top + 0.08, z, now - Math.random() * step], i * 4);
    }
    rig.spots.needsUpdate = true;
  });
  return <primitive object={rig.group} />;
}
