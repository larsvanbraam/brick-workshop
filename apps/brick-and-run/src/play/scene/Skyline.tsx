import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Fog,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';
import { NEON_SKY } from '../../look/sky.ts';
import { fogRange, overcast, skyAt } from '@brick-workshop/game/sky.ts';
import type { DayClock, Weather } from '@brick-workshop/game/sky.ts';
import { LAYER, toScene, topOf } from '@brick-workshop/game/frame.ts';
import { brickamiColumn } from '../../world/map/column.ts';
import { MOUNTAIN } from '../../world/places/wild.ts';

/**
 * Mount Brickmore from afar. The world is only drawn as far as the fog, so without this the mountain
 * would appear out of nowhere: a coarse shape of it stands behind the city from anywhere, hazy, and
 * gives way to the bricks as you come near.
 */

/** Studs between the points of the shape. */
const STEP = 14;
const COLORS = { forest: '#2f6b35', meadow: '#5c9a45', rock: '#8b8f92', snow: '#f1f5f8' } as const;

const vertexShader = /* glsl */ `
  attribute vec3 color;
  varying vec3 vColor;
  varying float vAway;
  void main() {
    vColor = color;
    vec3 at = (modelMatrix * vec4(position, 1.0)).xyz;
    vec3 from = at - cameraPosition;
    vAway = length(from);
    // What lies past the camera's reach is drawn within it, as large as it would look out there.
    float drawn = vAway < 500.0 ? vAway : 500.0 + (vAway - 500.0) * 0.03;
    gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + from / vAway * drawn, 1.0);
  }
`;
const fragmentShader = /* glsl */ `
  uniform vec3 horizon;
  uniform vec3 light;
  uniform float fogNear;
  uniform float fogFar;
  uniform float veil;
  varying vec3 vColor;
  varying float vAway;
  float noise(vec2 pixel) {
    return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
  }
  void main() {
    // The bricks take over well inside the fog, a grain at a time.
    if (smoothstep(fogNear, fogNear + (fogFar - fogNear) * 0.5, vAway) <= noise(gl_FragCoord.xy)) discard;
    float most = mix(mix(0.55, 0.8, smoothstep(300.0, 1500.0, vAway)), 1.0, veil);
    float haze = min(smoothstep(fogNear, fogFar, vAway), most);
    gl_FragColor = vec4(mix(vColor * light, horizon, haze), 1.0);
    #include <colorspace_fragment>
  }
`;

function shape(seed: number, frame: number) {
  const { x0, x1, z0, z1 } = MOUNTAIN;
  const [wide, deep] = [Math.ceil((x1 - x0) / STEP) + 1, Math.ceil((z1 - z0) / STEP) + 1];
  const points: number[] = [];
  const shades: number[] = [];
  const sun = new Vector3(0.5, 0.75, 0.4).normalize();
  const [normal, color] = [new Vector3(), new Color()];
  const cells = Array.from({ length: wide * deep }, (_, i) => {
    const [x, z] = [x0 + (i % wide) * STEP, z0 + Math.floor(i / wide) * STEP];
    return { x, z, ...brickamiColumn(seed, Math.round(x), Math.round(z)) };
  });
  const height = (i: number, j: number) =>
    cells[Math.min(deep - 1, Math.max(0, j)) * wide + Math.min(wide - 1, Math.max(0, i))]!.height;
  cells.forEach((cell, index) => {
    const [i, j] = [index % wide, Math.floor(index / wide)];
    // Under the ground at the foot, where only the city is to be seen.
    const up = topOf(cell);
    const { x, z } = toScene(cell, frame);
    points.push(x, up < 9 ? -4 : up, z);
    normal
      .set(
        height(i - 1, j) - height(i + 1, j),
        (2 * STEP) / LAYER,
        height(i, j + 1) - height(i, j - 1),
      )
      .normalize();
    const { biome } = cell;
    color
      .set(
        biome === 'snow' || biome === 'rock' || biome === 'meadow' ? COLORS[biome] : COLORS.forest,
      )
      .multiplyScalar(0.35 + 0.75 * Math.max(0, normal.dot(sun)));
    shades.push(color.r, color.g, color.b);
  });
  const faces: number[] = [];
  for (let j = 0; j + 1 < deep; j++)
    for (let i = 0; i + 1 < wide; i++) {
      const at = j * wide + i;
      faces.push(at, at + 1, at + wide, at + 1, at + wide + 1, at + wide);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(shades, 3));
  geometry.setIndex(faces);
  return geometry;
}

export function Skyline({
  seed,
  frame,
  clock,
  weather,
}: {
  seed: number;
  frame: number;
  clock: DayClock;
  weather: { readonly current: Weather };
}) {
  // Never disposed, like the street lights' rig.
  const mesh = useMemo(() => {
    const material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        horizon: { value: new Color() },
        light: { value: new Color() },
        fogNear: { value: 100 },
        fogFar: { value: 250 },
        veil: { value: 0 },
      },
    });
    const mountain = new Mesh(shape(seed, frame), material);
    mountain.frustumCulled = false;
    mountain.raycast = () => {};
    return mountain;
  }, [seed, frame]);
  useFrame(({ scene }) => {
    const { uniforms } = mesh.material;
    const sky = overcast(skyAt(clock.time, NEON_SKY), weather.current);
    const { cloud, fog } = weather.current;
    uniforms.horizon!.value.copy(sky.horizon);
    uniforms.veil!.value = Math.max(fog, cloud * 0.6);
    uniforms
      .light!.value.copy(sky.key.color)
      .multiplyScalar(Math.min(1, sky.key.intensity * 0.32))
      .addScalar(0.02);
    if (scene.fog instanceof Fog) {
      // Where the fog would be on a clear day: the coarse shape never comes nearer than that.
      const clear = fogRange(1);
      const thick = fogRange(1, fog);
      uniforms.fogNear!.value = (scene.fog.near * clear.near) / thick.near;
      uniforms.fogFar!.value = (scene.fog.far * clear.far) / thick.far;
    }
  });
  return <primitive object={mesh} />;
}
