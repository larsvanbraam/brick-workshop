import { readPads } from './gamepad.ts';

/**
 * What a knock feels like: the camera jolts and a controller rumbles. Whatever happens in the game
 * calls `jolt`, and the scene's camera takes what is left of it each frame (see `Shaker`).
 */

/** How quickly a jolt dies away, in shares a second. */
const SETTLES = 5.5;
/** How far the hardest one moves the camera, in studs, and turns it, in radians. */
const MOVES = 0.42;
const TURNS = 0.022;

let trauma = 0;
let quiet: boolean | null = null;
/** Whether the player would rather have things stay still. */
const still = () =>
  (quiet ??=
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false));

/** A knock, 0 to 1. A harder one takes over from a softer one; they do not add up for ever. */
export function jolt(strength: number, rumbles = true) {
  const hard = Math.max(0, Math.min(1, strength));
  if (hard < 0.02) return;
  trauma = Math.min(1, Math.max(trauma, hard) + hard * 0.15);
  if (rumbles) rumble(hard, 90 + hard * 260);
}

/** What is left of it `delta` seconds on, as a move across and up and a turn of the camera. */
export function shake(delta: number, time: number) {
  if (trauma <= 0.001) return null;
  trauma = Math.max(0, trauma - trauma * Math.min(1, SETTLES * delta) - delta * 0.05);
  if (still()) return null;
  const much = trauma ** 1.4;
  // Two waves that never line up look like chance, and run the same at any frame rate.
  const wave = (a: number, b: number) => (Math.sin(time * a) + Math.sin(time * b + 2)) / 2;
  return {
    x: wave(67, 41) * much * MOVES,
    y: wave(59, 83) * much * MOVES,
    roll: wave(53, 37) * much * TURNS,
  };
}

type Actuator = {
  playEffect?: (
    kind: 'dual-rumble',
    how: { duration: number; strongMagnitude: number; weakMagnitude: number },
  ) => Promise<unknown>;
};
let padUsed = 0;
/** Notes that a controller is being played with: one lying on the table is left in peace. */
export function touchPad(now = performance.now()) {
  if (readPads(navigator.getGamepads?.() ?? [], true)?.down.size) padUsed = now;
}

/** Shakes the controller in use, if there is one that can. */
export function rumble(strength: number, ms: number) {
  if (typeof navigator === 'undefined' || performance.now() - padUsed > 15_000) return;
  for (const pad of navigator.getGamepads?.() ?? []) {
    const motor = (pad as unknown as { vibrationActuator?: Actuator } | null)?.vibrationActuator;
    void motor
      ?.playEffect?.('dual-rumble', {
        duration: Math.round(ms),
        strongMagnitude: strength,
        weakMagnitude: Math.min(1, strength * 1.3),
      })
      ?.catch(() => {});
  }
}
