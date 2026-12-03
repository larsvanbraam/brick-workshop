import { describe, expect, it } from 'vite-plus/test';
import { Vector3 } from 'three';
import { PLATE_HEIGHT } from '@brick-workshop/engine';
import { BOARD, DESK_ASSEMBLY } from '../desk/scene-units.ts';
import { Sandbox } from '../desk/sandbox.ts';
import { Flight, cameraPose } from './camera.ts';
import type { View } from './camera.ts';

/** How high the desk stands over each stud, for telling whether a point is inside it. */
const desk = new Sandbox(DESK_ASSEMBLY, null);

/** The first point of a path inside the room's bricks, with a little room to spare, if any. */
function collision(points: readonly Vector3[]) {
  return points.find((point) => {
    const x = Math.floor(point.x + BOARD / 2);
    const z = Math.floor(BOARD / 2 - point.z);
    // Within a third of a stud of a column counts as hitting it.
    const near = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dz) => [x + dx, z + dz]));
    return near.some(
      ([cx, cz]) =>
        point.y < desk.topAt(cx, cz) * PLATE_HEIGHT + 0.3 &&
        Math.abs(point.x + BOARD / 2 - (cx + 0.5)) < 0.85 &&
        Math.abs(BOARD / 2 - point.z - (cz + 0.5)) < 0.85,
    );
  });
}

function path(from: View, to: View, aspect: number) {
  const start = cameraPose(from, aspect, 34);
  const end = cameraPose(to, aspect, 34);
  const flight = new Flight(start.position, start.target, from, to);
  return Array.from({ length: 121 }, (_, step) => flight.at(step / 120, end).position);
}

describe('the camera', () => {
  for (const aspect of [16 / 9, 4 / 3, 9 / 16])
    for (const [from, to] of [
      ['desk', 'window'],
      ['window', 'desk'],
      ['screen', 'window'],
      ['window', 'screen'],
      ['sandbox', 'window'],
    ] as [View, View][])
      it(`flies from the ${from} to the ${to} without going through anything (${aspect.toFixed(2)})`, () => {
        expect(collision(path(from, to, aspect))).toBeUndefined();
      });

  it('would have gone through the monitor on a straight line', () => {
    const start = cameraPose('desk', 16 / 9, 34).position;
    const end = cameraPose('window', 16 / 9, 34).position;
    const line = Array.from({ length: 121 }, (_, step) => start.clone().lerp(end, step / 120));
    expect(collision(line)).toBeDefined();
  });
});
