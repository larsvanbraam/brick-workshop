import { BloomEffect } from 'postprocessing';
import type { BloomEffectOptions } from 'postprocessing';
import { Uniform, Vector2 } from 'three';
import type { WebGLRenderer, WebGLRenderTarget } from 'three';
import { resolutionOf, scaledSize } from './resolution';

/**
 * The glow round bright things, for a scene drawn by `scaledRenderPass`: it reads the corner the scene
 * is in. What is bright is picked out at half size, which is where its blur starts anyway.
 */
export class ScaledBloomEffect extends BloomEffect {
  private readonly drawn = new Uniform(new Vector2(1, 1));

  constructor(options?: BloomEffectOptions) {
    super({ mipmapBlur: true, ...options });
    const material = this.luminanceMaterial;
    material.uniforms.drawn = this.drawn;
    material.vertexShader = /* glsl */ `
      uniform vec2 drawn;
      varying vec2 vUv;
      void main() {
        vUv = (position.xy * 0.5 + 0.5) * drawn;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }
    `;
    this.luminancePass.resolution.scale = 0.5;
  }

  override update(renderer: WebGLRenderer, input: WebGLRenderTarget, delta?: number) {
    const { scale } = resolutionOf(renderer);
    const { width, height } = input;
    this.drawn.value.set(scaledSize(width, scale) / width, scaledSize(height, scale) / height);
    super.update(renderer, input, delta);
  }
}
