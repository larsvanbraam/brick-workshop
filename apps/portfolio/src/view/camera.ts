import { Vector3 } from 'three';
import { ANCHORS, sceneBox } from '../desk/scene-units.ts';

/**
 * The screen: inside the bezel, a little behind its face. The glass bricks sit a stud further
 * back, but a picture that deep shows the hollow underside of the bezel's top bar above it.
 */
const SCREEN_DEPTH = 0.7;
export const SCREEN = (() => {
  const box = sceneBox(ANCHORS.screen);
  const z = box.max.z + SCREEN_DEPTH;
  const min = new Vector3(box.min.x + 0.02, box.min.y + 0.02, z);
  const max = new Vector3(box.max.x - 0.02, box.max.y - 0.02, z);
  return { min, max, center: min.clone().add(max).multiplyScalar(0.5), size: max.clone().sub(min) };
})();

export type View = 'desk' | 'screen' | 'build' | 'sandbox' | 'window';

/**
 * Where the camera stands for each view, fitted to the viewport's shape. `build` is the overview
 * from further out and swung round to the left, turning toward the usual angle as `swing` goes
 * from 0 to 1 while the desk is built.
 */
export function cameraPose(view: View, aspect: number, fov: number, swing = 1) {
  const half = (fov * Math.PI) / 360;
  const across = Math.atan(Math.tan(half) * aspect);
  if (view === 'screen') {
    const fit = Math.max(SCREEN.size.x / 2 / Math.tan(across), SCREEN.size.y / 2 / Math.tan(half));
    const distance = fit * 1.18 + 0.4;
    return {
      target: SCREEN.center.clone(),
      position: SCREEN.center.clone().add(new Vector3(0, 0.3, distance)),
    };
  }
  if (view === 'window') {
    // From inside the room, a little to the right: out of the window, onto Utrecht's sky.
    const glass = sceneBox(ANCHORS.window);
    const target = glass.getCenter(new Vector3());
    // Close enough to stay clear of the monitor, which stands a few studs in front of it.
    const fit = Math.min(
      12,
      Math.max(
        (glass.max.z - glass.min.z) / Math.tan(across),
        (glass.max.y - glass.min.y) / Math.tan(half),
      ),
    );
    const direction = new Vector3(1, 0.08, -0.1).normalize();
    return { target, position: target.clone().add(direction.multiplyScalar(fit)) };
  }
  if (view === 'sandbox') {
    // Steeply from above and the front: over the pile of boxes, onto the plate.
    const plate = sceneBox(ANCHORS.sandbox);
    const target = new Vector3(
      (plate.min.x + plate.max.x) / 2,
      plate.max.y + 1.2,
      (plate.min.z + plate.max.z) / 2 + 0.5,
    );
    const fit = Math.max(12 / Math.tan(across), 9 / Math.tan(half));
    const direction = new Vector3(0.22, 1.45, 1).normalize();
    return { target, position: target.clone().add(direction.multiplyScalar(fit)) };
  }
  // The overview: a little from the right and above, the whole room in frame. A portrait
  // screen crops the room's ends to keep the monitor big enough to read.
  const portrait = aspect < 1;
  const target = portrait ? new Vector3(-3, 9.5, 13) : new Vector3(0, 11, 11);
  const fit = portrait
    ? Math.max(12.5 / Math.tan(across), 10 / Math.tan(half))
    : Math.max(33 / Math.tan(across), 19 / Math.tan(half));
  const direction = new Vector3(0.28, 0.42, 1).normalize();
  if (view === 'build') {
    const eased = 1 - (1 - swing) ** 2;
    direction.applyAxisAngle(new Vector3(0, 1, 0), -0.75 * (1 - eased));
    direction.y += 0.12 * (1 - eased);
    return { target, position: target.clone().add(direction.multiplyScalar(fit * 1.12)) };
  }
  return { target, position: target.clone().add(direction.multiplyScalar(fit)) };
}

/** How long the camera takes to fly round to or from the window, in seconds. */
const FLIGHT_SECONDS = 1.7;

/**
 * A flight between two views that goes over things rather than through them: the camera rises
 * from where it is, comes down onto where it is going from above, and turns its gaze over the
 * way. Used to and from the window, which sits behind the monitor from the usual angle: a
 * straight line there goes through the CRT.
 */
export class Flight {
  private readonly from: Vector3;
  private readonly lookFrom: Vector3;
  private readonly rise: Vector3;
  private readonly descend: Vector3;
  private elapsed = 0;

  constructor(from: Vector3, lookFrom: Vector3, fromView: View, toView: View) {
    this.from = from.clone();
    this.lookFrom = lookFrom.clone();
    // Off the window the camera backs out and up; anywhere else it just rises.
    this.rise = fromView === 'window' ? new Vector3(0, 18, -2) : new Vector3(0, 10, 0);
    this.descend = toView === 'window' ? new Vector3(0, 18, -2) : new Vector3(0, 10, 0);
  }

  /** Whether a change of view needs one. */
  static needed(fromView: View, toView: View) {
    return fromView !== toView && (fromView === 'window' || toView === 'window');
  }

  get done() {
    return this.elapsed >= FLIGHT_SECONDS;
  }

  /** Moves on by `delta` seconds; returns where the camera is and where it looks. */
  step(delta: number, to: { position: Vector3; target: Vector3 }) {
    this.elapsed = Math.min(FLIGHT_SECONDS, this.elapsed + delta);
    return this.at(this.elapsed / FLIGHT_SECONDS, to);
  }

  /** The pose `t` of the way along, from 0 to 1, eased in and out. */
  at(t: number, to: { position: Vector3; target: Vector3 }) {
    const s = t * t * (3 - 2 * t);
    const c1 = this.from.clone().add(this.rise);
    const c2 = to.position.clone().add(this.descend);
    const u = 1 - s;
    const position = this.from
      .clone()
      .multiplyScalar(u * u * u)
      .addScaledVector(c1, 3 * u * u * s)
      .addScaledVector(c2, 3 * u * s * s)
      .addScaledVector(to.position, s * s * s);
    return { position, target: this.lookFrom.clone().lerp(to.target, s) };
  }
}
