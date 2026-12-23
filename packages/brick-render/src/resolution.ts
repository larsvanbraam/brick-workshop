import { RenderPass } from 'postprocessing';
import { DepthTexture, FloatType } from 'three';
import type { Camera, Scene, WebGLRenderer, WebGLRenderTarget } from 'three';

/**
 * How much of its buffers a renderer draws the scene in: 1 is all of them, 0.8 the 0.8 by 0.8 in
 * their corner, which the last pass spreads over the whole canvas again. A canvas that changed size
 * instead would throw every buffer away and make it anew, which stalls the frame it happens in; a
 * corner costs nothing to change, so it can follow the frame rate in small steps.
 */
export interface Resolution {
  scale: number;
}

const resolutions = new WeakMap<WebGLRenderer, Resolution>();

/** A renderer's resolution, to read or to set. */
export function resolutionOf(renderer: WebGLRenderer): Resolution {
  let resolution = resolutions.get(renderer);
  if (!resolution) resolutions.set(renderer, (resolution = { scale: 1 }));
  return resolution;
}

/** Pixels along a side of `size` at a scale; even, so the half-size buffers fit it exactly. */
export const scaledSize = (size: number, scale: number) =>
  scale >= 1 ? size : Math.max(2, Math.round((size * scale) / 2) * 2);

/**
 * Draws the scene in its corner of the buffer, and leaves its depth where a `FinishEffect` can read
 * it. A composer would copy the depth of the whole picture into a buffer of its own first.
 */
class ScaledRenderPass extends RenderPass {
  override render(
    renderer: WebGLRenderer,
    input: WebGLRenderTarget,
    output: WebGLRenderTarget,
    delta?: number,
    stencil?: boolean,
  ) {
    if (!input.depthTexture) {
      input.depthTexture = new DepthTexture(input.width, input.height, FloatType);
      input.dispose();
    }
    const { scale } = resolutionOf(renderer);
    input.viewport.set(0, 0, scaledSize(input.width, scale), scaledSize(input.height, scale));
    super.render(renderer, input, output, delta, stencil);
  }
}

/** For an `EffectComposer`'s `renderPass`: every composer with a `FinishEffect` needs it. */
export const scaledRenderPass = (scene: Scene, camera: Camera): RenderPass =>
  new ScaledRenderPass(scene, camera);
