import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import { Uniform } from 'three';

/**
 * Tilt-shift: one part of the picture stays sharp and the rest softens, so the world reads as a
 * miniature on a table, filmed up close. Two ways to pick what stays sharp:
 *
 * - `band`: a horizontal band across the middle of the screen, softening towards the top and
 *   the bottom, like a tilted lens. Cheap, and blind to what is near or far.
 * - `depth`: the minifigure and the world round it stay sharp; the far distance softens, and so
 *   does whatever comes right up to the camera. The sky stays as it is. A real macro lens blurs from just behind the
 *   subject, but in a game that reads as needing glasses, so the sharp zone runs well past it.
 *
 * One gather pass: each pixel averages a disc of its neighbours as wide as its own blur. A
 * neighbour counts only as far as its own blur reaches, so the sharp minifigure does not leave a
 * halo on the soft background behind it.
 */
const FRAGMENT = /* glsl */ `
  uniform float focus;
  uniform float maxBlur;
  uniform float farStart;
  uniform float farEnd;
  uniform float farStrength;
  uniform float nearStart;
  uniform float nearEnd;
  uniform float bandCentre;
  uniform float bandWidth;
  uniform float bandFalloff;

  // How blurred the point at this uv is, from 0 (sharp) to 1 (as blurred as it gets).
  float blurAt(const in vec2 uv) {
    #ifdef DEPTH_FOCUS
      float away = max(-getViewZ(readDepth(uv)), 1e-3);
      // The sky, which leaves no depth of its own: there is nothing in it to be out of focus.
      if (away > cameraFar * 0.97) return 0.0;
      // Behind the focus: sharp for a good stretch, then softening into the distance.
      float far = smoothstep(focus + farStart, focus + farEnd, away) * farStrength;
      // In front: only what is much closer than the focus, as a share of it.
      float near = 1.0 - smoothstep(focus * nearEnd, focus * nearStart, away);
      return max(far, near);
    #else
      return smoothstep(bandWidth, bandWidth + bandFalloff, abs(uv.y - bandCentre));
    #endif
  }

  float noise(vec2 pixel) {
    return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
  }

  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    float pixels = maxBlur * resolution.y;
    float radius = blurAt(uv) * pixels;
    if (radius < 0.5) {
      outputColor = inputColor;
      return;
    }
    // A golden-angle spiral, turned per pixel so the few samples read as grain, not as rings.
    float angle = noise(gl_FragCoord.xy) * 6.2831853;
    vec4 sum = inputColor;
    float total = 1.0;
    for (int i = 0; i < SAMPLES; i++) {
      float r = sqrt((float(i) + 0.5) / float(SAMPLES)) * radius;
      angle += 2.39996323;
      vec2 offset = vec2(cos(angle), sin(angle)) * r;
      vec2 at = clamp(uv + offset / resolution, 0.0, 1.0);
      // A neighbour sharper than its distance from here does not spread this far.
      float weight = clamp(blurAt(at) * pixels - r + 1.0, 0.0, 1.0);
      sum += texture2D(inputBuffer, at) * weight;
      total += weight;
    }
    outputColor = sum / total;
  }
`;

export type TiltShiftMode = 'band' | 'depth';

export interface TiltShiftOptions {
  /** The widest blur, as a share of the screen's height. */
  maxBlur?: number;
  /** Depth: how far behind the focus (world units) the blur starts, and where it is full. */
  farStart?: number;
  farEnd?: number;
  /** Depth: how blurred the far distance gets at most, as a share of `maxBlur`. */
  farStrength?: number;
  /**
   * Depth: closer than `nearStart` times the focus distance starts to blur, and closer than
   * `nearEnd` times it is fully blurred.
   */
  nearStart?: number;
  nearEnd?: number;
  /** Band: the sharp band's middle, from the bottom of the screen (0) to the top (1). */
  bandCentre?: number;
  /** Band: half the sharp band's height, and how far above and below that it takes to blur fully. */
  bandWidth?: number;
  bandFalloff?: number;
  /** Colour reads per blurred pixel. */
  samples?: number;
}

export class TiltShiftEffect extends Effect {
  constructor(
    mode: TiltShiftMode,
    {
      maxBlur = 0.009,
      farStart = 40,
      farEnd = 160,
      farStrength = 0.7,
      nearStart = 0.5,
      nearEnd = 0.2,
      bandCentre = 0.45,
      bandWidth = 0.1,
      bandFalloff = 0.35,
      samples = 16,
    }: TiltShiftOptions = {},
  ) {
    const defines = new Map([['SAMPLES', String(Math.max(4, Math.round(samples)))]]);
    if (mode === 'depth') defines.set('DEPTH_FOCUS', '1');
    super('TiltShiftEffect', FRAGMENT, {
      blendFunction: BlendFunction.NORMAL,
      // Reads its input at other pixels than its own, so it cannot share a pass with another
      // effect that does.
      attributes:
        mode === 'depth'
          ? EffectAttribute.CONVOLUTION | EffectAttribute.DEPTH
          : EffectAttribute.CONVOLUTION,
      defines,
      uniforms: new Map<string, Uniform>([
        ['focus', new Uniform(8)],
        ['maxBlur', new Uniform(maxBlur)],
        ['farStart', new Uniform(farStart)],
        ['farEnd', new Uniform(farEnd)],
        ['farStrength', new Uniform(farStrength)],
        ['nearStart', new Uniform(nearStart)],
        ['nearEnd', new Uniform(nearEnd)],
        ['bandCentre', new Uniform(bandCentre)],
        ['bandWidth', new Uniform(bandWidth)],
        ['bandFalloff', new Uniform(bandFalloff)],
      ]),
    });
  }

  /** Depth: how far from the camera things are sharp, in world units. */
  get focus(): number {
    return this.uniforms.get('focus')!.value as number;
  }
  set focus(distance: number) {
    this.uniforms.get('focus')!.value = distance;
  }
}
