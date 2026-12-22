import { describe, expect, it } from 'vite-plus/test';
import { LEAN, SHOT, lean, pickTarget } from './aim.ts';

const eye = { x: 0, y: 5, z: 0 };
const ahead = { x: 0, y: 0, z: -1 };

describe('aim assist', () => {
  it('finds whoever is nearly aimed at, and nobody well off to the side', () => {
    const near = { x: 1, y: 5, z: -20 };
    const side = { x: 12, y: 5, z: -20 };
    expect(pickTarget(eye, ahead, [side, near], SHOT)).toBe(near);
    expect(pickTarget(eye, ahead, [side], SHOT)).toBeNull();
    expect(pickTarget(eye, ahead, [{ x: 0, y: 5, z: -90 }], SHOT)).toBeNull();
    expect(pickTarget(eye, ahead, [{ x: 0, y: 5, z: 20 }], SHOT)).toBeNull();
  });

  it('does not find anyone behind a wall, but takes the next one in sight', () => {
    const hidden = { x: 0, y: 5, z: -10 };
    const seen = { x: 1, y: 5, z: -20 };
    expect(pickTarget(eye, ahead, [hidden, seen], SHOT, (each) => each !== hidden)).toBe(seen);
  });

  it('leans the view toward them, gently', () => {
    const target = { x: 3, y: 5, z: -20 };
    const look = { yaw: 0, pitch: 0 };
    const first = lean(eye, look, target, 1 / 60);
    // To the right is a negative yaw.
    expect(first.yaw).toBeLessThan(0);
    expect(Math.abs(first.yaw)).toBeLessThan(0.02);
    for (let i = 0; i < 180; i++) {
      const turn = lean(eye, look, target, 1 / 60);
      look.yaw += turn.yaw;
      look.pitch += turn.pitch;
    }
    expect(look.yaw).toBeCloseTo(-Math.atan2(3, 20), 2);
    expect(LEAN.cone).toBeGreaterThan(SHOT.cone);
  });
});
