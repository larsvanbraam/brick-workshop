import { Matrix4, Uniform, Vector3 } from 'three';
import type { Camera } from 'three';

/**
 * Camera motion blur: each pixel's point is found again from the depth buffer, carried back to
 * where the camera saw it last frame, and the colour is smeared along that screen path. Only the
 * camera's own motion blurs (turning, walking, driving); things that move on their own do not.
 *
 * Whatever is close to the camera is left sharp: in a follow camera that is the minifigure (or
 * the vehicle), which moves with the camera and would otherwise smear as if it stood still. It
 * is kept out of the smear of what lies behind it as well, so it leaves no ghost on the world.
 *
 * This is how far each point smears; the smearing itself is done along with the tilt-shift's blur, in
 * `finish.ts`.
 */
export const MOTION_BLUR = /* glsl */ `
  uniform mat4 reprojection;
  uniform float smear;
  uniform float maxLength;
  uniform float smearStart;
  uniform float smearEnd;

  // How far a point smears, by how far it is from the camera: nothing up close.
  float smearing(const in float away) {
    return smoothstep(smearStart, smearEnd, away);
  }

  // The path across the screen since last frame, as a share of its size.
  vec2 path(const in vec2 uv, const in float depth, const in float away) {
    if (smear <= 0.0) return vec2(0.0);
    vec4 previous = reprojection * vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0);
    if (previous.w <= 0.0) return vec2(0.0);
    vec2 moved = (uv - (previous.xy / previous.w * 0.5 + 0.5)) * smear * smearing(away);
    return moved * min(1.0, maxLength / max(length(moved), 1e-6));
  }
`;

export interface MotionBlurOptions {
  /** The longest smear, as a share of the screen's width and height. */
  maxLength?: number;
  /** Closer than this (in world units) nothing blurs; it blurs fully from `nearEnd` on. */
  nearStart?: number;
  nearEnd?: number;
}

/** How long a frame takes at the frame rate the intensity is set for. */
const REFERENCE_FRAME = 1 / 60;
/** A longer gap than this between frames (a pause, a stall) is not motion, so it does not blur. */
const LONGEST_FRAME = 0.25;

/** Moved less than this across the screen, as a share of it, nothing smears by a pixel. */
const STILL = 0.0002;
const point = new Vector3();

/** Keeps where the camera was last frame, for the shader's uniforms. */
export class CameraMotion {
  private readonly reprojection = new Uniform(new Matrix4());
  private readonly smear = new Uniform(0);
  private readonly viewProjection = new Matrix4();
  private readonly previousViewProjection = new Matrix4();
  private readonly scratch = new Matrix4();
  private hasPrevious = false;
  readonly uniforms: [string, Uniform][];

  constructor({ maxLength = 0.05, nearStart = 10, nearEnd = 18 }: MotionBlurOptions = {}) {
    this.uniforms = [
      ['reprojection', this.reprojection],
      ['smear', this.smear],
      ['maxLength', new Uniform(maxLength)],
      ['smearStart', new Uniform(nearStart)],
      ['smearEnd', new Uniform(nearEnd)],
    ];
  }

  /**
   * Once a frame, with the camera it was drawn from. `intensity` is how much of a frame's motion is
   * smeared: 1 is the whole of it, at 60 frames a second.
   */
  update(camera: Camera, delta: number, intensity: number) {
    this.scratch.copy(camera.matrixWorld).invert();
    this.viewProjection.multiplyMatrices(camera.projectionMatrix, this.scratch);
    // The current clip space carried straight to last frame's, so the shader never handles
    // world positions, which are large and lose precision far from the origin.
    this.reprojection.value.multiplyMatrices(
      this.previousViewProjection,
      this.scratch.copy(this.viewProjection).invert(),
    );
    // A slower frame moves further, so it is scaled down to blur as much as a 60 fps one would.
    this.smear.value =
      this.hasPrevious && delta > 0 && delta < LONGEST_FRAME && !this.isStill()
        ? intensity * Math.min(1, REFERENCE_FRAME / delta)
        : 0;
    this.previousViewProjection.copy(this.viewProjection);
    this.hasPrevious = true;
  }

  /** Whether nothing in sight moves on the screen: neither the corners of the far end nor of the near. */
  private isStill() {
    for (const x of [-1, 1])
      for (const y of [-1, 1])
        // As depths go, 0.98 is a few studs away, closer than anything smears.
        for (const z of [0.98, 1]) {
          point.set(x, y, z).applyMatrix4(this.reprojection.value);
          if (Math.abs(point.x - x) > STILL || Math.abs(point.y - y) > STILL) return false;
        }
    return true;
  }
}
