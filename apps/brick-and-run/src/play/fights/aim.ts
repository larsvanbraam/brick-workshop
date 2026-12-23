import type { Vec } from './shots.ts';

/**
 * Aim assist for a controller, whose stick is no match for a mouse: a shot that nearly points at
 * somebody goes to them, and the view leans toward them while the player is moving it anyway. It
 * never turns the view by itself, and never finds anyone the player could not.
 */

/** How far off the middle of the view somebody may be, in radians, and how far away in studs. */
export const SHOT = { cone: 0.12, reach: 60 } as const;
export const LEAN = { cone: 0.2, reach: 45 } as const;
/** A swing only needs somebody more or less in front, and near. */
export const SWING = { cone: 0.6, reach: 7 } as const;
/** How much of the way to them the view leans in a second, and the most it turns in one. */
const PULL = 2.6;
const MOST = 0.7;

/** Whoever is nearest the middle of the view, within a cone and a reach, and in plain sight. */
export function pickTarget(
  from: Vec,
  way: Vec,
  targets: Iterable<Vec>,
  { cone, reach }: { cone: number; reach: number },
  sees: (target: Vec) => boolean = () => true,
): Vec | null {
  const found: { target: Vec; score: number }[] = [];
  for (const target of targets) {
    const [dx, dy, dz] = [target.x - from.x, target.y - from.y, target.z - from.z];
    const away = Math.hypot(dx, dy, dz);
    if (away > reach || away < 0.5) continue;
    const off = Math.acos(Math.min(1, (dx * way.x + dy * way.y + dz * way.z) / away));
    // Of two as near the middle, the one close by.
    if (off < cone) found.push({ target, score: off / cone + away / reach / 3 });
  }
  found.sort((a, b) => a.score - b.score);
  return found.find(({ target }) => sees(target))?.target ?? null;
}

/** How far to turn the view this frame toward a spot: yaw to the left and pitch up, in radians. */
export function lean(from: Vec, look: { yaw: number; pitch: number }, target: Vec, delta: number) {
  const [dx, dy, dz] = [target.x - from.x, target.y - from.y, target.z - from.z];
  const yaw = Math.atan2(-dx, -dz) - look.yaw;
  const pitch = Math.atan2(dy, Math.hypot(dx, dz)) - look.pitch;
  const ease = (angle: number) => {
    const turn = Math.atan2(Math.sin(angle), Math.cos(angle)) * Math.min(1, PULL * delta);
    return Math.max(-MOST * delta, Math.min(MOST * delta, turn));
  };
  return { yaw: ease(yaw), pitch: ease(pitch) };
}
