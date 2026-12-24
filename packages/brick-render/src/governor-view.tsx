import { useEffect, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { WebGLRenderer } from 'three';
import { getCinematicDpr } from './cinematic-look';
import { Governor } from './governor';
import { POWER_SAVING_MAX_PIXELS, usePowerSaving } from './power-saving';
import { resolutionOf } from './resolution';

/** The most pixels a game's canvas draws: about a 1080p screen's worth. */
const MAX_PIXELS = 2_000_000;

/**
 * A game canvas's pixel ratio: the screen's, but capped. At a high-density screen's full ratio the
 * canvas holds millions of pixels, each lit, shadowed and shaded for ambient occlusion every
 * frame; capping them keeps walking smooth. A device saving power (a low battery, a busy CPU)
 * gets a smaller budget from the start.
 */
export function useCappedDpr(): number {
  const maxPixels = usePowerSaving() ? POWER_SAVING_MAX_PIXELS : MAX_PIXELS;
  const measure = () =>
    getCinematicDpr(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1, maxPixels);
  const [, resized] = useState(0);
  useEffect(() => {
    const resize = () => resized((times) => times + 1);
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  return measure();
}

/**
 * `tooling/bench` compares how long the same picture takes, so the resolution holds still for it,
 * unless it is the governor that is being watched.
 */
function held() {
  try {
    return localStorage.getItem('bench') === '1';
  } catch {
    return false;
  }
}

function draw(gl: WebGLRenderer, scale: number) {
  resolutionOf(gl).scale = scale;
  // For `tooling/bench` to report.
  gl.domElement.dataset.scale = String(scale);
}

/**
 * Trades the canvas's resolution for a steady frame rate, for a chain with `scaledRenderPass`: it only
 * draws in less of the same buffers, so nothing stalls when it changes.
 */
export function FrameGovernor() {
  const gl = useThree((state) => state.gl);
  const size = useThree((state) => state.size);
  const dpr = useThree((state) => state.viewport.dpr);
  const [governor] = useState(() => new Governor());
  const [timing] = useState(() => ({ began: 0, held: held() }));
  useEffect(() => {
    governor.reset();
    draw(gl, governor.scale);
  }, [governor, gl, size, dpr]);
  // From the first of the frame's callbacks to the last before it is drawn. Drawing is left out: when the
  // GPU is behind, its calls wait for it, and that would pass for slow script.
  useFrame(() => {
    timing.began = performance.now();
  }, -1000);
  useFrame(() => {
    if (timing.held) return;
    // When the display asked for this frame, which is even; when the script got round to it is not.
    const at = Number(document.timeline.currentTime ?? timing.began);
    const scale = governor.frame(at, performance.now() - timing.began);
    if (scale !== resolutionOf(gl).scale) draw(gl, scale);
  }, 0.5);
  return null;
}
