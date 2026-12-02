import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import { Uniform } from 'three';

/**
 * Tilt-shift: one part of the picture stays sharp and the rest softens, so the world reads as a
 * miniature on a table, filmed up close. Two ways to pick what stays sharp:
 *
 * - `band`: a horizontal band across the middle of the screen, softening towards the top and
 *   the bottom, like a tilted lens. Cheap, and blind to what is near or far.
 * - `depth`: whatever is about as far from the camera as the focus (the minifigure), softening
 *   in front of it and behind it, like a macro lens on a real model.
 *
 * One gather pass: each pixel averages a disc of its neighbours as wide as its own blur. A
 * neighbour counts only as far as its own blur reaches, so the sharp minifigure does not leave a
 * halo on the soft background behind it.
 */
const FRAGMENT = /* glsl */ `
  uniform float focus;
  uniform float maxBlur;
  uniform float sharpRange;
  uniform float bandCentre;
  uniform float bandWidth;
  uniform float bandFalloff;

  // How blurred the point at this uv is, from 0 (sharp) to 1 (as blurred as it gets).
  float blurAt(const in vec2 uv) {
    #ifdef DEPTH_FOCUS
      float away = max(-getViewZ(readDepth(uv)), 1e-3);
      // A thin lens: the blur grows with how far the depth is from the focus, as a share of it,
      // so the sharp zone stretches with the focus and the far distance blurs evenly.
      float off = abs(1.0 - focus / away);
      return clamp((off - sharpRange) / (1.0 - sharpRange), 0.0, 1.0);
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
  /** Depth: how far off the focus stays sharp, as a share of the focus distance's lens offset. */
  sharpRange?: number;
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
      sharpRange = 0.25,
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
        ['sharpRange', new Uniform(sharpRange)],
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
