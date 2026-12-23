import { Pass } from 'postprocessing';
import {
  FloatType,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  NearestFilter,
  NoBlending,
  RGFormat,
  RedFormat,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
} from 'three';
import type { Fog, PerspectiveCamera, Scene, Texture, WebGLRenderer } from 'three';

export interface OcclusionOptions {
  /** How far, in world units, something near darkens a point. */
  aoRadius: number;
  /** How far apart two points still count as near one another, as a share of the radius. */
  distanceFalloff: number;
  /** How dark it gets: the power the open share of a point's surroundings is raised to. */
  intensity: number;
}

/** Looks around each point. */
const SAMPLES = 16;
/**
 * The neighbours each of the two smoothing passes reads, in pixels: those next to a point, then those a
 * chess knight's long jump away. They fit the noise, which differs most between close neighbours, and
 * between them the two passes read 25 different points; spots picked at random leave more grain.
 */
const NEAR = [1, 0, -1, 0, 0, 1, 0, -1];
const FURTHER = [3, 1, -1, 3, -3, -1, 1, -3];

const VERTEX = /* glsl */ `
  void main() {
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`;

const COMMON = /* glsl */ `
  // Sky, which has no depth: past anything there is, and still within what a half float holds.
  #define SKY 6e4
  uniform vec4 lens;
  // Pixels in use, not the size of the buffer.
  uniform vec2 pixels;

  // A direction facing in two numbers, and back: an octahedron folded open.
  vec2 pack(vec3 n) {
    n /= abs(n.x) + abs(n.y) + abs(n.z);
    vec2 folded = (1.0 - abs(n.yx)) * vec2(n.x < 0.0 ? -1.0 : 1.0, n.y < 0.0 ? -1.0 : 1.0);
    return n.z < 0.0 ? folded : n.xy;
  }
  vec3 unpack(vec2 p) {
    vec3 n = vec3(p, 1.0 - abs(p.x) - abs(p.y));
    float t = max(-n.z, 0.0);
    n.xy += vec2(n.x < 0.0 ? t : -t, n.y < 0.0 ? t : -t);
    return normalize(n);
  }

  // Where a point this far away on the screen is, seen from the camera.
  vec3 place(vec2 uv, float away) {
    return vec3((uv * 2.0 - 1.0) * lens.xy, -1.0) * away;
  }

  float noise(vec2 pixel) {
    return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
  }
`;

/** One in four pixels' distance from the camera, and which way the surface there faces. */
const SHRINK = /* glsl */ `
  uniform highp sampler2D depth;
  uniform vec2 full;
  uniform vec2 planes;
  layout(location = 0) out highp float outAway;
  layout(location = 1) out vec2 outNormal;

  float awayAt(ivec2 p) {
    float d = texelFetch(depth, clamp(p, ivec2(0), ivec2(full) - 1), 0).x;
    return d == 1.0 ? SKY : planes.x * planes.y / (planes.y - d * (planes.y - planes.x));
  }

  void main() {
    // The nearest of the four and the farthest by turns, like a chessboard, so that along an edge
    // both sides of it are there to be read.
    ivec2 corner = ivec2(gl_FragCoord.xy) * 2;
    vec4 four = vec4(awayAt(corner), awayAt(corner + ivec2(1, 0)),
                     awayAt(corner + ivec2(0, 1)), awayAt(corner + ivec2(1, 1)));
    bool far = mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) > 0.5;
    float away = far ? max(max(four.x, four.y), max(four.z, four.w))
                     : min(min(four.x, four.y), min(four.z, four.w));
    outAway = away;
    outNormal = vec2(0.0);
    if (away >= SKY) return;
    ivec2 p = corner + (away == four.x ? ivec2(0) : away == four.y ? ivec2(1, 0)
                      : away == four.z ? ivec2(0, 1) : ivec2(1, 1));

    // Which way it faces, from the neighbours on whichever side carries on in a straight line: the
    // other side is another surface. Depths run straight across a flat face only as one over them.
    float c = 1.0 / away;
    float l1 = 1.0 / awayAt(p - ivec2(1, 0)), l2 = 1.0 / awayAt(p - ivec2(2, 0));
    float r1 = 1.0 / awayAt(p + ivec2(1, 0)), r2 = 1.0 / awayAt(p + ivec2(2, 0));
    float b1 = 1.0 / awayAt(p - ivec2(0, 1)), b2 = 1.0 / awayAt(p - ivec2(0, 2));
    float t1 = 1.0 / awayAt(p + ivec2(0, 1)), t2 = 1.0 / awayAt(p + ivec2(0, 2));
    vec2 uv = (vec2(p) + 0.5) / full;
    vec2 dx = vec2(1.0 / full.x, 0.0), dy = vec2(0.0, 1.0 / full.y);
    vec3 here = place(uv, away);
    vec3 across = abs(2.0 * l1 - l2 - c) < abs(2.0 * r1 - r2 - c)
      ? here - place(uv - dx, 1.0 / l1) : place(uv + dx, 1.0 / r1) - here;
    vec3 up = abs(2.0 * b1 - b2 - c) < abs(2.0 * t1 - t2 - c)
      ? here - place(uv - dy, 1.0 / b1) : place(uv + dy, 1.0 / t1) - here;
    outNormal = pack(normalize(cross(across, up)));
  }
`;

/** How much of what is round each point is open: 1 is all of it. */
const LOOK = /* glsl */ `
  uniform highp sampler2D away;
  uniform sampler2D normals;
  uniform float radius;
  uniform float falloff;
  uniform float fogFar;
  uniform vec3 directions[SAMPLES];
  out vec4 outColor;

  void main() {
    ivec2 pixel = ivec2(gl_FragCoord.xy);
    float z = texelFetch(away, pixel, 0).x;
    vec2 facing = texelFetch(normals, pixel, 0).xy;
    outColor = vec4(1.0, facing, min(z, SKY));
    // Nothing of it shows in the sky, nor where the fog has closed.
    if (z >= fogFar) return;
    vec3 normal = unpack(facing);
    vec3 here = place(gl_FragCoord.xy / pixels, z);
    vec3 helper = abs(normal.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
    vec3 tangent = normalize(cross(helper, normal));
    float angle = noise(gl_FragCoord.xy) * 6.2831853;
    float c = cos(angle), s = sin(angle);
    vec3 bitangent = cross(normal, tangent);
    mat3 turn = mat3(c * tangent - s * bitangent, s * tangent + c * bitangent, normal);
    float start = noise(gl_FragCoord.yx + 71.0);

    float hidden = 0.0;
    float seen = 0.0;
    for (int i = 0; i < SAMPLES; i++) {
      float reach = radius * fract(start + float(i) / float(SAMPLES));
      vec3 there = here + turn * directions[i] * reach;
      vec2 at = (there.xy / (lens.xy * -there.z) * 0.5 + 0.5) * pixels;
      if (there.z > -lens.z || any(lessThan(at, vec2(0.0))) || any(greaterThanEqual(at, pixels)))
        continue;
      seen++;
      ivec2 texel = ivec2(at);
      float found = texelFetch(away, texel, 0).x;
      float behind = -there.z - found;
      if (behind > 0.0 && texel != pixel && found != z)
        hidden += smoothstep(0.0, 1.0, falloff / behind);
    }
    outColor.x = 1.0 - hidden / max(seen, 1.0);
  }
`;

/** Evens out the grain, without crossing from one surface on to another. */
const SMOOTH = /* glsl */ `
  uniform sampler2D open;
  uniform float falloff;
  uniform vec2 fog;
  uniform float intensity;
  uniform vec2 steps[4];
  out vec4 outColor;

  void main() {
    ivec2 pixel = ivec2(gl_FragCoord.xy);
    vec4 mine = texelFetch(open, pixel, 0);
    outColor = mine;
    if (mine.w >= fog.y) return;
    vec3 normal = unpack(mine.yz);
    vec3 here = place(gl_FragCoord.xy / pixels, mine.w);
    float sum = mine.x;
    float total = 1.0;
    for (int i = 0; i < 4; i++) {
      ivec2 p = clamp(pixel + ivec2(steps[i]), ivec2(0), ivec2(pixels) - 1);
      vec4 other = texelFetch(open, p, 0);
      vec3 there = place((vec2(p) + 0.5) / pixels, other.w);
      float weight = exp(-abs(dot(there - here, normal)) / falloff);
      sum += other.x * weight;
      total += weight;
    }
    float result = sum / total;
    #ifdef LAST
      // What the picture is multiplied by, so whatever reads it has nothing left to work out.
      result = mix(pow(result, intensity), 1.0, smoothstep(fog.x, fog.y, mine.w));
      outColor = vec4(result, mine.w, 0.0, 1.0);
    #else
      outColor.x = result;
    #endif
  }
`;

/** Directions over a dome, evenly spread. */
const dome = Array.from({ length: SAMPLES }, (_, i) => {
  const r = Math.sqrt((i + 0.5) / SAMPLES);
  const angle = 2.399963 * i;
  return [r * Math.cos(angle), r * Math.sin(angle), Math.sqrt(1 - r * r)];
}).flat();

/**
 * Ambient occlusion at half size, worked out from the depth buffer alone: what is near darkens what it
 * stands against. The same look as N8AO's low quality, whose way of working this follows, for a
 * fraction of the price: it neither copies the picture about nor works on what is not there to see,
 * and it leaves the darkening for the picture's last pass to put on.
 */
export class Occlusion extends Pass {
  private readonly shrunk = new WebGLRenderTarget(1, 1, { count: 2, depthBuffer: false });
  private readonly looked = new WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    type: HalfFloatType,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
  });
  private readonly smoothed = this.looked.clone();
  private readonly finished = new WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    type: HalfFloatType,
    format: RGFormat,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
  });
  private readonly shared = {
    lens: { value: [1, 1, 0.1, 0] },
    pixels: { value: new Vector2() },
  };
  private readonly shrink = this.material(SHRINK, {
    depth: { value: null },
    full: { value: new Vector2() },
    planes: { value: new Vector2() },
  });
  private readonly look: ShaderMaterial;
  private readonly smooth: ShaderMaterial;
  private readonly last: ShaderMaterial;
  private readonly fog = new Vector2();
  private readonly inverse = new Matrix4();

  constructor({ aoRadius, distanceFalloff, intensity }: OcclusionOptions) {
    super('Occlusion');
    const [distances, normals] = this.shrunk.textures;
    Object.assign(distances, { format: RedFormat, type: FloatType });
    Object.assign(normals, { format: RGFormat, type: HalfFloatType });
    for (const texture of [distances, normals])
      texture.minFilter = texture.magFilter = NearestFilter;
    // How far behind something a point may be and still be darkened by it.
    const falloff = { value: aoRadius * distanceFalloff * 0.2 };
    this.look = this.material(
      LOOK,
      {
        away: { value: distances },
        normals: { value: normals },
        radius: { value: aoRadius },
        falloff,
        fogFar: { value: 0 },
        directions: { value: dome },
      },
      { SAMPLES },
    );
    const smoothing = (open: Texture, steps: number[], defines = {}) =>
      this.material(
        SMOOTH,
        {
          open: { value: open },
          falloff,
          fog: { value: this.fog },
          intensity: { value: intensity },
          steps: { value: steps },
        },
        defines,
      );
    this.smooth = smoothing(this.looked.texture, NEAR);
    this.last = smoothing(this.smoothed.texture, FURTHER, { LAST: '' });
  }

  /** How much of the picture's light is left (red), and how far away that was read (green). */
  get texture() {
    return this.finished.texture;
  }

  private material(
    fragment: string,
    uniforms: Record<string, { value: unknown }>,
    defines: Record<string, string | number> = {},
  ) {
    return new ShaderMaterial({
      glslVersion: GLSL3,
      defines,
      uniforms: { ...this.shared, ...uniforms },
      vertexShader: VERTEX,
      fragmentShader: COMMON + fragment,
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
  }

  override setSize(width: number, height: number) {
    for (const target of [this.shrunk, this.looked, this.smoothed, this.finished])
      target.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
  }

  /** Works out the occlusion of a scene drawn in the corner of `width` by `height` of its buffer. */
  draw(
    renderer: WebGLRenderer,
    depth: Texture,
    scene: Scene,
    camera: PerspectiveCamera,
    width: number,
    height: number,
  ) {
    const { shared, shrink, fog } = this;
    const lens = this.inverse.copy(camera.projectionMatrix).invert().elements;
    shared.lens.value = [lens[0], lens[5], camera.near, 0];
    shared.pixels.value.set(Math.ceil(width / 2), Math.ceil(height / 2));
    shrink.uniforms.depth.value = depth;
    (shrink.uniforms.full.value as Vector2).set(width, height);
    (shrink.uniforms.planes.value as Vector2).set(camera.near, camera.far);
    const haze = scene.fog as Fog | null;
    // Without fog, up to the sky.
    if (haze?.isFog) fog.set(haze.near, haze.far);
    else fog.set(camera.far * 2, camera.far * 2 + 1);
    this.look.uniforms.fogFar.value = fog.y;
    this.fill(renderer, shrink, this.shrunk);
    this.fill(renderer, this.look, this.looked);
    this.fill(renderer, this.smooth, this.smoothed);
    this.fill(renderer, this.last, this.finished);
  }

  private fill(renderer: WebGLRenderer, material: ShaderMaterial, target: WebGLRenderTarget) {
    this.fullscreenMaterial = material;
    const { x, y } = this.shared.pixels.value;
    target.viewport.set(0, 0, x, y);
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.camera);
  }

  /** Not used: `draw` is called by the effect that puts the occlusion on the picture. */
  override render() {}

  override dispose() {
    for (const target of [this.shrunk, this.looked, this.smoothed, this.finished]) target.dispose();
    for (const material of [this.shrink, this.look, this.smooth, this.last]) material.dispose();
    super.dispose();
  }
}
