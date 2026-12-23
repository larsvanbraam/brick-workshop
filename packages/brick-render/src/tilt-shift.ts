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
 * This is how blurred each point is, from 0 (sharp) to 1 (as blurred as it gets); the blurring itself is
 * done along with the motion blur's, in `finish.ts`.
 */
export const TILT_SHIFT = /* glsl */ `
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

  float softness(const in float away, const in float height) {
    #if TILT_SHIFT == 2
      // The sky, which leaves no depth of its own: there is nothing in it to be out of focus.
      if (away > cameraFar * 0.97) return 0.0;
      // Behind the focus: sharp for a good stretch, then softening into the distance.
      float far = smoothstep(focus + farStart, focus + farEnd, away) * farStrength;
      // In front: only what is much closer than the focus, as a share of it.
      float near = 1.0 - smoothstep(focus * nearEnd, focus * nearStart, away);
      return max(far, near);
    #elif TILT_SHIFT == 1
      return smoothstep(bandWidth, bandWidth + bandFalloff, abs(height - bandCentre));
    #else
      return 0.0;
    #endif
  }
`;

export type TiltShiftMode = 'band' | 'depth';
/** What `TILT_SHIFT` is defined as for each. */
export const TILT_SHIFT_DEFINE: Record<TiltShiftMode, string> = { band: '1', depth: '2' };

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
}

const DEFAULTS: Required<TiltShiftOptions> = {
  maxBlur: 0.009,
  farStart: 40,
  farEnd: 160,
  farStrength: 0.7,
  nearStart: 0.5,
  nearEnd: 0.2,
  bandCentre: 0.45,
  bandWidth: 0.1,
  bandFalloff: 0.35,
};

export const tiltShiftUniforms = (options: TiltShiftOptions = {}): [string, Uniform][] =>
  Object.entries({ focus: 8, ...DEFAULTS, ...options }).map(([name, value]) => [
    name,
    new Uniform(value),
  ]);
