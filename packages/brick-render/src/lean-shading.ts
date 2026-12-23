import { ShaderChunk } from 'three';

/**
 * three's lighting, without the work that cannot show. Its shaders run the whole reflection for
 * every light at every pixel: for a lamp that is switched off or out of reach, for a face turned
 * away from the sun, and after looking up a shadow that would only darken what is dark already.
 * Here each of those is left out, and the picture stays as it was.
 *
 * The games keep their lamps in the scene while dark, since adding a light compiles every material
 * again; this is what makes that cheap.
 */
type Chunks = Record<
  'lights_fragment_begin' | 'shadowmap_pars_fragment' | 'cube_uv_reflection_fragment',
  string
>;

const REFLECT =
  'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';

/** A clear coat has a normal of its own, which may face a light the surface does not. */
const FACING = '#ifndef USE_CLEARCOAT';

/** How three spreads its looks at a shadow map over a disc. */
const TAPS = 5;
const GOLDEN_ANGLE = 2.399963229728653;

/**
 * Where a direction lands on three's sheet of cube faces: how far across and up its face, and that
 * face's column and row. Then the colour there, at one sharpness.
 */
const STUDIO = /* glsl */ `
	vec4 cubePlace( const in vec3 way ) {
		vec3 size = abs( way );
		if ( size.x > size.z && size.x > size.y )
			return vec4( 0.5 * vec2( way.x > 0.0 ? way.z : - way.z, way.y ) / size.x + 0.5, 0.0, way.x > 0.0 ? 0.0 : 1.0 );
		if ( size.z >= size.x && size.z > size.y )
			return vec4( 0.5 * vec2( way.z > 0.0 ? - way.x : way.x, way.y ) / size.z + 0.5, 2.0, way.z > 0.0 ? 0.0 : 1.0 );
		return vec4( 0.5 * vec2( - way.x, way.y > 0.0 ? - way.z : way.z ) / size.y + 0.5, 1.0, way.y > 0.0 ? 0.0 : 1.0 );
	}
	vec3 cubeAt( sampler2D envMap, const in vec4 place, const in float mipInt ) {
		float faceSize = exp2( max( mipInt, cubeUV_minMipLevel ) );
		highp vec2 uv = place.xy * ( faceSize - 2.0 ) + 1.0 + place.zw * faceSize;
		uv.x += max( cubeUV_minMipLevel - mipInt, 0.0 ) * 3.0 * cubeUV_minTileSize;
		uv.y += 4.0 * ( exp2( CUBEUV_MAX_MIP ) - faceSize );
		return textureLod( envMap, uv * vec2( CUBEUV_TEXEL_WIDTH, CUBEUV_TEXEL_HEIGHT ), 0.0 ).rgb;
	}`;

/** Swaps every `from` for `to`; a text that is not there means three has changed, so say so. */
function swap(text: string, from: string, to: string) {
  if (!text.includes(from)) throw new Error(`three's shader no longer has: ${from}`);
  return text.replaceAll(from, to);
}

/** The body of three's loop over one kind of light, run only where `when` holds. */
function onlyWhere(text: string, info: string, when: string) {
  const start = text.indexOf(info);
  const end = text.indexOf(REFLECT, start);
  if (start < 0 || end < 0) throw new Error(`three's shader no longer has: ${info}`);
  const stop = end + REFLECT.length;
  return `${text.slice(0, start)}if ( ${when} ) {
		${text.slice(start, stop)}
		}${text.slice(stop)}`;
}

export function leanChunks(chunks: Chunks): Chunks {
  let lights = chunks.lights_fragment_begin;
  // A lamp that is off is off for the whole picture, so nothing about it is worked out.
  lights = onlyWhere(
    lights,
    'getPointLightInfo( pointLight, geometryPosition, directLight );',
    'pointLight.color != vec3( 0.0 )',
  );
  lights = onlyWhere(
    lights,
    'getSpotLightInfo( spotLight, geometryPosition, directLight );',
    'spotLight.color != vec3( 0.0 )',
  );
  // The sun's shadow is only looked up on faces that are turned to it.
  const sun = 'getDirectionalLightInfo( directionalLight, directLight );';
  lights = swap(
    lights,
    sun,
    `${sun}
		${FACING}
		directLight.visible = directLight.color != vec3( 0.0 ) && dot( geometryNormal, directLight.direction ) > 0.0;
		#endif`,
  );
  lights = swap(
    lights,
    REFLECT,
    `${FACING}
		if ( directLight.visible && dot( geometryNormal, directLight.direction ) > 0.0 )
		#endif
		${REFLECT}`,
  );

  // Five looks at the sun's shadow map, on a disc turned differently at every pixel. The five spots
  // are always the same, so they are worked out here and turned all at once.
  const spots = Array.from({ length: TAPS }, (_, tap) => {
    const [far, angle] = [Math.sqrt((tap + 0.5) / TAPS), tap * GOLDEN_ANGLE];
    return `vec2( ${(Math.cos(angle) * far).toFixed(9)}, ${(Math.sin(angle) * far).toFixed(9)} )`;
  });
  let shadows = chunks.shadowmap_pars_fragment;
  const first = shadows.indexOf('shadow = (');
  const last = shadows.indexOf(') * 0.2;', first);
  if (first < 0 || !shadows.slice(first, last).includes('vogelDiskSample( 4, 5, phi )'))
    throw new Error("three's shader no longer has its five shadow samples");
  shadows = `${shadows.slice(0, first)}vec2 turned = vec2( cos( phi ), sin( phi ) ) * radius;
				mat2 turn = mat2( turned.x, turned.y, - turned.y, turned.x );
				shadow = (
					${spots.map((spot) => `textureLod( shadowMap, vec3( shadowCoord.xy + turn * ${spot}, shadowCoord.z ), 0.0 )`).join(' +\n					')}
				${shadows.slice(last)}`;

  // The studio reflected in the plastic, read from a sheet with the six faces of a cube at every
  // sharpness. A pixel blends two of them: which face it looks at, and where on it, is the same for
  // both. three's own functions stay, for its making of that sheet.
  let studio = chunks.cube_uv_reflection_fragment;
  studio = swap(studio, 'vec4 textureCubeUV(', `${STUDIO}\n	vec4 textureCubeUV(`);
  studio = swap(
    studio,
    'vec3 color0 = bilinearCubeUV( envMap, sampleDir, mipInt );',
    `vec4 place = cubePlace( sampleDir );
		vec3 color0 = cubeAt( envMap, place, mipInt );`,
  );
  studio = swap(
    studio,
    'bilinearCubeUV( envMap, sampleDir, mipInt + 1.0 )',
    'cubeAt( envMap, place, mipInt + 1.0 )',
  );

  return {
    ...chunks,
    lights_fragment_begin: lights,
    shadowmap_pars_fragment: shadows,
    cube_uv_reflection_fragment: studio,
  };
}

Object.assign(ShaderChunk, leanChunks(ShaderChunk));
