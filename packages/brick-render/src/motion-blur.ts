import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import { Matrix4, Uniform } from 'three';
import type { Camera, WebGLRenderer, WebGLRenderTarget } from 'three';

/**
 * Camera motion blur: each pixel's point is found again from the depth buffer, carried back to
 * where the camera saw it last frame, and the colour is smeared along that screen path. Only the
 * camera's own motion blurs (turning, walking, driving); things that move on their own do not.
 *
 * Whatever is close to the camera is left sharp: in a follow camera that is the minifigure (or
 * the vehicle), which moves with the camera and would otherwise smear as if it stood still. It
 * is kept out of the smear of what lies behind it as well, so it leaves no ghost on the world.
 */
const FRAGMENT = /* glsl */ `
  uniform mat4 reprojection;
  uniform float intensity;
  uniform float maxLength;
  uniform float nearStart;
  uniform float nearEnd;

  // Interleaved gradient noise: a per-pixel offset for the samples, so few of them read as a
  // fine grain rather than as separate ghost copies.
  float noise(vec2 pixel) {
    return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
  }

  void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
    vec4 previous = reprojection * vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0);
    if (previous.w <= 0.0) {
      outputColor = inputColor;
      return;
    }
    vec2 velocity = (uv - (previous.xy / previous.w * 0.5 + 0.5)) * intensity;
    velocity *= smoothstep(nearStart, nearEnd, -getViewZ(depth));
    float speed = length(velocity * resolution);
    if (speed < 0.75) {
      outputColor = inputColor;
      return;
    }
    velocity *= min(1.0, maxLength / length(velocity));
    float jitter = noise(gl_FragCoord.xy);
    // Samples are weighed by how far they are from the camera too: the background beside the
    // minifigure must not gather its colours, or a ghost of the figure smears out around it.
    vec4 sum = inputColor * 0.001;
    float weight = 0.001;
    for (int i = 0; i < SAMPLES; i++) {
      float t = (float(i) + jitter) / float(SAMPLES) - 0.5;
      vec2 at = clamp(uv + velocity * t, 0.0, 1.0);
      float w = smoothstep(nearStart, nearEnd, -getViewZ(readDepth(at)));
      sum += texture2D(inputBuffer, at) * w;
      weight += w;
    }
    outputColor = sum / weight;
  }
`;

export interface MotionBlurOptions {
  /** How much of a frame's motion is smeared: 1 is the whole of it, at 60 frames a second. */
  intensity?: number;
  /** The longest smear, as a share of the screen's width and height. */
  maxLength?: number;
  /** Closer than this (in world units) nothing blurs; it blurs fully from `nearEnd` on. */
  nearStart?: number;
  nearEnd?: number;
  /** Colour reads per pixel along the smear. */
  samples?: number;
}

/** How long a frame takes at the frame rate the intensity is set for. */
const REFERENCE_FRAME = 1 / 60;
/** A longer gap than this between frames (a pause, a stall) is not motion, so it does not blur. */
const LONGEST_FRAME = 0.25;

export class MotionBlurEffect extends Effect {
  /** How much of a frame's motion is smeared, before the frame-rate correction. */
  intensity: number;
  private camera: Camera;
  private readonly viewProjection = new Matrix4();
  private readonly previousViewProjection = new Matrix4();
  private readonly scratch = new Matrix4();
  private hasPrevious = false;

  constructor(
    camera: Camera,
    {
      intensity = 0.5,
      maxLength = 0.05,
      nearStart = 10,
      nearEnd = 18,
      samples = 10,
    }: MotionBlurOptions = {},
  ) {
    super('MotionBlurEffect', FRAGMENT, {
      blendFunction: BlendFunction.NORMAL,
      // Reads its input at other pixels than its own, so it cannot share a pass with another
      // effect that does.
      attributes: EffectAttribute.CONVOLUTION | EffectAttribute.DEPTH,
      defines: new Map([['SAMPLES', String(Math.max(2, Math.round(samples)))]]),
      uniforms: new Map<string, Uniform>([
        ['reprojection', new Uniform(new Matrix4())],
        ['intensity', new Uniform(0)],
        ['maxLength', new Uniform(maxLength)],
        ['nearStart', new Uniform(nearStart)],
        ['nearEnd', new Uniform(nearEnd)],
      ]),
    });
    this.intensity = intensity;
    this.camera = camera;
  }

  // Effect passes do not hand their camera on; a composer's `setMainCamera` does.
  override set mainCamera(camera: Camera) {
    this.camera = camera;
    this.hasPrevious = false;
  }

  override update(_renderer: WebGLRenderer, _input: WebGLRenderTarget, deltaTime?: number) {
    const camera = this.camera;
    camera.updateMatrixWorld();
    this.scratch.copy(camera.matrixWorld).invert();
    this.viewProjection.multiplyMatrices(camera.projectionMatrix, this.scratch);
    const uniforms = this.uniforms;
    // The current clip space carried straight to last frame's, so the shader never handles
    // world positions, which are large and lose precision far from the origin.
    (uniforms.get('reprojection')!.value as Matrix4).multiplyMatrices(
      this.previousViewProjection,
      this.scratch.copy(this.viewProjection).invert(),
    );
    const delta = deltaTime ?? REFERENCE_FRAME;
    // A slower frame moves further, so it is scaled down to blur as much as a 60 fps one would.
    uniforms.get('intensity')!.value =
      this.hasPrevious && delta > 0 && delta < LONGEST_FRAME
        ? this.intensity * Math.min(1, REFERENCE_FRAME / delta)
        : 0;
    this.previousViewProjection.copy(this.viewProjection);
    this.hasPrevious = true;
  }
}
