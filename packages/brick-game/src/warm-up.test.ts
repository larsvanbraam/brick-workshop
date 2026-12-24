import { Group, Mesh, PerspectiveCamera, PointLight, Scene } from 'three';
import type { WebGLRenderer } from 'three';
import { describe, expect, it, vi } from 'vite-plus/test';
import { sendNow, warmUp } from './warm-up.ts';

describe('warming up', () => {
  it('draws what is hidden once, but no lamp that was dark, and leaves all as it was', async () => {
    const scene = new Scene();
    const hidden = new Group();
    hidden.visible = false;
    const [lamp, fin, sun] = [new PointLight(), new Mesh(), new PointLight()];
    hidden.add(lamp, fin);
    scene.add(hidden, sun);
    const render = vi.fn(() => {
      expect([hidden.visible, fin.visible, fin.frustumCulled]).toEqual([true, true, false]);
      expect([lamp.visible, sun.visible]).toEqual([false, true]);
    });
    const gl = {
      getRenderTarget: () => null,
      setRenderTarget: () => {},
      compileAsync: () => new Promise(() => {}),
      shadowMap: { needsUpdate: false },
      render,
    } as unknown as WebGLRenderer;
    await warmUp(gl, scene, new PerspectiveCamera(), 5);
    expect(render).toHaveBeenCalledTimes(1);
    expect([hidden.visible, fin.visible, fin.frustumCulled, lamp.visible]).toEqual([
      false,
      true,
      true,
      true,
    ]);
  });

  it('has something new drawn once wherever it is', () => {
    const mesh = new Mesh();
    sendNow(mesh);
    expect(mesh.frustumCulled).toBe(false);
    mesh.onAfterRender(...([] as unknown as Parameters<Mesh['onAfterRender']>));
    expect(mesh.frustumCulled).toBe(true);
  });
});
