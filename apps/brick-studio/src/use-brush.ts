import { useMemo, useState } from 'react';
import type { Brick, Facing, Rotation } from '@brick-workshop/engine';
import { nextTip } from './placement';
import type { Pose } from './placement';

/**
 * The piece in hand: its part and colour, how it is turned and tipped, and how far ↑ ↓ have
 * lifted it and [ ] have slid it from where the pointer puts it. Lift and slide belong to one
 * part: choosing another starts both from zero.
 */
export function useBrush() {
  const [partId, setPartId] = useState('3001');
  const [color, setColor] = useState<number>(4);
  const [rotation, setRotation] = useState<Rotation>(0);
  /** Whether the piece is tipped onto its side, and which way its top then points. */
  const [facing, setFacing] = useState<Facing | undefined>(undefined);
  /** How many studs [ and ] have moved the piece along its long side, away from the pointer. */
  const [nudged, setNudged] = useState({ partId, steps: 0 });
  /** How many plates ↑ and ↓ have raised (or lowered) the piece from where the pointer puts it. */
  const [lifted, setLifted] = useState({ partId, plates: 0 });
  const pose = useMemo<Pose>(
    () => (facing ? { rotation, facing } : { rotation }),
    [rotation, facing],
  );
  return {
    partId,
    setPartId,
    color,
    setColor,
    rotation,
    setRotation,
    facing,
    setFacing,
    pose,
    nudge: nudged.partId === partId ? nudged.steps : 0,
    lift: lifted.partId === partId ? lifted.plates : 0,
    setNudge: (steps: number) => setNudged({ partId, steps }),
    setLift: (plates: number) => setLifted({ partId, plates }),
    rotate: (direction: 1 | -1) =>
      setRotation(((rotation + 360 + direction * 90) % 360) as Rotation),
    tip: (direction: 1 | -1) => setFacing(nextTip(facing, direction)),
    /** Takes a placed piece's part, colour and pose in hand. */
    pickUp: (brick: Brick) => {
      setPartId(brick.partId);
      setColor(brick.color);
      setRotation(brick.rotation);
      setFacing(brick.facing);
    },
  };
}
