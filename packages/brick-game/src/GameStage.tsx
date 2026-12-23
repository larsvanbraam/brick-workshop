import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  Object3D,
  PointLight,
  Points,
  PointsMaterial,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
  MathUtils,
} from 'three';
import {
  AMBIENT_OCCLUSION,
  DAYLIGHT,
  VIGNETTE_OFFSET,
  createStudioEnvironment,
} from '@brick-workshop/render/cinematic-look';
import { GradeEffect } from '@brick-workshop/render/grade';
import { MotionBlurEffect } from '@brick-workshop/render/motion-blur';
import { TiltShiftEffect } from '@brick-workshop/render/tilt-shift';
import type { TiltShiftMode } from '@brick-workshop/render/tilt-shift';
import { MINIFIG } from '@brick-workshop/walk/walk';
import type { WalkProbe } from '@brick-workshop/walk/walk-view';
import type { TiltShiftSetting } from './tilt-shift.ts';
import { random } from './world/noise.ts';
import { PLATE_HEIGHT } from '@brick-workshop/engine';
import { SHADOW_INTERVAL, requestShadows, takeShadowRequest } from './shadows.ts';
import { cloudShades, fogRange, overcast, skyAt } from './sky.ts';
import type { DayClock, Weather } from './sky.ts';
import { game } from './game.ts';
import type { Glow } from './world/glows.ts';
import type { Volcano } from './world/terrain.ts';

/** The lights near the walker besides the sun's. */
export interface Glows {
  fire: Glow | null;
  crystal: Glow | null;
}

/** The sky dome's radius: inside the camera's far plane, round wherever the camera is. */
const DOME = 480;
const STAR_COUNT = 1400;

const SKY_SHADER = {
  vertexShader: /* glsl */ `
    varying vec3 vDirection;
    void main() {
      vDirection = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 zenith;
    uniform vec3 horizon;
    uniform vec3 sun;
    uniform vec3 moon;
    uniform vec3 sunColor;
    uniform float sunDisc;
    uniform float arcadeSun;
    uniform vec4 band;
    uniform float moonDisc;
    uniform float cloud;
    uniform vec3 cloudLit;
    uniform vec3 cloudUnder;
    uniform vec2 drift;
    varying vec3 vDirection;
    float grain(vec2 at) {
      vec2 cell = floor(at);
      vec2 f = fract(at);
      f = f * f * (3.0 - 2.0 * f);
      vec4 n = fract(sin(vec4(0.0, 1.0, 57.0, 58.0) + dot(cell, vec2(1.0, 57.0))) * 43758.5453);
      return mix(mix(n.x, n.y, f.x), mix(n.z, n.w, f.x), f.y);
    }
    void main() {
      vec3 direction = normalize(vDirection);
      float height = direction.y;
      // Horizon colour low down, zenith colour overhead; under the horizon stays horizon-dark.
      vec3 color = mix(horizon, zenith, smoothstep(0.0, 0.55, max(height, 0.0)));
      color = mix(color, band.rgb, band.a * smoothstep(0.0, 0.16, height) * (1.0 - smoothstep(0.16, 0.5, height)));
      color = mix(color, horizon * 0.55, smoothstep(0.0, -0.25, height));
      // The sun: a bright disc in a soft glow that warms the sky round it.
      float toSun = max(dot(direction, sun), 0.0);
      color += sunColor * (pow(toSun, 600.0) * 3.0 + pow(toSun, 12.0) * 0.25) * sunDisc;
      color = mix(color, vec3(1.0, 0.98, 0.9) * 4.0, smoothstep(0.9993, 0.9996, toSun) * sunDisc * (1.0 - arcadeSun));
      // The arcade's sun: yellow into pink, with bars across its lower half that thin out upwards.
      if (arcadeSun > 0.0) {
        const float size = 0.15;
        float across = acos(min(toSun, 1.0)) / size;
        float up = (height - sun.y) / size;
        float gap = 0.62 * smoothstep(0.25, -0.95, up);
        float at = fract(up * 4.5);
        float soft = fwidth(up * 4.5);
        float bar = gap > 0.02 ? smoothstep(gap - soft, gap + soft, at) : 1.0;
        vec3 face = mix(vec3(1.0, 0.04, 0.22), vec3(1.0, 0.56, 0.03), smoothstep(-0.8, 0.5, up)) * 1.5;
        float edge = fwidth(across);
        float inside = 1.0 - smoothstep(1.0 - edge, 1.0 + edge, across);
        color = mix(color, face, inside * bar * arcadeSun * sunDisc);
      }
      // The moon: a pale disc with a faint halo.
      float toMoon = max(dot(direction, moon), 0.0);
      color += vec3(0.6, 0.7, 0.9) * pow(toMoon, 300.0) * 0.4 * moonDisc;
      color = mix(color, vec3(0.92, 0.94, 1.0) * 1.6, smoothstep(0.99955, 0.9998, toMoon) * moonDisc);
      // Clouds, as on a flat ceiling: more of them, and darker in the middle, as it gets worse.
      if (cloud > 0.0 && height > 0.0) {
        vec2 at = direction.xz / (height + 0.16) * 1.5 + drift;
        float thick = grain(at) * 0.55 + grain(at * 2.3) * 0.3 + grain(at * 5.3) * 0.15;
        float edge = 0.85 - 0.7 * cloud;
        vec3 shade = mix(cloudLit, cloudUnder, smoothstep(edge, edge + 0.45, thick));
        color = mix(color, shade, smoothstep(edge - 0.06, edge + 0.12, thick) * smoothstep(0.0, 0.18, height));
      }
      gl_FragColor = vec4(color, 1.0);
      #include <colorspace_fragment>
    }
  `,
};

/** Stars scattered over the upper sky, the same every night. */
function createStars() {
  const next = random(20261114);
  const positions = new Float32Array(STAR_COUNT * 3);
  const colors = new Float32Array(STAR_COUNT * 3);
  const tint = new Color();
  for (let index = 0; index < STAR_COUNT; index++) {
    // Uniform over the sphere, kept above a little below the horizon.
    const y = -0.1 + next() * 1.1;
    const around = next() * Math.PI * 2;
    const ring = Math.sqrt(1 - y * y);
    positions.set(
      [
        Math.cos(around) * ring * DOME * 0.95,
        y * DOME * 0.95,
        Math.sin(around) * ring * DOME * 0.95,
      ],
      index * 3,
    );
    // Mostly white, some faint and some a touch blue or warm.
    const brightness = 0.35 + next() ** 3 * 0.65;
    tint.setHSL(next() < 0.5 ? 0.6 : 0.1, 0.25 * next(), brightness);
    colors.set([tint.r, tint.g, tint.b], index * 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  const material = new PointsMaterial({
    size: 1.6,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    fog: false,
    opacity: 0,
  });
  return new Points(geometry, material);
}

/**
 * The world under a moving sky: a dome whose colours run from dawn through noon and dusk to
 * night, with the sun and moon on it and stars coming out after dark. One light casts shadows,
 * the sun by day and the moon by night, with a sky and ground fill, plastic reflections and a
 * little ambient occlusion in the joints. Shadows are redrawn as the light moves, a few times a
 * second rather than every frame.
 */
export function GameStage({
  size,
  view,
  shadowView,
  clock,
  volcano,
  volcanoes = true,
  caves = true,
  glows,
  motionBlur,
  tiltShift,
  probe,
  indoors,
  weather,
}: {
  /** The scene's frame: positions are centred on a board this size. */
  size: number;
  /** How far round the walker the world is drawn, in studs: the fog closes in before it. */
  view: number;
  /** How far round the walker the world is loaded in full: the shadows cover that. */
  shadowView: number;
  clock: DayClock;
  volcano: Volcano | null;
  /**
   * Whether the world has volcanoes, and caves with crystals. Every light in the scene is worked out
   * for every pixel, lit or not, so one that never shines is left out.
   */
  volcanoes?: boolean;
  caves?: boolean;
  /** The campfire and the cave crystals nearest the walker, each lit by a light of its own. */
  glows: Glows;
  /** How much of a frame's camera motion is smeared: 0 is none. */
  motionBlur: number;
  /** Which part of the picture stays sharp as the rest softens, if any. */
  tiltShift: TiltShiftSetting;
  /** The walker, whom the depth tilt-shift keeps in focus. */
  probe: { current: WalkProbe | null };
  /** Under a roof: lit the same day and night, with no sky and a dark distance. */
  indoors: boolean;
  /** The weather, read every frame; a clear sky without it. */
  weather?: { readonly current: Weather };
}) {
  const { gl, scene, invalidate } = useThree();
  const rig = useMemo(() => {
    const key = new DirectionalLight('#fff1dc', 2.6);
    key.castShadow = true;
    const camera = key.shadow.camera;
    // The shadows cover the ground near the walker, where they show, and follow it; further out
    // the fog softens everything anyway. Every redraw draws all of it, so it is kept small.
    const reach = shadowView * 0.6;
    camera.left = -reach;
    camera.right = reach;
    camera.top = reach;
    camera.bottom = -reach;
    camera.near = 1;
    camera.far = shadowView * 4;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    const target = new Object3D();
    key.target = target;
    const fill = new HemisphereLight('#d6e9ff', '#6b5b47', 1.1);
    const material = new ShaderMaterial({
      ...SKY_SHADER,
      uniforms: {
        zenith: { value: new Color() },
        horizon: { value: new Color() },
        sun: { value: new Vector3() },
        moon: { value: new Vector3() },
        sunColor: { value: new Color() },
        sunDisc: { value: 1 },
        arcadeSun: { value: 0 },
        band: { value: new Vector4() },
        moonDisc: { value: 0 },
        cloud: { value: 0 },
        cloudLit: { value: new Color() },
        cloudUnder: { value: new Color() },
        drift: { value: new Vector2() },
      },
      side: BackSide,
      depthWrite: false,
      fog: false,
    });
    const dome = new Mesh(new SphereGeometry(DOME, 48, 24), material);
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    dome.raycast = () => {};
    const stars = createStars();
    stars.renderOrder = -9;
    stars.frustumCulled = false;
    stars.raycast = () => {};
    const fog = new Fog('#bcd7ec', fogRange(view).near, fogRange(view).far);
    return { key, target, fill, dome, stars, fog };
  }, [view, shadowView]);
  /**
   * A warm light just over the crater's lava, lighting the rim and the slopes round it. It stays
   * in the scene, dark where there is no volcano: adding or taking out a light changes every lit
   * material's shader, and three would compile them all again as the walker crosses a region.
   */
  const glow = useMemo(() => new PointLight('#ff6a24', 0, 26, 2), []);
  useEffect(() => {
    if (volcano)
      glow.position.set(
        volcano.x + 0.5 - size / 2,
        (volcano.lake * 3 + 4) * PLATE_HEIGHT,
        size / 2 - volcano.z - 0.5,
      );
    invalidate();
  }, [glow, volcano, size, invalidate]);

  useEffect(
    () => () => {
      rig.dome.geometry.dispose();
      (rig.dome.material as ShaderMaterial).dispose();
      rig.stars.geometry.dispose();
      (rig.stars.material as PointsMaterial).dispose();
      rig.key.dispose();
    },
    [rig],
  );
  useEffect(() => () => glow.dispose(), [glow]);
  /**
   * A flickering warm light over the nearest campfire, and a cold one in the nearest cave's
   * chamber, coloured by its crystals. Like the volcano's, they stay in the scene, dark when
   * there is nothing to light.
   */
  const lamps = useMemo(
    () => ({
      fire: new PointLight('#ff8a3c', 0, 16, 2),
      crystal: new PointLight('#7fd4ff', 0, 12, 2),
    }),
    [],
  );
  useEffect(() => {
    for (const kind of ['fire', 'crystal'] as const) {
      const spot = glows[kind];
      if (!spot) continue;
      lamps[kind].color.set(spot.color);
      lamps[kind].position.set(spot.x - size / 2, spot.y * PLATE_HEIGHT, size / 2 - spot.z);
    }
    invalidate();
  }, [lamps, glows, size, invalidate]);
  useEffect(
    () => () => {
      lamps.fire.dispose();
      lamps.crystal.dispose();
    },
    [lamps],
  );

  useEffect(() => {
    const previous = scene.fog;
    scene.fog = rig.fog;
    return () => {
      scene.fog = previous;
    };
  }, [scene, rig]);

  useEffect(() => {
    const shadows = gl.shadowMap;
    shadows.autoUpdate = false;
    shadows.needsUpdate = true;
    invalidate();
    return () => {
      shadows.autoUpdate = true;
    };
  }, [gl, rig, invalidate]);

  useEffect(() => {
    gl.setOpaqueSort(nearestFirst);
    return () => gl.setOpaqueSort(null);
  }, [gl]);

  useEffect(() => {
    const texture = createStudioEnvironment(gl, 'studio');
    scene.environment = texture;
    return () => {
      if (scene.environment === texture) scene.environment = null;
      texture.dispose();
    };
  }, [gl, scene]);

  /** Where the shadow-casting light pointed, and where it was centred, when shadows were drawn. */
  const shadowed = useRef(new Vector3());
  const followed = useRef(new Vector3(Infinity, 0, Infinity));
  const lastShadows = useRef(0);
  // A new rig's light starts aimed at the origin: centre it on the walker again, wherever it is.
  useEffect(() => {
    followed.current.set(Infinity, 0, Infinity);
  }, [rig]);
  useFrame(({ camera }, delta) => {
    clock.advance(delta);
    const now = weather?.current;
    const clearSky = skyAt(clock.time, game().sky);
    const sky = overcast(clearSky, now);
    const { key, target, fill, dome, stars, fog } = rig;
    // The light's shadows are centred on the walker in steps of a few studs, so they do not
    // shimmer as it walks and are redrawn only when it has moved on.
    const step = 16;
    const centreX = Math.round(camera.position.x / step) * step;
    const centreZ = Math.round(camera.position.z / step) * step;
    if (centreX !== followed.current.x || centreZ !== followed.current.z) {
      followed.current.set(centreX, 0, centreZ);
      target.position.set(centreX, 0, centreZ);
      target.updateMatrixWorld();
      requestShadows();
    }
    key.position
      .copy(sky.key.direction)
      .multiplyScalar(shadowView * 1.5)
      .add(followed.current);
    key.color.copy(sky.key.color);
    key.intensity = sky.key.intensity;
    fill.color.copy(sky.fill.sky);
    fill.groundColor.copy(sky.fill.ground);
    fill.intensity = sky.fill.intensity;
    const uniforms = (dome.material as ShaderMaterial).uniforms;
    uniforms.zenith.value.copy(sky.zenith);
    uniforms.horizon.value.copy(sky.horizon);
    uniforms.sun.value.copy(sky.sun);
    uniforms.moon.value.copy(sky.moon);
    uniforms.sunColor.value.copy(sky.key.color);
    uniforms.sunDisc.value = sky.sunDisc;
    uniforms.arcadeSun.value = sky.arcadeSun;
    uniforms.band.value.set(sky.band.color.r, sky.band.color.g, sky.band.color.b, sky.band.amount);
    uniforms.moonDisc.value = sky.moonDisc;
    uniforms.cloud.value = now?.cloud ?? 0;
    if (now?.cloud) {
      cloudShades(clearSky, now, uniforms.cloudLit.value, uniforms.cloudUnder.value);
      const drifted = performance.now() / 1000;
      uniforms.drift.value.set(drifted * 0.012, drifted * 0.005);
    }
    (stars.material as PointsMaterial).opacity = sky.stars;
    stars.visible = sky.stars > 0.01;
    fog.color.copy(sky.horizon);
    const { near, far } = fogRange(view, indoors ? 0 : now?.fog);
    fog.near = near;
    fog.far = far;
    scene.environmentIntensity = sky.environment;
    dome.visible = !indoors;
    if (indoors) {
      key.intensity = 0;
      fill.color.set('#ffe9cf');
      fill.groundColor.set('#5a5148');
      fill.intensity = 0.85;
      fog.color.set('#0c0d12');
      scene.environmentIntensity = 0.14;
      stars.visible = false;
    }
    // The lava glows all day; it only shows once the sun is down.
    glow.intensity = volcano ? 8 + 60 * sky.stars : 0;
    // A campfire shows at dusk and flickers; crystals glow the same day and night underground.
    const flicker =
      0.85 + Math.sin(performance.now() / 90) * 0.08 + Math.sin(performance.now() / 37) * 0.07;
    lamps.fire.intensity = glows.fire ? (6 + 50 * sky.stars) * flicker : 0;
    lamps.crystal.intensity = glows.crystal ? 30 : 0;
    // The sky goes wherever the camera does, so it is never reached.
    dome.position.copy(camera.position);
    stars.position.copy(camera.position);
    // Shadows follow the light once it has turned about a quarter of a degree: in bigger steps
    // the long shadows of a low sun visibly jump.
    if (shadowed.current.angleTo(sky.key.direction) > 0.004) {
      shadowed.current.copy(sky.key.direction);
      requestShadows();
    }
    // Every request since the last redraw is served by one, at most four times a second.
    if (performance.now() - lastShadows.current > SHADOW_INTERVAL * 1000)
      if (takeShadowRequest()) {
        gl.shadowMap.needsUpdate = true;
        lastShadows.current = performance.now();
      }
  });

  return (
    <>
      <primitive object={rig.dome} />
      <primitive object={rig.stars} />
      <primitive object={rig.key} />
      <primitive object={lamps.fire} />
      {caves && <primitive object={lamps.crystal} />}
      <primitive object={rig.target} />
      <primitive object={rig.fill} />
      {volcanoes && <primitive object={glow} />}
      {/* No MSAA: at 4 samples it cost about 40% of a frame's GPU time, and the occlusion pass softens edges anyway. */}
      <EffectComposer multisampling={0}>
        <N8AO {...AMBIENT_OCCLUSION} ref={plainOcclusion} quality="low" halfRes />
        {/* Both blurred before tone mapping, while bright light still spreads as light. */}
        {tiltShift !== 'off' && <TiltShift key={tiltShift} mode={tiltShift} probe={probe} />}
        {motionBlur > 0 && <MotionBlur intensity={motionBlur} />}
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        {game().grade && <Graded clock={clock} />}
        {/* The studio's outdoor vignette; it shares the tone mapping's pass, so it costs next to nothing. */}
        <Vignette offset={VIGNETTE_OFFSET} darkness={DAYLIGHT.vignette} />
      </EffectComposer>
    </>
  );
}

/** What three's list of things to draw tells of each, as far as `nearestFirst` goes by it. */
interface Drawn {
  id: number;
  z: number;
  groupOrder: number;
  renderOrder: number;
}

/**
 * Draws what is near before what is behind it, so that what is hidden is not lit first. Left to
 * itself three sorts by material before distance, and every chunk has materials of its own: chunks
 * were drawn in the order they were loaded in.
 */
function nearestFirst(a: Drawn, b: Drawn) {
  return a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id;
}

/** The part of N8AO's pass that is set here, which its types leave out. */
interface OcclusionPass {
  autoDetectTransparency: boolean;
  configuration: { transparencyAware: boolean };
}

/**
 * Left to itself the occlusion pass draws everything see-through twice more every frame, to shade what
 * stands behind it: in a street full of windows that was a third of the frame. It also keeps looking
 * for such materials, so that is switched off too.
 */
function plainOcclusion(instance: unknown) {
  const pass = instance as OcclusionPass | null;
  if (!pass) return;
  pass.autoDetectTransparency = false;
  pass.configuration.transparencyAware = false;
}

/** The game's own colouring of the picture, for a game that has one. */
function Graded({ clock }: { clock: DayClock }) {
  const effect = useMemo(() => {
    const { dark, sunny } = game().grade!;
    return new GradeEffect(dark, sunny);
  }, []);
  useFrame(() => effect.setSun(MathUtils.smoothstep(skyAt(clock.time).elevation, 0.3, 0.62)));
  useEffect(() => () => effect.dispose(), [effect]);
  return <primitive object={effect} dispose={null} />;
}

/** Camera motion blur in the effect chain; the intensity changes without rebuilding the chain. */
function MotionBlur({ intensity }: { intensity: number }) {
  const camera = useThree((state) => state.camera);
  const effect = useMemo(() => new MotionBlurEffect(camera), [camera]);
  useEffect(() => () => effect.dispose(), [effect]);
  effect.intensity = intensity;
  return <primitive object={effect} dispose={null} />;
}

/** Closest the depth tilt-shift focuses, so in first person it is not all the world that blurs. */
const NEAREST_FOCUS = 6;
/** How quickly the focus follows when the camera pulls in or out: a share per second. */
const FOCUS_EASE = 6;

/** Tilt-shift in the effect chain; in depth mode the focus follows the minifigure. */
function TiltShift({ mode, probe }: { mode: TiltShiftMode; probe: { current: WalkProbe | null } }) {
  const effect = useMemo(() => new TiltShiftEffect(mode), [mode]);
  useEffect(() => () => effect.dispose(), [effect]);
  const eased = useRef(0);
  useFrame(({ camera }, delta) => {
    if (mode !== 'depth') return;
    const walker = probe.current?.walker;
    // Through the middle of the figure (or of the vehicle it rides), not its feet.
    const target = walker
      ? Math.max(
          NEAREST_FOCUS,
          camera.position.distanceTo(
            focusPoint.set(walker.x, walker.y + MINIFIG.eye * 0.6, walker.z),
          ),
        )
      : NEAREST_FOCUS;
    eased.current =
      eased.current === 0
        ? target
        : eased.current + (target - eased.current) * Math.min(1, delta * FOCUS_EASE);
    effect.focus = eased.current;
  });
  return <primitive object={effect} dispose={null} />;
}
const focusPoint = new Vector3();
