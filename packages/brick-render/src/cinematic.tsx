import { useCallback, useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { POWER_SAVING_MAX_PIXELS, usePowerSaving } from './power-saving';
import {
  Bloom,
  EffectComposer,
  N8AO,
  SMAA,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import type { N8AOPostPass } from 'n8ao';
import type { Box3 } from 'three';
import {
  AMBIENT_OCCLUSION,
  BLOOM,
  CINEMATIC_WALK_MAX_PIXELS,
  MOODS,
  VIGNETTE_OFFSET,
  createCinematicRig,
  createStudioEnvironment,
  fogRange,
  getCinematicDpr,
} from './cinematic-look';
import type { CinematicMood } from './cinematic-look';

export { MOODS };
export type { CinematicMood };

/**
 * A dark, fogged stage for screenshots: a warm key spot that pools light around the model, a cool
 * rim light behind it, studio softboxes for reflections, and ambient occlusion, bloom and a
 * vignette on top. Replaces the workshop lighting, board and grid while it is mounted.
 */
export function CinematicStage({
  mood,
  bounds,
  full = false,
  walking = false,
  smaa,
  keepDpr = false,
  seeThrough = true,
}: {
  mood: CinematicMood;
  bounds: Box3 | null;
  /** Renders at the screen's full pixel ratio and AO resolution, for a saved screenshot. */
  full?: boolean;
  /**
   * A minifigure walks the build, so every frame is drawn: fewer pixels, cheaper ambient
   * occlusion and no SMAA keep it at 60 frames a second. A saved screenshot still renders full.
   */
  walking?: boolean;
  /** Smooths edges with SMAA; on unless `walking`, which can turn it back on with this. */
  smaa?: boolean;
  /** Leaves the pixel ratio to the Canvas's own `dpr` prop, for an app that sets it itself. */
  keepDpr?: boolean;
  /**
   * Shades what stands behind see-through pieces with its own ambient occlusion. That costs two
   * extra renders of the scene every frame, and the occlusion pass turns it on for any
   * transparent material, the floor's shadow catcher included. A scene with no see-through
   * pieces turns it off.
   */
  seeThrough?: boolean;
}) {
  const live = walking && !full;
  // A device saving power (a low battery, a busy CPU) gets the smallest budget; screenshots don't.
  const saving = usePowerSaving();
  const settings = MOODS[mood];
  const { gl, scene, size, setDpr, invalidate } = useThree();
  const occlusion = useCallback(
    (pass: N8AOPostPass | null) => {
      if (!pass || seeThrough) return;
      // Off, and kept off: the pass looks for transparent materials again as the scene changes.
      (pass as N8AOPostPass & { autoDetectTransparency: boolean }).autoDetectTransparency = false;
      pass.configuration.transparencyAware = false;
    },
    [seeThrough],
  );
  const rig = useMemo(() => createCinematicRig(mood, bounds), [mood, bounds]);
  useEffect(() => () => rig.dispose(), [rig]);
  useEffect(() => {
    if (keepDpr) return;
    const ratio = window.devicePixelRatio || 1;
    setDpr(
      full
        ? Math.min(ratio, 2)
        : getCinematicDpr(
            size.width,
            size.height,
            ratio,
            saving ? POWER_SAVING_MAX_PIXELS : live ? CINEMATIC_WALK_MAX_PIXELS : undefined,
          ),
    );
  }, [keepDpr, full, live, saving, size.width, size.height, setDpr]);
  // The workshop renders at the screen's ratio again once the stage closes.
  useEffect(
    () => (keepDpr ? undefined : () => setDpr(saving ? 1 : [1, 2])),
    [keepDpr, saving, setDpr],
  );
  useEffect(() => {
    // The lights stand still, even on the turntable, which only moves the camera: the 4096²
    // shadow map is redrawn when the stage or the build changes rather than every frame.
    const shadows = gl.shadowMap;
    shadows.autoUpdate = false;
    shadows.needsUpdate = true;
    invalidate();
    return () => {
      shadows.autoUpdate = true;
    };
  }, [gl, rig, invalidate]);
  useEffect(() => {
    const environment = createStudioEnvironment(gl, mood);
    scene.environment = environment;
    scene.environmentIntensity = settings.environment;
    return () => {
      // The workshop's environment may already have taken over by the time this cleans up.
      if (scene.environment === environment) scene.environment = null;
      scene.environmentIntensity = 1;
      environment.dispose();
    };
  }, [gl, scene, mood, settings.environment]);
  return (
    <>
      <color attach="background" args={[settings.background]} />
      <fog attach="fog" args={[settings.background, ...fogRange(rig.radius)]} />
      <primitive object={rig.group} />
      <EffectComposer multisampling={0}>
        <N8AO
          ref={occlusion}
          {...AMBIENT_OCCLUSION}
          quality={live ? 'low' : 'high'}
          halfRes={!full}
        />
        <Bloom mipmapBlur intensity={settings.bloom} {...BLOOM} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette offset={VIGNETTE_OFFSET} darkness={settings.vignette} />
        {(smaa ?? !live) && <SMAA />}
      </EffectComposer>
    </>
  );
}
