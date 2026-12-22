import { describe, expect, it } from 'vite-plus/test';
import { Vector3 } from 'three';
import { arrowAngle, mapView } from './Minimap.tsx';

/** Where a step in the scene goes on the map: the scene's z runs the other way to the world's. */
function onMap(step: Vector3) {
  const { toX, toY } = mapView(100, 0, 2);
  const [x, y] = [toX(50 + step.x) - toX(50), toY(50 - step.z) - toY(50)];
  return { x, y };
}

describe('the map', () => {
  const up = new Vector3(0, 1, 0);
  const looking = (yaw: number) => new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));

  it('points the arrow the way the walker goes', () => {
    for (const yaw of [0, 0.7, 2, -1.3, 3]) {
      const { x, y } = onMap(looking(yaw));
      const angle = arrowAngle(yaw);
      expect(Math.cos(angle)).toBeCloseTo(x / 2);
      expect(Math.sin(angle)).toBeCloseTo(y / 2);
    }
  });

  it('has on the right what is on the right of the walker', () => {
    for (const yaw of [0, 0.7, 2, -1.3, 3]) {
      const ahead = onMap(looking(yaw));
      const right = onMap(looking(yaw).cross(up));
      // On a page, y down, a quarter turn clockwise takes (x, y) to (-y, x).
      expect(right.x).toBeCloseTo(-ahead.y);
      expect(right.y).toBeCloseTo(ahead.x);
    }
  });
});
