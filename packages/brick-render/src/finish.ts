import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import { Uniform, Vector2, Vector4 } from 'three';
import type { PerspectiveCamera, Scene, Texture, WebGLRenderer, WebGLRenderTarget } from 'three';
import { CameraMotion, MOTION_BLUR } from './motion-blur';
import type { MotionBlurOptions } from './motion-blur';
import { Occlusion } from './occlusion';
import type { OcclusionOptions } from './occlusion';
import { resolutionOf, scaledSize } from './resolution';
import { TILT_SHIFT, TILT_SHIFT_DEFINE, tiltShiftUniforms } from './tilt-shift';
import type { TiltShiftMode, TiltShiftOptions } from './tilt-shift';

/**
 * Everything that is read off the drawn scene in one go: it is spread from the corner it was drawn in
 * (see `resolution.ts`) over the canvas, darkened by its ambient occlusion and blurred by the tilt-shift
 * and the camera's motion, all in the pass that tone mapping and the rest that only colours a pixel
 * share too. Each as a pass of its own had the whole picture written and read again every time, whether
 * anything in it was blurred or not.
 *
 * A sharp pixel costs a few reads, a slightly blurred one some more, and only a very blurred one all of
 * its samples. What is both out of focus and moving does it in one go: each sample is taken a step out
 * over its disc and a step along its path.
 */
const FRAGMENT = /* glsl */ `
  uniform highp sampler2D sceneDepth;
  uniform sampler2D occlusion;
  // From the screen to the part in use of the scene's buffer, and the last of it that can be read.
  uniform vec4 drawn;
  // The same for the occlusion's, whose size in pixels it is.
  uniform vec2 shaded;
  uniform vec2 shadedSize;

  ${TILT_SHIFT}
  ${MOTION_BLUR}

  float distanceOf(const in float depth) {
    return cameraNear * cameraFar / (cameraFar - depth * (cameraFar - cameraNear));
  }

  float noise(vec2 pixel) {
    return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
  }

  // Blended from the pixels round a spot, but none past the last in use: what is there is stale.
  vec2 occlusionAt(const in vec2 uv) {
    return textureLod(occlusion, min(uv, 1.0 - 0.5 / shadedSize) * shaded, 0.0).xy;
  }

  // The light left at a sharp pixel: of the four half-size pixels round it, those as far away as it is.
  float openAt(const in vec2 uv, const in float away) {
    // On a surface that carries on all round, which is most of the picture, the four just blend.
    vec2 blend = occlusionAt(uv);
    if (abs(blend.y - away) < away * 0.004) return blend.x;
    vec2 at = uv * shadedSize - 0.5;
    ivec2 corner = max(ivec2(floor(at)), ivec2(0));
    ivec2 other = min(corner + 1, ivec2(shadedSize) - 1);
    vec2 a = texelFetch(occlusion, corner, 0).xy;
    vec2 b = texelFetch(occlusion, ivec2(other.x, corner.y), 0).xy;
    vec2 c = texelFetch(occlusion, ivec2(corner.x, other.y), 0).xy;
    vec2 d = texelFetch(occlusion, other, 0).xy;
    vec2 part = fract(at);
    // Never quite nothing, for a pixel unlike any of the four.
    vec4 weights = (vec4(1.0 - part.x, part.x, 1.0 - part.x, part.x)
        * vec4(vec2(1.0 - part.y), vec2(part.y)) + 0.02)
      / (0.001 + abs(vec4(a.y, b.y, c.y, d.y) - away) / away);
    return dot(vec4(a.x, b.x, c.x, d.x), weights) / dot(weights, vec4(1.0));
  }

  // The scene's colour with its occlusion on, for a pixel that is blurred anyway.
  vec4 shadedAt(const in vec2 uv, const in vec2 at) {
    vec4 color = textureLod(inputBuffer, at, 0.0);
    #ifdef OCCLUSION
      color.rgb *= occlusionAt(uv).x;
    #endif
    return color;
  }

  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec2 at = min(uv * drawn.xy, drawn.zw);
    float depth = textureLod(sceneDepth, at, 0.0).x;
    float away = distanceOf(depth);

    #ifdef MOTION
      vec2 along = path(uv, depth, away);
      float travel = length(along * resolution);
    #else
      vec2 along = vec2(0.0);
      float travel = 0.0;
    #endif

    #if TILT_SHIFT > 0
      float widest = maxBlur * resolution.y;
      float radius = softness(away, uv.y) * widest;
      if (radius >= 0.5) {
        if (travel < 0.75) along = vec2(0.0);
        // As many as it takes for the grain between them not to show.
        int samples = min(SAMPLES, 5 + int(max(radius * 2.0, travel)));
        // The spiral is turned per pixel, so the few samples read as grain, not as rings.
        float jitter = noise(gl_FragCoord.xy);
        vec2 spoke = vec2(cos(jitter * 6.2831853), sin(jitter * 6.2831853));
        vec4 sum = shadedAt(uv, at);
        float total = 1.0;
        for (int i = 0; i < samples; i++) {
          // A golden angle on, and out over the disc in order; along the path in an order unlike it,
          // or the two line up.
          spoke = mat2(-0.73736888, 0.67549029, -0.67549029, -0.73736888) * spoke;
          float r = sqrt((float(i) + 0.5) / float(samples)) * radius;
          vec2 to = uv + spoke * r / resolution
            + along * (fract(jitter + float(i) * 0.61803399) - 0.5);
          to = clamp(to, 0.0, 1.0);
          vec2 there = min(to * drawn.xy, drawn.zw);
          float beyond = distanceOf(textureLod(sceneDepth, there, 0.0).x);
          // A neighbour sharper than its distance from here does not spread this far.
          float weight = clamp(softness(beyond, to.y) * widest - r + 1.0, 0.0, 1.0);
          sum += shadedAt(to, there) * weight;
          total += weight;
        }
        outputColor = sum / total;
        return;
      }
    #endif

    #ifdef MOTION
      if (travel >= 0.75) {
        int samples = min(SMEARS, 3 + int(travel));
        // They start somewhere else in every pixel, so the few read as grain, not as ghosts.
        float jitter = noise(gl_FragCoord.xy);
        vec4 sum = shadedAt(uv, at) * 0.001;
        float total = 0.001;
        for (int i = 0; i < samples; i++) {
          vec2 to = clamp(uv + along * ((float(i) + jitter) / float(samples) - 0.5), 0.0, 1.0);
          vec2 there = min(to * drawn.xy, drawn.zw);
          // What is close by and keeps sharp does not smear out over the world behind it.
          float weight = smearing(distanceOf(textureLod(sceneDepth, there, 0.0).x));
          sum += shadedAt(to, there) * weight;
          total += weight;
        }
        outputColor = sum / total;
        return;
      }
    #endif

    vec4 color = textureLod(inputBuffer, at, 0.0);
    #ifdef OCCLUSION
      if (depth < 1.0) color.rgb *= openAt(uv, away);
    #endif
    outputColor = color;
  }
`;

export interface FinishOptions {
  occlusion?: OcclusionOptions;
  tiltShift?: TiltShiftMode;
  tiltShiftOptions?: TiltShiftOptions;
  /** Whether there is motion blur; how much is `motion`. */
  motionBlur?: boolean | MotionBlurOptions;
  /** Colour reads per pixel at most, out of focus and along a smear. */
  samples?: number;
  smears?: number;
}

/** Goes with `scaledRenderPass`, which leaves it the scene's depth. */
export class FinishEffect extends Effect {
  /** How much of a frame's motion is smeared: 1 is the whole of it, at 60 frames a second. */
  motion = 0.5;
  private readonly occlusion: Occlusion | null;
  private readonly moved: CameraMotion | null;
  private readonly scene: Scene;
  private camera: PerspectiveCamera;

  constructor(
    scene: Scene,
    camera: PerspectiveCamera,
    {
      occlusion,
      tiltShift,
      tiltShiftOptions,
      motionBlur,
      samples = 16,
      smears = 10,
    }: FinishOptions,
  ) {
    const moved = new CameraMotion(typeof motionBlur === 'object' ? motionBlur : {});
    const defines = new Map([
      ['SAMPLES', String(samples)],
      ['SMEARS', String(smears)],
      ['TILT_SHIFT', tiltShift ? TILT_SHIFT_DEFINE[tiltShift] : '0'],
    ]);
    if (motionBlur) defines.set('MOTION', '1');
    if (occlusion) defines.set('OCCLUSION', '1');
    super('FinishEffect', FRAGMENT, {
      // The input at the pixel itself is not even read: it is somewhere else in the buffer.
      blendFunction: BlendFunction.SRC,
      // Reads its input at other pixels than its own, so it cannot share a pass with another
      // effect that does.
      attributes: EffectAttribute.CONVOLUTION,
      defines,
      uniforms: new Map<string, Uniform>([
        ['sceneDepth', new Uniform<Texture | null>(null)],
        ['occlusion', new Uniform<Texture | null>(null)],
        ['drawn', new Uniform(new Vector4(1, 1, 1, 1))],
        ['shaded', new Uniform(new Vector2(1, 1))],
        ['shadedSize', new Uniform(new Vector2(1, 1))],
        ...tiltShiftUniforms(tiltShiftOptions),
        ...moved.uniforms,
      ]),
    });
    this.scene = scene;
    this.camera = camera;
    this.moved = motionBlur ? moved : null;
    this.occlusion = occlusion ? new Occlusion(occlusion) : null;
  }

  /** Depth tilt-shift: how far from the camera things are sharp, in world units. */
  get focus(): number {
    return this.uniforms.get('focus')!.value as number;
  }
  set focus(distance: number) {
    this.uniforms.get('focus')!.value = distance;
  }

  override setSize(width: number, height: number) {
    this.occlusion?.setSize(width, height);
  }

  override update(renderer: WebGLRenderer, input: WebGLRenderTarget, delta = 1 / 60) {
    const { uniforms, camera, occlusion } = this;
    const { scale } = resolutionOf(renderer);
    const width = scaledSize(input.width, scale);
    const height = scaledSize(input.height, scale);
    uniforms.get('sceneDepth')!.value = input.depthTexture;
    (uniforms.get('drawn')!.value as Vector4).set(
      width / input.width,
      height / input.height,
      (width - 0.5) / input.width,
      (height - 0.5) / input.height,
    );
    this.moved?.update(camera, delta, this.motion);
    if (!occlusion || !input.depthTexture) return;
    occlusion.draw(renderer, input.depthTexture, this.scene, camera, width, height);
    const { texture } = occlusion;
    const { width: across, height: up } = texture.image as { width: number; height: number };
    uniforms.get('occlusion')!.value = texture;
    // In halves: an odd size leaves half a pixel over at the end.
    (uniforms.get('shaded')!.value as Vector2).set(width / 2 / across, height / 2 / up);
    (uniforms.get('shadedSize')!.value as Vector2).set(width / 2, height / 2);
  }

  override dispose() {
    this.occlusion?.dispose();
    super.dispose();
  }
}
