import { useEffect, useMemo } from 'react';
import type { Ref } from 'react';
import { useThree } from '@react-three/fiber';
import type { PerspectiveCamera } from 'three';
import type { BloomEffectOptions } from 'postprocessing';
import { ScaledBloomEffect } from './bloom';
import { FinishEffect } from './finish';
import type { OcclusionOptions } from './occlusion';
import type { TiltShiftMode } from './tilt-shift';

/**
 * Occlusion, tilt-shift and motion blur in an effect chain, in one pass with whatever colours the
 * picture after it. The chain needs `renderPass={scaledRenderPass}`. The settings of `occlusion` are
 * read once.
 */
export function Finish({
  occlusion,
  tiltShift,
  motion = 0,
  ref,
}: {
  occlusion?: OcclusionOptions;
  tiltShift?: TiltShiftMode;
  /** How much of a frame's camera motion is smeared: 0 is none. */
  motion?: number;
  /** For the depth tilt-shift's `focus`. */
  ref?: Ref<FinishEffect>;
}) {
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const blurs = motion > 0;
  const effect = useMemo(
    () => new FinishEffect(scene, camera, { occlusion, tiltShift, motionBlur: blurs }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scene, camera, tiltShift, blurs],
  );
  useEffect(() => () => effect.dispose(), [effect]);
  effect.motion = motion;
  return <primitive ref={ref} object={effect} dispose={null} />;
}

/** The glow round bright things, after `Finish` in the same chain. Its options are read once. */
export function ScaledBloom(options: BloomEffectOptions) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const effect = useMemo(() => new ScaledBloomEffect(options), []);
  useEffect(() => () => effect.dispose(), [effect]);
  return <primitive object={effect} dispose={null} />;
}
