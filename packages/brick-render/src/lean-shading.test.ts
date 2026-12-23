import { ShaderChunk } from 'three';
import { describe, expect, it } from 'vite-plus/test';

describe('lean shading', () => {
  it('still finds what it leaves out in three’s own shaders', async () => {
    const before = { ...ShaderChunk };
    // Throws when a text it looks for has changed, as an update of three may do.
    await import('./lean-shading.ts');
    const changed = Object.keys(before).filter(
      (name) => before[name as keyof typeof before] !== ShaderChunk[name as keyof typeof before],
    );
    expect(changed.sort()).toEqual([
      'cube_uv_reflection_fragment',
      'lights_fragment_begin',
      'shadowmap_pars_fragment',
    ]);
  });

  it('keeps the brackets of every shader balanced', async () => {
    await import('./lean-shading.ts');
    for (const name of [
      'cube_uv_reflection_fragment',
      'lights_fragment_begin',
      'shadowmap_pars_fragment',
    ] as const)
      for (const [open, close] of ['{}', '()'])
        expect(ShaderChunk[name].split(open).length).toBe(ShaderChunk[name].split(close).length);
  });
});
