import { Color, LineBasicMaterial, MeshStandardMaterial } from 'three';
import type { Material, WebGLProgramParametersWithUniforms } from 'three';
import { LDrawConditionalLineMaterial } from 'three/addons/materials/LDrawConditionalLineMaterial.js';

/**
 * The materials every merged model is drawn with. A brick's colour and its finish (rough or shiny, plastic
 * or metal, and whether it glows) are in its corners, not in a material of its own: so a whole car is one
 * draw call however many colours it has, and between that and the next car nothing has to be set again.
 */

/** Reads the finish out of the corners: how rough, how metallic and how much of its colour it gives off. */
function finishFromCorners(shader: WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      '#include <common>\nattribute vec3 finish;\nvarying vec3 vFinish;',
    )
    .replace('#include <color_vertex>', '#include <color_vertex>\nvFinish = finish;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vFinish;')
    .replace(
      '#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nroughnessFactor *= vFinish.x;',
    )
    .replace(
      '#include <metalnessmap_fragment>',
      '#include <metalnessmap_fragment>\nmetalnessFactor *= vFinish.y;',
    )
    .replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vFinish.z;',
    );
}

/** Plastic as merged models have it, see-through or not. */
export function plastic(glass = false) {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 1,
    transparent: glass,
    depthWrite: !glass,
    // Behind the black lines along its edges.
    polygonOffset: true,
    polygonOffsetFactor: 1,
  });
  material.onBeforeCompile = finishFromCorners;
  material.customProgramCacheKey = () => 'finish-from-corners';
  return material;
}

/** Black edges, and those that only show along a silhouette. */
function edges(conditional: boolean, glass: boolean): Material {
  if (!conditional)
    return new LineBasicMaterial({ vertexColors: true, transparent: glass, depthWrite: !glass });
  const material = new LDrawConditionalLineMaterial({
    fog: true,
    transparent: glass,
    depthWrite: !glass,
  });
  material.vertexColors = true;
  (material as unknown as { color: Color }).color.set(0xffffff);
  return material;
}

export type Finish = 'solid' | 'glass';
/** One of each for all there is, so that nobody may change or dispose of them. */
export const PLASTIC: Readonly<Record<Finish, MeshStandardMaterial>> = {
  solid: plastic(),
  glass: plastic(true),
};
export const EDGES: Readonly<Record<'plain' | 'conditional', Record<Finish, Material>>> = {
  plain: { solid: edges(false, false), glass: edges(false, true) },
  conditional: { solid: edges(true, false), glass: edges(true, true) },
};
